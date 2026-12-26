import { createLruTtlCache } from '../catalog/index.js';

import { API_BASE_URL, fetchWithRetry } from './httpClient.js';
import { PokemonTcgProviderError } from './errors.js';
import type { PokemonTcgCatalogCard } from './types.js';

// One raw pokemontcg.io card as returned by its `/cards` query endpoint
// (card-name search and story 64's set-cards listing alike).
export interface RawCardSearchResult {
  id?: unknown;
  name?: unknown;
  number?: unknown;
  set?: { id?: unknown; name?: unknown };
  images?: { large?: unknown; small?: unknown };
}

interface RawCardSearchResponse {
  data?: RawCardSearchResult[];
}

// Maps one raw pokemontcg.io search result into the app's normalized
// contract (shared by card-name search and story 64's set-cards listing).
// Prefers the `large` image rendition, falling back to `small`
// when a card has no large image; a result with neither is dropped rather
// than surfaced with a broken image. Results missing `id`/`name` are
// dropped too, rather than breaking the whole search.
export function normalizeSearchCard(raw: RawCardSearchResult): PokemonTcgCatalogCard | null {
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;

  const imageUrl =
    typeof raw.images?.large === 'string'
      ? raw.images.large
      : typeof raw.images?.small === 'string'
        ? raw.images.small
        : null;
  if (!imageUrl) return null;

  return {
    name: raw.name,
    setName: typeof raw.set?.name === 'string' ? raw.set.name : null,
    localNumber: typeof raw.number === 'string' ? raw.number : null,
    providerCardId: raw.id,
    providerSetId: typeof raw.set?.id === 'string' ? raw.set.id : '',
    imageUrl,
  };
}

// pokemontcg.io's own instance of the shared card-search LRU/TTL cache,
// separate from TCGdex's so a cached TCGdex query and a cached
// pokemontcg.io query for the same text never collide. Card-name search is
// keyed by the lowercased query; story 64's set-cards listings use a
// `set:pokemontcg:{setId}` namespace.
export const pokemonTcgSearchCache = createLruTtlCache<PokemonTcgCatalogCard[]>();

// Escapes `\` and `"` so a value can be embedded in a quoted Lucene phrase
// in pokemontcg.io's `q` parameter without closing the phrase early or
// producing a malformed query (story 57).
export function escapePokemonTcgQuotedValue(value: string): string {
  return value.replace(/[\\"]/g, (character) => `\\${character}`);
}

// Builds pokemontcg.io's Lucene-style `q` value for a card-name prefix
// search: `name:"<query>*"`. The query must be quoted - an unquoted
// multi-word query such as `name:30th Celebration*` is rejected by
// pokemontcg.io with HTTP 400, while the quoted form succeeds (confirmed
// live, story 57). `\` and `"` are escaped first so user input can't close
// the quoted phrase early or produce a malformed query; the trailing `*`
// stays inside the quotes to keep story 43's prefix matching.
export function buildPokemonTcgNameQuery(trimmedQuery: string): string {
  return `name:"${escapePokemonTcgQuotedValue(trimmedQuery)}*"`;
}

// Searches pokemontcg.io for `trimmedQuery` (story 43), using the same
// in-memory LRU/TTL cache pattern as TCGdex search, via the quoted
// card-name prefix match built by `buildPokemonTcgNameQuery`.
export async function searchPokemonTcgCardCatalog(
  trimmedQuery: string,
  apiKey: string | undefined,
  signal?: AbortSignal,
): Promise<PokemonTcgCatalogCard[]> {
  const cacheKey = trimmedQuery.toLowerCase();
  const cached = pokemonTcgSearchCache.get(cacheKey);
  if (cached) return cached;

  const searchUrl = `${API_BASE_URL}/cards?q=${encodeURIComponent(buildPokemonTcgNameQuery(trimmedQuery))}`;
  const response = await fetchWithRetry(searchUrl, apiKey, signal);
  if (!response.ok) {
    throw new PokemonTcgProviderError(`pokemontcg.io responded with status ${response.status}.`);
  }

  const body: RawCardSearchResponse = await response.json();
  const rawResults = Array.isArray(body.data) ? body.data : [];

  const results = rawResults
    .map((raw) => normalizeSearchCard(raw))
    .filter((card): card is PokemonTcgCatalogCard => card !== null);

  pokemonTcgSearchCache.set(cacheKey, results);
  return results;
}
