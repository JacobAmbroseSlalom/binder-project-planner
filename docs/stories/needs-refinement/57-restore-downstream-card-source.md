# 57. Restore the downstream card source

**Status:** Needs refinement

Source: [docs/todo-after.md](../../todo-after.md) — "Get App Functioning".

#### Acceptance criteria

- Card search returns results again for the affected source.
- **TBD:** Whether price fetching (story 38) is also broken. It uses the same
  pokemontcg.io integration.
- When the source fails, the user sees a clear error through the existing failed-search
  toast, not a silent empty result.
- **TBD:** Which source is failing: the Pokémon TCG API (pokemontcg.io, the default
  search source since story 43), TCGdex, or both.

#### Technical requirements

- pokemontcg.io is called from `apps/backend/src/integrations/pokemontcg.ts` and
  reads the optional `POKEMONTCG_API_KEY` env var (stories 38 and 43). If that source
  is the one failing, check whether the key is expired or revoked, or whether the
  provider's API or rate limits have changed.
- **TBD:** How the API key reaches the packaged desktop app (story 47). If the
  installer has no way to supply `POKEMONTCG_API_KEY`, the desktop build may be using
  the unauthenticated rate limit or failing outright. Options include a setting on the
  `/settings` page, a build-time env var, or documenting manual setup. Secrets must
  not be committed to the repo or stored in `defaults.ts`.
- Backend logs should record the provider's HTTP status or error when a search fails.
  This makes it possible to tell an auth failure (401/403) apart from rate limiting
  (429) or an outage.

#### Open questions

1. Which source is failing, and what error or status does it return?
2. Should the user be able to enter their own API key in the app (for example on
   `/settings`), or is an env var enough?
