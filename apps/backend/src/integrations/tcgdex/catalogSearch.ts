import { getCardSearchEndpoint } from './endpoints.js';
import { TcgDexProviderError } from './errors.js';
import { fetchWithRetry } from './httpClient.js';
import { normalizeCard, type RawTcgDexCard } from './normalization.js';
import { tcgDexSearchCache } from './searchCache.js';
import { getSetNamesById, getTcgPocketSetIds } from './setLookups.js';
import type { CardSearchLanguage, TcgDexCatalogCard } from './types.js';

// Searches TCGdex for `trimmedQuery`, using the in-memory LRU/TTL cache
// keyed by the trimmed, case-normalized query together with the requested
// language and TCG Pocket inclusion (planning.md story 41: "cached results
// are never returned for a different toggle combination").
export async function searchCardCatalog(
  trimmedQuery: string,
  language: CardSearchLanguage,
  includeTcgPocket: boolean,
  signal?: AbortSignal,
): Promise<TcgDexCatalogCard[]> {
  const cacheKey = `${language}:${includeTcgPocket}:${trimmedQuery.toLowerCase()}`;
  const cached = tcgDexSearchCache.get(cacheKey);
  if (cached) return cached;

  // TCGdex's `name` and `set.name` filters only ever combine as AND, never
  // OR (confirmed live: `name=umbreon&set.name=Generations` returns no
  // results even though Umbreon exists in other sets) - there is no single
  // query parameter that matches either field. So `en` searches match the
  // query against both independently and merge the two result sets below.
  // `ja` searches skip the `set.name` query entirely (story 41): the query
  // is already, in practice, a PokéAPI-translated Pokémon species name
  // rather than free text, so a set-name match was never a meaningful
  // signal there, and set-name search in Japanese is out of scope.
  const searchEndpoint = getCardSearchEndpoint(language);
  const nameUrl = `${searchEndpoint}?name=${encodeURIComponent(trimmedQuery)}`;
  const setNameUrl = `${searchEndpoint}?set.name=${encodeURIComponent(trimmedQuery)}`;
  // Runs alongside the card search(es) rather than after them - both the
  // sets-name and TCG Pocket set-id lookups are independent of the search
  // query. A failure resolving set names degrades to an empty map (every
  // result's `setName` falls back to `null`); a failure resolving Pocket
  // set ids degrades to an empty set (nothing gets filtered out, so a
  // lookup failure never blocks the search - it only means the default
  // exclusion silently doesn't apply for this one request).
  const [nameResponse, setNameResponse, setNamesById, tcgPocketSetIds] = await Promise.all([
    fetchWithRetry(nameUrl, signal),
    language === 'en' ? fetchWithRetry(setNameUrl, signal) : Promise.resolve(null),
    getSetNamesById(language).catch(() => new Map<string, string>()),
    includeTcgPocket
      ? Promise.resolve(new Set<string>())
      : getTcgPocketSetIds(language).catch(() => new Set<string>()),
  ]);
  const nameBody: unknown = await nameResponse.json();
  const setNameBody: unknown = setNameResponse ? await setNameResponse.json() : [];

  if (!Array.isArray(nameBody) || !Array.isArray(setNameBody)) {
    throw new TcgDexProviderError('TCGdex returned an unexpected search response shape.');
  }

  // Merges the two independent queries: card-name matches first (in
  // TCGdex's own order), then set-name matches not already included,
  // deduplicated by the raw provider card id so a card whose name and set
  // both match the query isn't listed twice. `setNameBody` is always empty
  // for `ja` (see above), so this is effectively name-only there.
  const seenIds = new Set<string>();
  const combined: unknown[] = [];
  for (const raw of [...nameBody, ...setNameBody]) {
    const id = (raw as RawTcgDexCard)?.id;
    if (typeof id === 'string') {
      if (seenIds.has(id)) continue;
      seenIds.add(id);
    }
    combined.push(raw);
  }

  // Preserves the merged ordering above; unrecognized entries are dropped
  // rather than breaking the whole search. TCGdex's regular card search
  // mixes Pokémon TCG Pocket cards into its results by default (confirmed
  // live), so Pocket cards are excluded here - after normalization, since
  // that's what gives each result its `providerSetId` - unless
  // `includeTcgPocket` is true (in which case `tcgPocketSetIds` is left
  // empty above and nothing is filtered).
  const results = combined
    .map((raw) => normalizeCard(raw as RawTcgDexCard, setNamesById))
    .filter((card): card is TcgDexCatalogCard => card !== null)
    .filter((card) => !tcgPocketSetIds.has(card.providerSetId));

  tcgDexSearchCache.set(cacheKey, results);
  return results;
}
