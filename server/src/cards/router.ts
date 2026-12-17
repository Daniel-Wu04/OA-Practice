import express, { type Router } from 'express';
import { isCardId, type CardMark } from '@lp/shared';
import type { AppContext } from '../context';
import { route } from '../practice';
import { badRequest, isRecord } from '../practice/errors';

// The card id is only a URL segment and a JSON key here: never part of a file name or a command.
export function cardsRouter(ctx: AppContext): Router {
  const { services } = ctx;
  const router = express.Router();

  router.get(
    '/progress',
    route(async (_req, res) => {
      res.json(await services.cards.read());
    }),
  );

  router.put(
    '/progress/:cardId',
    route(async (req, res) => {
      const cardId = String(req.params.cardId);
      if (!isCardId(cardId)) throw badRequest('Invalid card id');
      const body: Record<string, unknown> = isRecord(req.body) ? req.body : {};
      const { mode, correct } = body;
      if (mode !== 'study' && mode !== 'quiz') throw badRequest("mode must be 'study' or 'quiz'");
      if (typeof correct !== 'boolean') throw badRequest('correct must be true or false');
      const mark: CardMark = { correct, mode, at: services.now().toISOString() };
      await services.cards.save(cardId, mark);
      res.json(mark);
    }),
  );

  return router;
}
