// Thrown for any failed TCGdex request (network error, timeout, unexpected
// status, or unexpected response shape) after `fetchWithRetry`'s single
// retry, so route handlers can map it to a Problem Details 502/504.
export class TcgDexProviderError extends Error {
  // `isTimeout` is `true` for failures that should surface as a Problem
  // Details timeout response distinct from a generic upstream failure.
  // `status` is the upstream HTTP status when TCGdex actually responded
  // (story 64 uses it to tell a missing set - a 404 - apart from other
  // failures).
  constructor(
    message: string,
    public readonly isTimeout = false,
    public readonly status: number | null = null,
  ) {
    super(message);
    this.name = 'TcgDexProviderError';
  }
}

// Thrown when the caller's own request was aborted (client disconnect or
// AbortController cancellation) so route handlers can distinguish "the
// client gave up" from an actual provider failure.
export class TcgDexAbortedError extends Error {
  constructor() {
    super('The upstream TCGdex request was aborted.');
    this.name = 'TcgDexAbortedError';
  }
}
