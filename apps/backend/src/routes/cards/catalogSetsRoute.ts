import { type Router } from 'express';

import { sortCardsByCardNumber } from '../../integrations/catalog/index.js';
import { listPokemonTcgSetCards, listPokemonTcgSets } from '../../integrations/pokemontcg/index.js';
import { listTcgDexSetCards, listTcgDexSets } from '../../integrations/tcgdex.js';

import {
  abortOnClientClose,
  parseCatalogRequestOptions,
  sendCatalogProviderError,
} from './catalogRequest.js';
import type { CardsRouteDeps } from './types.js';

// Story 64's set browsing: the card pickers' set dropdown and a selected
// set's cards, proxied through the backend like card search (stories 11
// and 43) so the frontend never calls either provider directly.
export function registerCardCatalogSetsRoutes(router: Router, deps: CardsRouteDeps): void {
  const { pokemonTcgApiKey } = deps;

  // Every set for the chosen provider, newest first. Each integration owns
  // its own ordering, TCG Pocket filtering, and 24-hour set-list cache;
  // `language`/`includeTcgPocket` only apply to TCGdex.
  router.get('/card-catalog/sets', async (request, response) => {
    const { provider, language, includeTcgPocket } = parseCatalogRequestOptions(request);
    const controller = abortOnClientClose(request);

    try {
      const sets =
        provider === 'pokemontcg'
          ? await listPokemonTcgSets(pokemonTcgApiKey, controller.signal)
          : await listTcgDexSets(language, includeTcgPocket, controller.signal);
      response.status(200).json(sets);
    } catch (error) {
      if (sendCatalogProviderError(response, error)) return;
      throw error;
    }
  });

  // Every card in one set, sorted by card number, in the same
  // `CardSearchResponse` shape as card search so the pickers render it
  // unchanged. `translationWarning` is always `false` since no query is
  // translated. There's deliberately no name/query parameter: the pickers'
  // "Filter cards" box filters these results client-side only.
  router.get('/card-catalog/sets/:setId/cards', async (request, response) => {
    const { setId } = request.params;
    const { provider, language } = parseCatalogRequestOptions(request);
    const controller = abortOnClientClose(request);

    try {
      if (provider === 'pokemontcg') {
        const cards = await listPokemonTcgSetCards(setId, pokemonTcgApiKey, controller.signal);
        const results = sortCardsByCardNumber(cards).map((card) => ({
          source: 'pokemontcg' as const,
          ...card,
        }));
        response.status(200).json({ results, translationWarning: false });
        return;
      }

      const cards = await listTcgDexSetCards(language, setId, controller.signal);
      const results = sortCardsByCardNumber(cards).map((card) => ({
        source: 'tcgdex' as const,
        ...card,
      }));
      response.status(200).json({ results, translationWarning: false });
    } catch (error) {
      if (sendCatalogProviderError(response, error)) return;
      throw error;
    }
  });
}
