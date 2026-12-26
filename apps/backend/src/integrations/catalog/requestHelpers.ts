// Retry/abort building blocks shared by both providers' `fetchWithRetry`
// implementations. The providers' own `fetchWithRetry` functions stay
// separate because they differ in headers, accepted statuses, and error
// classes; only the parts that are identical live here.

// A parsed `Retry-After` header value in milliseconds, or `null` if the
// header is absent or not a valid non-negative delay (planning.md: "A retry
// honors a valid provider Retry-After header or otherwise waits" the
// provider's configured retry delay).
export function parseRetryAfterMs(response: Response): number | null {
  const header = response.headers.get('retry-after');
  if (header === null) return null;

  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }

  // `Retry-After` may also be an HTTP date rather than a delta-seconds
  // value.
  const dateMs = Date.parse(header);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }

  return null;
}

// Rate limiting and server errors are the only statuses worth one retry;
// any other 4xx is a definitive answer.
export function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

// Waits `delayMs`, rejecting early (without ever resolving) with the
// provider's own abort error if `signal` is aborted first - satisfies
// "client-request cancellation aborts the retry delay and any retry
// attempt".
export function delay(
  delayMs: number,
  signal: AbortSignal,
  createAbortError: () => Error,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(createAbortError());
      return;
    }

    const timer = setTimeout(resolve, delayMs);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(createAbortError());
      },
      { once: true },
    );
  });
}

// Lets one caller stop waiting on a promise shared with other callers
// (e.g. a memoized set-list fetch) when its own request is aborted, without
// cancelling the shared work itself - another caller may still need it.
export function raceAbort<T>(
  promise: Promise<T>,
  signal: AbortSignal | undefined,
  createAbortError: () => Error,
): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(createAbortError());

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(createAbortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}
