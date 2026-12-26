import { CARD_CATALOG_SET_LIST_CACHE_TTL_MS } from '@binder-project-planner/shared';

import {
  CatalogSetNotFoundError,
  createSharedTtlLoader,
  raceAbort,
  type CatalogSet,
} from '../catalog/index.js';

import {
  escapePokemonTcgQuotedValue,
  normalizeSearchCard,
  pokemonTcgSearchCache,
  type RawCardSearchResult,
} from './catalogSearch.js';
import { PokemonTcgAbortedError, PokemonTcgProviderError } from './errors.js';
import { API_BASE_URL, POKEMONTCG_MAX_PAGE_SIZE, fetchWithRetry } from './httpClient.js';
import type { PokemonTcgCatalogCard } from './types.js';

// One raw entry in pokemontcg.io's `/sets` listing. `total` includes secret
// rares, unlike `printedTotal`; `releaseDate` is `YYYY/MM/DD`.
interface RawPokemonTcgSet {
  id?: unknown;
  name?: unknown;
  total?: unknown;
  releaseDate?: unknown;
}

// pokemontcg.io's paginated list-response envelope.
interface RawPage<T> {
  data?: T[];
  totalCount?: unknown;
}

// Fetches every page of a pokemontcg.io list endpoint (`url` must already
// carry its own query string), at the provider's maximum page size, one
// page at a time so a large set never bursts the provider. The page count
// comes from the first page's `totalCount`. Returns every item plus that
// `totalCount`.
async function fetchAllPages<T>(
  url: string,
  apiKey: string | undefined,
  signal: AbortSignal | undefined,
): Promise<{ items: T[]; totalCount: number }> {
  const items: T[] = [];
  let totalCount = 0;
  let pageCount = 1;

  for (let page = 1; page <= pageCount; page += 1) {
    const response = await fetchWithRetry(
      `${url}&pageSize=${POKEMONTCG_MAX_PAGE_SIZE}&page=${page}`,
      apiKey,
      signal,
    );
    // `fetchWithRetry` passes 404s through as a "no match" answer; a list
    // endpoint should never return one, so it's treated as a failure.
    if (!response.ok) {
      throw new PokemonTcgProviderError(`pokemontcg.io responded with status ${response.status}.`);
    }

    const body = (await response.json()) as RawPage<T> | null;
    if (!body || !Array.isArray(body.data)) {
      throw new PokemonTcgProviderError(
        'pokemontcg.io returned an unexpected list response shape.',
      );
    }

    if (page === 1) {
      totalCount =
        typeof body.totalCount === 'number' && body.totalCount >= 0 ? body.totalCount : 0;
      pageCount = Math.max(1, Math.ceil(totalCount / POKEMONTCG_MAX_PAGE_SIZE));
    }
    items.push(...body.data);
    // A short page means there's nothing further, even if `totalCount`
    // disagrees - avoids requesting empty pages.
    if (body.data.length < POKEMONTCG_MAX_PAGE_SIZE) break;
  }

  return { items, totalCount };
}

// Converts pokemontcg.io's `YYYY/MM/DD` release date to `YYYY-MM-DD`, or
// `null` for anything else - the OpenAPI response validator rejects a
// `releaseDate` that isn't a valid `format: date` string.
function normalizeReleaseDate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const match = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(raw);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

// Maps one raw pokemontcg.io set to `CatalogSet`, or `null` if it lacks an
// id or name. A missing card count falls back to 0 rather than dropping
// the set.
function normalizeSet(raw: RawPokemonTcgSet): CatalogSet | null {
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;

  return {
    providerSetId: raw.id,
    name: raw.name,
    cardCount:
      typeof raw.total === 'number' && Number.isInteger(raw.total) && raw.total >= 0
        ? raw.total
        : 0,
    releaseDate: normalizeReleaseDate(raw.releaseDate),
  };
}

// pokemontcg.io's complete set list, cached for
// `CARD_CATALOG_SET_LIST_CACHE_TTL_MS` (story 64). pokemontcg.io has no
// language variants, so there's a single cache key.
const setListLoader = createSharedTtlLoader<'pokemontcg', CatalogSet[]>(
  CARD_CATALOG_SET_LIST_CACHE_TTL_MS,
);

async function fetchFullSetList(apiKey: string | undefined): Promise<CatalogSet[]> {
  // Not tied to any one request's signal: concurrent requests share it.
  const { items } = await fetchAllPages<RawPokemonTcgSet>(
    `${API_BASE_URL}/sets?select=id,name,total,releaseDate`,
    apiKey,
    undefined,
  );
  return items
    .map((raw) => normalizeSet(raw ?? {}))
    .filter((set): set is CatalogSet => set !== null);
}

// Lists every pokemontcg.io set, newest first by `releaseDate`, for the
// card pickers' set dropdown (story 64). Sorting runs after the cache read;
// sets without a usable date go last, and ties keep the provider's order
// (`Array.prototype.sort` is stable). pokemontcg.io has no TCG Pocket or
// Japanese sets, so there's nothing to filter.
export async function listPokemonTcgSets(
  apiKey: string | undefined,
  signal?: AbortSignal,
): Promise<CatalogSet[]> {
  const sets = await raceAbort(
    setListLoader.getOrLoad('pokemontcg', () => fetchFullSetList(apiKey)),
    signal,
    () => new PokemonTcgAbortedError(),
  );

  return [...sets].sort((a, b) => {
    if (a.releaseDate === b.releaseDate) return 0;
    if (a.releaseDate === null) return 1;
    if (b.releaseDate === null) return -1;
    // `YYYY-MM-DD` strings compare chronologically.
    return a.releaseDate < b.releaseDate ? 1 : -1;
  });
}

// Lists every card in one pokemontcg.io set (story 64), in the provider's
// own order - the route applies the natural card-number sort. Queries by
// set ID rather than name, quoted and escaped since `setId` comes straight
// from the request path (story 57). Follows pagination until every card is
// fetched. Cached in pokemontcg.io's card-search LRU/TTL cache under a
// `set:` key namespace. Throws `CatalogSetNotFoundError` when the query
// matches nothing, since pokemontcg.io answers an unknown set ID with an
// empty result rather than a 404 and no real set is empty.
export async function listPokemonTcgSetCards(
  setId: string,
  apiKey: string | undefined,
  signal?: AbortSignal,
): Promise<PokemonTcgCatalogCard[]> {
  const cacheKey = `set:pokemontcg:${setId}`;
  const cached = pokemonTcgSearchCache.get(cacheKey);
  if (cached) return cached;

  const query = `set.id:"${escapePokemonTcgQuotedValue(setId)}"`;
  const { items, totalCount } = await fetchAllPages<RawCardSearchResult>(
    `${API_BASE_URL}/cards?q=${encodeURIComponent(query)}&select=id,name,number,set,images`,
    apiKey,
    signal,
  );
  if (totalCount === 0 && items.length === 0) {
    throw new CatalogSetNotFoundError('pokemontcg', setId);
  }

  const results = items
    .map((raw) => normalizeSearchCard(raw ?? {}))
    .filter((card): card is PokemonTcgCatalogCard => card !== null);

  pokemonTcgSearchCache.set(cacheKey, results);
  return results;
}
