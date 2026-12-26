# 60. Skip automatic price fetching for manual entries

**Status:** Needs refinement

Source: [docs/todo-after.md](../../todo-after.md) — "Needed Changes". The note says
this "might need to be a separate mode".

#### Acceptance criteria

- The user can keep a manually entered price from being replaced or auto-filled when
  "Fetch card prices" runs (stories 38 and 45).
- **TBD:** What counts as a "manual entry":
  - (a) any card or entry whose saved price is manual (`isManualPrice = true`), or
  - (b) any `custom`-sourced card or entry, which has no provider to price against, or
  - (c) only cards or entries the user explicitly flags.
- **TBD:** How the user turns this on:
  - (a) a per-card/per-entry "don't auto-price" flag,
  - (b) a page-level mode toggle on the Card List / What I'm Looking For (the note's
    "separate mode"), or
  - (c) always on, with no toggle.
- **TBD:** What skipped rows look like in the price-review table: excluded entirely,
  or shown with their saved price and a "skipped" indicator.

#### Technical requirements

- Today, the review table's new-price input is filled automatically with the fetched
  market price, falling back to the saved price (story 38). Any skip rule must stop
  this auto-fill for affected rows so "Save all" can't overwrite a manual price
  without the user noticing.
- **TBD:** Whether skipping happens on the frontend (rows left out of the
  `cardIds`/`watchlistEntryIds` sent to the fetch endpoints) or the backend.
- **TBD:** Whether this needs a new persisted field (e.g. a per-card flag on `Card` and
  `WatchlistEntry`, with a database migration) or can be derived from
  `isManualPrice`/`source`. The first option would also need updates to
  [docs/data-types.md](../../data-types.md).

#### Open questions

1. Which definition of "manual entry" applies, and should this be a per-item flag or a
   page-level mode?
