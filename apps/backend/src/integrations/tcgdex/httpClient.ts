import { TCGDEX_REQUEST_TIMEOUT_MS, TCGDEX_RETRY_DELAY_MS } from '@binder-project-planner/shared';

import { delay, isRetryableStatus, parseRetryAfterMs } from '../catalog/index.js';

import { TcgDexAbortedError, TcgDexProviderError } from './errors.js';

const createAbortError = () => new TcgDexAbortedError();

// Performs one `fetch` bounded by `TCGDEX_REQUEST_TIMEOUT_MS` and the
// caller's own abort signal, retrying exactly once after a network error,
// timeout, 429, or 5xx response (never for other 4xx responses). Shared by
// search, set lookups, and image download since their requirements are
// identical.
export async function fetchWithRetry(
  url: string,
  callerSignal: AbortSignal | undefined,
  attempt = 0,
): Promise<Response> {
  const timeoutController = new AbortController();
  const timeout = setTimeout(() => timeoutController.abort(), TCGDEX_REQUEST_TIMEOUT_MS);

  // Combines the caller's own cancellation with this attempt's timeout so
  // either one aborts the upstream request; the caller's signal also drives
  // the retry-delay abort below.
  function abortListener() {
    timeoutController.abort();
  }
  callerSignal?.addEventListener('abort', abortListener);

  let response: Response;
  try {
    response = await fetch(url, { signal: timeoutController.signal });
  } catch {
    clearTimeout(timeout);
    callerSignal?.removeEventListener('abort', abortListener);

    if (callerSignal?.aborted) {
      throw new TcgDexAbortedError();
    }

    const isTimeout = timeoutController.signal.aborted;
    if (attempt === 0) {
      await delay(
        TCGDEX_RETRY_DELAY_MS,
        callerSignal ?? new AbortController().signal,
        createAbortError,
      );
      return fetchWithRetry(url, callerSignal, attempt + 1);
    }

    throw new TcgDexProviderError(
      isTimeout ? 'The TCGdex request timed out.' : 'The TCGdex request failed.',
      isTimeout,
    );
  }
  clearTimeout(timeout);
  callerSignal?.removeEventListener('abort', abortListener);

  if (response.ok) {
    return response;
  }

  if (attempt === 0 && isRetryableStatus(response.status)) {
    const retryAfterMs = parseRetryAfterMs(response) ?? TCGDEX_RETRY_DELAY_MS;
    await delay(retryAfterMs, callerSignal ?? new AbortController().signal, createAbortError);
    return fetchWithRetry(url, callerSignal, attempt + 1);
  }

  // The status is carried on the error so a caller can treat specific
  // non-retryable answers (e.g. a set lookup's 404) differently.
  throw new TcgDexProviderError(
    `TCGdex responded with status ${response.status}.`,
    false,
    response.status,
  );
}
