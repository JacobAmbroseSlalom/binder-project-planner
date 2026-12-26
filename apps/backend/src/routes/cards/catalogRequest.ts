import { CARD_SEARCH_PROVIDER_DEFAULT } from '@binder-project-planner/shared';
import type { Request, Response } from 'express';

import { CatalogSetNotFoundError } from '../../integrations/catalog/index.js';
import {
  PokemonTcgAbortedError,
  PokemonTcgProviderError,
} from '../../integrations/pokemontcg/index.js';
import {
  TcgDexAbortedError,
  TcgDexProviderError,
  type CardSearchLanguage,
} from '../../integrations/tcgdex.js';

import { problem } from './serialization.js';

// The provider/language/TCG Pocket options shared by every card-catalog
// route (`/card-catalog/search`, story 64's `/card-catalog/sets` and
// `/card-catalog/sets/{setId}/cards`), parsed once here so their defaults
// can't drift apart.
export interface CatalogRequestOptions {
  provider: 'tcgdex' | 'pokemontcg';
  language: CardSearchLanguage;
  includeTcgPocket: boolean;
}

// Reads the catalog options from `request.query`. The OpenAPI validator
// middleware has already rejected invalid values before any handler runs,
// so only omission needs handling here.
export function parseCatalogRequestOptions(request: Request): CatalogRequestOptions {
  // Falls back to `CARD_SEARCH_PROVIDER_DEFAULT` only when `provider` is
  // omitted, per the shared `CardSearchProvider` enum (story 43). Both
  // explicit values are matched directly (story 57) - previously only
  // `pokemontcg` was, so an explicit `tcgdex` silently fell through to the
  // default, which was `pokemontcg` at the time. This is a source switch
  // the user picks, not an automatic fallback between the two.
  const requestedProvider = request.query.provider;
  const provider: 'tcgdex' | 'pokemontcg' =
    requestedProvider === 'tcgdex' || requestedProvider === 'pokemontcg'
      ? requestedProvider
      : CARD_SEARCH_PROVIDER_DEFAULT;

  // Defaults to English when omitted (story 41). Only meaningful for
  // `provider=tcgdex`; accepted but ignored for `provider=pokemontcg`
  // (story 43), since pokemontcg.io's card data is English-only.
  const language: CardSearchLanguage = request.query.language === 'ja' ? 'ja' : 'en';

  // Defaults to excluded (`false`) when omitted, per story 41. The OpenAPI
  // validator middleware's ajv instance is configured with `coerceTypes`
  // (confirmed by direct testing), so a `boolean`-schema query parameter
  // arrives here already coerced to an actual JS `boolean` at runtime -
  // not the literal string `'true'`/`'false'` Express's own `ParsedQs`
  // typing implies. Comparing against the runtime `true` (rather than the
  // string `'true'`) is what actually matches; the `unknown` cast exists
  // only because TypeScript's static `ParsedQs` value type doesn't know
  // about that coercion. Only meaningful for `provider=tcgdex`; ignored
  // for `provider=pokemontcg` (story 43), since pokemontcg.io has no TCG
  // Pocket-set concept. Routes without this parameter simply never set it.
  const includeTcgPocket = (request.query.includeTcgPocket as unknown) === true;

  return { provider, language, includeTcgPocket };
}

// Creates an AbortController that fires when the client disconnects, so a
// cancelled client request also cancels its upstream provider request
// (planning.md).
export function abortOnClientClose(request: Request): AbortController {
  const controller = new AbortController();
  request.on('close', () => controller.abort());
  return controller;
}

// Maps a card-catalog provider failure to its HTTP response, returning
// `true` if `error` was handled. An aborted request sends nothing (the
// client is gone); a missing set is 404 (story 64); a provider failure is
// a Problem Details 502, or 504 for a timeout. Anything else is left for
// the caller to rethrow.
export function sendCatalogProviderError(response: Response, error: unknown): boolean {
  if (error instanceof TcgDexAbortedError || error instanceof PokemonTcgAbortedError) return true;

  if (error instanceof CatalogSetNotFoundError) {
    response
      .status(404)
      .type('application/problem+json')
      .json(problem(404, 'Not Found', error.message));
    return true;
  }

  if (error instanceof TcgDexProviderError || error instanceof PokemonTcgProviderError) {
    response
      .status(error.isTimeout ? 504 : 502)
      .type('application/problem+json')
      .json(problem(error.isTimeout ? 504 : 502, 'Bad Gateway', error.message));
    return true;
  }

  return false;
}
