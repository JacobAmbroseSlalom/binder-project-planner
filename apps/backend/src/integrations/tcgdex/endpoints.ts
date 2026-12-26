import type { CardSearchLanguage } from './types.js';

// TCGdex's actual REST API host (`api.tcgdex.net`), not the `tcgdex.dev`
// documentation site - that host serves HTML, not JSON, and was the cause
// of a production "Unexpected token '<' ... is not valid JSON" failure.
const TCGDEX_API_BASE_URL = 'https://api.tcgdex.net/v2';

// TCGdex's brief card-search endpoint (story 11).
export function getCardSearchEndpoint(language: CardSearchLanguage): string {
  return `${TCGDEX_API_BASE_URL}/${language}/cards`;
}

// TCGdex's bulk sets listing: every set's id, name, optional logo, and
// `cardCount`, in one response. Used both to resolve a search result's set
// name (the brief card-search endpoint never includes a `set` object per
// card) and, since story 64, as the card pickers' set dropdown source.
// Language-namespaced, since a `ja` result's set name must be Japanese.
export function getSetsEndpoint(language: CardSearchLanguage): string {
  return `${TCGDEX_API_BASE_URL}/${language}/sets`;
}

// TCGdex's single-set detail endpoint (story 64), whose `cards` array lists
// every card in the set in the same brief shape as card search. Answers
// 404 for an unknown set ID. The ID is URI-encoded since it comes straight
// from the client's request path.
export function getSetDetailEndpoint(language: CardSearchLanguage, setId: string): string {
  return `${TCGDEX_API_BASE_URL}/${language}/sets/${encodeURIComponent(setId)}`;
}

// TCGdex's Pokémon TCG Pocket "serie" detail endpoint (story 41), which
// lists every set belonging to that serie in one request - used to filter
// Pocket cards (and, since story 64, Pocket sets) out by default without a
// per-set or per-card request. Confirmed live: TCGdex's regular `/cards`
// search already mixes Pocket-catalog cards (e.g. set `A1`) into its
// results, and the bulk `/sets` listing has no `serie` field to
// distinguish them, so this dedicated serie lookup is the only cheap way to
// identify them.
export function getTcgPocketSeriesEndpoint(language: CardSearchLanguage): string {
  return `${TCGDEX_API_BASE_URL}/${language}/series/tcgp`;
}
