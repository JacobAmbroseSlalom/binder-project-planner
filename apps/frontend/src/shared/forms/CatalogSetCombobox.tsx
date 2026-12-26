'use client';

import { RotateCw } from 'lucide-react';
import { useMemo, useState, type Ref } from 'react';

import type { CatalogSet } from '@/lib/api';
import { LoadingIndicator } from '@/shared/feedback';

// The set list's request lifecycle, as reported by the set-browsing hook:
// the dropdown is disabled unless `loaded`, shows the shared loading
// component while `loading`, and offers an inline Retry when `failed`.
export type CatalogSetComboboxStatus = 'idle' | 'loading' | 'loaded' | 'failed';

// Story 64's searchable set dropdown, which replaces the free-text search
// box in both card pickers while "Set name" mode is active. Typing filters
// the provider's sets by name (case-insensitive partial match, keeping the
// backend's newest-first order); picking one selects exactly that set.
// Filtering happens over the already-loaded list, so typing never causes a
// request. Built fully custom per styling.instructions.md (no native
// `<select>`/`<datalist>`), following `VariationCombobox`'s text-input +
// listbox pattern, plus arrow-key navigation since the list is long
// (200+ sets).
export function CatalogSetCombobox({
  id,
  sets,
  status,
  showLoading,
  selectedSetId,
  onSelect,
  onRetry,
  inputRef,
}: {
  id: string;
  sets: CatalogSet[];
  status: CatalogSetComboboxStatus;
  // The delayed loading flag (`useDelayedLoading`), so a fast cached load
  // never flashes the spinner.
  showLoading: boolean;
  selectedSetId: string | null;
  onSelect: (setId: string) => void;
  onRetry: () => void;
  // Lets the card pickers focus the dropdown on open and after Add More,
  // the same way they focus the card-name search input.
  inputRef?: Ref<HTMLInputElement>;
}) {
  const selectedSet = sets.find((set) => set.providerSetId === selectedSetId) ?? null;
  const selectedName = selectedSet?.name ?? '';

  const [inputText, setInputText] = useState(selectedName);
  const [isOpen, setIsOpen] = useState(false);
  // The keyboard-highlighted option's index within `filteredSets`.
  const [activeIndex, setActiveIndex] = useState(0);

  // Keeps the input showing the selected set's name whenever the selection
  // changes from outside this component (e.g. cleared after Add More or a
  // toggle change). Uses React's "adjust state while rendering when an
  // input changes" pattern rather than an effect, per
  // `react-hooks/set-state-in-effect`.
  const [previousSelectedName, setPreviousSelectedName] = useState(selectedName);
  if (selectedName !== previousSelectedName) {
    setPreviousSelectedName(selectedName);
    setInputText(selectedName);
  }

  const isDisabled = status !== 'loaded';

  // While the input still shows the selected set's name, every set is
  // listed so the user can browse to another one; once they type, the list
  // narrows to matching names.
  const filteredSets = useMemo(() => {
    const needle = inputText.trim().toLocaleLowerCase();
    if (needle === '' || inputText === selectedName) return sets;
    return sets.filter((set) => set.name.toLocaleLowerCase().includes(needle));
  }, [sets, inputText, selectedName]);

  function handleSelect(set: CatalogSet) {
    setInputText(set.name);
    setIsOpen(false);
    onSelect(set.providerSetId);
  }

  // Closing without picking restores the selected set's name, so the input
  // never shows half-typed text that doesn't match what's selected.
  function close() {
    setIsOpen(false);
    setInputText(selectedName);
  }

  const placeholder =
    status === 'loading'
      ? 'Loading sets…'
      : status === 'failed'
        ? 'Sets could not be loaded'
        : 'Search for a set…';
  const listboxId = `${id}-listbox`;
  const showList = isOpen && !isDisabled && filteredSets.length > 0;

  return (
    <div className="flex flex-1 items-center gap-2">
      {/* `relative` anchors the absolutely-positioned listbox (z-20 per
      styling.instructions.md's layering convention) below the input. */}
      <div className="relative flex-1">
        <input
          id={id}
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search for a set by name"
          aria-expanded={showList}
          aria-autocomplete="list"
          aria-controls={listboxId}
          aria-activedescendant={showList ? `${id}-option-${activeIndex}` : undefined}
          autoComplete="off"
          disabled={isDisabled}
          value={inputText}
          placeholder={placeholder}
          onChange={(event) => {
            setInputText(event.target.value);
            setActiveIndex(0);
            setIsOpen(true);
          }}
          onFocus={() => {
            setActiveIndex(0);
            setIsOpen(true);
          }}
          onBlur={close}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              close();
            } else if (event.key === 'ArrowDown') {
              event.preventDefault();
              setIsOpen(true);
              setActiveIndex((index) => Math.min(index + 1, filteredSets.length - 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActiveIndex((index) => Math.max(index - 1, 0));
            } else if (event.key === 'Enter' && showList) {
              event.preventDefault();
              const set = filteredSets[activeIndex];
              if (set) handleSelect(set);
            }
          }}
          className="w-full rounded-standard border border-transparent bg-neutral-800 px-3 py-2 pr-10 placeholder:text-neutral-500 focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        />
        {/* The shared loading component, inline inside the disabled input
        while the set list loads. */}
        {status === 'loading' && showLoading && (
          <LoadingIndicator
            label="Loading sets…"
            size="4"
            className="pointer-events-none absolute inset-y-0 right-3"
          />
        )}
        {showList && (
          <ul
            id={listboxId}
            role="listbox"
            aria-label="Sets"
            className="absolute top-full left-0 z-20 mt-1 max-h-80 w-full overflow-auto rounded-standard bg-neutral-800 shadow-modal"
          >
            {filteredSets.map((set, index) => {
              const isActive = index === activeIndex;
              return (
                <li
                  key={set.providerSetId}
                  id={`${id}-option-${index}`}
                  role="option"
                  aria-selected={set.providerSetId === selectedSetId}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    // Prevents the input's blur-to-close from firing before
                    // the click, mirroring `VariationCombobox`.
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleSelect(set)}
                    className={`flex w-full cursor-pointer items-baseline justify-between gap-4 px-3 py-2 text-left hover:brightness-110 ${
                      isActive ? 'bg-neutral-700' : ''
                    } ${set.providerSetId === selectedSetId ? 'text-primary' : ''}`}
                  >
                    <span>{set.name}</span>
                    {/* The card count tells apart sets with similar names
                    (e.g. Celebrations vs. Celebrations: Classic
                    Collection). */}
                    <span className="shrink-0 text-caption text-neutral-500">
                      {set.cardCount} cards
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {/* Story 64: an inline Retry after a failed set-list load; the shared
      failed toast carrying the error is shown by the set-browsing hook. */}
      {status === 'failed' && (
        <button
          type="button"
          onClick={onRetry}
          className="flex shrink-0 cursor-pointer items-center gap-2 rounded-standard px-2 py-1 font-bold text-primary hover:brightness-110"
        >
          <RotateCw className="size-4" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}
