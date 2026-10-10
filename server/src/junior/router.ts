import express, { type Request, type Router } from 'express';
import type { AppContext } from '../context';
import { listJuniorMessages, route, sendJuniorMessage } from '../practice';

const sessionId = (req: Request) => String(req.params.sessionId);

// The logic lives in server/src/practice/junior.ts.
export function juniorRouter(ctx: AppContext): Router {
  const { services } = ctx;
  const router = express.Router();

  router.get(
    '/:sessionId/messages',
    route(async (req, res) => {
      res.json(await listJuniorMessages(services, sessionId(req)));
    }),
  );

  router.post(
    '/:sessionId/messages',
    route(async (req, res) => {
      res.json(await sendJuniorMessage(services, sessionId(req), req.body));
    }),
  );

  return router;
}
