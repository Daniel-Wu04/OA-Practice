import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertToyInstalled,
  createSession,
  eventsOf,
  makeApp,
  removeTmpDirs,
  RUN_TIMEOUT,
  toyFile,
  workspacePath,
} from './helpers';

beforeAll(assertToyInstalled);
afterAll(removeTmpDirs);

const UNSAFE = ['../x', 'node_modules/jest/package.json', '.hidden', '/etc/hosts', 'src/link.js', 'src/../README.md', ''];

describe('workspace path safety', () => {
  it('refuses unsafe paths with 400 and missing files with 404', async () => {
    const test = await makeApp();
    const { app, dataDir } = test;
    const id = (await createSession(app)).summary.sessionId;
    // A symlink inside the workspace that points outside it.
    const outside = path.join(dataDir, 'outside.js');
    await fs.writeFile(outside, 'secret outside the workspace\n');
    await fs.symlink(outside, workspacePath(test, id, 'src/link.js'));
    await fs.writeFile(workspacePath(test, id, '.hidden'), 'dotfile\n');

    for (const p of UNSAFE) {
      const get = await request(app).get(`/api/sessions/${id}/file`).query({ path: p });
      expect(get.status, `GET ${p}`).toBe(400);
      expect(typeof get.body.error).toBe('string');
      const put = await request(app).put(`/api/sessions/${id}/file`).send({ path: p, content: 'x' });
      expect(put.status, `PUT ${p}`).toBe(400);
    }
    expect(await fs.readFile(outside, 'utf8')).toBe('secret outside the workspace\n');

    expect((await request(app).get(`/api/sessions/${id}/file`)).status).toBe(400);
    for (const p of ['src/nope.js', 'src']) {
      expect((await request(app).get(`/api/sessions/${id}/file`).query({ path: p })).status, p).toBe(404);
    }
    expect((await request(app).put(`/api/sessions/${id}/file`).send({ path: 'src/new.js', content: 'x' })).status).toBe(404);

    const starter = (p: string) => request(app).get(`/api/sessions/${id}/starter-file`).query({ path: p });
    expect((await starter('../reference/src/app.js')).status).toBe(400);
    expect((await starter('../notes.md')).status).toBe(400);
    expect((await starter('node_modules/jest/package.json')).status).toBe(400);
    expect((await starter('src/nope.js')).status).toBe(404);
  });

  it('refuses read-only files with 403 and logs readonly_violation', async () => {
    const test = await makeApp();
    const { app } = test;
    const id = (await createSession(app)).summary.sessionId;

    const readme = await request(app).put(`/api/sessions/${id}/file`).send({ path: 'README.md', content: 'hacked' });
    expect(readme.status).toBe(403);
    expect(readme.body.error).toMatch(/read-only/);
    const testFile = await request(app)
      .put(`/api/sessions/${id}/file`)
      .send({ path: 'tests/tasks.test.js', content: 'test.skip()' });
    expect(testFile.status).toBe(403);
    expect(await fs.readFile(workspacePath(test, id, 'README.md'), 'utf8')).toBe(await toyFile('starter/README.md'));

    const violations = (await eventsOf(test, id)).filter((e) => e.type === 'readonly_violation');
    expect(violations.map((e) => e.type === 'readonly_violation' && e.path)).toEqual(['README.md', 'tests/tasks.test.js']);

    // On a case-insensitive disk (macOS default) a case variant still maps to the read-only file.
    const caseInsensitive = await fs.stat(workspacePath(test, id, 'readme.md')).then(
      () => true,
      () => false,
    );
    if (caseInsensitive) {
      const variant = await request(app).put(`/api/sessions/${id}/file`).send({ path: 'readme.md', content: 'hacked' });
      expect(variant.status).toBe(403);
      expect((await eventsOf(test, id)).at(-1)).toMatchObject({ type: 'readonly_violation', path: 'README.md' });
    }

    const file = await request(app).get(`/api/sessions/${id}/file`).query({ path: 'README.md' });
    expect(file.body).toMatchObject({ path: 'README.md', readOnly: true });
  });

  it('validates the saved content', async () => {
    const { app } = await makeApp();
    const id = (await createSession(app)).summary.sessionId;
    const put = (body: object) => request(app).put(`/api/sessions/${id}/file`).send(body);
    expect((await put({ path: 'src/app.js' })).status).toBe(400);
    expect((await put({ path: 'src/app.js', content: 42 })).status).toBe(400);
    expect((await put({ path: 'src/app.js', content: 'x'.repeat(1024 * 1024 + 1) })).status).toBe(413);
    expect((await put({ path: 'src/app.js', content: 'x'.repeat(1024 * 1024) })).status).toBe(200);
  });

  it('refuses unsafe junior context files', async () => {
    const test = await makeApp();
    const { app, provider } = test;
    const id = (await createSession(app)).summary.sessionId;
    const send = (contextFiles: string[]) =>
      request(app).post(`/api/junior/${id}/messages`).send({ text: 'Look at this', contextFiles });
    expect((await send(['../reference/src/app.js'])).status).toBe(400);
    expect((await send(['node_modules/jest/package.json'])).status).toBe(400);
    expect((await send(['src/nope.js'])).status).toBe(404);
    expect(provider.calls).toHaveLength(0);
    expect((await eventsOf(test, id)).some((e) => e.type === 'ai_prompt')).toBe(false);
  });

  it(
    'refuses saves after the session has ended',
    async () => {
      const test = await makeApp();
      const { app } = test;
      const id = (await createSession(app)).summary.sessionId;
      expect((await request(app).post(`/api/sessions/${id}/end`).send({ reason: 'abandoned' })).status).toBe(200);
      const put = await request(app).put(`/api/sessions/${id}/file`).send({ path: 'src/app.js', content: 'late' });
      expect(put.status).toBe(409);
      expect(await fs.readFile(workspacePath(test, id, 'src/app.js'), 'utf8')).toBe(await toyFile('starter/src/app.js'));
      // Reading still works after the end.
      expect((await request(app).get(`/api/sessions/${id}/file`).query({ path: 'src/app.js' })).status).toBe(200);
    },
    RUN_TIMEOUT,
  );
});
