import fs from 'node:fs/promises';
import path from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { expect } from 'vitest';
import type { HintsFile, OpenHintResponse, TestRunResult } from '@lp/shared';
import { addToy } from './helpers';

// Real toy test ids (the same list the validator tests use).
export const POST_201 = 'tests/tasks.test.js > tasks API POST /tasks creates a task and returns 201';
export const GET_BY_ID = 'tests/tasks.test.js > tasks API GET /tasks/:id returns the task';
export const NO_TITLE = 'tests/tasks.hidden.test.js > tasks API (hidden) POST /tasks without a title returns 400';

/** Three ladders: two bugs with a visible test, one checked only by a hidden test. Every text is unique. */
export const LEARN_HINTS: HintsFile = {
  schemaVersion: 1,
  bugs: [
    {
      id: 'wrong-status-on-create',
      topic: 'rest-contracts',
      hints: [
        'Nudge one: compare the status the create test expects with the one the handler sends.',
        'Where one: the create handler in src/app.js never sets a status of its own.',
        'Fix one: chain the created status onto the response before sending the body.',
      ],
      tests: [POST_201],
    },
    {
      id: 'string-id-lookup',
      topic: 'types-coercion',
      hints: [
        'Nudge two: route params always arrive as text.',
        'Where two: the lookup in the single-task route compares with strict equality.',
        'Fix two: turn the param into a number before the lookup.',
      ],
      tests: [GET_BY_ID],
    },
    {
      id: 'missing-title-validation',
      topic: 'validation-guards',
      hints: [
        'Nudge three: what should happen when a client leaves out a field?',
        'Where three: the create handler trusts whatever body arrives.',
        'Fix three: refuse a blank or absent title with a client-error status.',
      ],
      tests: [NO_TITLE],
    },
  ],
};

/** The authored ids: they name the bugs, so they must never leave the server (the client sees `bug-<n>`). */
export const AUTHORED_IDS = LEARN_HINTS.bugs.map((b) => b.id);

export const LEARN_TOPICS = ['rest-contracts', 'types-coercion', 'validation-guards'];

/** A learning copy of the toy: manifest `kind: 'learning'` with topics, and `hints.json` at the scenario root. */
export async function addLearningToy(dataDir: string, id = 'toy-learn', hints: unknown = LEARN_HINTS): Promise<string> {
  const dir = await addToy(dataDir, id, (m) => {
    m.kind = 'learning';
    m.topics = LEARN_TOPICS;
  });
  await fs.writeFile(path.join(dir, 'hints.json'), `${JSON.stringify(hints, null, 2)}\n`);
  return dir;
}

/**
 * A practice copy of the toy (manifest `kind: 'practice'`, with topics like the real practice scenarios) and
 * `hints.json` at the scenario root, for Practice mode's Hints tab (D42). The default toy has no hints.json.
 */
export async function addPracticeToy(dataDir: string, id = 'toy-practice', hints: unknown = LEARN_HINTS): Promise<string> {
  const dir = await addToy(dataDir, id, (m) => {
    m.kind = 'practice';
    m.topics = LEARN_TOPICS;
  });
  await fs.writeFile(path.join(dir, 'hints.json'), `${JSON.stringify(hints, null, 2)}\n`);
  return dir;
}

/** A completed run result; ids in `failing` fail, ids in `passing` pass. */
export function runResult(passing: string[], failing: string[]): TestRunResult {
  const test = (id: string, status: 'passed' | 'failed') => ({
    id,
    file: id.slice(0, id.indexOf(' > ')),
    name: id.slice(id.indexOf(' > ') + 3),
    status,
  });
  return {
    completed: true,
    timedOut: false,
    passed: passing.length,
    failed: failing.length,
    skipped: 0,
    total: passing.length + failing.length,
    durationMs: 10,
    tests: [...passing.map((id) => test(id, 'passed')), ...failing.map((id) => test(id, 'failed'))],
    suiteErrors: [],
    output: '',
  };
}

export async function openHintOk(app: Express, id: string, target: 'scenario' | 'planted', bugId: string): Promise<OpenHintResponse> {
  const res = await request(app).post(`/api/learn/${id}/hints`).send({ target, bugId });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as OpenHintResponse;
}
