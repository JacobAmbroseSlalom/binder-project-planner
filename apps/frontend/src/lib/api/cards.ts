import { apiClient, backendUrl } from './client';
import type {
  BulkCardOutcome,
  BulkTargetPlacement,
  Card,
  CardPositionUpdate,
  CardPriceFetchResult,
  CardPriceUpdate,
  CardPriceUpdateOutcome,
  CardSearchLanguage,
  CardSearchProvider,
  CardSearchResponse,
  CatalogSet,
  TcgDexCatalogCard,
} from './types';

// Fetches every binder-owned card through `GET /binders/{binderId}/cards`
// (story 7, populated by story 11's card creation).
export async function listBinderCards(binderId: string, signal?: AbortSignal): Promise<Card[]> {
  const { data, error } = await apiClient.GET('/binders/{binderId}/cards', {
    params: { path: { binderId } },
    signal,
  });

  if (error) {
    throw error;
  }

  return data;
}

// Searches the card catalog through `GET /card-catalog/search` (story 11's
// TCGdex provider, story 43's pokemontcg.io alternative), used by the
// card-selection modal's debounced search box. Accepts an `AbortSignal` so
// the modal can cancel a stale in-flight search as soon as a newer query is
// typed. `provider` (story 43) defaults to `tcgdex` on the backend when
// omitted (story 57). `language` (story 41) defaults to English on the backend when
// omitted and is ignored for `provider: 'pokemontcg'`; the response's
// `translationWarning` flag is only ever meaningful for a `ja` TCGdex
// search. `includeTcgPocket` (story 41) defaults to `false` on the backend
// when omitted, excluding Pokémon TCG Pocket cards from TCGdex results, and
// is likewise ignored for `provider: 'pokemontcg'`.
export async function searchCardCatalog(
  query: string,
  provider?: CardSearchProvider,
  language?: CardSearchLanguage,
  includeTcgPocket?: boolean,
  signal?: AbortSignal,
): Promise<CardSearchResponse> {
  const { data, error } = await apiClient.GET('/card-catalog/search', {
    params: { query: { query, provider, language, includeTcgPocket } },
    signal,
  });

  if (error) {
    throw error;
  }

  return data;
}

// Lists every set for one provider through `GET /card-catalog/sets`
// (story 64), backing the card pickers' set dropdown. The backend returns
// them newest first and caches the full list for 24 hours, so this is
// cheap to repeat. `language` and `includeTcgPocket` mirror card search's
// story 41 toggles (Japanese set names; TCG Pocket sets hidden unless
// included) and are ignored for `provider: 'pokemontcg'`. Accepts an
// `AbortSignal` so switching mode or toggles can cancel a stale request.
export async function listCatalogSets(
  provider?: CardSearchProvider,
  language?: CardSearchLanguage,
  includeTcgPocket?: boolean,
  signal?: AbortSignal,
): Promise<CatalogSet[]> {
  const { data, error } = await apiClient.GET('/card-catalog/sets', {
    params: { query: { provider, language, includeTcgPocket } },
    signal,
  });

  if (error) {
    throw error;
  }

  return data;
}

// Lists every card in one set through
// `GET /card-catalog/sets/{setId}/cards` (story 64), sorted by card number
// and returned in the same `CardSearchResponse` shape as card search so the
// pickers render it unchanged (`translationWarning` is always `false`).
// Deliberately takes no name filter: the pickers' "Filter cards" box
// narrows these results client-side, so it must never call this again.
// `language` is ignored for `provider: 'pokemontcg'`. Throws the Problem
// Details body on failure, including a 404 for an unknown set.
export async function listCatalogSetCards(
  setId: string,
  provider?: CardSearchProvider,
  language?: CardSearchLanguage,
  signal?: AbortSignal,
): Promise<CardSearchResponse> {
  const { data, error } = await apiClient.GET('/card-catalog/sets/{setId}/cards', {
    params: { path: { setId }, query: { provider, language } },
    signal,
  });

  if (error) {
    throw error;
  }

  return data;
}

