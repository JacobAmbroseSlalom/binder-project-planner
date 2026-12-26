# 57. Restore the downstream card source

**Status:** Done (2026-12-26 16:39 EST)

Source: [docs/todo-after.md](../../todo-after.md) — "Get App Functioning".

#### Findings (investigated 2026-12-26)

The failures come from pokemontcg.io, not TCGdex. Three separate problems:

1. **The provider switch ignores `provider=tcgdex`.** `catalogSearchRoute.ts` treats
   any value other than `'pokemontcg'` as "use `CARD_SEARCH_PROVIDER_DEFAULT`", and
   that default has been `'pokemontcg'` since story 43. Every search therefore goes to
   pokemontcg.io, even when the user picks TCGdex. Reproduced with
   `GET /card-catalog/search?query=30th%20Celebration&provider=tcgdex&language=en&includeTcgPocket=false`,
   which returned `502 Bad Gateway` with "pokemontcg.io responded with status 400."
   This contradicts story 43's confirmed contract that the provider is a source the
   user picks.
2. **Multi-word queries always fail on pokemontcg.io.** `catalogSearch.ts` builds
   `q=name:<query>*` without quotes, so `name:30th Celebration*` is rejected by
   pokemontcg.io's Lucene parser with HTTP 400 every time. The quoted form
   `name:"30th Celebration*"` returns 200. (story 43's technical requirements had
   already flagged this syntax as unverified against the live API.)
3. **pokemontcg.io is intermittently failing.** 3 of 8 requests without an API key
   returned HTTP 500 or 502 in about 0.2s. The rest succeeded. The backend's
   `fetchWithRetry` retries only once, so roughly 1 in 6 single-request searches
   still fail. Whether an API key reduces this hasn't been tested.

Related: TCGdex's `name` filter matches card names only. A set-name query such as
"30th Celebration" returns `[]` from TCGdex (HTTP 200), so fixing problem 1 alone
shows "no results" for that search, not the set's cards.

#### Scope

This story fixes problems 1 and 2: choosing TCGdex in card search must actually search
TCGdex, and multi-word pokemontcg.io searches must stop failing. It also switches the
default search provider back to TCGdex (decided 2026-12-26). Story 43 made
pokemontcg.io the default for its pricing data, and TCGdex now carries TCGplayer
prices too. The following are out of scope:

- **pokemontcg.io's intermittent failures (problem 3).** No extra retries, backoff,
  automatic fallback to TCGdex, API key setup for the desktop app, or extra provider
  error logging.
- **Searching by set name.** Tracked in
  [story 64](../needs-refinement/64-search-by-set-name-when-adding-a-card.md).
- **Changes to price fetching.** Tracked in
  [story 63](../needs-refinement/63-rework-automatic-card-price-fetching.md).

#### Acceptance criteria

- When the user picks TCGdex as the search provider, the search goes to TCGdex and the
  results are TCGdex cards. It never silently calls pokemontcg.io.
- A card added from those results is saved with `source: 'tcgdex'` and TCGdex
  `providerCardId`/`providerSetId` values.
- Picking pokemontcg.io still searches pokemontcg.io.
- The card-selection modals (binder layout and What I'm Looking For) start with TCGdex
  selected, and a search request with no `provider` searches TCGdex.
- When the chosen source fails, the user still sees the existing failed-search toast,
  not a silent empty result.
- Multi-word pokemontcg.io searches (for example "Mr. Mime" or "Pikachu ex") return
  matching cards instead of failing with a provider 400 and the failed-search toast.

#### Technical requirements

- Fix the provider resolution in `apps/backend/src/routes/cards/catalogSearchRoute.ts`
  so an explicit `provider=tcgdex` selects TCGdex. Only an omitted `provider` falls
  back to `CARD_SEARCH_PROVIDER_DEFAULT`.
- Change `CARD_SEARCH_PROVIDER_DEFAULT` in `packages/shared/src/defaults.ts` from
  `'pokemontcg'` to `'tcgdex'`. The frontend modals and the backend fallback both
  read it. Update the OpenAPI `provider`/`CardSearchProvider` descriptions,
  regenerate `packages/api-contract/src/schema.d.ts`, and update
  [docs/api-endpoints.md](../../api-endpoints.md).
- Price fetching is unchanged and still uses pokemontcg.io for every card (story 63
  revisits it).
- Add backend route tests covering `provider=tcgdex`, `provider=pokemontcg`, and an
  omitted provider, checking which integration each one calls.
- In `apps/backend/src/integrations/pokemontcg/catalogSearch.ts`, put the user's
  trimmed query in quotes inside pokemontcg.io's `name:` clause, keeping the existing
  trailing `*` for prefix matching: `name:"<query>*"`. Escape any `"` or `\` in the
  query first. Confirmed live on 2026-12-26: the quoted "30th Celebration" query
  returned 200, while the unquoted form returned 400.
- Add integration tests checking the built `q` parameter for a single-word query, a
  multi-word query, and a query containing `"` or `\`. Confirm one multi-word search
  against the live API during manual QA, since story 43 never verified this syntax
  live.
- No data-model change. The API contract only changes which provider is the documented
  default; `provider` already accepts `tcgdex`/`pokemontcg` (story 43).
- Cards already saved while this bug was live stay as they are. No migration rewrites
  their `source`; each one's stored `source` already matches where its data really
  came from (pokemontcg.io).
- pokemontcg.io is called from the `apps/backend/src/integrations/pokemontcg/` folder
  (split out of the former `pokemontcg.ts` in story 48).

#### Open questions

None. Acceptance criteria and technical requirements are fully resolved.
