import { describe, expect, it } from 'vitest';
import type { ExplainBlock } from '@lp/shared';
import { buildGraderRequest, loadGraderSystemPrompt, loadRubric } from '../../src/grader/judge';
import { loadFixtureGraderInput } from './helpers';

const SECTION_ORDER = [
  'rubric',
  'profile',
  'task',
  'planted_bugs',
  'outcome',
  'metrics',
  'flaws',
  'log',
  'final_diff',
  'reference_diff',
  'explain_check',
];

const userContent = (input: Parameters<typeof buildGraderRequest>[0]): string => buildGraderRequest(input).messages[0]?.content ?? '';
const openTags = (content: string): string[] => [...content.matchAll(/^<([a-z_]+)>$/gm)].map((m) => m[1] ?? '');
const sectionBody = (content: string, tag: string): string => {
  const start = content.indexOf(`<${tag}>\n`) + tag.length + 3;
  return content.slice(start, content.indexOf(`\n</${tag}>`, start));
};

describe('loaders', () => {
  it('read the grader prompt and the rubric', () => {
    expect(loadGraderSystemPrompt()).toContain('You are a senior engineer who coaches candidates');
    expect(loadGraderSystemPrompt()).toContain('Never cite a `hint_open` or `coach_question` event as evidence for any score, for or against');
    expect(loadRubric()).toContain('# Grading rubric');
    expect(loadRubric()).toBe(loadRubric());
  });
});

describe('buildGraderRequest (strong fixture)', () => {
  const input = loadFixtureGraderInput('strong', { model: 'm-1' });
  const request = buildGraderRequest(input);
  const content = request.messages[0]?.content ?? '';

  it('is a grader request with one user message', () => {
    expect(request.purpose).toBe('grader');
    expect(request.model).toBe('m-1');
    expect(request.maxTokens).toBe(16000);
    expect(request.cache).toBe('none');
    expect(request.system).toBe(loadGraderSystemPrompt());
    expect(request.messages).toHaveLength(1);
    expect(request.messages[0]?.role).toBe('user');
  });

  it('has the tagged sections in order, separated by blank lines', () => {
    expect(openTags(content)).toEqual(SECTION_ORDER);
    expect(content).toContain('</rubric>\n\n<profile>\n');
    expect(content).toContain('</explain_check>');
  });

  it('includes the rubric, profile, task, planted bugs and outcome', () => {
    expect(sectionBody(content, 'rubric')).toBe(loadRubric().trimEnd());
    expect(sectionBody(content, 'profile')).toBe('amazon-oa');
    expect(sectionBody(content, 'task')).toContain('# Tasks API');
    expect(sectionBody(content, 'planted_bugs')).toContain('POST /tasks` responds 200 instead of 201');
    expect(JSON.parse(sectionBody(content, 'outcome'))).toEqual({ kind: 'tests', passed: 7, total: 7 });
  });

  it('puts the computed metrics in as pretty JSON', () => {
    const body = sectionBody(content, 'metrics');
    expect(body).toContain('\n  "orientationS": 375,');
    expect(JSON.parse(body)).toEqual(JSON.parse(JSON.stringify(input.metrics)));
  });

  it('lists each flaw with its operator and outcome', () => {
    expect(sectionBody(content, 'flaws')).toBe(
      'f-1 (a1 block 0, invert-condition): inverted the 404 guard: `if (!task)` → `if (task)` → caught',
    );
  });

  it('renders the log and the diffs', () => {
    expect(sectionBody(content, 'log')).toContain('#13 06:15 ai_prompt u1 [src/app.js, src/tasksRepository.js]');
    const finalDiff = sectionBody(content, 'final_diff');
    expect(finalDiff).toContain('--- src/app.js');
    expect(finalDiff).toContain('+  if (!task) return res.status(404)');
    expect(sectionBody(content, 'reference_diff')).toContain('--- src/app.js');
  });

  it('says "not submitted" when there are no explain answers', () => {
    expect(sectionBody(content, 'explain_check')).toBe('not submitted');
  });
});

describe('buildGraderRequest edge cases', () => {
  it('shows each answered explain block with its code and answer', () => {
    const answered = loadFixtureGraderInput('strong', { answers: { 'a1:0': 'It looks the task up by id and returns 404 when it is missing.' } });
    expect(answered.explain).toHaveLength(1);
    const body = sectionBody(userContent(answered), 'explain_check');
    const [block] = answered.explain;
    expect(body.startsWith('a1:0 src/app.js:13-17\n```\n')).toBe(true);
    expect(body).toContain(block?.block.code ?? 'missing');
    expect(body).toContain('\n```\nAnswer: It looks the task up by id and returns 404 when it is missing.');
  });

  it('uses a longer fence when the code contains backticks', () => {
    const input = loadFixtureGraderInput('strong', { answers: { 'a1:0': 'x' } });
    const [first] = input.explain;
    if (first === undefined) throw new Error('expected an explain block');
    first.block = { ...first.block, code: 'const s = ```x```;' };
    const body = sectionBody(userContent(input), 'explain_check');
    expect(body).toContain('````\nconst s = ```x```;\n````\nAnswer: x');
  });

  it('shows a probe as its question and answer, with no code fence', () => {
    const probe: ExplainBlock = {
      blockId: 'probe:complexity',
      responseId: '',
      blockIndex: -1,
      path: '',
      startLine: 0,
      endLine: 0,
      code: '',
      question: 'What are the time and space complexity of your stage-2 solution, and what dominates them?',
    };
    const input = loadFixtureGraderInput('strong', { answers: { 'a1:0': 'x' } });
    const [first] = input.explain;
    if (first === undefined) throw new Error('expected an explain block');

    const alone = sectionBody(userContent({ ...input, explain: [{ block: probe, answer: 'O(n log n) time, O(n) space.' }] }), 'explain_check');
    expect(alone).toBe(
      'probe:complexity\nQuestion: What are the time and space complexity of your stage-2 solution, and what dominates them?\nAnswer: O(n log n) time, O(n) space.',
    );

    const mixed = sectionBody(userContent({ ...input, explain: [first, { block: probe, answer: 'O(n log n).' }] }), 'explain_check');
    expect(mixed.startsWith('a1:0 src/app.js:13-17\n```\n')).toBe(true);
    expect(mixed.slice(mixed.indexOf('probe:complexity'))).toBe(
      `probe:complexity\nQuestion: ${probe.question}\nAnswer: O(n log n).`,
    );
    expect(mixed).toContain('\n```\nAnswer: x\n\nprobe:complexity\n');
  });

  it('writes "none" with no flaws and "no changes" when the final files equal the starter', () => {
    const input = loadFixtureGraderInput('strong');
    const content = userContent({ ...input, flaws: [], flawOutcomes: [], finalFiles: input.starterFiles });
    expect(sectionBody(content, 'flaws')).toBe('none');
    expect(sectionBody(content, 'final_diff')).toBe('no changes');
  });

  it('marks a flaw with no outcome record as unknown', () => {
    const input = loadFixtureGraderInput('strong');
    expect(sectionBody(userContent({ ...input, flawOutcomes: [] }), 'flaws')).toMatch(/ → unknown$/);
  });

  it('shows the shipped outcome for the weak fixture', () => {
    const lines = sectionBody(userContent(loadFixtureGraderInput('weak')), 'flaws').split('\n');
    expect(lines[0]).toBe('f-1 (a3 block 0, off-by-one): looked up id + 1 instead of id → caught');
    expect(lines[1]).toMatch(/^f-2 \(a4 block 0, flip-comparison\): .* → shipped$/);
  });
});
