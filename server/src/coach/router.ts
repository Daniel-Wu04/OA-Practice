import express, { type Request, type Router } from 'express';
import type { AppContext } from '../context';
import { listCoachMessages, route, sendCoachMessage } from '../practice';

const sessionId = (req: Request) => String(req.params.sessionId);

// The logic lives in server/src/practice/coach.ts.
export function coachRouter(ctx: AppContext): Router {
  const { services } = ctx;
  const router = express.Router();

  router.get(
    '/:sessionId/messages',
    route(async (req, res) => {
      res.json(await listCoachMessages(services, sessionId(req)));
    }),
  );

  router.post(
    '/:sessionId/messages',
    route(async (req, res) => {
      res.json(await sendCoachMessage(services, sessionId(req), req.body));
    }),
  );

  return router;
}
