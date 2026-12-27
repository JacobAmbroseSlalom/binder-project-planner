# 64. Search by set name when adding a card

**Status:** Done (2026-12-26 18:33 EST)

Source: story 57 refinement (2026-12-26). Searching "30th Celebration" in the card
picker returned nothing useful, because card search matches card names only.

#### Background

Card search (`GET /card-catalog/search`, stories
[11](../completed/2026-08-01-11-select-a-card-for-a-binder-slot.md), 41, and
[43](../completed/2026-08-14-43-add-a-card-from-other-api-sources.md)) matches card names
only. TCGdex's `name` filter returns `[]` for a set name, and pokemontcg.io's
`name:<query>*` clause only searches card names.

Both providers can list sets and a set's cards (confirmed live on 2026-12-26):

- **TCGdex:** `GET /v2/{lang}/sets` returns every set in one response (221 English /
  204 Japanese sets, ~36 KB, ~0.4 s). Each entry has `id`, `name`, optional `logo`, and
  `cardCount`, but **no release date or series**. `GET /v2/{lang}/sets/{setId}` lists
  that set's cards (ID, local number, name, image).
- **pokemontcg.io:** `GET /v2/sets?pageSize=250` returns every set in one response (177
  sets, ~60 KB, ~1.1 s), including `releaseDate` and `series`. A card query of
  `q=set.id:<setId>` returns that set's cards, paginated at up to 250 per page. It is
  subject to the same intermittent 5xx failures noted in story 57.
- Promos are their own sets on both providers (e.g. `svp`, `swshp`, `smp`). The largest
  sets have around 300 cards (`swshp`: 307 on TCGdex).

#### Acceptance criteria

- In both card pickers — the binder add-card picker (stories 11 and 43) and the
  What I'm Looking For picker, which reuses the same search view — the user can find
  cards by set and add one from the results the same way as from a card-name search.
  Set mode behaves identically in both, with no per-picker opt-in (2026-12-26).
- The card picker shows a "Card name / Set name" toggle next to the search box,
  defaulting to "Card name".
- Switching to "Set name" loads the chosen provider's full set list and replaces the
  free-text search box with a searchable set dropdown: typing filters the set names,
  and the user picks exactly one set. Picking a set shows **all** of that set's cards,
  with no pagination or cap, since one set is at most about 300 cards.
- This replaces the earlier free-text "match every set whose name contains the query"
  decision (2026-12-26), so a broad query like "promo" or "sun" can never fan out into
  many provider calls.
- A selected set's cards are sorted by card number in natural order (`2` before `10`;
  alphanumeric numbers such as `TG05` sort after the set's plain numeric cards), so
  results follow the physical set's order the same way for both providers. Set browsing
  therefore does not keep the "preserve provider order" rule that card-name search uses.
- A set's card results use the same result card, loading state, no-results message,
  and failed-search toast as card-name search.
- Cards a provider has no image for are left out of a set's results, the same as in
  card-name search, since a card can't be created without an image. When a selected set
  lists cards (`cardCount` above 0) but none can be shown, the picker replaces the
  generic no-results message with "{provider} has no images for this set's cards — try
  the {other provider} source." (e.g. TCGdex's "Celebrations Classic Collection",
  2026-12-26). The frontend detects this from the set's `cardCount`; no API change.
- A card added from a set is saved with the same `source`, `providerCardId`, and
  `providerSetId` as if it had been found by card name.
- The set dropdown lists sets newest first. For pokemontcg.io, the backend sorts by
  `releaseDate` descending. For TCGdex, whose set list has no dates but comes back in
  roughly release order, the backend reverses the provider's order. TCGdex's ordering
  is approximate: a few entries, such as `miscp` (Miscellaneous Promos), are out of
  place. Typing in the dropdown filters by name regardless of order. Each option shows
  the set's name and its card count (e.g. "25 cards"), kept to help tell similar set
  names apart (2026-12-26).
- Once a set's cards are loaded, a "Filter cards" text box narrows the shown cards
  by a case-insensitive partial match on card name, keeping card-number order.
  Clearing the box shows the full set again, and picking a different set clears it.
  When nothing matches, the picker shows the same no-results message as card-name
  search. Browser find (Cmd+F) was considered and rejected (2026-12-26): the results
  list is virtualized, so it can't find rows that aren't on screen, and the desktop
  app has no find-in-page.
- Story 41's TCG Pocket and Language toggles stay active in set mode for TCGdex:
  - With the TCG Pocket toggle off (the default), the dropdown hides TCG Pocket sets.
  - With Language set to Japanese, the dropdown loads TCGdex's Japanese set list with
    its Japanese set names. Set names are not translated; PokéAPI translation only
    applies to species-name queries.
  - Changing either toggle reloads the set list and clears the selected set, its
    cards, and the "Filter cards" box. Set IDs and names differ between languages
    (e.g. `base1` vs `PMCG1`), so a selection can't carry over.
  - For `provider=pokemontcg`, both toggles are ignored, as they are for card-name
    search (story 43). pokemontcg.io has no Pocket or Japanese sets.
