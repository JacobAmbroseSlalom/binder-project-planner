import {
  remapPhysicalPage,
  validatePageRearrangement,
  type PageRearrangement,
} from '@binder-project-planner/shared';
import { and, eq, isNotNull } from 'drizzle-orm';
import type { Router } from 'express';

import { art, binders, cards } from '../../database/schema.js';
import { lockedBinderConflictProblem } from '../../lockedBinderProblem.js';
import { serializeArt } from '../art/index.js';
import { serializeCard } from '../cards/index.js';

import { badRequestProblem, notFoundProblem } from './serialization.js';
import type { BindersRouteDeps } from './types.js';

// Story 65's page swap/move endpoint. Every placed card and art piece whose
// physical page changes under the shared remap is updated in one
// transaction; row and column never change.
export function registerPageSwapRoute(router: Router, deps: BindersRouteDeps): void {
  const { database } = deps;

  router.post('/binders/:binderId/page-swaps', (request, response) => {
    const { binderId } = request.params;
    const body = request.body as PageRearrangement;

    const binder = database.select().from(binders).where(eq(binders.id, binderId)).get();
    if (!binder) {
      response.status(404).type('application/problem+json').json(notFoundProblem(binderId));
      return;
    }

    if (binder.locked) {
      response.status(409).type('application/problem+json').json(lockedBinderConflictProblem());
      return;
    }

    const validationError = validatePageRearrangement(body, binder.pages);
    if (validationError) {
      response
        .status(400)
        .type('application/problem+json')
        .json(badRequestProblem(validationError));
      return;
    }

    const result = database.transaction((tx) => {
      const now = new Date().toISOString();

      const movedCards = tx
        .select()
        .from(cards)
        .where(and(eq(cards.binderId, binderId), isNotNull(cards.physicalPage)))
        .all()
        .map((row) => ({ row, newPage: remapPhysicalPage(row.physicalPage!, body) }))
        .filter(({ row, newPage }) => newPage !== row.physicalPage);

      // Unplace every moved card first so the second pass can't trip
      // `cards_binder_placement_unique`, which SQLite checks per statement.
      for (const { row } of movedCards) {
        tx.update(cards)
          .set({ physicalPage: null, row: null, column: null })
          .where(eq(cards.id, row.id))
          .run();
      }
      for (const { row, newPage } of movedCards) {
        tx.update(cards)
          .set({ physicalPage: newPage, row: row.row, column: row.column, updatedAt: now })
          .where(eq(cards.id, row.id))
          .run();
      }

      // Art has no placement unique index, so one pass is enough.
      const movedArt = tx
        .select()
        .from(art)
        .where(and(eq(art.binderId, binderId), isNotNull(art.physicalPage)))
        .all()
        .map((row) => ({ row, newPage: remapPhysicalPage(row.physicalPage!, body) }))
        .filter(({ row, newPage }) => newPage !== row.physicalPage);

      for (const { row, newPage } of movedArt) {
        tx.update(art)
          .set({ physicalPage: newPage, updatedAt: now })
          .where(eq(art.id, row.id))
          .run();
      }

      return {
        cards: movedCards.map(({ row, newPage }) =>
          serializeCard({ ...row, physicalPage: newPage, updatedAt: now }),
        ),
        art: movedArt.map(({ row, newPage }) =>
          serializeArt({ ...row, physicalPage: newPage, updatedAt: now }),
        ),
      };
    });

    response.status(200).json(result);
  });
}
