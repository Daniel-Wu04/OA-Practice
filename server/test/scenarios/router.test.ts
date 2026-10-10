import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import type { ListScenariosResponse } from '@lp/shared';
import { loadConfig } from '../../src/config';
import { createServices } from '../../src/practice';
import { scenariosRouter } from '../../src/scenarios/router';
import { makeToyRoot, removeTmpDirs } from './helpers';

afterEach(removeTmpDirs);

function appFor(dataDir: string) {
  const app = express();
  const config = { ...loadConfig({}), port: 0, dataDir };
  app.use('/api/scenarios', scenariosRouter({ config, services: createServices(config) }));
  return app;
}

describe('GET /api/scenarios', () => {
  it('lists the valid toy scenario and an invalid folder', async () => {
    const { tmp, scenariosDir } = await makeToyRoot();
    await fs.mkdir(path.join(scenariosDir, 'broken'));
    await fs.writeFile(path.join(scenariosDir, 'broken', 'scenario.json'), '{ nope');

    const res = await request(appFor(tmp)).get('/api/scenarios');
    expect(res.status).toBe(200);
    const body = res.body as ListScenariosResponse;
    expect(body.map((i) => i.id)).toEqual(['broken', 'toy']);
    expect(body.find((i) => i.id === 'toy')).toMatchObject({ valid: true, title: 'Toy: tasks API', stageCount: 1 });
    expect(body.find((i) => i.id === 'broken')).toMatchObject({ valid: false });
    expect(body.find((i) => i.id === 'broken')?.problem).toBeTruthy();
  });

  it('returns [] when the data directory has no scenarios folder', async () => {
    const { tmp } = await makeToyRoot();
    const res = await request(appFor(path.join(tmp, 'empty-data-dir'))).get('/api/scenarios');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});
