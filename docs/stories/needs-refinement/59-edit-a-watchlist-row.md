# 59. Edit a row in What I'm Looking For

**Status:** Needs refinement

Source: [docs/todo-after.md](../../todo-after.md) — "Needed Changes".

#### Acceptance criteria

- Each What I'm Looking For row has an "Edit" action (pencil icon). It works like the
  binder Card List's row edit (story 49): image, name, variation, set, number, and
  price become editable in place, and "Save"/"Cancel" replace the row's normal
  actions.
- Like story 49, "Edit" is disabled while the price-review workflow is active or
  fetching.
- "Cancel" discards edits without a backend request.
- "Save" commits all edited fields in one request. Changing the price sets
  `isManualPrice = true` and `priceUpdatedAt` to now, matching story 49's provenance
  rule.
- For an entry linked to a binder card, edits write through to that card. The changes
  also appear on the binder's Card List (story 45's reference semantics).

#### Technical requirements

- Standalone entries (`cardId` null) use the existing, not-yet-wired
  `PATCH /watchlist-entries/{watchlistEntryId}` endpoint. Story 45 reserved it for this
  purpose.
- Referenced entries (`cardId` set) reuse story 49's `PATCH /cards/{cardId}/details`
  so there is only one card-edit path.
- **TBD:** Whether `PATCH /watchlist-entries/{watchlistEntryId}` should accept
  `multipart/form-data` to match `PATCH /cards/{cardId}/details`, since image
  replacement needs a file upload. Its current request shape must be confirmed against
  the OpenAPI contract.
- Image replacement reuses story 12's `resolveCustomImageAsset` helper, as story 49
  does.

#### Open questions

1. Should `PATCH /watchlist-entries/{watchlistEntryId}` switch to (or also accept)
   `multipart/form-data` for image replacement?
