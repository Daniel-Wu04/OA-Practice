import express, { type Request, type Router } from 'express';
import type { AppContext } from '../context';
import { getReport, gradeEndedSession, route, submitExplain } from '../practice';

const sessionId = (req: Request) => String(req.params.sessionId);

// The logic lives in server/src/practice/report.ts and grade.ts.
export function graderRouter(ctx: AppContext): Router {
  const { services } = ctx;
  const router = express.Router();

  router.get(
    '/:sessionId/report',
    route(async (req, res) => {
      res.json(await getReport(services, sessionId(req)));
    }),
  );

  router.post(
    '/:sessionId/explain',
    route(async (req, res) => {
      res.json(await submitExplain(services, sessionId(req), req.body));
    }),
  );

  router.post(
    '/:sessionId/grade',
    route(async (req, res) => {
      res.json(await gradeEndedSession(services, sessionId(req)));
    }),
  );

  return router;
}
