'use client';

import {
  getMaxPhysicalPage,
  getPageRearrangementSelectionPages,
  getTwoPageSpreadCount,
  validatePageRearrangement,
  type PageRearrangement,
  type PageRearrangementMode,
  type PageRearrangementOperation,
} from '@binder-project-planner/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';

import type { Art, Binder, Card } from '@/lib/api';
import { useModalFocusTrap } from '@/shared/hooks/useModalFocusTrap';

import { PageSwapPreview } from './PageSwapPreview';

const OPERATION_OPTIONS: { value: PageRearrangementOperation; label: string }[] = [
  { value: 'swap', label: 'Swap' },
  { value: 'move', label: 'Move' },
];

const MODE_OPTIONS: { value: PageRearrangementMode; label: string }[] = [
  { value: 'spread', label: 'Spread' },
  { value: 'side', label: 'Side' },
];

// A two-option segmented control, matching `CardSearchModeToggle`'s look.
function SegmentedToggle<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-standard bg-neutral-800 p-1">
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onChange(option.value)}
            className={`cursor-pointer rounded-standard px-3 py-1 whitespace-nowrap hover:brightness-110 ${
              isSelected ? 'bg-primary font-bold text-neutral-100' : 'text-neutral-500'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function getSelectionLabel(mode: PageRearrangementMode, value: number): string {
  return mode === 'side' ? `Page ${value}` : `Pages ${value * 2}\u2013${value * 2 + 1}`;
}

function getSelectionMax(mode: PageRearrangementMode, storedPages: number): number {
  return mode === 'spread' ? getTwoPageSpreadCount(storedPages) : getMaxPhysicalPage(storedPages);
}

// Picker A starts on the displayed page (or its two-page spread, clamped past
// the single-page first/last spreads); B starts on the next one, or the
// previous one when A is last, so the preview is never empty.
function getDefaultSelection(mode: PageRearrangementMode, focalPage: number, max: number) {
  const a =
    mode === 'side'
      ? focalPage
      : Math.min(Math.max(Math.floor(focalPage / 2), 1), Math.max(max, 1));
  return { a, b: a < max ? a + 1 : Math.max(a - 1, 1) };
}

// Story 65's Swap pages dialog: picks a swap or move, the spreads/sides
// involved, and previews both selections' current contents before saving.
export function PageSwapDialog({
  binder,
  cards,
  art,
  focalPhysicalPage,
  isPending,
  onSubmit,
  onClose,
}: {
  binder: Binder;
  cards: Card[];
  art: Art[];
  focalPhysicalPage: number;
  // True while any movement request is in flight for the binder.
  isPending: boolean;
  onSubmit: (rearrangement: PageRearrangement) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const { handleTabTrap } = useModalFocusTrap(dialogRef);

  const [operation, setOperation] = useState<PageRearrangementOperation>('swap');
  const [mode, setMode] = useState<PageRearrangementMode>('spread');
  // Move is spread-only, so Move mode ignores the hidden Spread/Side choice.
  const effectiveMode: PageRearrangementMode = operation === 'move' ? 'spread' : mode;
  const max = getSelectionMax(effectiveMode, binder.pages);

  const [selection, setSelection] = useState(() =>
    getDefaultSelection(effectiveMode, focalPhysicalPage, max),
  );

  // Selections are reset whenever the unit changes between spreads and sides.
  function resetSelectionIfUnitChanges(nextEffectiveMode: PageRearrangementMode) {
    if (nextEffectiveMode === effectiveMode) return;
    const nextMax = getSelectionMax(nextEffectiveMode, binder.pages);
    setSelection(getDefaultSelection(nextEffectiveMode, focalPhysicalPage, nextMax));
  }

  function changeOperation(nextOperation: PageRearrangementOperation) {
    resetSelectionIfUnitChanges(nextOperation === 'move' ? 'spread' : mode);
    setOperation(nextOperation);
  }

  function changeMode(nextMode: PageRearrangementMode) {
    resetSelectionIfUnitChanges(nextMode);
    setMode(nextMode);
  }

  const rearrangement: PageRearrangement = {
    operation,
    mode: effectiveMode,
    a: selection.a,
    b: selection.b,
  };
  const validationError = validatePageRearrangement(rearrangement, binder.pages);

  const pagesA = useMemo(
    () => getPageRearrangementSelectionPages(effectiveMode, selection.a),
    [effectiveMode, selection.a],
  );
  const pagesB = useMemo(
    () => getPageRearrangementSelectionPages(effectiveMode, selection.b),
    [effectiveMode, selection.b],
  );

  const options = useMemo(
    () =>
      Array.from({ length: max }, (_, index) => ({
        value: index + 1,
        label: getSelectionLabel(effectiveMode, index + 1),
      })),
    [effectiveMode, max],
  );

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (validationError || isPending) return;
    onSubmit(rearrangement);
  }

  const selectClassName =
    'rounded-standard border border-transparent bg-neutral-800 px-3 py-2 focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-8"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleTabTrap}
        className="flex w-full max-w-3xl flex-col gap-4 rounded-standard bg-surface p-6 shadow-modal"
      >
        <h3 id={titleId}>Swap pages</h3>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-3">
            <SegmentedToggle
              label="Operation"
              options={OPERATION_OPTIONS}
              value={operation}
              onChange={changeOperation}
            />
            {operation === 'swap' && (
              <SegmentedToggle
                label="Swap unit"
                options={MODE_OPTIONS}
                value={mode}
                onChange={changeMode}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span>{operation === 'swap' ? 'Swap' : 'Move'}</span>
            <select
              aria-label={operation === 'swap' ? 'First selection' : 'Spread to move'}
              value={selection.a}
              onChange={(event) =>
                setSelection((previous) => ({ ...previous, a: Number(event.target.value) }))
              }
              disabled={isPending}
              className={selectClassName}
            >
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <span>{operation === 'swap' ? 'with' : 'to position'}</span>
            <select
              aria-label={operation === 'swap' ? 'Second selection' : 'Destination position'}
              value={selection.b}
              onChange={(event) =>
                setSelection((previous) => ({ ...previous, b: Number(event.target.value) }))
              }
              disabled={isPending}
              className={selectClassName}
            >
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-4">
            <PageSwapPreview
              binder={binder}
              cards={cards}
              art={art}
              physicalPages={pagesA}
              label={`A: ${getSelectionLabel(effectiveMode, selection.a)}`}
            />
            <PageSwapPreview
              binder={binder}
              cards={cards}
              art={art}
              physicalPages={pagesB}
              label={`B: ${getSelectionLabel(effectiveMode, selection.b)}`}
            />
          </div>

          {validationError && <p className="text-caption text-error">{validationError}</p>}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-standard px-4 py-2 text-neutral-100 hover:brightness-110"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={validationError !== null || isPending}
              className="cursor-pointer rounded-standard bg-primary px-4 py-2 text-neutral-100 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {operation === 'swap' ? 'Swap' : 'Move'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