// Creates one or more independent TCGdex cards through
// `POST /binders/{binderId}/cards/bulk` (stories 17/18) - the sole
// TCGdex-card creation path; a single selected card is submitted as a
// one-element `cards` array rather than a separate single-card request.
// `idempotencyKey` is a client-generated UUID sent as the `Idempotency-Key`
// header; retrying the same key after a dropped response replays the
// original outcome instead of creating additional cards, matching the
// backend's 24-hour mutation-idempotency retention. Throws the Problem
// Details body only for a request-wide failure (e.g. missing binder,
// overlapping bulk request, or invalid `targetPlacement`) - per-card
// failures are reported through the returned outcome array instead, since
// the backend's `207 Multi-Status` response is still a successful fetch.
export async function createCardsBulk(
  binderId: string,
  request: {
    cards: TcgDexCatalogCard[];
    variation?: string | null;
    // Story 36: applied to every card in this batch, mirroring `variation`
    // above; omitted defaults to unacquired on the backend.
    acquired?: boolean;
    targetPlacement?: BulkTargetPlacement;
  },
  idempotencyKey: string,
): Promise<BulkCardOutcome[]> {
  const { data, error } = await apiClient.POST('/binders/{binderId}/cards/bulk', {
    params: { path: { binderId }, header: { 'Idempotency-Key': idempotencyKey } },
    body: request,
  });

  if (error) {
    throw error;
  }

  return data;
}

// A manually-entered custom card's creation request (story 12) - built into
// a `multipart/form-data` body below rather than JSON, since it carries the
// uploaded image file itself. `variation` (story 16) is optional/nullable,
// matching the TCGdex `CreateCardRequest`'s own optional variation field.
export interface CreateCustomCardRequest {
  name: string;
  setName: string | null;
  localNumber: string | null;
  variation?: string | null;
  // Story 36: the modal's "Acquired" checkbox value; unchecked (`false`)
  // by default.
  acquired?: boolean;
  placement: { physicalPage: number; row: number; column: number } | null;
  image: File;
}

// Assigns a manually-entered custom card to a binder slot through
// `POST /binders/{binderId}/cards` (story 12's multipart variant of the
// same endpoint `createCard` above uses for TCGdex cards). Blank
// setName/localNumber/variation are omitted from the form data entirely
// (rather than sent as empty strings) so the backend stores them as
// `null`, matching `createCard`'s JSON request shape.
export async function createCustomCard(
  binderId: string,
  request: CreateCustomCardRequest,
): Promise<Card> {
  const formData = new FormData();
  formData.append('name', request.name);
  if (request.setName) formData.append('setName', request.setName);
  if (request.localNumber) formData.append('localNumber', request.localNumber);
  if (request.variation) formData.append('variation', request.variation);
  // Story 36: always sent explicitly (unlike the blank-omits-the-field text
  // fields above) since `false` is a meaningful value here, not "absent" -
  // the multipart field is a string either way, coerced to boolean by the
  // backend's `coerceTypes: true` body validation.
  formData.append('acquired', String(request.acquired ?? false));
  if (request.placement) {
    formData.append('physicalPage', String(request.placement.physicalPage));
    formData.append('row', String(request.placement.row));
    formData.append('column', String(request.placement.column));
  }
  formData.append('image', request.image);

  const { data, error } = await apiClient.POST('/binders/{binderId}/cards', {
    params: { path: { binderId } },
    // openapi-fetch's default body serializer passes a `FormData` instance
    // through untouched (letting the browser set the multipart
    // `Content-Type` boundary itself); the generated request-body type only
    // models the multipart schema's field shapes rather than a runtime
    // `FormData` instance, so this cast is required.
    body: formData as never,
  });

  if (error) {
    throw error;
  }

  return data;
}

// The Card List row edit action's editable field values (story 49) - a
// full form submission (never partial), mirroring `CreateCustomCardRequest`
// above but with every field optional/nullable to match an existing
// card's already-populated values, and `image` optional since replacing it
// isn't required. `price` blank/`null` clears the card's saved price
// entirely rather than being sent as an empty value.
export interface UpdateCardDetailsRequest {
  name: string;
  setName: string | null;
  localNumber: string | null;
  variation: string | null;
  price: number | null;
  image: File | null;
}

