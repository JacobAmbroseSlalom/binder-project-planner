# 61. Research Dextcg as a card source

**Status:** Needs refinement

Source: [docs/todo-after.md](../../todo-after.md) — "Needed Changes".

This is a research spike. It produces a recommendation, not shipped functionality.

#### Acceptance criteria

- A short written finding is recorded (in this story file or
  [docs/planning.md](../../planning.md)). It answers:
  - Does Dextcg offer a public API suitable for card search, card images, and/or
    pricing?
  - What authentication does it need (API key, OAuth, none), and what rate limits and
    terms of use apply? In particular, may images be stored locally and may it be used
    in a desktop app?
  - Which games and languages does it cover, compared with the current sources (TCGdex
    and pokemontcg.io)?
  - What would its search and pricing responses look like when mapped to the
    normalized result shape and `providerCardId`/`providerSetId` fields from story 43?
- The finding ends with a recommendation: adopt as a search source, adopt for pricing
  only, or don't adopt.
- If adoption is recommended, a follow-up implementation story is added to
  `docs/stories/needs-refinement/`.

#### Technical requirements

- No application code changes are in scope beyond throwaway spike scripts, which must
  not be committed.
- If adopted later, the source would follow story 43's pattern: a new `source` enum
  value, a new `provider` value on `GET /card-catalog/search`, and an integration
  module under `apps/backend/src/integrations/`. Record this decision in
  `docs/planning.md` and `.github/copilot-instructions.md` at that point.
- **TBD:** Confirm the exact product name and URL. The note spells it "Dextcg".

#### Open questions

1. What is the exact product name and URL for "Dextcg"?
