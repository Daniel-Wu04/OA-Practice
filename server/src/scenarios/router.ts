import path from 'node:path';
import express, { type Router } from 'express';
import type { ListScenariosResponse } from '@lp/shared';
import type { AppContext } from '../context';
import { listScenarios } from './catalog';

export function scenariosRouter(ctx: AppContext): Router {
  const router = express.Router();

  router.get('/', async (_req, res) => {
    const items: ListScenariosResponse = await listScenarios(path.join(ctx.config.dataDir, 'scenarios'));
    res.json(items);
  });

  return router;
}