- The "Card name / Set name" mode is retained the same way as each picker's existing
  story 41 toggles. In the binder picker, it survives closing and reopening the picker
  and Add More / Bulk Add sessions (stories 17 and 18) within a binder visit, and
  resets to "Card name" on reload or when the binder route unmounts. In the What I'm
  Looking For picker, it lives for that modal's lifetime, like that modal's other
  toggles. In both pickers, the selected set and "Filter cards" text are **not**
  retained; reopening in "Set name" mode shows the set dropdown again with no set
  selected, consistent with story 41's empty-search reset on reopen.
- After a successful Add More (stories 17 and 18) in "Set name" mode, only the
  "Filter cards" text clears. The selected set and its loaded cards stay, so the user
  can keep adding from the same set with no extra request (revised 2026-12-26 from
  clearing the selected set too). Focus is not moved to the set dropdown afterward
  (it would reopen its list); card-name mode still refocuses its search box.
- While the set list loads, the dropdown is disabled and shows the shared loading
  component. If loading fails, the shared failed toast shows the error, and the
  disabled dropdown shows an inline "Retry" button that requests the set list again.
  The set list is fetched only when the user switches to "Set name" (or a toggle
  changes while in that mode), never in advance when the picker opens.

#### Technical requirements

- Works for both search providers (`tcgdex` and `pokemontcg`) and respects the user's
  chosen provider. This depends on [story 57](../completed/2026-12-26-57-restore-downstream-card-source.md)'s
  fix, which makes a TCGdex choice actually reach TCGdex.
- Two new backend endpoints, proxied the same way as card search (stories 11 and 43).
  Add both to the OpenAPI spec:
  - `GET /card-catalog/sets?provider={tcgdex|pokemontcg}&includeTcgPocket={bool}&language={en|ja}`
    returns a bare array of `CatalogSet` objects
    (`providerSetId`, `name`, `cardCount`, `releaseDate`, where `releaseDate` is `null`
    for TCGdex). `provider`, `includeTcgPocket`, and `language` follow the same
    defaults and "ignored for `pokemontcg`" rules as `GET /card-catalog/search`.
  - `GET /card-catalog/sets/{setId}/cards?provider={tcgdex|pokemontcg}&language={en|ja}`
    returns the existing `CardSearchResponse`, so the picker's result rendering is
    unchanged. `translationWarning` is always `false` here, since no query is
    translated. `language` applies only to `provider=tcgdex`. Returns a Problem
    Details `404` when the provider has no set with that ID (TCGdex answers 404;
    pokemontcg.io returns an empty result, since no real set is empty), and
    `502`/`504` for other provider failures, like card search.
  - `GET /card-catalog/search` is unchanged. The earlier `searchBy=name|set`
    parameter was dropped (2026-12-26).
- Caching (in-memory, backend):
  - **Set lists:** a new cache holds each provider's complete, unfiltered set list,
    one entry per `provider` + `language` (language only matters for TCGdex). Entries
    expire after a new `CARD_CATALOG_SET_LIST_CACHE_TTL_MS = 86_400_000` (24 hours)
    default in the canonical `packages/shared/src/defaults.ts`. Sorting and the
    `includeTcgPocket` filter are applied after a cache read, so toggling TCG Pocket
    never makes a provider call. A failed fetch is not cached.
  - **A set's cards:** stored in the existing card-search LRU/TTL cache
    (`CARD_SEARCH_CACHE_MAX_ENTRIES`, `CARD_SEARCH_CACHE_TTL_MS`) under a separate key
    namespace that can't collide with card-name searches (e.g.
    `set:{provider}:{language}:{setId}`).
  - Newly released sets appear within 24 hours or after an app restart.
- pokemontcg.io set-card queries use the selected set's ID (`q=set.id:<setId>`) rather
  than its name, which avoids the quoting/escaping problem with multi-word names
  (story 57, problem 2). The backend follows pagination until it has every card in the
  set.
- `includeTcgPocket=false` on `GET /card-catalog/sets` excludes sets whose ID is in
  story 41's cached per-language TCG Pocket set-ID list (`GET /v2/{language}/series/tcgp`).
  If that lookup fails, the request degrades the same way story 41 does: nothing is
  filtered for that request, and the lookup is retried on a later request.
- The search mode is ephemeral React state held next to each picker's existing toggle
  state: in the binder route context for the binder picker, and in
  `WatchlistCardSelectionModal`'s local state for the What I'm Looking For picker. It
  is not persisted to the backend or browser storage. Its default is exported from the
  canonical `packages/shared/src/defaults.ts` as `CARD_SEARCH_MODE_DEFAULT`
  (`"name"`; the other value is `"set"`).
