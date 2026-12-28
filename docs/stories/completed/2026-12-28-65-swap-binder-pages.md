# 65. Swap and move binder pages

**Status:** Done (2026-12-28 10:57 EST)

As a binder planner, I want to swap the contents of one binder page with another —
either a whole two-page spread as shown in Edit Layout or a single side — or move a
spread to a new position and shift the spreads in between, so I can reorder my binder
without dragging every card and art piece out to the unplaced section and back.

#### Terminology

- **Side:** one physical page (`physicalPage`), i.e. one binder-side grid (story 8).
- **Spread:** one two-page spread exactly as the Edit Layout tab displays it. Spread `k`
  holds physical pages `2k` (left) and `2k + 1` (right), e.g. spread 1 is "Pages
  2–3". The single-page first (page 1) and last (page `2 * pages`) spreads are
  excluded, so valid spreads are `1` through `binder.pages - 1`; those two pages can
  still be swapped in Side mode. A binder with 1 stored page has no two-page spreads.

#### Acceptance criteria

- The Edit Layout tab toolbar has a "Swap pages" button that opens a Swap pages
  dialog.
- The dialog has a Spread/Side toggle and two page pickers ("Swap \_\_ with \_\_").
  In Side mode the pickers choose physical pages; in Spread mode they choose two-page
  spreads, labelled like the layout ("Pages 32–33"). Picker A defaults to the
  currently displayed page (or its spread, clamped to the nearest two-page spread).
- The dialog shows a read-only preview of both selections, A and B. In Side mode it
  shows one binder side for each; in Spread mode it shows each spread's left and
  right pages. The preview shows each selection's current cards and multi-slot art,
  and updates immediately whenever the mode or either picker changes.
- The dialog's confirm button ("Swap") is disabled until A and B are both valid and
  different. "Cancel" closes the dialog without changes.
- The user can choose either:
  - **Spread:** swaps every item on both pages of spread A with both pages of spread
    B. Left stays left and right stays right (e.g. Pages 32–33 ↔ Pages 2–3 sends 32 →
    2 and 33 → 3).
  - **Single side:** swaps every item on side A with every item on side B. Any two
    sides can be swapped, including a left with a right.
- Every placed card and multi-slot art piece on the swapped sides keeps its row and
  column; only its physical page changes. Empty slots swap too, so the result is an
  exact exchange of the two layouts.
- Unplaced cards and art are not affected.
- Swapping with an empty page/side is allowed and works as a move.
- Choosing the same spread or side for both A and B is not allowed.
- The whole swap is saved in one request. If it fails, nothing changes and the
  layout shows the original arrangement.
- The swap uses the shared save-status toast.
- After a successful swap, the layout jumps to the spread containing B. In Spread mode
  that is spread B itself (physical page `2b`).
- A swap can be undone and redone as one action (story 28).
- The action is disabled on locked binders (story 32), and the backend rejects it.

##### Move

- The dialog has a Swap/Move toggle next to the Spread/Side toggle. In Move mode the
  pickers read "Move \_\_ to position \_\_".
- Move works only on two-page spreads. While Move is selected, the Spread/Side toggle
  is hidden and the pickers choose spreads.
- The Move preview shows only spreads A and B with their current contents, the same
  as the Spread-mode Swap preview. Spreads in between aren't shown.
- Moving spread A to position B places A's contents at B and shifts every spread
  between them by one position to fill the gap:
  - If A < B, spreads A+1 through B each shift back by one.
  - If A > B, spreads B through A-1 each shift forward by one.
  - Spreads outside the A–B range, and the single-page first and last pages, are
    unchanged.
- Left stays left and right stays right for every shifted spread.
- As with Swap, items keep their row and column, unplaced items aren't affected, and
  A and B must differ.
- A move saves in one request, uses the shared save-status toast, is one undo/redo
  action, jumps to the spread containing B on success, and is disabled on locked
  binders.

#### Technical requirements

- The dialog's previews reuse the noninteractive binder-side, slot, card, and
  multi-slot-art rendering primitives from the home-page preview (story 20). They
  leave out editing controls, drag-and-drop registration, card actions, variation
  labels, Michi indicators, and acquisition state.
- Previews render from the binder context's already loaded cards and art, client-side
  with no extra request.
- Picker ranges come from the binder's current page count: `1`–`2 * pages` in Side
  mode and `1`–`pages - 1` in Spread mode.
- The dialog uses Lucide icons and follows the styling instructions.
- Swaps use a new command endpoint, `POST /binders/{binderId}/page-swaps`, with JSON
  body `{ "mode": "spread" | "side", "a": number, "b": number }`. `a`/`b` are
  two-page spread numbers in `spread` mode and physical page numbers in `side` mode.
  The server works
  out which cards and art move; the client doesn't list items. Existing
  `PATCH /cards/{cardId}` and `PATCH /art/{artId}` contracts are unchanged.
- The backend applies all card and art `physicalPage` changes in one database
  transaction. It validates `a` and `b` against the binder's current page count and
  rejects `a === b` with `400`.
