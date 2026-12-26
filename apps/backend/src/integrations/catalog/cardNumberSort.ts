import type { CatalogCard } from './types.js';

// Plain numeric card numbers ("2", "010") are the set's main run; anything
// else ("TG05", "SWSH001", "25a", "H1") is an alphanumeric extra.
const PLAIN_NUMBER_PATTERN = /^\d+$/;

// Compares alphanumeric card numbers naturally, so embedded digits compare
// by value ("TG5" before "TG10") and letter case doesn't matter.
const naturalCollator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

// Orders two card numbers per story 64: plain numeric numbers first by
// value (`2` before `10`), then alphanumeric numbers in natural order, then
// cards with no number at all. Exact ties fall back to plain string order
// so the result doesn't depend on input order beyond true duplicates.
export function compareCardNumbers(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;

  const aIsPlain = PLAIN_NUMBER_PATTERN.test(a);
  const bIsPlain = PLAIN_NUMBER_PATTERN.test(b);
  if (aIsPlain !== bIsPlain) return aIsPlain ? -1 : 1;

  if (aIsPlain) {
    // `Number` is safe here: card numbers are far below 2^53.
    const byValue = Number(a) - Number(b);
    if (byValue !== 0) return byValue;
  } else {
    const byNatural = naturalCollator.compare(a, b);
    if (byNatural !== 0) return byNatural;
  }
  return a < b ? -1 : 1;
}

// Returns a copy of one set's cards sorted by card number (story 64), so
// set browsing follows the physical set's order the same way for both
// providers. Never mutates `cards`, since the caller's array may be a
// cached result shared with other requests. The sort is stable, so cards
// with identical numbers keep the provider's order.
export function sortCardsByCardNumber<T extends Pick<CatalogCard, 'localNumber'>>(
  cards: readonly T[],
): T[] {
  return [...cards].sort((a, b) => compareCardNumbers(a.localNumber, b.localNumber));
}