// Edits a card's name, set, number, variation, price, and (optionally) its
// image through `PATCH /cards/{cardId}/details` (story 49's Card List row
// "Edit" action) - a dedicated multipart endpoint from `PATCH
// /cards/{cardId}` (which stays exclusively move/swap/variation/acquired).
// Applies identically regardless of the card's `source`. Blank
// setName/localNumber/variation, and a `null` price, are omitted from the
// form data entirely so the backend stores them as `null`; omitting
// `image` leaves the card's existing image unchanged. Throws the Problem
// Details body on failure (e.g. `409 Conflict` if the binder is locked, or
// `415 Unsupported Media Type` for a bad replacement image) so the caller
// can roll back its optimistic edit.
export async function updateCardDetails(
  cardId: string,
  request: UpdateCardDetailsRequest,
): Promise<Card> {
  const formData = new FormData();
  formData.append('name', request.name);
  if (request.setName) formData.append('setName', request.setName);
  if (request.localNumber) formData.append('localNumber', request.localNumber);
  if (request.variation) formData.append('variation', request.variation);
  if (request.price !== null) formData.append('price', String(request.price));
  if (request.image) formData.append('image', request.image);

  const { data, error } = await apiClient.PATCH('/cards/{cardId}/details', {
    params: { path: { cardId } },
    // See `createCustomCard` above: openapi-fetch passes a `FormData`
    // instance through untouched, so this cast is required.
    body: formData as never,
  });

  if (error) {
    throw error;
  }

  return data;
}

// Permanently deletes a binder-owned card through `DELETE /cards/{cardId}`
// (story 13). Deleting an already-absent card also succeeds (`204 No
// Content`), matching the backend's idempotent-delete contract; throws the
// Problem Details body on any other failure so the caller can roll back its
// optimistic removal and surface the error via `toProblemDetailsInfo`.
export async function deleteCard(cardId: string): Promise<void> {
  const { error } = await apiClient.DELETE('/cards/{cardId}', {
    params: { path: { cardId } },
  });

  if (error) {
    throw error;
  }
}

// Moves or swaps card positions through `PATCH /cards/{cardId}` (story 14).
// `updates` contains one entry for a simple move or two for a swap; the
// path `cardId` must identify the dragged card included among them. Returns
// the complete persisted representation of every card the backend updated,
// so the caller can replace its optimistic values with the authoritative
// ones. Throws the Problem Details body on failure (e.g. `409 Conflict` for
// a stale expected position or an occupied destination) so the caller can
// roll back its optimistic move/swap and surface the error via
// `toProblemDetailsInfo`. `PATCH /cards/{cardId}` also accepts story 16's
// variation-only request shape (see `updateCardVariation` below), so the
// generated response type is a union - this call site always supplies
// `updates`, so the response is always the array branch.
export async function moveCards(cardId: string, updates: CardPositionUpdate[]): Promise<Card[]> {
  const { data, error } = await apiClient.PATCH('/cards/{cardId}', {
    params: { path: { cardId } },
    body: { updates },
  });

  if (error) {
    throw error;
  }

  return data as Card[];
}

// Updates a card's saved variation through `PATCH /cards/{cardId}` (story
// 16), sharing the same path/method as `moveCards` above but with a
// `variation`-only request body instead of `updates` - the backend
// branches on which shape the body is. Returns the complete persisted
// card, using last-write-wins semantics (no expected prior value is sent).
// Throws the Problem Details body on failure so the caller can roll back
// its optimistic variation update.
export async function updateCardVariation(cardId: string, variation: string | null): Promise<Card> {
  const { data, error } = await apiClient.PATCH('/cards/{cardId}', {
    params: { path: { cardId } },
    body: { variation },
  });

  if (error) {
    throw error;
  }

  return data as Card;
}

// Updates a card's acquisition state through `PATCH /cards/{cardId}` (story
// 36), sharing the same path/method as `moveCards`/`updateCardVariation`
// above but with an `acquired`-only request body - the backend branches on
// which shape the body is. Returns the complete persisted card, using
// last-write-wins semantics. Throws the Problem Details body on failure so
// the caller can roll back its optimistic acquisition toggle.
export async function updateCardAcquired(cardId: string, acquired: boolean): Promise<Card> {
  const { data, error } = await apiClient.PATCH('/cards/{cardId}', {
    params: { path: { cardId } },
    body: { acquired },
  });

  if (error) {
    throw error;
  }

  return data as Card;
}

