# 64. Search by set name when adding a card

**Status:** Needs refinement

Source: story 57 refinement (2026-12-26). Searching "30th Celebration" in the card
picker returned nothing useful, because card search matches card names only.

#### Background

Card search (`GET /card-catalog/search`, stories
[11](../completed/2026-08-01-11-select-a-card-for-a-binder-slot.md), 41, and
[43](../completed/2026-08-14-43-add-a-card-from-other-api-sources.md)) matches card names
only. TCGdex's `name` filter returns `[]` for a set name, and pokemontcg.io's
`name:<query>*` clause only searches card names.

Both providers can look up sets (confirmed live on 2026-12-26):

- **TCGdex:** `GET /v2/{lang}/sets?name=<text>` does a partial set-name match (e.g.
  "celebrations" returns `cel25` and `cel25cc`). `GET /v2/{lang}/sets/{setId}` lists
  that set's cards (ID, local number, name, image).
- **pokemontcg.io:** a card query of `q=set.name:"<text>"` returns that set's cards,
  paginated (e.g. "Celebrations" has `totalCount: 50`). It is subject to the same
  intermittent 5xx failures noted in story 57.

#### Acceptance criteria

- In the add-card flow (the card picker from stories 11 and 43), the user can find
  cards by set name and add one from the results the same way as from a card-name
  search.
- Results from a set search use the same result card, loading state, no-results
  message, and failed-search toast as card-name search.
- A card added from a set search is saved with the same `source`,
  `providerCardId`, and `providerSetId` as if it had been found by card name.
- **TBD:** How the user chooses a set search:
  - (a) a "Card name / Set name" toggle next to the search box,
  - (b) one search box that matches both and labels or groups the results, or
  - (c) a two-step flow: pick a set from a list of matching sets, then browse its
    cards.
- **TBD:** How set results are ordered (e.g. by set, then by card number).
- **TBD:** How large sets (200+ cards) are handled: show all, paginate, or cap the
  number of results.
- **TBD:** Whether a set search can be narrowed by card name (e.g. "Pikachu" within
  "Celebrations").
- **TBD:** How set search interacts with story 41's language and TCG Pocket toggles,
  e.g. matching Japanese set names and hiding TCG Pocket sets when that toggle is off.

#### Technical requirements

- Works for both search providers (`tcgdex` and `pokemontcg`) and respects the user's
  chosen provider. This depends on [story 57](../completed/2026-12-26-57-restore-downstream-card-source.md)'s
  fix, which makes a TCGdex choice actually reach TCGdex.
- **TBD:** API shape. Either add a parameter to `GET /card-catalog/search` (e.g. a
  `searchBy=name|set` enum) or add separate endpoints (e.g. a set lookup plus a
  set's-cards listing for option (c)). Update the OpenAPI spec and
  [docs/api-endpoints.md](../../api-endpoints.md) once confirmed.
- **TBD:** Caching. Reuse the in-memory LRU/TTL search cache with set-aware cache
  keys, or cache set listings separately, since sets rarely change.
- pokemontcg.io set-name queries must quote the set name (`set.name:"…"`), escaping
  `"` and `\`. Unquoted multi-word queries fail with HTTP 400 (story 57, problem 2).
- No data-model change is expected. Found cards keep their existing fields.

#### Open questions

1. How should the user choose a set search: a name/set toggle, one combined search,
   or a two-step "pick a set, then browse its cards" flow?
