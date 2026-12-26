# 56. Fix "Save all" returning 404

**Status:** Needs refinement

Source: [docs/todo-after.md](../../todo-after.md) — "Get App Functioning".

#### Acceptance criteria

- Selecting "Save all" in the price-review state saves every reviewed row's new price
  without a 404 error.
- After a successful save, the reviewed prices are shown as saved prices and the table
  returns to its normal view (existing story 38/45 behavior).
- **TBD:** Confirm the failing page. The note assumes What I'm Looking For (story 45),
  but the binder Card List (story 38) has its own "Save all" too.

#### Technical requirements

- If the failure is on What I'm Looking For, the relevant endpoint is
  `PATCH /watchlist-entries/prices`. A likely suspect is route ordering: if
  `PATCH /watchlist-entries/{watchlistEntryId}` is matched first, `prices` is treated
  as an entry id that doesn't exist, which returns 404. This is unconfirmed and must
  be verified during implementation.
- If the failure is on the binder Card List, the relevant endpoint is
  `PATCH /binders/{binderId}/cards/prices`.
- Confirm the route is defined in the OpenAPI contract, mounted in Express, and called
  by the frontend with the matching path and method.
- Add a backend route test that calls the save endpoint and checks for a non-404
  success response.

#### Open questions

1. Does the 404 happen on What I'm Looking For, the binder Card List, or both?
