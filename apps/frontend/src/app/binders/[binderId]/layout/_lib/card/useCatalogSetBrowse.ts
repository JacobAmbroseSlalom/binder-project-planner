'use client';

import {
  CARD_SEARCH_INCLUDE_TCG_POCKET_DEFAULT,
  CARD_SEARCH_LANGUAGE_DEFAULT,
} from '@binder-project-planner/shared';
import { useEffect, useMemo, useState } from 'react';

import {
  listCatalogSetCards,
  listCatalogSets,
  type CardSearchLanguage,
  type CardSearchProvider,
  type CatalogSet,
  type TcgDexCatalogCard,
} from '@/lib/api';
import { toProblemDetailsInfo, useDelayedLoading, useToastContext } from '@/shared/feedback';
import type { CatalogSetComboboxStatus } from '@/shared/forms';

// Fixed toast id for set-list failures (story 64), so a retry replaces this
// operation's own toast rather than stacking a new one.
const CATALOG_SETS_TOAST_ID = 'card-catalog-sets';

// The set list's request lifecycle, driving the set dropdown's disabled,
// loading, and inline-Retry states - the same type the shared
// `CatalogSetCombobox` accepts.
export type CatalogSetListStatus = CatalogSetComboboxStatus;

// Owns story 64's set browsing for both card pickers: loading the chosen
// provider's set list when set mode is active, loading a selected set's
// cards once per selection, and the client-side "Filter cards" box.
// Composed by `useCardCatalogSearch`, which feeds `filteredCards` into the
// same virtualized results grid that card-name search uses.
//
// Request rules (story 64): the set list is fetched only while `enabled`
// (set mode) - never in advance when the picker opens - and again whenever
// the provider or a story 41 toggle changes; a set's cards are fetched
// once per selection; the filter never triggers a request. Leaving set
// mode, changing a toggle, or picking a different set aborts any in-flight
// request so only the latest one can publish results.
export function useCatalogSetBrowse({
  enabled,
  cardSearchProvider,
  cardSearchLanguage,
  includeTcgPocket,
  cardsToastId,
}: {
  enabled: boolean;
  cardSearchProvider: CardSearchProvider;
  cardSearchLanguage: CardSearchLanguage;
  includeTcgPocket: boolean;
  // Set-cards failures reuse card-name search's failed toast (story 64:
  // "the same ... failed-search toast"), so the caller passes its id in.
  cardsToastId: string;
}) {
  const { markFailed, dismiss } = useToastContext();

  // pokemontcg.io ignores both story 41 toggles, so they're pinned to their
  // defaults for it - otherwise flipping a (hidden) toggle would needlessly
  // reload the set list and clear the selection.
  const isTcgDex = cardSearchProvider === 'tcgdex';
  const effectiveLanguage = isTcgDex ? cardSearchLanguage : CARD_SEARCH_LANGUAGE_DEFAULT;
  const effectiveIncludeTcgPocket = isTcgDex
    ? includeTcgPocket
    : CARD_SEARCH_INCLUDE_TCG_POCKET_DEFAULT;

  // Identifies the set list currently wanted, or `null` outside set mode.
  // Set IDs and names differ between languages (e.g. `base1` vs `PMCG1`)
  // and providers, so whenever this changes the selection can't carry over.
  const setListKey = enabled
    ? `${cardSearchProvider}|${effectiveLanguage}|${effectiveIncludeTcgPocket}`
    : null;

  const [sets, setSets] = useState<CatalogSet[]>([]);
  // Starts as `loading` when the picker opens already in set mode (the
  // mode is retained across reopens), so the dropdown is disabled until the
  // first load lands.
  const [setListStatus, setSetListStatus] = useState<CatalogSetListStatus>(
    enabled ? 'loading' : 'idle',
  );
  // Bumped by the dropdown's inline Retry button to re-run the set-list
  // effect below without an imperative reload function.
  const [setListRetryToken, setSetListRetryToken] = useState(0);

  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [setCards, setSetCards] = useState<TcgDexCatalogCard[]>([]);
  const [isLoadingCards, setIsLoadingCards] = useState(false);
  // Whether the selected set's cards have finished loading successfully -
  // gates the shared no-results message the same way card-name search's
  // `hasCompletedSearch` does, so it never shows before or during a load.
  const [hasLoadedCards, setHasLoadedCards] = useState(false);
  const [filterText, setFilterText] = useState('');

  // Resets everything whenever `setListKey` changes - entering or leaving
  // set mode, or changing the provider or a story 41 toggle - so the set
  // list reloads and the selected set, its cards, and the filter clear.
  // This uses React's "adjust state while rendering when an input changes"
  // pattern rather than an effect, which would trip React Compiler's
  // `react-hooks/set-state-in-effect` rule and render stale state once.
  const [previousSetListKey, setPreviousSetListKey] = useState(setListKey);
  if (setListKey !== previousSetListKey) {
    setPreviousSetListKey(setListKey);
    setSets([]);
    setSetListStatus(setListKey === null ? 'idle' : 'loading');
    setSelectedSetId(null);
    setSetCards([]);
    setIsLoadingCards(false);
    setHasLoadedCards(false);
    setFilterText('');
  }

  const showSetListLoading = useDelayedLoading(setListStatus === 'loading');
  const showCardsLoading = useDelayedLoading(isLoadingCards);

  // Loads the set list while set mode is active, and again on Retry. The
  // `loading` status itself is set by the reset above or `retrySetList`,
  // so this effect only performs the request and records its outcome.
  // Cleanup aborts it when set mode ends or a toggle changes.
  useEffect(() => {
    if (!enabled) return;

    const controller = new AbortController();
    listCatalogSets(
      cardSearchProvider,
      effectiveLanguage,
      effectiveIncludeTcgPocket,
      controller.signal,
    )
      .then((catalogSets) => {
        setSets(catalogSets);
        setSetListStatus('loaded');
        dismiss(CATALOG_SETS_TOAST_ID);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setSetListStatus('failed');
        markFailed(CATALOG_SETS_TOAST_ID, toProblemDetailsInfo(error));
      });

    return () => {
      controller.abort();
    };
  }, [
    enabled,
    cardSearchProvider,
    effectiveLanguage,
    effectiveIncludeTcgPocket,
    setListRetryToken,
    markFailed,
    dismiss,
  ]);

  // Loads the selected set's cards, once per selection. The loading flags
  // are set by `selectSet`, so this effect only performs the request.
  // Deliberately not keyed on `filterText`: the filter only narrows
  // already-loaded cards. Cleanup aborts it when a different set is picked,
  // set mode ends, or a toggle changes.
  useEffect(() => {
    if (!enabled || selectedSetId === null) return;

    const controller = new AbortController();
    listCatalogSetCards(selectedSetId, cardSearchProvider, effectiveLanguage, controller.signal)
      .then(({ results }) => {
        setSetCards(results);
        setIsLoadingCards(false);
        setHasLoadedCards(true);
        dismiss(cardsToastId);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setIsLoadingCards(false);
        markFailed(cardsToastId, toProblemDetailsInfo(error));
      });

    return () => {
      controller.abort();
    };
  }, [
    enabled,
    selectedSetId,
    cardSearchProvider,
    effectiveLanguage,
    cardsToastId,
    markFailed,
    dismiss,
  ]);

  // The "Filter cards" box: a case-insensitive partial match on card name
  // over the already-loaded cards, keeping the backend's card-number order.
  // Purely client-side - it must never cause a request (story 64).
  const filteredCards = useMemo(() => {
    const needle = filterText.trim().toLocaleLowerCase();
    if (needle === '') return setCards;
    return setCards.filter((card) => card.name.toLocaleLowerCase().includes(needle));
  }, [setCards, filterText]);

  // True when the selected set lists cards but the provider returned none
  // that can be shown - the backend drops cards without an image, since a
  // card can't be created without one (e.g. TCGdex's "Celebrations Classic
  // Collection" has no images at all). Lets the picker explain why the set
  // looks empty and suggest the other source, instead of the generic
  // no-results message. Compared against the unfiltered cards, so an empty
  // filter match still gets the normal message.
  const selectedSet = sets.find((set) => set.providerSetId === selectedSetId) ?? null;
  const hasNoCardImages =
    hasLoadedCards && setCards.length === 0 && (selectedSet?.cardCount ?? 0) > 0;

  // Picks a set from the dropdown. Picking a different set clears the
  // filter and the previous set's cards and starts the new set's loading
  // state (the effect above then fetches it); re-picking the current set is
  // a no-op so it never refetches. `null` clears the selection.
  function selectSet(setId: string | null) {
    if (setId === selectedSetId) return;
    setFilterText('');
    setSelectedSetId(setId);
    setSetCards([]);
    setHasLoadedCards(false);
    setIsLoadingCards(setId !== null);
  }

  // The dropdown's inline Retry button after a failed set-list load.
  function retrySetList() {
    setSetListStatus('loading');
    setSetListRetryToken((token) => token + 1);
  }

  // Clears the "Filter cards" text after a successful Add More (story 64),
  // so the full set shows again for the next pick. The selected set and its
  // already-loaded cards stay, so a user working through one set keeps
  // their place without another request.
  function resetSelection() {
    setFilterText('');
  }

  return {
    sets,
    setListStatus,
    showSetListLoading,
    retrySetList,
    resetSelection,
    selectedSetId,
    selectSet,
    filterText,
    setFilterText,
    filteredCards,
    hasLoadedCards,
    hasNoCardImages,
    showCardsLoading,
  };
}
