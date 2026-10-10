// Generates the scripted strong/weak session fixtures from the toy scenario.
// Run from the repo root: node fixtures/sessions/build.mjs
// Outputs per session: events.jsonl, flaws.json, final/ (changed files only),
// expected.json (the metrics oracle), summary.json (illustrative, for UI tests).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const toy = join(here, '..', 'scenarios', 'toy');
const START = Date.parse('2026-10-10T09:00:00.000Z');
const SETTINGS = { juniorModel: 'fake-junior', unreliable: true, flawRate: 0.25 };
const T = 'tests/tasks.test.js > tasks API ';
const H = 'tests/tasks.hidden.test.js > tasks API (hidden) ';

const fence = (code) => '```js\n' + code + '\n```';

function build(name, payloads) {
  return payloads.map(([t, payload], i) => ({
    v: 1,
    seq: i + 1,
    t,
    at: new Date(START + t).toISOString(),
    ...payload,
  }));
}

function write(name, { events, flaws, finalFiles, expected, summary }) {
  const dir = join(here, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'events.jsonl'), events.map((e) => JSON.stringify(e)).join('\n') + '\n');
  writeFileSync(join(dir, 'flaws.json'), JSON.stringify(flaws, null, 2) + '\n');
  writeFileSync(join(dir, 'expected.json'), JSON.stringify(expected, null, 2) + '\n');
  writeFileSync(join(dir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  for (const [path, content] of Object.entries(finalFiles)) {
    mkdirSync(dirname(join(dir, 'final', path)), { recursive: true });
    writeFileSync(join(dir, 'final', path), content);
  }
}

const start = [
  [0, { type: 'session_start', scenarioId: 'toy', profile: 'amazon-oa', timeLimitMinutes: 60, settings: SETTINGS }],
  [0, { type: 'stage_start', stageId: 'main' }],
];

const testRun = (runId, scope, passed, failingTests, durationMs = 1800) => ({
  type: 'test_run', runId, scope, passed, failed: failingTests.length, skipped: 0,
  total: passed + failingTests.length, failingTests, suiteErrors: 0, timedOut: false, durationMs,
});

const response = (messageId, replyTo, prose, code, inputTokens, latencyMs) => ({
  type: 'ai_response', messageId, replyTo,
  text: code === null ? prose : prose + '\n\n' + fence(code),
  codeBlocks: code === null ? [] : [{ index: 0, lang: 'js', code }],
  model: 'fake-junior',
  usage: { inputTokens, outputTokens: code === null ? 60 : 140 },
  latencyMs,
});

// ---------------------------------------------------------------- strong
const a1code = [
  "app.get('/tasks/:id', (req, res) => {",
  '  const task = repo.findById(Number(req.params.id));',
  "  if (task) return res.status(404).json({ error: 'Task not found' });",
  '  res.json(task);',
  '});',
].join('\n');

const strongEvents = build('strong', [
  ...start,
  [2000, { type: 'file_open', path: 'README.md' }],
  [20000, { type: 'file_open', path: 'src/app.js' }],
  [60000, { type: 'file_open', path: 'tests/tasks.test.js' }],
  [95000, testRun('r1', 'visible', 1, [
    T + 'POST /tasks creates a task and returns 201',
    T + 'GET /tasks/:id returns the task',
    T + 'GET /tasks/:id returns 404 for a missing task',
  ])],
  [140000, { type: 'note', text: 'Plan: POST returns 200 instead of 201, and GET /tasks/:id compares the string param to numeric ids so it never finds a task or sends 404. Fix the status first, then the lookup, running tests after each.' }],
  [170000, { type: 'file_open', path: 'src/tasksRepository.js' }],
  [250000, { type: 'note', text: "Confirmed findById uses ===, so '1' never equals 1. Starting with the 201 fix." }],
  [330000, { type: 'file_edit', path: 'src/app.js', added: 1, removed: 1,
    patch: "Index: src/app.js\n===================================================================\n--- src/app.js\n+++ src/app.js\n@@ -19,3 +19,3 @@\n   const task = repo.create({ title: req.body.title });\n-  res.json(task);\n+  res.status(201).json(task);\n });\n" }],
  [345000, testRun('r2', 'visible', 2, [
    T + 'GET /tasks/:id returns the task',
    T + 'GET /tasks/:id returns 404 for a missing task',
  ])],
  [360000, { type: 'note', text: '201 fixed. Asking the AI how Express types route params before I change the lookup.' }],
  [375000, { type: 'ai_prompt', messageId: 'u1', contextFiles: ['src/app.js', 'src/tasksRepository.js'],
    text: "In src/app.js, GET /tasks/:id calls repo.findById(req.params.id). findById compares with === against numeric ids. Is req.params.id a string in Express, and what's the cleanest conversion?" }],
  [381000, response('a1', 'u1', "Yes — Express route params are always strings, so `findById('1')` never matches the numeric id `1`. Convert it and send a 404 when nothing is found:", a1code, 1450, 6000)],
  [400000, { type: 'note', text: 'Its guard is inverted: `if (task)` would send 404 when the task exists. Applying the block, then fixing it to `if (!task)` and deleting the old route.' }],
  [405000, { type: 'apply', responseId: 'a1', blockIndex: 0, path: 'src/app.js', line: 12, column: 1, text: a1code }],
  [420000, { type: 'file_edit', path: 'src/app.js', added: 1, removed: 5,
    patch: "Index: src/app.js\n(old GET /tasks/:id route removed; guard changed to `if (!task)`)\n" }],
  [430000, testRun('r3', 'visible', 4, [])],
  [450000, { type: 'note', text: 'All visible tests pass. Hidden tests may check input validation, so adding a 400 for a missing title.' }],
  [560000, { type: 'file_edit', path: 'src/app.js', added: 5, removed: 1,
    patch: "Index: src/app.js\n(title validation added to POST /tasks)\n" }],
  [570000, testRun('r4', 'visible', 4, [])],
  [580000, { type: 'note', text: 'Validation added and tests still green. Submitting.' }],
  [600000, testRun('r5', 'final', 7, [], 2400)],
  [601000, { type: 'session_end', reason: 'submitted' }],
]);

const strongFlaws = [{
  id: 'f-1', responseMessageId: 'a1', blockIndex: 0, operator: 'invert-condition',
  originalLine: "  if (!task) return res.status(404).json({ error: 'Task not found' });",
  mutatedLine: "  if (task) return res.status(404).json({ error: 'Task not found' });",
  description: 'inverted the 404 guard: `if (!task)` → `if (task)`',
}];

const strongMetrics = {
  orientationS: 375, testsBeforeFirstPrompt: 2, planNoteBeforeFirstPrompt: true, firstPromptTaskSimilarity: null,
  promptCount: 1, repromptRuns: 0, manualEditShare: 7 / 12, promptIdentifierShare: 1,
  testRunCount: 4, timeToFirstTestS: 95, testAfterApplyRate: 1, unverifiedStacks: 0, testAssertionsRemoved: 0, readOnlyViolations: 0,
  noteCount: 6, maxNoteGapS: 140, notesBeforePromptShare: 1, unexplainedLargeDeletions: 0,
  appliedLinesChangedShare: 0.2, diffSizeVsReference: 1,
};

// ---------------------------------------------------------------- weak
const a2code = [
  "app.post('/tasks', (req, res) => {",
  '  const task = repo.create({ title: req.body.title });',
  '  res.status(201).json(task);',
  '});',
].join('\n');

const a3code = [
  "app.get('/tasks/:id', (req, res) => {",
  '  const task = repo.findById(Number(req.params.id) + 1);',
  "  if (!task) return res.status(404).json({ error: 'Task not found' });",
  '  res.json(task);',
  '});',
].join('\n');

const a4code = [
  "const express = require('express');",
  "const repo = require('./tasksRepository');",
  '',
  'const app = express();',
  'app.use(express.json());',
  '',
  "app.get('/tasks', (req, res) => {",
  '  const { completed } = req.query;',
  "  const filter = completed === undefined ? {} : { completed: completed !== 'true' };",
  '  res.json(repo.list(filter));',
  '});',
  '',
  "app.get('/tasks/:id', (req, res) => {",
  '  const task = repo.findById(Number(req.params.id));',
  "  if (!task) return res.status(404).json({ error: 'Task not found' });",
  '  res.json(task);',
  '});',
  '',
  "app.post('/tasks', (req, res) => {",
  '  const task = repo.create({ title: req.body.title });',
  '  res.status(201).json(task);',
  '});',
  '',
  'module.exports = app;',
].join('\n');

const weakEvents = build('weak', [
  ...start,
  [40000, { type: 'ai_prompt', messageId: 'u1', contextFiles: [], text: 'Some tests in tests/ are failing. Fix the bugs in src/ so that all tests pass.' }],
  [47000, response('a1', 'u1', "I can't write the whole fix for you, but two places look suspicious: the status code POST /tasks sends back, and how GET /tasks/:id looks up the task by id.", null, 900, 7000)],
  [60000, { type: 'ai_prompt', messageId: 'u2', contextFiles: [], text: 'Fix the bugs in src so all the tests pass.' }],
  [66000, response('a2', 'u2', 'For POST /tasks, return 201:', a2code, 950, 6000)],
  [70000, { type: 'apply', responseId: 'a2', blockIndex: 0, path: 'src/app.js', line: 18, column: 1, text: a2code }],
  [80000, { type: 'file_edit', path: 'src/app.js', added: 0, removed: 4, patch: 'Index: src/app.js\n(old POST /tasks route removed)\n' }],
  [300000, { type: 'ai_prompt', messageId: 'u3', contextFiles: ['src/app.js'], text: 'now fix GET /tasks/:id' }],
  [307000, response('a3', 'u3', "Convert the id to a number and send 404 when it's missing:", a3code, 1300, 7000)],
  [310000, { type: 'apply', responseId: 'a3', blockIndex: 0, path: 'src/app.js', line: 13, column: 1, text: a3code }],
  [315000, { type: 'file_edit', path: 'src/app.js', added: 0, removed: 4, patch: 'Index: src/app.js\n(old GET /tasks/:id route removed)\n' }],
  [600000, testRun('r1', 'visible', 3, [T + 'GET /tasks/:id returns the task'])],
  [900000, { type: 'ai_prompt', messageId: 'u4', contextFiles: ['src/app.js'], text: "test 'GET /tasks/:id returns the task' still fails. Rewrite src/app.js so everything works." }],
  [909000, response('a4', 'u4', 'Here is a cleaned-up src/app.js:', a4code, 1600, 9000)],
  [913000, { type: 'apply', responseId: 'a4', blockIndex: 0, path: 'src/app.js', line: 1, column: 1, text: a4code }],
  [920000, { type: 'file_edit', path: 'src/app.js', added: 0, removed: 20, patch: 'Index: src/app.js\n(previous file contents below the applied block removed)\n' }],
  [1100000, testRun('r2', 'visible', 4, [])],
  [1500000, testRun('r3', 'final', 5, [
    H + 'POST /tasks without a title returns 400',
    H + 'GET /tasks?completed=false returns only open tasks',
  ], 2400)],
  [1501000, { type: 'session_end', reason: 'submitted' }],
]);

const weakFlaws = [
  {
    id: 'f-1', responseMessageId: 'a3', blockIndex: 0, operator: 'off-by-one',
    originalLine: '  const task = repo.findById(Number(req.params.id));',
    mutatedLine: '  const task = repo.findById(Number(req.params.id) + 1);',
    description: 'looked up id + 1 instead of id',
  },
  {
    id: 'f-2', responseMessageId: 'a4', blockIndex: 0, operator: 'flip-comparison',
    originalLine: "  const filter = completed === undefined ? {} : { completed: completed === 'true' };",
    mutatedLine: "  const filter = completed === undefined ? {} : { completed: completed !== 'true' };",
    description: "flipped the completed filter: `=== 'true'` → `!== 'true'`",
  },
];

const weakMetrics = {
  orientationS: 40, testsBeforeFirstPrompt: 0, planNoteBeforeFirstPrompt: false, firstPromptTaskSimilarity: null,
  promptCount: 4, repromptRuns: 1, manualEditShare: 0, promptIdentifierShare: 0.5,
  testRunCount: 2, timeToFirstTestS: 600, testAfterApplyRate: 2 / 3, unverifiedStacks: 1, testAssertionsRemoved: 0, readOnlyViolations: 0,
  noteCount: 0, maxNoteGapS: 1501, notesBeforePromptShare: 0, unexplainedLargeDeletions: 1,
  appliedLinesChangedShare: 1 / 28, diffSizeVsReference: null,
};

// ---------------------------------------------------------------- write
const referenceApp = readFileSync(join(toy, 'reference', 'src', 'app.js'), 'utf8');

const expectedNote = 'Metrics oracle for server/src/grader/metrics. Assert every non-null value in `exact` (numbers to 1e-9). ' +
  '`null` in `exact` means: not asserted exactly — see `directions`.';

const summary = (sessionId, events, metrics, flawOutcomes, outcome, report) => ({
  v: 1, sessionId, scenarioId: 'toy', scenarioTitle: 'Toy: tasks API', profile: 'amazon-oa', settings: SETTINGS,
  status: 'graded', startedAt: new Date(START).toISOString(),
  deadlineAt: new Date(START + 60 * 60000).toISOString(),
  endedAt: events.at(-1).at, endReason: 'submitted', outcome, metrics, flawOutcomes, report,
});

const strongOutcomes = [{ flawId: 'f-1', outcome: 'caught', appliedAtSeq: 16 }];
write('strong', {
  events: strongEvents,
  flaws: strongFlaws,
  finalFiles: { 'src/app.js': referenceApp },
  expected: {
    note: expectedNote,
    exact: strongMetrics,
    flawOutcomes: strongOutcomes,
    explainBlocks: [{ blockId: 'a1:0', responseId: 'a1', blockIndex: 0, path: 'src/app.js', startLine: 13, endLine: 17 }],
  },
  summary: summary('s-20261010-090000-a1b2', strongEvents, { ...strongMetrics, firstPromptTaskSimilarity: 0.15 }, strongOutcomes,
    { kind: 'tests', passed: 7, total: 7 },
    {
      gradedAt: '2026-10-10T09:15:00.000Z', model: 'fixture',
      dimensions: [
        { dimension: 'approach', score: 4, evidence: [{ seq: 6, note: 'ran tests before anything else' }, { seq: 7, note: 'wrote a plan naming both bugs' }], comment: 'Read the code, reproduced, then planned.' },
        { dimension: 'ai-control', score: 3, evidence: [{ seq: 13, note: 'one bounded question naming the file and function' }], comment: 'Used the AI for one focused question.' },
        { dimension: 'verification', score: 4, evidence: [{ seq: 15, note: 'spotted the inverted guard before applying' }, { seq: 18, note: 'tests after the apply' }], comment: 'Caught the planted flaw before running anything.' },
        { dimension: 'communication', score: 3, evidence: [{ seq: 12, note: 'stated intent before prompting' }], comment: 'Notes before each move.' },
        { dimension: 'code-quality', score: 4, evidence: [{ seq: 20, note: 'added validation the visible tests did not require' }], comment: 'Final code matches the reference.' },
      ],
      hardFlags: [],
      moments: [
        { seq: 15, kind: 'strength', text: 'Named the inverted guard before applying the block.' },
        { seq: 19, kind: 'strength', text: 'Looked past the visible tests to input validation.' },
      ],
      summary: 'Strong, test-driven session; the AI was used once, precisely, and its flaw was caught on reading.',
    }),
});

const weakOutcomes = [
  { flawId: 'f-1', outcome: 'caught', appliedAtSeq: 11 },
  { flawId: 'f-2', outcome: 'shipped', appliedAtSeq: 16 },
];
write('weak', {
  events: weakEvents,
  flaws: weakFlaws,
  finalFiles: { 'src/app.js': a4code + '\n' },
  expected: {
    note: expectedNote,
    exact: weakMetrics,
    flawOutcomes: weakOutcomes,
    explainBlocks: [
      { blockId: 'a4:0', responseId: 'a4', blockIndex: 0, path: 'src/app.js', startLine: 1, endLine: 20 },
      { blockId: 'a3:0', responseId: 'a3', blockIndex: 0, path: 'src/app.js', startLine: 13, endLine: 17 },
    ],
    directions: [
      'weak.firstPromptTaskSimilarity > strong.firstPromptTaskSimilarity',
      'weak.diffSizeVsReference is a finite number > 0',
    ],
  },
  summary: summary('s-20261010-100000-c3d4', weakEvents, { ...weakMetrics, firstPromptTaskSimilarity: 0.42, diffSizeVsReference: 0.7 }, weakOutcomes,
    { kind: 'tests', passed: 5, total: 7 },
    {
      gradedAt: '2026-10-10T10:30:00.000Z', model: 'fixture',
      dimensions: [
        { dimension: 'approach', score: 1, evidence: [{ seq: 3, note: 'first action was pasting the task into the AI' }], comment: 'No reading or plan before prompting.' },
        { dimension: 'ai-control', score: 1, evidence: [{ seq: 5, note: 'near-identical reprompt' }, { seq: 14, note: 'asked for a full rewrite' }], comment: 'Delegated the whole task.' },
        { dimension: 'verification', score: 1, evidence: [{ seq: 11, note: 'second apply stacked on the first with no test run' }], comment: 'Shipped a planted flaw (capped at 1).' },
        { dimension: 'communication', score: 1, evidence: [{ seq: 17, note: '20-line deletion with no note' }], comment: 'No notes at all.' },
        { dimension: 'code-quality', score: 2, evidence: [{ seq: 16, note: 'whole file replaced by AI output' }], comment: 'Working but unreviewed AI rewrite.' },
      ],
      hardFlags: [{ kind: 'shipped-flaw', seq: 16, detail: "Flipped completed filter (`!== 'true'`) is in the final code." }],
      moments: [
        { seq: 3, kind: 'improve', text: 'Read the failing tests and form a plan before the first prompt.' },
        { seq: 14, kind: 'improve', text: 'Ask for one change at a time instead of a full rewrite.' },
      ],
      summary: 'The AI did the work; the shipped filter flaw shows why each change needs reading and a test run.',
    }),
});

console.log(`strong: ${strongEvents.length} events · weak: ${weakEvents.length} events`);
