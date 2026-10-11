import { describe, expect, it } from 'vitest';
import type { ExplainBlock } from '@lp/shared';
import { loadCoachSystemPrompt } from '../../src/coach/prompts';
import { buildCoachRequest, type CoachRequestInput } from '../../src/coach/request';

const ORDER = [
  'task',
  'stages',
  'answer_key',
  'reference_diff',
  'final_diff',
  'outcome',
  'metrics',
  'planted_bugs',
  'log',
  'explain_check',
  'grader_report',
];

function input(overrides: Partial<CoachRequestInput> = {}): CoachRequestInput {
  return {
    model: 'coach-x',
    taskText: 'Fix the API.\n',
    stages: [{ title: 'Only', description: 'Make tests pass.' }],
    answerKey: { notes: '1. The 404 is missing.\n', referenceDiff: '--- a\n+++ a\n+fixed\n' },
    finalDiff: '',
    revealedFlaws: [],
    events: [],
    explain: [],
    history: [],
    question: 'What went wrong?',
    ...overrides,
  };
}

const probe: ExplainBlock = {
  blockId: 'probe:complexity',
  responseId: '',
  blockIndex: -1,
  path: '',
  startLine: 0,
  endLine: 0,
  code: '',
  question: 'What is the time complexity?',
};

describe('buildCoachRequest', () => {
  it('puts coach.md then every section, in order, in system; the question in messages', () => {
    const req = buildCoachRequest(
      input({
        stages: [
          { title: 'Fix', description: 'Make the tests pass.' },
          { title: 'Extend', description: 'Add paging.' },
        ],
        outcome: { kind: 'stages', cleared: 1, total: 2 },
        history: [
          { role: 'user', content: 'Earlier?' },
          { role: 'assistant', content: 'Earlier answer.' },
        ],
      }),
    );
    expect(req).toMatchObject({ purpose: 'coach', model: 'coach-x', maxTokens: 4096, cache: 'conversation' });
    expect(req.messages).toEqual([
      { role: 'user', content: 'Earlier?' },
      { role: 'assistant', content: 'Earlier answer.' },
      { role: 'user', content: 'What went wrong?' },
    ]);
    expect(req.system.startsWith(`${loadCoachSystemPrompt()}\n\n<task>\nFix the API.\n</task>\n\n<stages>\n`)).toBe(true);
    const positions = ORDER.map((tag) => req.system.indexOf(`<${tag}>\n`));
    expect(positions.every((p) => p > 0), JSON.stringify(positions)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(req.system).toContain('<stages>\nStage 1: Fix\nMake the tests pass.\n\nStage 2: Extend\nAdd paging.\n</stages>');
    expect(req.system).toContain('<answer_key>\n1. The 404 is missing.\n</answer_key>');
    expect(req.system).toContain('<reference_diff>\n--- a\n+++ a\n+fixed\n</reference_diff>');
    expect(req.system).toContain('<outcome>\n{"kind":"stages","cleared":1,"total":2}\n</outcome>');
    expect(req.system.endsWith('</grader_report>')).toBe(true);
  });

  it('leaves out <stages> for a single-stage scenario', () => {
    expect(buildCoachRequest(input()).system).not.toContain('<stages>');
  });

  it('says none, not submitted, not graded and no changes when there is nothing to show', () => {
    const { system } = buildCoachRequest(input());
    expect(system).toContain('<planted_bugs>\nnone\n</planted_bugs>');
    expect(system).toContain('<explain_check>\nnot submitted\n</explain_check>');
    expect(system).toContain('<grader_report>\nnot graded\n</grader_report>');
    expect(system).toContain('<final_diff>\nno changes\n</final_diff>');
    expect(system).toContain('<outcome>\nnot recorded\n</outcome>');
    expect(system).toContain('<metrics>\nnot recorded\n</metrics>');
    expect(system).toContain('<log>\n\n</log>');
  });

  it('writes each planted bug: id, operator, outcome, applied seq, explanation, and both lines', () => {
    const { system } = buildCoachRequest(
      input({
        revealedFlaws: [
          { flawId: 'f-1', operator: 'drop-await', originalLine: 'a', mutatedLine: 'b', outcome: 'caught', appliedAtSeq: 4, explanation: 'Dropped await. Nice catch.' },
          { flawId: 'f-2', operator: 'swap-logical', originalLine: 'c', mutatedLine: 'd', outcome: 'avoided', explanation: 'Swapped. Not used.' },
        ],
      }),
    );
    expect(system).toContain(
      '<planted_bugs>\n' +
        'f-1 drop-await (caught, applied at #4): Dropped await. Nice catch.\n  should be: a\n  AI wrote:  b\n' +
        'f-2 swap-logical (avoided): Swapped. Not used.\n  should be: c\n  AI wrote:  d\n' +
        '</planted_bugs>',
    );
  });

  it('shows code blocks with their answer and probes as Question/Answer', () => {
    const block: ExplainBlock = { blockId: 'a1:0', responseId: 'a1', blockIndex: 0, path: 'src/app.js', startLine: 3, endLine: 4, code: 'x();\ny();' };
    const { system } = buildCoachRequest(
      input({
        explain: [
          { block, answer: 'Calls x then y.' },
          { block: probe, answer: 'Linear.' },
        ],
      }),
    );
    expect(system).toContain(
      '<explain_check>\na1:0 src/app.js:3-4\n```\nx();\ny();\n```\nAnswer: Calls x then y.\n\nprobe:complexity\nQuestion: What is the time complexity?\nAnswer: Linear.\n</explain_check>',
    );
  });

  it('keeps system identical when only the conversation changes, so it can be cached', () => {
    const a = buildCoachRequest(input());
    const b = buildCoachRequest(input({ history: [{ role: 'user', content: 'Q' }, { role: 'assistant', content: 'A' }], question: 'Next?' }));
    expect(b.system).toBe(a.system);
  });
});