// Bulk-updates multiple cards' acquisition state through `PATCH /binders/
// {binderId}/cards/acquisition` (story 46), used by the Card List tab's
// select-all/deselect-all header control instead of looping individual
// `updateCardAcquired` calls. Returns the complete persisted
// representation of every updated card (order not guaranteed to match
// `cardIds`), so the caller can replace its optimistic values with the
// authoritative ones. Throws the Problem Details body on failure so the
// caller can roll back its optimistic bulk toggle.
export async function updateCardsAcquisition(
  binderId: string,
  cardIds: string[],
  acquired: boolean,
): Promise<Card[]> {
  const { data, error } = await apiClient.PATCH('/binders/{binderId}/cards/acquisition', {
    params: { path: { binderId } },
    body: { cardIds, acquired },
  });

  if (error) {
    throw error;
  }

  return data;
}

// Duplicates a card into the unplaced-cards section through `POST
// /cards/{cardId}/duplicate` (story 19), mirroring `duplicateArt` above.
// `idempotencyKey` is a client-generated UUID sent as the
// `Idempotency-Key` header; retrying the same key after a dropped response
// replays the original outcome instead of creating a second copy, matching
// the backend's 24-hour mutation-idempotency retention. Throws the
// Problem Details body on failure so the caller can roll back its
// optimistic insert.
export async function duplicateCard(cardId: string, idempotencyKey: string): Promise<Card> {
  const { data, error } = await apiClient.POST('/cards/{cardId}/duplicate', {
    params: { path: { cardId }, header: { 'Idempotency-Key': idempotencyKey } },
  });

  if (error) {
    throw error;
  }

  return data;
}

// Requests current pokemontcg.io price data for `cardIds` through
// `POST /binders/{binderId}/cards/prices/fetch` (story 38's "Fetch card
// prices" button). Nothing is persisted by this endpoint - the returned
// per-card variants are purely client-side review state until
// `updateCardPrices` below commits them. A card the backend couldn't
// confidently match to a pokemontcg.io card comes back with an empty
// `variants` array rather than failing the whole request. Throws the
// Problem Details body only for a request-wide failure (e.g. a cardId
// that doesn't belong to this binder).
export async function fetchCardPrices(
  binderId: string,
  cardIds: string[],
  signal?: AbortSignal,
): Promise<CardPriceFetchResult[]> {
  const { data, error } = await apiClient.POST('/binders/{binderId}/cards/prices/fetch', {
    params: { path: { binderId } },
    body: { cardIds },
    signal,
  });

  if (error) {
    throw error;
  }

  return data;
}

// Commits every reviewed row's new price at once through
// `PATCH /binders/{binderId}/cards/prices` (story 38's "Save all" action).
// Each submitted price is applied independently (mirroring
// `createCardsBulk`'s per-item outcome pattern), so a failure on one
// card's price doesn't block the rest of the batch from saving - the
// backend's `207 Multi-Status` response for a partial failure is still a
// successful fetch, reported through the returned outcome array instead.
export async function updateCardPrices(
  binderId: string,
  prices: CardPriceUpdate[],
): Promise<CardPriceUpdateOutcome[]> {
  const { data, error } = await apiClient.PATCH('/binders/{binderId}/cards/prices', {
    params: { path: { binderId } },
    body: { prices },
  });

  if (error) {
    throw error;
  }

  return data;
}

// Resolves a `Card.imageUrl` into a full URL for an `<img>` tag (story 11).
// The backend's persisted representation returns a backend-relative path
// (`/cards/{cardId}/image`), which needs the backend origin prefixed; the
// provider's own absolute URL (used transiently by the optimistic card
// while the assignment request is in flight) is already a full URL and is
// returned as-is.
export function resolveCardImageUrl(imageUrl: string): string {
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    return imageUrl;
  }
  return `${backendUrl}${imageUrl}`;
}
