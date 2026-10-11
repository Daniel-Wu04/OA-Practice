import express, { type Router } from 'express';
import type { AppContext } from '../context';
import { getRoadmap, route } from '../practice';

// The logic lives in server/src/practice/roadmap.ts.
export function roadmapRouter(ctx: AppContext): Router {
  const { services } = ctx;
  const router = express.Router();

  router.get(
    '/',
    route(async (_req, res) => {
      res.json(await getRoadmap(services));
    }),
  );

  return router;
}
