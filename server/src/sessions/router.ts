import express, { type Request, type Router } from 'express';
import type { AppendEventsResponse, ClientEvent, ListSessionsResponse } from '@lp/shared';
import type { AppContext } from '../context';
import {
  appendClientEvents,
  createSession,
  endSession,
  getSessionView,
  readSessionFile,
  route,
  runSessionTests,
  saveSessionFile,
} from '../practice';

const sessionId = (req: Request) => String(req.params.id);

// The logic lives in server/src/practice/; these handlers only parse the request and send the result.
export function sessionsRouter(ctx: AppContext): Router {
  const { services } = ctx;
  const { store } = services;
  const router = express.Router();

  router.get(
    '/',
    route(async (_req, res) => {
      const sessions: ListSessionsResponse = await store.list();
      res.json(sessions);
    }),
  );

  router.post(
    '/',
    route(async (req, res) => {
      res.status(201).json(await createSession(services, req.body));
    }),
  );

  router.get(
    '/:id',
    route(async (req, res) => {
      res.json(await getSessionView(services, sessionId(req)));
    }),
  );

  router.get(
    '/:id/file',
    route(async (req, res) => {
      res.json(await readSessionFile(services, sessionId(req), req.query.path, 'workspace'));
    }),
  );

  router.get(
    '/:id/starter-file',
    route(async (req, res) => {
      res.json(await readSessionFile(services, sessionId(req), req.query.path, 'starter'));
    }),
  );

  router.put(
    '/:id/file',
    route(async (req, res) => {
      res.json(await saveSessionFile(services, sessionId(req), req.body));
    }),
  );

  router.post(
    '/:id/events',
    route(async (req, res) => {
      const events: unknown = (req.body as { events?: unknown } | undefined)?.events;
      if (!Array.isArray(events)) {
        res.status(400).json({ error: 'Body must be { events: [...] }' });
        return;
      }
      const id = sessionId(req);
      const stored = await appendClientEvents(services, id, events as ClientEvent[]);
      const last = stored.at(-1) ?? (await store.readEvents(id)).at(-1);
      const body: AppendEventsResponse = { accepted: stored.length, lastSeq: last?.seq ?? 0 };
      res.json(body);
    }),
  );

  router.post(
    '/:id/tests',
    route(async (req, res) => {
      res.json(await runSessionTests(services, sessionId(req)));
    }),
  );

  router.post(
    '/:id/end',
    route(async (req, res) => {
      res.json(await endSession(services, sessionId(req), req.body));
    }),
  );

  return router;
}