- The request has no expected-contents concurrency guard. The app is single-user and
  local, and movement requests are serialized per binder, so the server swaps
  whatever is currently on `a` and `b`.
- Locked binders return `409 Conflict` using the existing locked-binder Problem
  Details (story 32).
- On success the endpoint returns `200 OK` with the complete persisted representation
  of every moved card and art record as `{ "cards": Card[], "art": Art[] }`, using the
  same objects returned by `GET /binders/{binderId}/cards` and `/art`. Either array may
  be empty. The client replaces its optimistic state with these records.
- The client applies the swap optimistically from one pre-swap snapshot. On failure
  it restores the full snapshot, matching story 14.
- Page swaps are serialized with card/art movement requests for the binder, so card
  dragging is disabled while a swap is in flight.
- Post-swap navigation updates the layout `page` query parameter by history
  replacement, matching story 9's and story 28's navigation.
- Undo/redo (story 28) records a page swap as one history entry. Undoing it repeats
  the same swap, since a swap is its own inverse. The entry stays in frontend-only
  history, like the other movement history entries.
- A swap never changes `binder.previewPhysicalPage`. The preview points to a page
  number, not its contents, so the swap doesn't touch the binder record.
- Move undo/redo: a move from A to B is undone by moving B back to A.
- A successful new swap or move clears both undo/redo stacks and then records itself
  as the only undo entry. Earlier entries store exact coordinates that the
  rearrangement makes stale, and undoing them would `409`. Moves made after the
  rearrangement are recorded and undone normally. Undoing or redoing the rearrangement
  entry itself doesn't clear history.
- Move uses the same endpoint, `POST /binders/{binderId}/page-swaps`, with an added
  `operation: "swap" | "move"` field. The full body is
  `{ "operation": "swap" | "move", "mode": "spread" | "side", "a": number, "b": number }`.
  A move requires `mode: "spread"`; `operation: "move"` with `mode: "side"` returns
  `400`. In a move, `a` is the source spread and `b` is the destination position. A
  move uses the same validation, single transaction, locked-binder `409`, and
  `{ cards, art }` response (every card and art record on every shifted spread).

#### Open questions

1. ~~**Entry point / UI**~~ — Resolved: a toolbar button opens a dialog with a
   Spread/Side toggle, two pickers, and a preview of both selections.
2. ~~**Endpoint**~~ — Resolved: new `POST /binders/{binderId}/page-swaps` command
   endpoint.
3. ~~**Concurrency guard**~~ — Resolved: no guard.
4. ~~**Post-swap navigation**~~ — Resolved: jump to the spread containing B.
5. ~~**Confirmation**~~ — Resolved by the dialog: clicking "Swap" is the
   confirmation, and no second prompt is shown.
6. ~~**Move/insert page**~~ — Resolved: in scope as a Move operation in the same
   dialog.
7. ~~**Move dialog UI**~~ — Resolved: a Swap/Move toggle, spreads only in Move mode,
   and a preview of A and B only.
8. ~~**Move endpoint**~~ — Resolved: extend `page-swaps` with an `operation` field.
9. ~~**Sheet vs. spread**~~ — Resolved after implementation: the swap/move unit is the
   two-page spread shown in Edit Layout, not a physical sleeve; the single-page first
   and last spreads are excluded from Spread mode.

## Implementation Plan

- Step 1: Shared page-rearrangement mapping
  - Step 1a: Pure `physicalPage` remap function in `packages/shared` (swap
    spread/side and move spread → old-to-new page map), used by both backend and
    frontend
  - Step 1b: Unit tests
- Step 2: API contract
  - `POST /binders/{binderId}/page-swaps` with `PageSwapRequest`/`PageSwapResponse`
    in `packages/api-contract/openapi.yaml`; regenerate `schema.d.ts`
- Step 3: Backend endpoint
  - Step 3a: Route handler in `apps/backend/src/routes/binders/` (validation,
    locked-binder `409`, single transaction updating card and art pages), registered
    in `index.ts`
  - Step 3b: Backend tests
- Step 4: Frontend API client
  - `rearrangeBinderPages` in `apps/frontend/src/lib/api/binders.ts`, plus exported
    types
- Step 5: Frontend binder context mutation and history
  - Step 5a: Page-rearrangement mutation in `_context/` (optimistic apply,
    snapshot restore, shared in-flight flag, save-status toast)
  - Step 5b: `useLayoutMovement` history entry kind for page rearrangements
    (undo/redo inverse; a new swap/move clears earlier history before recording
    itself)
- Step 6: Frontend Swap pages dialog
  - Step 6a: Read-only page preview built on `_components/preview/PreviewSide`
  - Step 6b: Dialog component (Swap/Move and Spread/Side toggles, pickers,
    validation, A/B previews)
  - Step 6c: Toolbar button in `LayoutToolbar`, locked-binder disabling, and
    post-success navigation to B's spread
  - Step 6d: Frontend tests
- Step 7: Docs sync
  - Update `docs/api-endpoints.md`/`docs/data-types.md` if the implementation
    differs, and `.github/copilot-instructions.md` if needed
