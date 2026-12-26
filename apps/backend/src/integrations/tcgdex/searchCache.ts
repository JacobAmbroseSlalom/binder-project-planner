import { createLruTtlCache } from '../catalog/index.js';

import type { TcgDexCatalogCard } from './types.js';

// TCGdex's own instance of the shared card-search LRU/TTL cache
// (`CARD_SEARCH_CACHE_TTL_MS`/`CARD_SEARCH_CACHE_MAX_ENTRIES`), separate from
// pokemontcg.io's so the two providers' cached results never collide.
// Card-name search keys are `{language}:{includeTcgPocket}:{query}`; story
// 64's set-cards listings use a `set:tcgdex:{language}:{setId}` namespace.
export const tcgDexSearchCache = createLruTtlCache<TcgDexCatalogCard[]>();