- Switching back to "Card name", changing a toggle, or picking a different set aborts
  any in-flight set-list or set-cards request, reusing story 41's `AbortController`
  cancellation. Only the latest request may publish results.
- The "Filter cards" box filters **only on the frontend**, over the
  `CardSearchResponse.results` already loaded for the selected set. Typing, changing,
  or clearing the filter must never trigger a request. `GET /card-catalog/sets/{setId}/cards`
  takes no name/query parameter, and the set's cards are fetched once per set
  selection. A frontend test must assert that no additional catalog requests are made
  while the filter changes.
- No data-model change is expected. Found cards keep their existing fields.

#### Open questions

1. ~~How should the user choose a set search?~~ Resolved: a "Card name / Set name"
   toggle; set mode uses a searchable dropdown of the provider's full set list
   (revised 2026-12-26 from a free-text `searchBy=set` query).
2. ~~How are set results ordered?~~ Resolved: natural card-number order within the
   selected set. (The earlier cross-set release-date ordering no longer applies, since
   only one set is shown at a time.)
3. ~~How are large sets and broad queries handled?~~ Resolved: one set at a time, all
   of its cards shown.
4. ~~What is the API shape?~~ Resolved: `GET /card-catalog/sets` and
   `GET /card-catalog/sets/{setId}/cards`.
5. ~~How is the set dropdown ordered?~~ Resolved: newest first (pokemontcg.io by
   release date; TCGdex by reversed provider order).
6. ~~Can a selected set's cards be narrowed by card name?~~ Resolved: a
   frontend-only "Filter cards" box with no additional API calls.
7. ~~How does set browsing interact with story 41's toggles?~~ Resolved: both
   toggles apply for TCGdex; changing either reloads the set list and clears the
   selection; both are ignored for pokemontcg.io.
8. ~~How should the set list load and fail?~~ Resolved: shared loading component,
   failed toast, and an inline Retry button; fetched on demand only.
9. ~~How are set lists and set cards cached?~~ Resolved: set lists for 24 hours per
   provider + language; a set's cards in the existing search cache.
10. ~~Is set mode retained on reopen?~~ Resolved: the mode is retained like story
    41's toggles; the selected set and filter are not.

## Implementation Plan

- Step 1: Shared defaults and API contract
  - Step 1a: `packages/shared/src/defaults.ts` — `CARD_CATALOG_SET_LIST_CACHE_TTL_MS`,
    `CARD_SEARCH_MODE_DEFAULT`
  - Step 1b: `packages/api-contract/openapi.yaml` — `CatalogSet` schema, both
    `/card-catalog/sets` paths; regenerate `schema.d.ts`
- Step 2: Backend TCGdex integration
  - Step 2a: split `integrations/tcgdex.ts` (474 lines) into an `integrations/tcgdex/`
    folder, re-exported from the original path
  - Step 2b: set list fetch + 24-hour per-language set-list cache, newest-first,
    Pocket filtering
  - Step 2c: set-cards fetch via `sets/{setId}`, cached in the existing search cache
    under `set:` keys
- Step 3: Backend pokemontcg.io integration (`integrations/pokemontcg/`)
  - Step 3a: set list fetch + cache, `releaseDate` normalization/sorting
  - Step 3b: set-cards fetch via `q=set.id:` with full pagination, cached under `set:`
    keys
  - Step 3c: shared `integrations/catalog/` folder for code identical across both
    providers (card/set types, set-not-found error, retry/abort helpers, LRU/TTL
    cache, shared set-list loader)
- Step 4: Backend shared natural card-number sort
- Step 5: Backend routes (`routes/cards/`) — `GET /card-catalog/sets` and
  `GET /card-catalog/sets/{setId}/cards`, registered in `routes/cards/index.ts`
- Step 6: Frontend API client (`lib/api/cards.ts`) — `listCatalogSets`,
  `listCatalogSetCards`
- Step 7: Frontend search-mode state — mode alongside story 41's toggles in
  `BinderRouteContext.tsx` / `_context/binderRouteContextTypes.ts` and in
  `WatchlistCardSelectionModal.tsx`'s local state
- Step 8: Frontend set-browsing hook (`_lib/card/`) — set list + set cards loading,
  abort, retry, client-side "Filter cards"
- Step 9: Frontend shared components
  - Step 9a: "Card name / Set name" toggle
  - Step 9b: searchable set combobox (following `VariationCombobox`), with loading and
    Retry states
- Step 10: Frontend card picker wiring — shared `SearchResultsView.tsx`, then both
  `CardSelectionModal.tsx` (553 lines; extract a subcomponent if it passes ~600) and
  `WatchlistCardSelectionModal.tsx`, with no per-picker opt-in prop
- Step 11: Docs sync — `docs/planning.md`/`.github/copilot-instructions.md` only if
  something architectural changes; confirm `api-endpoints.md` and `data-types.md`
- Step 12: Tester handoff — backend route/integration tests, frontend no-extra-request
  filter test
