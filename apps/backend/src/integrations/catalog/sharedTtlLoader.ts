// A memoizing loader for small, rarely changing provider data (story 64's
// set lists), shared across concurrent requests. Unlike `LruTtlCache`, it
// caches the in-flight promise itself, so simultaneous requests for the
// same key share one upstream fetch. The load is never tied to any single
// request's abort signal (callers use `raceAbort` instead), and a failed
// load is evicted so the next request retries rather than caching the
// failure.
export interface SharedTtlLoader<K, V> {
  getOrLoad(key: K, load: () => Promise<V>): Promise<V>;
}

// Creates a loader whose successful results stay cached for `ttlMs`,
// measured from when the load completes.
export function createSharedTtlLoader<K, V>(ttlMs: number): SharedTtlLoader<K, V> {
  // `expiresAt` stays `Infinity` while a load is in flight, so a concurrent
  // request reuses it instead of starting a second one.
  const entries = new Map<K, { promise: Promise<V>; expiresAt: number }>();

  return {
    getOrLoad(key, load) {
      const existing = entries.get(key);
      if (existing && existing.expiresAt > Date.now()) return existing.promise;

      const entry = { promise: Promise.resolve() as Promise<V>, expiresAt: Infinity };
      entry.promise = load().then(
        (value) => {
          entry.expiresAt = Date.now() + ttlMs;
          return value;
        },
        (error: unknown) => {
          // Only evict this entry - a newer load may already have replaced it.
          if (entries.get(key) === entry) entries.delete(key);
          throw error;
        },
      );
      entries.set(key, entry);
      return entry.promise;
    },
  };
}
