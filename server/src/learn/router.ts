import express, { type Request, type Router } from 'express';
import type { AppContext } from '../context';
import { getLearnState, openHint, route } from '../practice';

const sessionId = (req: Request) => String(req.params.sessionId);

// The logic lives in server/src/practice/learn.ts.
export function learnRouter(ctx: AppContext): Router {
  const { services } = ctx;
  const router = express.Router();

  router.get(
    '/:sessionId',
    route(async (req, res) => {
      res.json(await getLearnState(services, sessionId(req)));
    }),
  );

  router.post(
    '/:sessionId/hints',
    route(async (req, res) => {
      res.json(await openHint(services, sessionId(req), req.body));
    }),
  );

  return router;
}
