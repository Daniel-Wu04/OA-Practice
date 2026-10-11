import { describe, expect, it } from 'vitest';
import { renderEventLog } from '../../src/grader/judge';
import { ev, loadFixtureGraderInput } from './helpers';

const headerSeq = (line: string): number => Number(line.slice(1).split(' ')[0]);

describe('renderEventLog (strong fixture)', () => {
  const { events } = loadFixtureGraderInput('strong');
  const log = renderEventLog(events);
  const lines = log.split('\n');

  it('has one header per event, in seq order', () => {
    const headers = lines.filter((line) => /^#\d+ /.test(line));
    expect(headers).toHaveLength(24);
    expect(headers.map(headerSeq)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
  });

  it('renders the ai_prompt header with message id and context files', () => {
    expect(lines).toContain('#13 06:15 ai_prompt u1 [src/app.js, src/tasksRepository.js]');
  });

  it('indents note bodies by 4 spaces under a bare header', () => {
    const at = lines.indexOf('#7 02:20 note');
    expect(at).toBeGreaterThan(-1);
    expect(lines[at + 1]).toMatch(/^ {4}Plan: POST returns 200 instead of 201/);
    expect(lines[at + 2]).toMatch(/^#8 /);
  });

  it('renders the other event kinds from the fixture', () => {
    expect(lines).toContain('#1 00:00 session_start scenario=toy profile=amazon-oa limit=60min unreliable=on');
    expect(lines).toContain('#2 00:00 stage_start main');
    expect(lines).toContain('#3 00:02 file_open README.md');
    expect(lines).toContain('#14 06:21 ai_response a1 → u1');
    expect(lines).toContain('#16 06:45 apply a1 block 0 → src/app.js:12');
    expect(lines).toContain('#10 05:30 file_edit src/app.js +1 −1');
    expect(lines).toContain('#24 10:01 session_end submitted');
    expect(lines.some((l) => l.startsWith('#6 01:35 test_run visible 1 passed, 3 failed, 4 total | failing: '))).toBe(true);
    expect(lines).toContain('#18 07:10 test_run visible 4 passed, 0 failed, 4 total');
  });

  it('sorts by t then seq, and does not mutate its input', () => {
    const shuffled = [...events].reverse();
    expect(renderEventLog(shuffled)).toBe(log);
    expect(shuffled[0]?.seq).toBe(24);
  });
});

describe('renderEventLog (synthetic events)', () => {
  it('truncates long bodies with a marker, per event type', () => {
    const log = renderEventLog([
      ev(1, 0, { type: 'file_edit', path: 'a.js', patch: 'p'.repeat(1300), added: 2, removed: 1 }),
      ev(2, 1000, {
        type: 'ai_response',
        messageId: 'a1',
        replyTo: 'u1',
        text: 'r'.repeat(2000),
        codeBlocks: [],
        model: 'm',
        usage: { inputTokens: 1, outputTokens: 1 },
        latencyMs: 1,
      }),
      ev(3, 2000, { type: 'apply', responseId: 'a1', blockIndex: 1, path: 'a.js', line: 3, column: 1, text: 'x'.repeat(900) }),
      ev(4, 3000, { type: 'paste', path: 'a.js', line: 9, column: 1, text: 'y'.repeat(801) }),
      ev(5, 4000, { type: 'ai_response', messageId: 'a2', replyTo: 'u2', text: 'z'.repeat(1500), codeBlocks: [], model: 'm', usage: { inputTokens: 1, outputTokens: 1 }, latencyMs: 1 }),
    ]);
    expect(log).toContain(`    ${'p'.repeat(1200)}…[truncated]`);
    expect(log).not.toContain('p'.repeat(1201));
    expect(log).toContain(`    ${'r'.repeat(1500)}…[truncated]`);
    expect(log).not.toContain('r'.repeat(1501));
    expect(log).toContain(`    ${'x'.repeat(800)}…[truncated]`);
    expect(log).toContain(`    ${'y'.repeat(800)}…[truncated]`);
    // Exactly at the limit: untouched.
    expect(log).toContain(`    ${'z'.repeat(1500)}`);
    expect(log.split('\n').filter((l) => l.startsWith('#5 ')).length).toBe(1);
    expect(log.slice(log.indexOf('#5 '))).not.toContain('truncated');
  });

  it('renders paste, test_run, explain_check, revert and readonly_violation details', () => {
    const failing = Array.from({ length: 8 }, (_, i) => `t${i + 1}`);
    const lines = renderEventLog([
      ev(1, 0, { type: 'paste', path: 'src/a.js', line: 4, column: 1, text: 'one', matchedResponseId: 'a2', matchedBlockIndex: 1 }),
      ev(2, 1000, { type: 'paste', path: 'src/a.js', line: 5, column: 1, text: 'two' }),
      ev(3, 2000, {
        type: 'test_run',
        runId: 'r1',
        scope: 'visible',
        passed: 1,
        failed: 8,
        skipped: 0,
        total: 9,
        failingTests: failing,
        suiteErrors: 2,
        timedOut: true,
        durationMs: 5,
      }),
      ev(4, 3000, { type: 'explain_check', blockId: 'a1:0', path: 'src/app.js', startLine: 13, endLine: 17, code: 'c', answer: 'It guards 404.\nSecond line.' }),
      ev(5, 4000, { type: 'revert', path: 'src/app.js' }),
      ev(6, 5000, { type: 'readonly_violation', path: 'tests/a.test.js' }),
      ev(7, 6000, { type: 'ai_prompt', messageId: 'u9', text: 'q', contextFiles: [] }),
      ev(8, 7000, { type: 'stage_complete', stageId: 'main' }),
    ]).split('\n');
    expect(lines).toContain('#1 00:00 paste src/a.js:4 matches a2 block 1');
    expect(lines).toContain('#2 00:01 paste src/a.js:5');
    expect(lines).toContain('#3 00:02 test_run visible 1 passed, 8 failed, 9 total | failing: t1, t2, t3, t4, t5, t6 (+2 more) | TIMED OUT | suite errors: 2');
    expect(lines).toContain('#4 00:03 explain_check a1:0 src/app.js:13-17');
    expect(lines).toContain('    It guards 404.');
    expect(lines).toContain('    Second line.');
    expect(lines).toContain('#5 00:04 revert src/app.js');
    expect(lines).toContain('#6 00:05 readonly_violation tests/a.test.js');
    expect(lines).toContain('#7 00:06 ai_prompt u9 []');
    expect(lines).toContain('#8 00:07 stage_complete main');
  });

  it('labels the automatic final run as not run by the candidate, and leaves a visible run as it was', () => {
    const run = (scope: 'visible' | 'final') => ({
      type: 'test_run' as const,
      runId: 'r1',
      scope,
      passed: 2,
      failed: 1,
      skipped: 0,
      total: 3,
      failingTests: ['t1'],
      suiteErrors: 0,
      timedOut: false,
      durationMs: 5,
    });
    const lines = renderEventLog([ev(1, 726_000, run('final')), ev(2, 5000, run('visible'))]).split('\n');
    expect(lines).toContain(
      '#1 12:06 test_run final run at submission (automatic, not run by the candidate; its results were not shown during the session): 2 passed, 1 failed, 3 total | failing: t1',
    );
    expect(lines).toContain('#2 00:05 test_run visible 2 passed, 1 failed, 3 total | failing: t1');
    expect(lines.join('\n')).not.toContain('final 2 passed');
  });

  it('renders a Learn session_start with no time limit; other modes keep theirs', () => {
    const start = (mode?: 'learn' | 'test') => ({
      type: 'session_start' as const,
      scenarioId: 'toy-learn',
      profile: 'amazon-oa' as const,
      timeLimitMinutes: 60,
      settings: { juniorModel: 'm', unreliable: true, flawRate: 0.5, ...(mode ? { mode } : {}) },
    });
    const lines = renderEventLog([ev(1, 0, start('learn')), ev(2, 1000, start('test')), ev(3, 2000, start())]).split('\n');
    expect(lines).toEqual([
      '#1 00:00 session_start scenario=toy-learn profile=amazon-oa mode=learn (no time limit) unreliable=on',
      '#2 00:01 session_start scenario=toy-learn profile=amazon-oa limit=60min unreliable=on',
      '#3 00:02 session_start scenario=toy-learn profile=amazon-oa limit=60min unreliable=on',
    ]);
    expect(lines[0]).not.toContain('60');
  });

  it('renders a Practice session_start with its mode and time limit', () => {
    const lines = renderEventLog([
      ev(1, 0, {
        type: 'session_start',
        scenarioId: 'toy',
        profile: 'amazon-oa',
        timeLimitMinutes: 45,
        settings: { mode: 'practice', juniorModel: 'm', unreliable: false, flawRate: 0.25 },
      }),
    ]).split('\n');
    expect(lines).toEqual(['#1 00:00 session_start scenario=toy profile=amazon-oa mode=practice limit=45min unreliable=off']);
  });

  it('renders coach_question with the message id and the question as an indented body', () => {
    const lines = renderEventLog([
      ev(3, 242_000, { type: 'coach_question', messageId: 'c1', text: 'What does this error mean?\nIt says 404.' }),
    ]).split('\n');
    expect(lines).toEqual(['#3 04:02 coach_question c1', '    What does this error mean?', '    It says 404.']);
  });

  it('renders hint_open with the level and the kind of bug', () => {
    const lines = renderEventLog([
      ev(1, 61_000, { type: 'hint_open', target: 'scenario', bugId: 'bug-2', level: 2 }),
      ev(2, 62_000, { type: 'hint_open', target: 'planted', bugId: 'f-1', level: 1 }),
    ]).split('\n');
    expect(lines).toEqual([
      '#1 01:01 hint_open opened hint 2 for scenario bug bug-2',
      '#2 01:02 hint_open opened hint 1 for planted bug f-1',
    ]);
  });

  it('does not pad minutes beyond two digits, and floors seconds', () => {
    const lines = renderEventLog([
      ev(1, 100 * 60_000 + 5_999, { type: 'file_open', path: 'a.js' }),
      ev(2, 59_999, { type: 'file_open', path: 'b.js' }),
    ]).split('\n');
    expect(lines).toEqual(['#2 00:59 file_open b.js', '#1 100:05 file_open a.js']);
  });

  it('returns an empty string for no events', () => {
    expect(renderEventLog([])).toBe('');
  });
});
