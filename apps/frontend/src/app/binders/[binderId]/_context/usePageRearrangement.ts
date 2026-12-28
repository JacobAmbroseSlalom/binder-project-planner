'use client';

import { remapPhysicalPage, type PageRearrangement } from '@binder-project-planner/shared';
import { useCallback, type Dispatch, type SetStateAction } from 'react';

import { rearrangeBinderPages, type Art, type Card, type PlacementCoordinates } from '@/lib/api';
import { useSaveStatusToast } from '@/shared/feedback';

import { isLockedBinderConflict } from './lockedBinderConflict';

// Returns the remapped placement, or `null` when the item doesn't move.
function remapPlacement(
  placement: PlacementCoordinates,
  rearrangement: PageRearrangement,
): PlacementCoordinates | null {
  if (placement.physicalPage === null) return null;
  const physicalPage = remapPhysicalPage(placement.physicalPage, rearrangement);
  return physicalPage === placement.physicalPage ? null : { ...placement, physicalPage };
}

// Story 65's page swap/move mutation. Shares the binder's single
// movement-in-flight flag with card/art moves so they never overlap.
export function usePageRearrangement({
  binderId,
  cards,
  art,
  setCards,
  setArt,
  isMovePending,
  setIsMovePending,
  recordPageRearrangement,
  retry,
}: {
  binderId: string;
  cards: Card[];
  art: Art[];
  setCards: Dispatch<SetStateAction<Card[]>>;
  setArt: Dispatch<SetStateAction<Art[]>>;
  isMovePending: boolean;
  setIsMovePending: Dispatch<SetStateAction<boolean>>;
  recordPageRearrangement: (rearrangement: PageRearrangement) => void;
  retry: () => void;
}) {
  const { start } = useSaveStatusToast();

  // Optimistically applies the swap/move, then reconciles with the backend's
  // returned records or restores every affected item's prior placement.
  // Resolves `true` on success so the caller can navigate to B's spread.
  const rearrangePages = useCallback(
    async (rearrangement: PageRearrangement): Promise<boolean> => {
      if (isMovePending) return false;

      const previousCardPlacements = new Map<string, PlacementCoordinates>();
      const nextCardPlacements = new Map<string, PlacementCoordinates>();
      for (const card of cards) {
        const next = remapPlacement(card.placement, rearrangement);
        if (!next) continue;
        previousCardPlacements.set(card.id, card.placement);
        nextCardPlacements.set(card.id, next);
      }

      const previousArtPlacements = new Map<string, PlacementCoordinates>();
      const nextArtPlacements = new Map<string, PlacementCoordinates>();
      for (const artItem of art) {
        const next = remapPlacement(artItem.placement, rearrangement);
        if (!next) continue;
        previousArtPlacements.set(artItem.id, artItem.placement);
        nextArtPlacements.set(artItem.id, next);
      }

      const applyPlacements = (
        cardPlacements: Map<string, PlacementCoordinates>,
        artPlacements: Map<string, PlacementCoordinates>,
      ) => {
        setCards((previous) =>
          previous.map((card) => {
            const placement = cardPlacements.get(card.id);
            return placement ? { ...card, placement } : card;
          }),
        );
        setArt((previous) =>
          previous.map((artItem) => {
            const placement = artPlacements.get(artItem.id);
            return placement ? { ...artItem, placement } : artItem;
          }),
        );
      };

      applyPlacements(nextCardPlacements, nextArtPlacements);
      setIsMovePending(true);
      const toast = start(`rearrange-pages-${binderId}`);

      try {
        const result = await rearrangeBinderPages(binderId, rearrangement);
        const updatedCardsById = new Map(result.cards.map((card) => [card.id, card]));
        const updatedArtById = new Map(result.art.map((artItem) => [artItem.id, artItem]));
        setCards((previous) => previous.map((card) => updatedCardsById.get(card.id) ?? card));
        setArt((previous) => previous.map((artItem) => updatedArtById.get(artItem.id) ?? artItem));
        recordPageRearrangement(rearrangement);
        toast.markSaved();
        return true;
      } catch (error) {
        applyPlacements(previousCardPlacements, previousArtPlacements);
        toast.markFailed(error);
        if (isLockedBinderConflict(error)) retry();
        return false;
      } finally {
        setIsMovePending(false);
      }
    },
    [
      art,
      binderId,
      cards,
      isMovePending,
      recordPageRearrangement,
      retry,
      setArt,
      setCards,
      setIsMovePending,
      start,
    ],
  );

  return { rearrangePages };
}
