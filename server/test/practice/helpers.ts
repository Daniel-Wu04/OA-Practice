import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import request from 'supertest';
import { expect } from 'vitest';
import type { SessionEvent, SessionView } from '@lp/shared';
import { createApp } from '../../src/app';
import { loadConfig, type Config } from '../../src/config';
import { createServices, type PracticeServices } from '../../src/practice';
import { FakeProvider } from '../../src/providers';

export const TOY_DIR = fileURLToPath(new URL('../../../fixtures/scenarios/toy', import.meta.url));
export const TOY_MODULES = path.join(TOY_DIR, 'starter', 'node_modules');
/** Per-test timeout for tests that run the real Jest. */
export const RUN_TIMEOUT = 60_000;

export const toyFile = (rel: string) => fs.readFile(path.join(TOY_DIR, rel), 'utf8');

/** A scripted reply with one js block; with rng = () => 0 the injector swaps its 201. */
export const REPLY = [
  'Here is a POST handler that sets the status:',
  '',
  '```js',
  "app.post('/tasks', (req, res) => {",
  '  const body = { title: req.body.title };',
  '  res.status(201).json(repo.create(body));',
  '});',
  '```',
].join('\n');

const tmpDirs: string[] = [];

export async function removeTmpDirs(): Promise<void> {
  await Promise.all(tmpDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })));
}

export async function assertToyInstalled(): Promise<void> {
  const ok = await fs.stat(path.join(TOY_MODULES, 'jest', 'bin', 'jest.js')).then(
    () => true,
    () => false,
  );
  if (!ok) throw new Error('Toy scenario dependencies are missing: run pnpm fixtures:install');
}

type Manifest = Record<string, unknown> & { stages: Record<string, unknown>[] };

/**
 * Copies the toy scenario to `<dataDir>/scenarios/<id>` without node_modules, then (unless `linkModules`
 * is false) symlinks starter/node_modules to the real toy install so the real runner works.
 */
export async function addToy(
  dataDir: string,
  id = 'toy',
  edit?: (manifest: Manifest) => void,
  { linkModules = true } = {},
): Promise<string> {
  const dir = path.join(dataDir, 'scenarios', id);
  await fs.cp(TOY_DIR, dir, { recursive: true, filter: (src) => path.basename(src) !== 'node_modules' });
  if (linkModules) await fs.symlink(TOY_MODULES, path.join(dir, 'starter', 'node_modules'), 'dir');
  const manifestPath = path.join(dir, 'scenario.json');
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8')) as Manifest;
  manifest.id = id;
  edit?.(manifest);
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return dir;
}

export interface TestApp {
  app: Express;
  services: PracticeServices;
  provider: FakeProvider;
  dataDir: string;
}

/** A temp data dir holding a toy copy, and an app on a scripted FakeProvider with rng = () => 0. */
export async function makeApp(provider = new FakeProvider([REPLY])): Promise<TestApp> {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lp-practice-test-'));
  tmpDirs.push(dataDir);
  await addToy(dataDir);
  const config: Config = { ...loadConfig({}), port: 0, dataDir };
  const services = createServices(config, { provider, rng: () => 0 });
  return { app: createApp({ config, services }), services, provider, dataDir };
}

export async function createSession(app: Express, body: object = { scenarioId: 'toy' }): Promise<SessionView> {
  const res = await request(app).post('/api/sessions').send(body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return (res.body as { session: SessionView }).session;
}

export async function eventsOf(test: TestApp, sessionId: string): Promise<SessionEvent[]> {
  return test.services.store.readEvents(sessionId);
}

export async function rawEvents(test: TestApp, sessionId: string): Promise<string> {
  return fs.readFile(path.join(test.services.store.dir(sessionId), 'events.jsonl'), 'utf8');
}

export function workspacePath(test: TestApp, sessionId: string, rel = ''): string {
  return path.join(test.services.store.dir(sessionId), 'workspace', rel);
}

/** The starter's app.js with the POST handler answering 201 (fixes 1 of the 3 failing visible tests). */
export async function fixedApp(): Promise<string> {
  const starter = await toyFile('starter/src/app.js');
  const fixed = starter.replace(
    'repo.create({ title: req.body.title });\n  res.json(task);',
    'repo.create({ title: req.body.title });\n  res.status(201).json(task);',
  );
  expect(fixed).not.toBe(starter);
  return fixed;
}
