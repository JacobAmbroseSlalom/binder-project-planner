import {
  CARD_SEARCH_CACHE_MAX_ENTRIES,
  CARD_SEARCH_CACHE_TTL_MS,
} from '@binder-project-planner/shared';

// A small, dependency-free in-memory LRU+TTL cache, used by each provider's
// card-name search and (story 64) set-cards listing (planning.md story 11).
// Each provider creates its own instance so a cached TCGdex query and a
// cached pokemontcg.io query for the same text never collide; within one
// instance, callers keep set listings under a `set:` key namespace.
// Cleared on backend restart, which is inherent to an in-process `Map`.
export interface LruTtlCache<V> {
  get(key: string): V | null;
  set(key: string, value: V): void;
}

// Creates a cache that keeps up to `maxEntries` values for `ttlMs` each,
// defaulting to the card-search cache settings.
export function createLruTtlCache<V>(
  ttlMs: number = CARD_SEARCH_CACHE_TTL_MS,
  maxEntries: number = CARD_SEARCH_CACHE_MAX_ENTRIES,
): LruTtlCache<V> {
  // `Map` iterates keys in insertion order, so re-inserting a key on every
  // access keeps the least-recently-used entry first for eviction.
  const entries = new Map<string, { value: V; expiresAt: number }>();

  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return null;

      if (entry.expiresAt <= Date.now()) {
        entries.delete(key);
        return null;
      }

      // Refresh recency by reinserting.
      entries.delete(key);
      entries.set(key, entry);
      return entry.value;
    },
    set(key, value) {
      entries.delete(key);
      entries.set(key, { value, expiresAt: Date.now() + ttlMs });

      if (entries.size > maxEntries) {
        const oldestKey = entries.keys().next().value;
        if (oldestKey !== undefined) entries.delete(oldestKey);
      }
    },
  };
}
