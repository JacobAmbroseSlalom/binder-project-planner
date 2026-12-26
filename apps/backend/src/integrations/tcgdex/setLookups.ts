import { getSetsEndpoint, getTcgPocketSeriesEndpoint } from './endpoints.js';
import { fetchWithRetry } from './httpClient.js';
import type { CardSearchLanguage } from './types.js';

// Memoizes the one-time (per process) fetch of TCGdex's complete sets list
// into a `providerSetId -> setName` map, since sets change rarely and this
// avoids a per-search-result provider request. Keyed per language (story
// 41) since `en` and `ja` sets have entirely different id spaces and names.
// Not tied to any individual search's `AbortSignal` - concurrent searches
// share this fetch, so one search's cancellation must never abort it for
// the others. Cleared on failure so a later search retries the fetch
// instead of caching a permanently-empty map.
const setNamesByIdPromises = new Map<CardSearchLanguage, Promise<Map<string, string>>>();

export function getSetNamesById(language: CardSearchLanguage): Promise<Map<string, string>> {
  let promise = setNamesByIdPromises.get(language);
  if (!promise) {
    promise = fetchWithRetry(getSetsEndpoint(language), undefined)
      .then((response) => response.json())
      .then((body: unknown) => {
        const map = new Map<string, string>();
        if (Array.isArray(body)) {
          for (const entry of body) {
            const id = (entry as { id?: unknown } | null)?.id;
            const name = (entry as { name?: unknown } | null)?.name;
            if (typeof id === 'string' && typeof name === 'string') {
              map.set(id, name);
            }
          }
        }
        return map;
      })
      .catch((error: unknown) => {
        setNamesByIdPromises.delete(language);
        throw error;
      });
    setNamesByIdPromises.set(language, promise);
  }
  return promise;
}

// Memoizes the one-time (per process) fetch of the Pokémon TCG Pocket
// serie's member set ids (story 41), mirroring `getSetNamesById` above -
// keyed per language, shared across concurrent requests (never tied to an
// individual request's `AbortSignal`), and cleared on failure so a later
// request retries instead of caching a permanently-empty set. Used to
// exclude Pocket cards from search and (story 64) Pocket sets from the set
// list.
const tcgPocketSetIdsPromises = new Map<CardSearchLanguage, Promise<Set<string>>>();

export function getTcgPocketSetIds(language: CardSearchLanguage): Promise<Set<string>> {
  let promise = tcgPocketSetIdsPromises.get(language);
  if (!promise) {
    promise = fetchWithRetry(getTcgPocketSeriesEndpoint(language), undefined)
      .then((response) => response.json())
      .then((body: unknown) => {
        const ids = new Set<string>();
        const sets = (body as { sets?: unknown } | null)?.sets;
        if (Array.isArray(sets)) {
          for (const entry of sets) {
            const id = (entry as { id?: unknown } | null)?.id;
            if (typeof id === 'string') ids.add(id);
          }
        }
        return ids;
      })
      .catch((error: unknown) => {
        tcgPocketSetIdsPromises.delete(language);
        throw error;
      });
    tcgPocketSetIdsPromises.set(language, promise);
  }
  return promise;
}
