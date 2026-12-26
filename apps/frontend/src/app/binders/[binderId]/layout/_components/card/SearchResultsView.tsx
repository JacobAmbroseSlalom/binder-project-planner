'use client';

import { Check } from 'lucide-react';
import type { RefObject } from 'react';

import {
  resolveCardImageUrl,
  type CardSearchLanguage,
  type CardSearchProvider,
  type TcgDexCatalogCard,
} from '@/lib/api';
import { LoadingIndicator } from '@/shared/feedback';
import {
  CARD_SEARCH_PROVIDER_LABELS,
  CardSearchModeToggle,
  CardSearchProviderSelect,
  CatalogSetCombobox,
  type CardSearchMode,
} from '@/shared/forms';

import type { useCardCatalogSearch } from '../../_lib/card/useCardCatalogSearch';

// The search view shared by both card pickers - `CardSelectionModal` and
// `WatchlistCardSelectionModal` (stories 11, 17, 18, 41, 43, 64): the
// "Card name / Set name" toggle, then either the card-name search input or
// the set dropdown plus "Filter cards" box, the source dropdown and
// (TCGdex-only) language/TCG-Pocket toggles, the translation-miss warning,
// the Select All/Deselect All row, and the row-virtualized results grid
// itself (shared by both modes). Extracted from `CardSelectionModal` since
// this is a large, purely presentational block driven entirely by props
// (mostly the return value of `useCardCatalogSearch` and
// `useCardSelectionState`) rather than owning any state of its own.
export function SearchResultsView({
  cardSearchMode,
  onCardSearchModeChange,
  setBrowse,
  cardSearchProvider,
  onCardSearchProviderChange,
  cardSearchLanguage,
  onCardSearchLanguageChange,
  includeTcgPocket,
  onIncludeTcgPocketChange,
  query,
  onQueryChange,
  searchInputRef,
  translationWarning,
  debouncedQuery,
  allResultsSelected,
  onToggleSelectAll,
  selectedCount,
  isSelectAllDisabled,
  scrollContainerRef,
  onScroll,
  showLoading,
  hasCompletedSearch,
  results,
  rowVirtualizer,
  rows,
  selectedIds,
  onToggleSelected,
  onEnterSelectedTile,
  isTileDisabled,
}: {
  cardSearchMode: CardSearchMode;
  onCardSearchModeChange: (mode: CardSearchMode) => void;
  // Story 64's set-browsing state (set list, selected set, filter), from
  // `useCardCatalogSearch`.
  setBrowse: ReturnType<typeof useCardCatalogSearch>['setBrowse'];
  cardSearchProvider: CardSearchProvider;
  onCardSearchProviderChange: (provider: CardSearchProvider) => void;
  cardSearchLanguage: CardSearchLanguage;
  onCardSearchLanguageChange: (language: CardSearchLanguage) => void;
  includeTcgPocket: boolean;
  onIncludeTcgPocketChange: (include: boolean) => void;
  query: string;
  onQueryChange: (query: string) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  translationWarning: boolean;
  debouncedQuery: string;
  allResultsSelected: boolean;
  onToggleSelectAll: () => void;
  selectedCount: number;
  isSelectAllDisabled: boolean;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  onScroll: (event: React.UIEvent<HTMLDivElement>) => void;
  showLoading: boolean;
  hasCompletedSearch: boolean;
  results: TcgDexCatalogCard[];
  rowVirtualizer: ReturnType<typeof useCardCatalogSearch>['rowVirtualizer'];
  rows: TcgDexCatalogCard[][];
  selectedIds: Set<string>;
  onToggleSelected: (providerCardId: string) => void;
  onEnterSelectedTile: () => void;
  isTileDisabled: boolean;
}) {
  return (
    <>
      <div className="flex items-center gap-4">
        {/* Story 64: switches between card-name search and set browsing. */}
        <CardSearchModeToggle value={cardSearchMode} onChange={onCardSearchModeChange} />

        {cardSearchMode === 'set' ? (
          // Story 64: replaces the free-text search box while browsing by
          // set. Receives the modal's search input ref so the modal's
          // focus-on-open/after-Add-More behavior lands here instead.
          <CatalogSetCombobox
            id="card-search-set-combobox"
            inputRef={searchInputRef}
            sets={setBrowse.sets}
            status={setBrowse.setListStatus}
            showLoading={setBrowse.showSetListLoading}
            selectedSetId={setBrowse.selectedSetId}
            onSelect={setBrowse.selectSet}
            onRetry={setBrowse.retrySetList}
          />
        ) : (
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search for a card by name…"
            aria-label="Search for a card by name"
            className="flex-1 rounded-standard border border-transparent bg-neutral-800 px-3 py-2 focus:border-primary focus:outline-none"
          />
        )}

        {/* Story 43's source dropdown: TCGdex (default) or pokemontcg.io. */}
        <CardSearchProviderSelect
          id="card-search-provider-select"
          value={cardSearchProvider}
          onChange={onCardSearchProviderChange}
        />

        {/* Story 41's language/TCG-Pocket toggles only apply to TCGdex
        (story 43) - pokemontcg.io has no TCG Pocket-set concept and its
        card data is English-only, so both are hidden entirely (not merely
        disabled) while `pokemontcg` is selected. Their prior values are
        preserved underneath (in route/local state, untouched here) and
        restored automatically if the user switches back to TCGdex. */}
        {cardSearchProvider === 'tcgdex' && (
          <>
            {/* Story 41's language toggle: matches the Michi-indicator
            checkbox convention (styling.instructions.md's "Forms & inputs"
            section). Defaults to English (`cardSearchLanguage` starts at
            `CARD_SEARCH_LANGUAGE_DEFAULT`); checking it switches to
            searching TCGdex's Japanese catalog. */}
            <label
              htmlFor="card-search-language-toggle"
              className="flex shrink-0 items-center gap-2"
            >
              <span className="relative inline-flex size-5 shrink-0 items-center justify-center">
                <input
                  id="card-search-language-toggle"
                  type="checkbox"
                  checked={cardSearchLanguage === 'ja'}
                  onChange={(event) =>
                    onCardSearchLanguageChange(event.target.checked ? 'ja' : 'en')
                  }
                  className="peer size-5 appearance-none rounded-standard border border-neutral-500 bg-neutral-800 checked:border-primary checked:bg-primary"
                />
                <Check className="pointer-events-none absolute size-4 text-background opacity-0 peer-checked:opacity-100" />
              </span>
              <span className="text-caption text-neutral-500">Japanese</span>
            </label>

            {/* Story 41's TCG Pocket inclusion toggle: same checkbox
            convention as the language toggle above. Defaults to excluded
            (`includeTcgPocket` starts at
            `CARD_SEARCH_INCLUDE_TCG_POCKET_DEFAULT`); checking it includes
            Pokémon TCG Pocket cards in results. */}
            <label
              htmlFor="card-search-include-tcg-pocket-toggle"
              className="flex shrink-0 items-center gap-2"
            >
              <span className="relative inline-flex size-5 shrink-0 items-center justify-center">
                <input
                  id="card-search-include-tcg-pocket-toggle"
                  type="checkbox"
                  checked={includeTcgPocket}
                  onChange={(event) => onIncludeTcgPocketChange(event.target.checked)}
                  className="peer size-5 appearance-none rounded-standard border border-neutral-500 bg-neutral-800 checked:border-primary checked:bg-primary"
                />
                <Check className="pointer-events-none absolute size-4 text-background opacity-0 peer-checked:opacity-100" />
              </span>
              <span className="text-caption text-neutral-500">TCG Pocket</span>
            </label>
          </>
        )}
      </div>

      {/* Story 64's "Filter cards" box: narrows the selected set's
      already-loaded cards by name, client-side only - typing here never
      sends a request. Shown only once a set is selected. */}
      {cardSearchMode === 'set' && setBrowse.selectedSetId !== null && (
        <input
          type="text"
          value={setBrowse.filterText}
          onChange={(event) => setBrowse.setFilterText(event.target.value)}
          placeholder="Filter cards by name…"
          aria-label="Filter cards by name"
          className="rounded-standard border border-transparent bg-neutral-800 px-3 py-2 placeholder:text-neutral-500 focus:border-primary focus:outline-none"
        />
      )}

      {/* Nonblocking translation-miss warning (story 41): rendered inline
      per styling.instructions.md's "Non-blocking warnings" guidance,
      never as a toast, and never in place of the results/loading/
      empty-state content below. */}
      {translationWarning && (
        <p className="text-caption text-warning">
          No Japanese translation was found for “{debouncedQuery.trim()}”; showing results for the
          entered text instead.
        </p>
      )}

      {/* Stories 17/18: Select All/Deselect All plus a running selection
      count, replacing story 11's single-select. Disabled whenever there
      are no loaded results to select, or while a bulk request for this
      binder is already in flight. */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleSelectAll}
          disabled={isSelectAllDisabled}
          className="cursor-pointer rounded-standard px-2 py-1 font-bold text-primary hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {allResultsSelected ? 'Deselect All' : 'Select All'}
        </button>
        <span className="text-caption text-neutral-500">{selectedCount} selected</span>
      </div>

      <div ref={scrollContainerRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
        {showLoading ? (
          <LoadingIndicator label="Searching for cards…" size="8" />
        ) : hasCompletedSearch && results.length === 0 ? (
          // Only reached once a qualifying search has actually completed
          // successfully with zero matches (see `hasCompletedSearch` above)
          // - never shown for the modal's initial empty state or while a
          // search is still loading. Story 64: when a selected set lists
          // cards but none have an image (so none can be added), say so and
          // point to the other source instead of the generic message.
          cardSearchMode === 'set' && setBrowse.hasNoCardImages ? (
            <p className="text-center text-neutral-500">
              {CARD_SEARCH_PROVIDER_LABELS[cardSearchProvider]} has no images for this set’s cards —
              try the{' '}
              {
                CARD_SEARCH_PROVIDER_LABELS[
                  cardSearchProvider === 'tcgdex' ? 'pokemontcg' : 'tcgdex'
                ]
              }{' '}
              source.
            </p>
          ) : (
            <p className="text-center text-neutral-500">No cards were found.</p>
          )
        ) : (
          <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: 'relative' }}>
            {rowVirtualizer.getVirtualItems().map((virtualRow) => (
              <div
                key={virtualRow.key}
                data-index={virtualRow.index}
                // `measureElement` (rather than a fixed `height`) lets the
                // virtualizer read each row's *actual* rendered height via
                // ResizeObserver, so row-to-row spacing always matches the
                // real card content instead of a guessed pixel constant.
                // `pb-3` below supplies the vertical gap itself (there's no
                // row-to-row CSS `gap` between these separately positioned
                // row divs), matching the `gap-3` used for the horizontal
                // gap between cards in the same row.
                ref={rowVirtualizer.measureElement}
                className="absolute top-0 left-0 grid w-full gap-3 pb-3"
                style={{
                  transform: `translateY(${virtualRow.start}px)`,
                  gridTemplateColumns: `repeat(4, 1fr)`,
                }}
              >
                {rows[virtualRow.index].map((card) => {
                  const isSelected = selectedIds.has(card.providerCardId);
                  return (
                    <button
                      key={card.providerCardId}
                      type="button"
                      onClick={() => onToggleSelected(card.providerCardId)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        // Once a tile has been selected, Enter should
                        // submit via Add Card (if available) rather than
                        // re-activating this same tile button, which would
                        // otherwise toggle it back off.
                        event.preventDefault();
                        onEnterSelectedTile();
                      }}
                      disabled={isTileDisabled}
                      aria-pressed={isSelected}
                      // `self-start` guards against the grid default
                      // (`stretch`) if a row ever contains cards of
                      // differing content height, so shorter cards hug
                      // their own content rather than stretching to match
                      // the row's tallest item. `min-w-0` overrides the
                      // grid item's default `min-width: auto`, which would
                      // otherwise size the column to fit the truncated
                      // (nowrap) text's full unwrapped width and cause
                      // horizontal overflow/scrolling. Selection is
                      // indicated solely by the border/background
                      // treatment below (stories 17/18) - no separate
                      // checkbox glyph is overlaid on the tile.
                      className={`flex min-w-0 flex-col items-center gap-1 self-start rounded-standard border p-2 text-center hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 ${
                        isSelected
                          ? 'border-primary bg-neutral-800'
                          : 'border-neutral-700 bg-neutral-800'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- an
                      arbitrary provider-hosted image, not eligible for
                      next/image's fixed-domain optimization. */}
                      <img
                        src={resolveCardImageUrl(card.imageUrl)}
                        alt={card.name}
                        loading="lazy"
                        className="h-32 w-24 object-contain"
                      />
                      {/* `min-w-0` on the name lets it truncate instead of
                      forcing the row wider, while the local-number span
                      uses `shrink-0` so it's never itself truncated
                      away. */}
                      <span className="flex w-full min-w-0 items-baseline justify-center gap-1">
                        <span className="min-w-0 truncate text-caption">{card.name}</span>
                        {card.localNumber && (
                          <span className="shrink-0 text-caption text-neutral-500">
                            #{card.localNumber}
                          </span>
                        )}
                      </span>
                      {card.setName && (
                        <span className="w-full truncate text-caption text-neutral-500">
                          {card.setName}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
