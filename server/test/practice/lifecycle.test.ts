import fs from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ClientEvent,
  EndSessionResponse,
  FileContentResponse,
  JuniorMessageView,
  ReportResponse,
  SendJuniorMessageResponse,
  SessionView,
  TestRunResult,
} from '@lp/shared';
import { explainFlaw } from '../../src/practice/flawExplain';
import {
  assertToyInstalled,
  createSession,
  eventsOf,
  fixedApp,
  makeApp,
  rawEvents,
  removeTmpDirs,
  RUN_TIMEOUT,
  toyFile,
  workspacePath,
} from './helpers';

beforeAll(assertToyInstalled);
afterAll(removeTmpDirs);

// Text that only the hidden tests, the reference and notes.md contain.
const SECRETS = ['tasks API (hidden)', 'Number(req.params.id)', 'planted bugs'];

function expectNoSecrets(text: string): void {
  for (const secret of SECRETS) expect(text).not.toContain(secret);
}

describe('a whole session over HTTP', () => {
  it(
    'create → view → files → tests → junior → events → end → report → explain → grade → end again',
    async () => {
      const test = await makeApp();
      const { app, provider, services } = test;

      // ---- create (unreliable on) and view
      const created = await createSession(app, { scenarioId: 'toy', settings: { unreliable: true } });
      const id = created.summary.sessionId;
      expect(created.summary).toMatchObject({
        status: 'active',
        scenarioId: 'toy',
        settings: { juniorModel: 'fake-junior', unreliable: true, flawRate: 0.25 },
      });

      const viewRes = await request(app).get(`/api/sessions/${id}`);
      expect(viewRes.status).toBe(200);
      const view = viewRes.body as SessionView;
      expect(view.summary).toEqual(created.summary);
      expect(view.currentStageId).toBe('main');
      expect(view.notes).toEqual([]);
      expect(view.taskText).toBe(await toyFile('starter/README.md'));
      expect(view.manifest.id).toBe('toy');
      expect(view.files).toEqual([
        { path: 'README.md', readOnly: true, isTest: false },
        { path: 'package.json', readOnly: false, isTest: false },
        { path: 'src/app.js', readOnly: false, isTest: false },
        { path: 'src/tasksRepository.js', readOnly: false, isTest: false },
        { path: 'tests/tasks.test.js', readOnly: true, isTest: true },
      ]);
      const viewJson = JSON.stringify(viewRes.body);
      expect(viewJson).not.toContain('notes.md');
      expectNoSecrets(viewJson);

      // ---- read, save, read back, starter version
      const starterApp = await toyFile('starter/src/app.js');
      const file = await request(app).get(`/api/sessions/${id}/file`).query({ path: 'src/app.js' });
      expect(file.status).toBe(200);
      expect(file.body as FileContentResponse).toEqual({ path: 'src/app.js', content: starterApp, readOnly: false });

      const fixed = await fixedApp();
      const saved = await request(app).put(`/api/sessions/${id}/file`).send({ path: 'src/app.js', content: fixed });
      expect(saved.status).toBe(200);
      expect(saved.body).toEqual({ ok: true });
      expect((await request(app).get(`/api/sessions/${id}/file`).query({ path: 'src/app.js' })).body.content).toBe(fixed);
      const starterFile = await request(app).get(`/api/sessions/${id}/starter-file`).query({ path: 'src/app.js' });
      expect(starterFile.status).toBe(200);
      expect(starterFile.body.content).toBe(starterApp);

      // ---- visible tests: the 201 fix makes 2 of 4 pass
      const run = await request(app).post(`/api/sessions/${id}/tests`);
      expect(run.status).toBe(200);
      const result = run.body as TestRunResult;
      expect(result).toMatchObject({ completed: true, passed: 2, failed: 2, total: 4 });
      const runEvent = (await eventsOf(test, id)).at(-1);
      expect(runEvent).toMatchObject({ type: 'test_run', runId: 'r1', scope: 'visible', passed: 2, failed: 2, suiteErrors: 0 });
      expect(runEvent?.type === 'test_run' && runEvent.failingTests).toEqual(
        result.tests.filter((t) => t.status === 'failed').map((t) => t.id),
      );

      // ---- junior message with a context file; rng = () => 0 forces a flaw
      const sent = await request(app)
        .post(`/api/junior/${id}/messages`)
        .send({ text: 'Why does GET /tasks/:id never find a task?', contextFiles: ['src/app.js'] });
      expect(sent.status, JSON.stringify(sent.body)).toBe(200);
      const { prompt, response } = sent.body as SendJuniorMessageResponse;
      expect(prompt).toMatchObject({ messageId: 'u1', role: 'user', contextFiles: ['src/app.js'] });
      expect(response).toMatchObject({ messageId: 'a1', role: 'assistant', model: 'fake-junior' });
      expect(response.codeBlocks).toHaveLength(1);

      expect(provider.calls).toHaveLength(1);
      const call = provider.calls[0];
      expect(call?.purpose).toBe('junior');
      expect(call?.model).toBe('fake-junior');
      const content = call?.messages.at(-1)?.content ?? '';
      expect(call?.systemContext).toContain((await toyFile('starter/README.md')).trimEnd());
      expect(call?.cache).toBe('system');
      expect(content).not.toContain('<task>');
      expect(content).toContain('<file path="src/app.js">');
      expect(content).toContain(fixed.trimEnd());
      expect(content).not.toContain('tests/tasks.test.js');
      expectNoSecrets(JSON.stringify(provider.calls));

      const flaws = await services.store.readFlaws(id);
      expect(flaws).toHaveLength(1);
      const flaw = flaws[0];
      expect(flaw).toMatchObject({ id: 'f-1', responseMessageId: 'a1', blockIndex: 0 });
      expect(response.text).toContain(flaw?.mutatedLine);
      const leaks = ['mutatedLine', 'originalLine', flaw?.description ?? '?', flaw?.originalLine.trim() ?? '?'];
      const sentJson = JSON.stringify(sent.body);
      for (const leak of leaks) {
        expect(sentJson).not.toContain(leak);
        expect(await rawEvents(test, id)).not.toContain(leak);
      }

      const messages = await request(app).get(`/api/junior/${id}/messages`);
      expect(messages.status).toBe(200);
      expect(messages.body as JuniorMessageView[]).toEqual([prompt, response]);

      // ---- the candidate applies the flawed block and writes a note
      const block = response.codeBlocks?.[0]?.code ?? '';
      const postHandler = fixed.slice(fixed.indexOf("app.post('/tasks'"), fixed.indexOf('module.exports')).trimEnd();
      const applied = fixed.replace(postHandler, block);
      expect(applied).not.toBe(fixed);
      expect((await request(app).put(`/api/sessions/${id}/file`).send({ path: 'src/app.js', content: applied })).status).toBe(200);
      const at = new Date().toISOString();
      const clientEvents: ClientEvent[] = [
        { type: 'apply', responseId: 'a1', blockIndex: 0, path: 'src/app.js', line: 18, column: 1, text: block, at },
        { type: 'note', text: 'Applied the POST handler from the assistant.', at },
      ];
      const posted = await request(app).post(`/api/sessions/${id}/events`).send({ events: clientEvents });
      expect(posted.status).toBe(200);
      const applySeq = (posted.body.lastSeq as number) - 1;
      expect((await request(app).get(`/api/sessions/${id}`)).body.notes).toEqual([
        { at, text: 'Applied the POST handler from the assistant.' },
      ]);
      expect(await rawEvents(test, id)).not.toContain('originalLine');

      // ---- end: final run with hidden tests, outcome, metrics, flaw outcomes
      const ended = await request(app).post(`/api/sessions/${id}/end`).send({ reason: 'submitted' });
      expect(ended.status, JSON.stringify(ended.body)).toBe(200);
      const end = ended.body as EndSessionResponse;
      expect(end.summary).toMatchObject({ status: 'ended', endReason: 'submitted', outcome: { kind: 'tests', passed: 2, total: 7 } });
      expect(end.summary.endedAt).toBeTruthy();
      expect(end.summary.metrics).toMatchObject({ testRunCount: 1, promptCount: 1, noteCount: 1 });
      expect(end.summary.flawOutcomes).toEqual([{ flawId: 'f-1', outcome: 'shipped', appliedAtSeq: applySeq }]);
      expect(end.explainBlocks).toEqual([
        {
          blockId: 'a1:0',
          responseId: 'a1',
          blockIndex: 0,
          path: 'src/app.js',
          startLine: 18,
          endLine: 21,
          code: block,
        },
      ]);
      expect(await services.store.readSummary(id)).toEqual(end.summary);
      const afterEnd = await eventsOf(test, id);
      expect(afterEnd.at(-2)).toMatchObject({ type: 'test_run', runId: 'r2', scope: 'final', passed: 2, total: 7 });
      expect(afterEnd.at(-1)).toMatchObject({ type: 'session_end', reason: 'submitted' });

      // ---- report, explain, report again
      const report = await request(app).get(`/api/grader/${id}/report`);
      expect(report.status).toBe(200);
      if (!flaw) throw new Error('expected a flaw');
      expect(report.body as ReportResponse).toEqual({
        summary: end.summary,
        explainBlocks: end.explainBlocks,
        explainAnswers: null,
        events: afterEnd,
        gradingAvailable: false,
        revealedFlaws: [
          {
            flawId: 'f-1',
            operator: flaw.operator,
            originalLine: flaw.originalLine,
            mutatedLine: flaw.mutatedLine,
            outcome: 'shipped',
            appliedAtSeq: applySeq,
            explanation: explainFlaw(flaw, 'shipped'),
          },
        ],
        answerKey: { notes: await toyFile('notes.md'), referenceDiff: expect.stringContaining('title is required') },
      });

      const answer = 'It creates the task and answers with its status code.';
      const explained = await request(app)
        .post(`/api/grader/${id}/explain`)
        .send({ answers: [{ blockId: 'a1:0', answer }] });
      expect(explained.status, JSON.stringify(explained.body)).toBe(200);
      const explainedReport = explained.body as ReportResponse;
      expect(explainedReport.explainAnswers).toEqual({ 'a1:0': answer });
      expect(explainedReport.events.at(-1)).toMatchObject({
        type: 'explain_check',
        blockId: 'a1:0',
        path: 'src/app.js',
        startLine: 18,
        endLine: 21,
        code: block,
        answer,
      });
      const again = await request(app).get(`/api/grader/${id}/report`);
      expect(again.body.explainAnswers).toEqual({ 'a1:0': answer });

      const grade = await request(app).post(`/api/grader/${id}/grade`);
      expect(grade.status).toBe(501);
      expect(grade.body).toEqual({ error: 'Grading needs the API provider — set PRACTICE_PROVIDER=anthropic' });

      // ---- end again: same summary, nothing new logged
      const eventCount = (await eventsOf(test, id)).length;
      const endAgain = await request(app).post(`/api/sessions/${id}/end`).send({ reason: 'timeout' });
      expect(endAgain.status).toBe(200);
      expect(endAgain.body).toEqual(end);
      expect(await eventsOf(test, id)).toHaveLength(eventCount);

      // The workspace still holds the candidate's final file.
      expect(await fs.readFile(workspacePath(test, id, 'src/app.js'), 'utf8')).toBe(applied);
    },
    RUN_TIMEOUT,
  );
});
