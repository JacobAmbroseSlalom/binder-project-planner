import { CARD_SEARCH_MIN_QUERY_LENGTH } from '@binder-project-planner/shared';
import { type Router } from 'express';

import { translateEnglishNameToJapanese } from '../../integrations/pokeapi.js';
import { searchPokemonTcgCardCatalog } from '../../integrations/pokemontcg/index.js';
import { searchCardCatalog } from '../../integrations/tcgdex.js';

import {
  abortOnClientClose,
  parseCatalogRequestOptions,
  sendCatalogProviderError,
} from './catalogRequest.js';
import { problem } from './serialization.js';
import type { CardsRouteDeps } from './types.js';

// Story 11's TCGdex search (story 43 adds the pokemontcg.io alternative
// below), proxied through the backend so the frontend never calls either
// provider directly.
export function registerCardCatalogSearchRoute(router: Router, deps: CardsRouteDeps): void {
  const { pokemonTcgApiKey } = deps;

  router.get('/card-catalog/search', async (request, response) => {
    const rawQuery = request.query.query;
    const query = typeof rawQuery === 'string' ? rawQuery : '';
    const trimmedQuery = query.trim();

    if (trimmedQuery.length < CARD_SEARCH_MIN_QUERY_LENGTH) {
      response
        .status(400)
        .type('application/problem+json')
        .json(
          problem(
            400,
            'Bad Request',
            `query must be at least ${CARD_SEARCH_MIN_QUERY_LENGTH} characters after trimming.`,
          ),
        );
      return;
    }

    const { provider, language, includeTcgPocket } = parseCatalogRequestOptions(request);
    const controller = abortOnClientClose(request);

    try {
      if (provider === 'pokemontcg') {
        // pokemontcg.io has no language/TCG Pocket concept (story 43), so
        // there's no translation attempt and `translationWarning` is
        // always `false` here.
        const rawResults = await searchPokemonTcgCardCatalog(
          trimmedQuery,
          pokemonTcgApiKey,
          controller.signal,
        );
        const results = rawResults.map((card) => ({ source: 'pokemontcg' as const, ...card }));
        response.status(200).json({ results, translationWarning: false });
        return;
      }

      // A `ja` search first attempts to translate the trimmed query as an
      // English Pokémon species name into its Japanese equivalent
      // (planning.md story 41). A translation miss - unknown species name,
      // free text, or a PokéAPI failure/timeout - doesn't fail the search:
      // TCGdex is still searched using the original entered query, and the
      // response's nonblocking `translationWarning` flag tells the client.
      let searchQuery = trimmedQuery;
      let translationWarning = false;
      if (language === 'ja') {
        const translatedName = await translateEnglishNameToJapanese(
          trimmedQuery,
          controller.signal,
        );
        if (translatedName) {
          searchQuery = translatedName;
        } else {
          translationWarning = true;
        }
      }

      const rawResults = await searchCardCatalog(
        searchQuery,
        language,
        includeTcgPocket,
        controller.signal,
      );
      const results = rawResults.map((card) => ({ source: 'tcgdex' as const, ...card }));
      response.status(200).json({ results, translationWarning });
    } catch (error) {
      if (sendCatalogProviderError(response, error)) return;
      throw error;
    }
  });
}
