'use client';

import { useMemo } from 'react';

import type { Art, Binder, BinderPreviewArt, BinderPreviewCard, Card } from '@/lib/api';
import { PreviewSide } from '@/shared/preview/PreviewSide';

// Story 65's read-only preview of one swap/move selection: a single side,
// or a two-page spread's left and right. Reuses the home-page preview's `PreviewSide`.
export function PageSwapPreview({
  binder,
  cards,
  art,
  physicalPages,
  label,
}: {
  binder: Binder;
  cards: Card[];
  art: Art[];
  // One page in Side mode, or a spread's `[left, right]` in Spread mode.
  physicalPages: number[];
  label: string;
}) {
  const slotAspectRatio =
    (binder.widthPerSlot + binder.widthBase) / (binder.heightPerSlot + binder.heightBase);

  // `PreviewSide` takes the home-page preview's minimal shapes, so placed
  // items on the shown pages are flattened into them.
  const previewCards = useMemo<BinderPreviewCard[]>(
    () =>
      cards.flatMap(({ placement, imageUrl }) =>
        placement.physicalPage !== null &&
        placement.row !== null &&
        placement.column !== null &&
        physicalPages.includes(placement.physicalPage)
          ? [
              {
                physicalPage: placement.physicalPage,
                row: placement.row,
                column: placement.column,
                imageUrl,
              },
            ]
          : [],
      ),
    [cards, physicalPages],
  );

  const previewArt = useMemo<BinderPreviewArt[]>(
    () =>
      art.flatMap(({ placement, ...item }) =>
        placement.physicalPage !== null &&
        placement.row !== null &&
        placement.column !== null &&
        physicalPages.includes(placement.physicalPage)
          ? [
              {
                physicalPage: placement.physicalPage,
                row: placement.row,
                column: placement.column,
                widthSlots: item.widthSlots,
                heightSlots: item.heightSlots,
                imageUrl: item.imageUrl,
                imageRotationDegrees: item.imageRotationDegrees,
                focalX: item.focalX,
                focalY: item.focalY,
                scaleX: item.scaleX,
                scaleY: item.scaleY,
                borderColor: item.borderColor,
                borderRadius: item.borderRadius,
                borderWidth: item.borderWidth,
              },
            ]
          : [],
      ),
    [art, physicalPages],
  );

  return (
    <figure className="flex min-w-0 flex-1 flex-col gap-2">
      <figcaption className="text-caption font-bold">{label}</figcaption>
      <div className="flex h-40 items-center justify-center gap-0.5 rounded-standard bg-background p-2">
        {physicalPages.map((physicalPage) => (
          <PreviewSide
            key={physicalPage}
            width={binder.width}
            height={binder.height}
            physicalPage={physicalPage}
            slotAspectRatio={slotAspectRatio}
            cards={previewCards}
            art={previewArt}
            binder={binder}
          />
        ))}
      </div>
    </figure>
  );
}
