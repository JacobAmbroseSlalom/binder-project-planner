// Thrown by either provider's set-cards lookup when the provider has no set
// with the requested ID, so `GET /card-catalog/sets/{setId}/cards` can
// respond 404 rather than 502 regardless of provider (story 64). TCGdex
// signals this with an HTTP 404; pokemontcg.io with an empty
// (`totalCount: 0`) card query, since no real set is empty.
export class CatalogSetNotFoundError extends Error {
  constructor(
    public readonly provider: 'tcgdex' | 'pokemontcg',
    public readonly setId: string,
  ) {
    super(`The ${provider} catalog has no set with ID "${setId}".`);
    this.name = 'CatalogSetNotFoundError';
  }
}
