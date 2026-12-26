// Provider-neutral shapes shared by the TCGdex and pokemontcg.io catalog
// integrations, so routes can treat either provider's results identically.

// A normalized catalog card, identical for both providers (stories 11 and
// 43; data-types.md's `TcgDexCatalogCard`) so the frontend's search results
// grid, loading state, and no-results messaging work unchanged regardless
// of the selected provider. `imageUrl` is the provider's image location,
// used server-side to download the card's image - never the URL the
// frontend ultimately displays (that's the backend's own
// `/cards/{cardId}/image`).
export interface CatalogCard {
  name: string;
  setName: string | null;
  localNumber: string | null;
  providerCardId: string;
  providerSetId: string;
  imageUrl: string;
}

// One provider set as listed in the card pickers' set dropdown (story 64;
// data-types.md's `CatalogSet`). `releaseDate` is `YYYY-MM-DD`, or `null`
// when the provider doesn't supply one (always the case for TCGdex).
export interface CatalogSet {
  providerSetId: string;
  name: string;
  cardCount: number;
  releaseDate: string | null;
}
