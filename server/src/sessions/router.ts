import path from 'node:path';
import express, { type NextFunction, type Response, type Router } from 'express';
import type { AppendEventsResponse, ClientEvent, ListSessionsResponse } from '@lp/shared';
import type { AppContext } from '../context';
import { EventValidationError, SessionClosedError, SessionNotFoundError } from './errors';
import { createSessionStore } from './store';

function statusFor(err: unknown): number | null {
  if (err instanceof EventValidationError) return 400;
  if (err instanceof SessionNotFoundError) return 404;
  if (err instanceof SessionClosedError) return 409;
  return null;
}

// Routes added in Wave 2 (create, get, end, …) are owned by integration — see docs/contracts.md.
export function sessionsRouter(ctx: AppContext): Router {
  const store = createSessionStore(path.join(ctx.config.dataDir, 'sessions'));
  const router = express.Router();

  function fail(err: unknown, res: Response, next: NextFunction): void {
    const status = statusFor(err);
    if (status === null) next(err);
    else res.status(status).json({ error: (err as Error).message });
  }

  router.get('/', async (_req, res, next) => {
    try {
      const sessions: ListSessionsResponse = await store.list();
      res.json(sessions);
    } catch (err) {
      fail(err, res, next);
    }
  });

  router.post('/:id/events', async (req, res, next) => {
    const events: unknown = (req.body as { events?: unknown } | undefined)?.events;
    if (!Array.isArray(events)) {
      res.status(400).json({ error: 'Body must be { events: [...] }' });
      return;
    }
    try {
      const id = String(req.params.id);
      const stored = await store.appendClient(id, events as ClientEvent[]);
      const last = stored.at(-1) ?? (await store.readEvents(id)).at(-1);
      const body: AppendEventsResponse = { accepted: stored.length, lastSeq: last?.seq ?? 0 };
      res.json(body);
    } catch (err) {
      fail(err, res, next);
    }
  });

  return router;
}
