# 62. Link What I'm Looking For cards to a binder, split remove vs. acquired, and add a filter column

**Status:** Needs refinement

Source: [docs/todo-after.md](../../todo-after.md) — "Needed Changes": "link cards on
what im looking for to binder, remove from looking for + aquired are different, filter
column on WILF page".

This bullet covers three related changes. They may be split into separate stories
during refinement.

#### Acceptance criteria

##### Link a standalone entry to a binder

- A standalone What I'm Looking For entry (added via "Add card", not linked to a
  binder) can be linked to a binder.
- **TBD:** What "link" means:
  - (a) Create a new card in the chosen binder from the entry's data and convert the
    entry into a reference to that card (`cardId` set), or
  - (b) point the entry at an existing card already in a binder.
- **TBD:** Whether the new card goes into the binder's unplaced items (story 15) or a
  chosen slot.

##### "Remove" and "acquired" are separate actions

- "Remove from What I'm Looking For" and marking a card acquired are separate actions.
- **TBD:** What changes from story 45's combined "Mark as acquired & remove" action.
  Options:
  - (a) Replace it with a standalone "Mark as acquired" action that keeps the entry on
    the list (shown as acquired), with "Remove" as a separate step.
  - (b) Keep both the combined action and a new acquired-only action.
- **TBD:** Whether standalone entries get an acquired state. Today only referenced
  entries have one, through their card.

##### Filter column

- The What I'm Looking For table gains a new filterable column.
- **TBD:** What the column shows. Likely candidates are the linked binder (binder name,
  or "None" for standalone entries) and/or acquired status, filterable with the
  existing column-filter controls.

#### Technical requirements

- Linking would likely need a new endpoint (e.g.
  `POST /watchlist-entries/{watchlistEntryId}/link`) that creates or attaches the
  binder card and sets `cardId` in one transaction. **TBD** until the meaning of
  "link" is decided.
- An acquired-only action for referenced entries can reuse the existing acquisition
  mutation from story 36. If standalone entries need an acquired state, a new
  `WatchlistEntry` column and database migration are required.
- `GET /watchlist-entries` may need to return the linked binder's id and name for the
  filter column. **TBD** until the column is decided.
- Do not update [docs/api-endpoints.md](../../api-endpoints.md) or
  [docs/data-types.md](../../data-types.md) until these decisions are confirmed.

#### Open questions

1. Does "link to binder" mean creating a new card in a binder from the entry, or
   attaching the entry to an existing card?
2. Should marking a card acquired keep it on the list, and should standalone entries be
   able to be marked acquired?
3. Which column does the new filter cover: binder, acquired status, or both?
4. Should this be split into three separate stories?
