# 58. Refresh What I'm Looking For after adding an item

**Status:** Needs refinement

Source: [docs/todo-after.md](../../todo-after.md) — "Needed Changes".

#### Acceptance criteria

- After adding a card through the What I'm Looking For page's "Add card" modal (search
  result or custom card), the new entry appears in the table immediately, without a
  manual page reload.
- Totals, search, and column filters update to include the new entry.
- **TBD:** Where a new entry appears when a manual drag order is active. Story 52
  persists that order. Options are the top of the list, the bottom, or the active
  sort position.
- **TBD:** Whether the open page should also refresh when a card is added from a
  binder Card List's "Add to What I'm Looking For" action. That action normally runs
  on a different page.

#### Technical requirements

- After a successful `POST /watchlist-entries` or `POST /watchlist-entries/bulk`, the
  frontend either refetches `GET /watchlist-entries` or merges the returned entries
  into local state. **TBD:** which approach to use. Refetching is simpler and stays
  consistent with server-side ordering.
- Add a frontend test showing that a newly added entry is rendered without a reload.

#### Open questions

1. Where should a newly added entry appear when a manual drag order is active?
