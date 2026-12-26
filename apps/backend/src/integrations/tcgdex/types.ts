import type { CatalogCard } from '../catalog/index.js';

export type { CatalogSet } from '../catalog/index.js';

// TCGdex's normalized catalog card (planning.md story 11; data-types.md's
// `TcgDexCatalogCard`), returned by `GET /card-catalog/search` and
// `GET /card-catalog/sets/{setId}/cards` and accepted unmodified as the
// JSON source for TCGdex card creation. Its shape is the provider-neutral
// `CatalogCard`; the TCGdex-specific name is kept for existing callers.
export type TcgDexCatalogCard = CatalogCard;

// TCGdex namespaces its entire catalog by a `{lang}` path segment (story 41
// confirmed live: `/v2/ja/cards` returns cards with Japanese names/sets,
// distinct from `/v2/en/cards`), so every endpoint is a function of the
// requested language rather than a fixed `en` URL.
export type CardSearchLanguage = 'en' | 'ja';
