# 63. Rework automatic card price fetching

**Status:** Needs refinement

Source: story 57 refinement (2026-12-26). Revisits how "Fetch card prices" (stories 38
and 45) finds a card's price.

#### Background

Today every price lookup goes to pokemontcg.io, whatever the card's `source`
(`tcgdex`, `pokemontcg`, or `custom`). The backend matches a pokemontcg.io set
(`GET /sets/{providerSetId}`, falling back to a set-name search), then fetches
`GET /cards/{setId}-{localNumber}` and reads its TCGplayer prices. The "View" link
(`https://prices.pokemontcg.io/tcgplayer/<setId>-<localNumber>`) is worked out on each
fetch and never saved.

This breaks down in a few ways:

- When the set or card-number match is wrong, the user can't correct it. The card just
  gets no price, or the wrong card's price.
- A pokemontcg.io failure after its single retry quietly becomes "no price" for that
  card (see [story 57](../completed/2026-12-26-57-restore-downstream-card-source.md)'s findings).
- TCGdex cards go through pokemontcg.io's set-matching step even though TCGdex's own
  card endpoint (`GET https://api.tcgdex.net/v2/{lang}/cards/{id}`) now includes a
  `pricing` object. That object holds `tcgplayer` prices (USD, for each version of the
  card, with `marketPrice` and `lowPrice`) and `cardmarket` prices (EUR). Confirmed
  live on 2026-12-26.

#### Acceptance criteria

- Each card has a price link that is filled in automatically and that the user can
  edit when the automatic one is wrong.
- After the user corrects a price link, "Fetch card prices" uses the corrected link
  for that card. Later automatic fetches don't overwrite the correction.
- Prices are fetched from the card's own `source` where that source has price data:
  - `tcgdex` cards are priced from TCGdex.
  - `pokemontcg` cards are priced from pokemontcg.io.
- **TBD:** How `custom` cards are priced: no automatic price, a lookup by set name and
  number against a chosen provider (today's behavior), or only through a price link
  the user enters.
- **TBD:** Whether What I'm Looking For entries (story 45) get the same editable price
  link, or only binder cards.
- **TBD:** Where the price link is shown and edited: the card edit form, the
  price-review table, the Card List, or several of these.
- **TBD:** What the price link points to: a TCGplayer product page, the provider's
  card page or ID, or any URL the backend knows how to read.
- **TBD:** Whether the user can reset an edited link back to the automatic one.
- **TBD:** Whether TCGdex's Cardmarket (EUR) prices are used at all, or only the
  TCGplayer (USD) prices to match story 38's cents/USD convention.

#### Technical requirements

- **TBD:** Storage. This probably needs a new nullable price-link field on `Card` (and
  possibly `WatchlistEntry`), plus a flag or timestamp marking it as user-edited, with
  a Drizzle migration. Update [docs/data-types.md](../../data-types.md) once the
  fields are confirmed.
- **TBD:** How a stored link becomes a price lookup. For example, parse a known URL
  pattern into a provider card ID or TCGplayer product ID, and reject links the
  backend can't read. Scraping arbitrary pages is not assumed.
- **TBD:** Changes to the existing price-fetch endpoints from stories 38 and 45, and
  whether the response returns the resolved link. Update
  [docs/api-endpoints.md](../../api-endpoints.md) once confirmed.
- **TBD:** A TCGdex pricing integration in
  `apps/backend/src/integrations/tcgdex.ts` (or a split folder, per the file-size
  convention) that maps TCGdex's `pricing.tcgplayer` version keys (e.g. `normal`,
  `reverse-holofoil`) onto story 38's `CardPriceVariant` shape.
- Keep story 38's rule that one failed card doesn't block the rest of the batch.

#### Related stories

- [Story 38](../completed/2026-08-13-38-add-card-finances.md) and
  [story 45](../completed/2026-08-14-45-what-im-looking-for-section.md): current price
  fetching and the price-review table.
- [Story 60](60-skip-automatic-price-fetching-for-manual-entries.md): skipping
  automatic price fetching for manual entries. Decide together, since a `custom` card
  or a user-edited link may change what "manual" means.
- [Story 61](61-research-dextcg-as-a-card-source.md): researching another card source,
  which may include pricing.

#### Open questions

1. What should the price link point to (TCGplayer product page, provider card page, or
   any supported URL), and is it per card only or also per What I'm Looking For entry?
