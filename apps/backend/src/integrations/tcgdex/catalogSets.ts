import { CARD_CATALOG_SET_LIST_CACHE_TTL_MS } from '@binder-project-planner/shared';

import { CatalogSetNotFoundError, createSharedTtlLoader, raceAbort } from '../catalog/index.js';

import { getSetDetailEndpoint, getSetsEndpoint } from './endpoints.js';
import { TcgDexAbortedError, TcgDexProviderError } from './errors.js';
import { fetchWithRetry } from './httpClient.js';
import { normalizeCard, type RawTcgDexCard } from './normalization.js';
import { tcgDexSearchCache } from './searchCache.js';
import { getTcgPocketSetIds } from './setLookups.js';
import type { CardSearchLanguage, CatalogSet, TcgDexCatalogCard } from './types.js';

// One raw entry in TCGdex's bulk `/sets` listing. `cardCount.total`
// includes secret rares etc., unlike `cardCount.official`.
interface RawTcgDexSet {
  id?: unknown;
  name?: unknown;
  cardCount?: { total?: unknown } | null;
}

// Maps one raw set-list entry to `CatalogSet`, or `null` if it lacks an id
// or name. TCGdex's set list has no release date (confirmed live
// 2026-12-26), so `releaseDate` is always `null`; a missing card count
// falls back to 0 rather than dropping the set.
function normalizeSet(raw: RawTcgDexSet): CatalogSet | null {
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;

  const total = raw.cardCount?.total;
  return {
    providerSetId: raw.id,
    name: raw.name,
    cardCount: typeof total === 'number' && Number.isInteger(total) && total >= 0 ? total : 0,
    releaseDate: null,
  };
}

// The complete, unfiltered TCGdex set list per language, in TCGdex's own
// order, cached for `CARD_CATALOG_SET_LIST_CACHE_TTL_MS` (story 64).
const setListLoader = createSharedTtlLoader<CardSearchLanguage, CatalogSet[]>(
  CARD_CATALOG_SET_LIST_CACHE_TTL_MS,
);

async function fetchFullSetList(language: CardSearchLanguage): Promise<CatalogSet[]> {
  const response = await fetchWithRetry(getSetsEndpoint(language), undefined);
  const body: unknown = await response.json();
  if (!Array.isArray(body)) {
    throw new TcgDexProviderError('TCGdex returned an unexpected set list shape.');
  }

  return body
    .map((raw) => normalizeSet((raw ?? {}) as RawTcgDexSet))
    .filter((set): set is CatalogSet => set !== null);
}

// Lists every TCGdex set for `language`, newest first, for the card
// pickers' set dropdown (story 64). TCGdex's set list has no dates but
// comes back in roughly release order, so it's reversed; this is
// approximate (e.g. `miscp` sorts out of place, and the Japanese list is
// less chronological than the English one). Reversing and the TCG Pocket
// filter both run after the cache read, so toggling TCG Pocket never costs
// a provider call. A Pocket-lookup failure degrades to not filtering
// anything, matching story 41's card search.
export async function listTcgDexSets(
  language: CardSearchLanguage,
  includeTcgPocket: boolean,
  signal?: AbortSignal,
): Promise<CatalogSet[]> {
  const [sets, tcgPocketSetIds] = await raceAbort(
    Promise.all([
      setListLoader.getOrLoad(language, () => fetchFullSetList(language)),
      includeTcgPocket
        ? Promise.resolve(new Set<string>())
        : getTcgPocketSetIds(language).catch(() => new Set<string>()),
    ]),
    signal,
    () => new TcgDexAbortedError(),
  );

  return sets.filter((set) => !tcgPocketSetIds.has(set.providerSetId)).reverse();
}

// Lists every card in one TCGdex set (story 64), in TCGdex's own order -
// the route applies the natural card-number sort. Cached in TCGdex's
// card-search LRU/TTL cache under a `set:` key namespace that can't collide
// with card-name searches. Cards TCGdex has no image for are dropped by
// `normalizeCard`, the same as in card-name search. Throws
// `CatalogSetNotFoundError` when TCGdex answers 404 for `setId`.
export async function listTcgDexSetCards(
  language: CardSearchLanguage,
  setId: string,
  signal?: AbortSignal,
): Promise<TcgDexCatalogCard[]> {
  const cacheKey = `set:tcgdex:${language}:${setId}`;
  const cached = tcgDexSearchCache.get(cacheKey);
  if (cached) return cached;

  let response: Response;
  try {
    response = await fetchWithRetry(getSetDetailEndpoint(language, setId), signal);
  } catch (error) {
    if (error instanceof TcgDexProviderError && error.status === 404) {
      throw new CatalogSetNotFoundError('tcgdex', setId);
    }
    throw error;
  }

  const body = (await response.json()) as { id?: unknown; name?: unknown; cards?: unknown } | null;
  if (!body || !Array.isArray(body.cards)) {
    throw new TcgDexProviderError('TCGdex returned an unexpected set detail shape.');
  }

  // Every card here belongs to this one set, so its name comes straight from
  // the set detail rather than the separately cached bulk set-name map.
  // `normalizeCard` still derives each card's `providerSetId` from its id,
  // so a card is saved with the same `providerSetId` as from name search.
  const setNamesById = new Map<string, string>();
  if (typeof body.id === 'string' && typeof body.name === 'string') {
    setNamesById.set(body.id, body.name);
  }

  const results = (body.cards as unknown[])
    .map((raw) => normalizeCard((raw ?? {}) as RawTcgDexCard, setNamesById))
    .filter((card): card is TcgDexCatalogCard => card !== null);

  tcgDexSearchCache.set(cacheKey, results);
  return results;
}
