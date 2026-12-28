// Story 65's page swap/move math, shared so the backend's transactional
// update and the frontend's optimistic update compute identical results.
// A "spread" is one two-page spread from the Edit Layout tab: spread `k`
// holds physical pages `2k` (left) and `2k + 1` (right). The single-page
// first and last spreads are excluded, so valid spreads are `1` through
// `pages - 1`.

import { getMaxPhysicalPage } from './binderSpread.js';

// `swap` exchanges two spreads or sides; `move` relocates one spread and
// shifts the spreads between its old and new positions by one.
export type PageRearrangementOperation = 'swap' | 'move';

// Whether `a`/`b` are two-page spread numbers (`spread`) or physical pages (`side`).
export type PageRearrangementMode = 'spread' | 'side';

// One swap or move request, matching `POST /binders/{binderId}/page-swaps`'s
// body. For `move`, `a` is the source spread and `b` its destination position.
export interface PageRearrangement {
  operation: PageRearrangementOperation;
  mode: PageRearrangementMode;
  a: number;
  b: number;
}

// The number of two-page spreads in a binder with `storedPages` stored pages.
export function getTwoPageSpreadCount(storedPages: number): number {
  return Math.max(storedPages - 1, 0);
}

// The physical pages a selection covers: one side, or a spread's left and right.
export function getPageRearrangementSelectionPages(
  mode: PageRearrangementMode,
  value: number,
): number[] {
  return mode === 'side' ? [value] : [value * 2, value * 2 + 1];
}

// Returns a human-readable reason the rearrangement is invalid for a binder
// with `storedPages` stored pages, or `null` when it's valid. Used for the
// backend's `400` detail and the dialog's disabled "Swap" button.
export function validatePageRearrangement(
  rearrangement: PageRearrangement,
  storedPages: number,
): string | null {
  const { operation, mode, a, b } = rearrangement;
  if (operation === 'move' && mode !== 'spread') {
    return 'Moving is only supported for two-page spreads.';
  }
  const max =
    mode === 'spread' ? getTwoPageSpreadCount(storedPages) : getMaxPhysicalPage(storedPages);
  const unit = mode === 'spread' ? 'Spread' : 'Page';
  if (max < 1) return 'This binder has no two-page spreads.';
  for (const value of [a, b]) {
    if (!Number.isInteger(value) || value < 1 || value > max) {
      return `${unit} numbers must be whole numbers from 1 to ${max}.`;
    }
  }
  if (a === b) return `Choose two different ${unit.toLowerCase()}s.`;
  return null;
}

// The rearrangement that undoes `rearrangement`: a swap is its own inverse,
// and moving A to B is undone by moving B back to A.
export function invertPageRearrangement(rearrangement: PageRearrangement): PageRearrangement {
  if (rearrangement.operation === 'swap') return rearrangement;
  return { ...rearrangement, a: rearrangement.b, b: rearrangement.a };
}

// Maps a spread's old position to its new position for a spread move.
function remapMovedSpread(spread: number, from: number, to: number): number {
  if (spread === from) return to;
  // Moving forward pulls the spreads in between back by one, and vice versa.
  if (from < to && spread > from && spread <= to) return spread - 1;
  if (from > to && spread >= to && spread < from) return spread + 1;
  return spread;
}

// Returns the new physical page for an item currently on `physicalPage`.
// Assumes `rearrangement` already passed `validatePageRearrangement`.
export function remapPhysicalPage(physicalPage: number, rearrangement: PageRearrangement): number {
  const { operation, mode, a, b } = rearrangement;

  if (mode === 'side') {
    if (physicalPage === a) return b;
    if (physicalPage === b) return a;
    return physicalPage;
  }

  // Spread mode keeps each item on the same side (left/right) of its spread.
  // Page 1 (spread 0) and the last page (spread `pages`) are never in range.
  const spread = Math.floor(physicalPage / 2);
  const isRight = physicalPage % 2 === 1;
  let newSpread = spread;
  if (operation === 'swap') {
    if (spread === a) newSpread = b;
    else if (spread === b) newSpread = a;
  } else {
    newSpread = remapMovedSpread(spread, a, b);
  }
  return newSpread * 2 + (isRight ? 1 : 0);
}

// The physical page whose spread should be revealed after a successful
// rearrangement: side B, or spread B's left page.
export function getPageRearrangementFocusPage(rearrangement: PageRearrangement): number {
  return rearrangement.mode === 'side' ? rearrangement.b : rearrangement.b * 2;
}
