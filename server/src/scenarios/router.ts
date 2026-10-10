import express, { type Router } from 'express';
import type { ListScenariosResponse } from '@lp/shared';
import type { AppContext } from '../context';
import { listScenarios } from './catalog';

export function scenariosRouter(ctx: AppContext): Router {
  const router = express.Router();

  router.get('/', async (_req, res) => {
    const items: ListScenariosResponse = await listScenarios(ctx.services.scenariosDir);
    res.json(items);
  });

  return router;
}
