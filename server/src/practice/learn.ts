import {
  PLAYBOOK_STEPS,
  type HintsFile,
  type HintView,
  type InjectedFlaw,
  type LearnStateResponse,
  type OpenHintRequest,
  type OpenHintResponse,
  type PlantedBugView,
  type PlaybookStep,
  type PlaybookStepId,
  type ScenarioBugView,
  type ScenarioManifest,
  type SessionEvent,
  type SessionEventOf,
  type SessionMode,
  type SessionSummary,
} from '@lp/shared';
import { computeFlawOutcomes, promptNamesRepo } from '../grader/metrics';
import { isVisibleTestRun, matchesPaths, ofType, sortEvents } from '../grader/metrics/sessionEvents';
import { readFiles, type LoadedScenario } from '../scenarios';
import { readHintsFile } from '../scenarios/hints';
import { badRequest, conflict, isRecord, PracticeError } from './errors';
import { whatChanged } from './flawExplain';
import { exclusive, hintKey } from './inflight';
import { loadScenarioById, starterDir } from './scenario';
import type { PracticeServices } from './services';
import { requireActive, sessionMode, workspaceDir } from './session';

/** "Read AI code before applying": the apply must come at least this long after its answer. */
const READ_BEFORE_APPLY_MS = 15_000;
const LEVELS = 3;

/** The modes with hint ladders and the in-session coach (PLAN.md D30): Learn and Practice. */
export type HelpMode = Exclude<SessionMode, 'test'>;

/** Everything the learn state is computed from. */
export interface LearnStateInput {
  events: SessionEvent[];
  manifest: ScenarioManifest;
  /** The scenario's `hints.json`; null when it is missing or invalid (then there are no scenario bugs). */
  hints: HintsFile | null;
  /** `flaws.json`. Unused in Practice (no planted-bug ladders, D42), so readLearnInput leaves it empty there. */
  flaws: InjectedFlaw[];
  /** The workspace now (`live`), or as the session left it (`final`). */
  workspaceFiles: Record<string, string>;
  starterFiles: Record<string, string>;
  /** `live` while the session is active; `final` once it has ended (scenario bugs judged by the final run). */
  mode: 'live' | 'final';
}

type TestRunEvent = SessionEventOf<'test_run'>;

/** What the scenario bugs are computed from: no flaws and no workspace files. */
type ScenarioBugInput = Pick<LearnStateInput, 'events' | 'manifest' | 'hints' | 'starterFiles' | 'mode'>;

/** The file part of a test id (`${file} > ${name}`). */
function testFile(testId: string): string {
  const at = testId.indexOf(' > ');
  return at === -1 ? testId : testId.slice(0, at);
}

/**
 * A test the candidate's runs include: its file is under a `visibleTestPaths` entry and is a starter file.
 * The second half matters because hidden tests are overlaid into the same folders for the final run
 * (e.g. `tests/tasks.hidden.test.js`) but never exist in the starter.
 */
function isVisibleTest(testId: string, input: Pick<LearnStateInput, 'manifest' | 'starterFiles'>): boolean {
  const file = testFile(testId);
  return matchesPaths(file, input.manifest.visibleTestPaths) && Object.hasOwn(input.starterFiles, file);
}

/**
 * True when `run` shows every one of `testIds` passing. The event lists only the failing ids, so a run
 * proves a pass only when it produced results for every test file: it did not time out, had no suite errors
 * (a file that fails to load lists no failures) and ran at least one test.
 */
function provesPassing(run: TestRunEvent, testIds: readonly string[]): boolean {
  if (run.timedOut || run.suiteErrors > 0 || run.total === 0) return false;
  const failing = new Set(run.failingTests);
  return testIds.every((id) => !failing.has(id));
}

/**
 * The id a scenario bug has outside the server: `bug-<number>`, its 1-based position in hints.json. Authored
 * ids can name the bug (e.g. `missing-title-validation`), so they never reach the client, the log or a model.
 */
export function publicBugId(number: number): string {
  return `bug-${number}`;
}

/** The highest level opened for one bug (levels open in order, so that is also the count). */
function openedLevels(sorted: readonly SessionEvent[], target: 'scenario' | 'planted', bugId: string): number {
  let opened = 0;
  for (const event of ofType(sorted, 'hint_open')) {
    if (event.target === target && event.bugId === bugId) opened = Math.max(opened, event.level);
  }
  return Math.min(opened, LEVELS);
}

function scenarioBugs(input: ScenarioBugInput, sorted: readonly SessionEvent[]): ScenarioBugView[] {
  const visibleRuns = sorted.filter(isVisibleTestRun) as TestRunEvent[];
  const latestVisible = visibleRuns.at(-1);
  const finalRun = ofType(sorted, 'test_run')
    .filter((run) => run.scope === 'final')
    .at(-1);

  return (input.hints?.bugs ?? []).map((bug, i): ScenarioBugView => {
    const visible = bug.tests.filter((id) => isVisibleTest(id, input));
    const visibleFixed = visible.length > 0 && latestVisible !== undefined && provesPassing(latestVisible, visible);
    let status: ScenarioBugView['status'];
    if (input.mode === 'live') status = visible.length === 0 ? 'checked-at-submit' : visibleFixed ? 'fixed' : 'open';
    // Ended: the final run decides. A session left without one (abandoned) keeps what the visible runs proved.
    else if (finalRun !== undefined) status = provesPassing(finalRun, bug.tests) ? 'fixed' : 'open';
    else status = visibleFixed ? 'fixed' : 'open';

    const number = i + 1;
    const bugId = publicBugId(number);
    const opened = openedLevels(sorted, 'scenario', bugId);
    const hints = bug.hints.slice(0, opened).map((text, k): HintView => ({ level: (k + 1) as HintView['level'], text }));
    return { bugId, number, topic: bug.topic, hints, status };
  });
}

/** 1-based line of `mutatedLine` within the block's code; undefined if it cannot be found. */
function lineInBlock(code: string | undefined, mutatedLine: string): number | undefined {
  if (code === undefined) return undefined;
  const lines = code.split('\n');
  let index = lines.indexOf(mutatedLine);
  if (index === -1) index = lines.findIndex((line) => line.trim() === mutatedLine.trim());
  return index === -1 ? undefined : index + 1;
}

/** The three planted-bug levels (D33): what changed → which line → what the line should be. */
function plantedLadder(flaw: InjectedFlaw, code: string | undefined): HintView[] {
  const line = lineInBlock(code, flaw.mutatedLine);
  // The mutated line is always in the block it was injected into; the fallback only guards odd logs.
  const at = line === undefined ? {} : { line };
  return [
    { level: 1, text: whatChanged(flaw) },
    {
      level: 2,
      text: line === undefined ? 'Look closely at the line that changed in this code block.' : `Look closely at line ${line} of this code block.`,
      ...at,
    },
    { level: 3, text: `This line should be: ${flaw.originalLine.trim()}`, ...at },
  ];
}

const PLANTED_STATUS = { avoided: 'pending', caught: 'caught', shipped: 'applied' } as const;

function plantedBugs(input: LearnStateInput, sorted: readonly SessionEvent[]): PlantedBugView[] {
  // Same matching as the flaw outcomes, against the workspace as it is now (live) or was left (final).
  const outcomes = computeFlawOutcomes({
    events: input.events,
    flaws: input.flaws,
    starterFiles: input.starterFiles,
    finalFiles: input.workspaceFiles,
  });
  const responses = new Map(ofType(sorted, 'ai_response').map((r) => [r.messageId, r]));

  return input.flaws.map((flaw): PlantedBugView => {
    const outcome = outcomes.find((o) => o.flawId === flaw.id)?.outcome ?? 'avoided';
    const code = responses.get(flaw.responseMessageId)?.codeBlocks.find((b) => b.index === flaw.blockIndex)?.code;
    return {
      flawId: flaw.id,
      messageId: flaw.responseMessageId,
      blockIndex: flaw.blockIndex,
      hints: plantedLadder(flaw, code).slice(0, openedLevels(sorted, 'planted', flaw.id)),
      status: PLANTED_STATUS[outcome],
    };
  });
}

/** Tick rules: the doc comment on PLAYBOOK_STEPS in shared/src/learn.ts. */
function playbook(input: LearnStateInput, sorted: readonly SessionEvent[], planted: PlantedBugView[]): PlaybookStep[] {
  const namesRepo = promptNamesRepo(input.starterFiles);
  const responseT = new Map(ofType(sorted, 'ai_response').map((r) => [r.messageId, r.t]));
  const firstApply = sorted.findIndex((e) => e.type === 'apply');
  const firstChange = sorted.findIndex((e) => e.type === 'apply' || e.type === 'file_edit');
  const firstAfter = (from: number, match: (e: SessionEvent) => boolean) =>
    from === -1 ? undefined : sorted.slice(from + 1).find(match);

  const ticks: Record<PlaybookStepId, SessionEvent | 'done' | undefined> = {
    'open-code': sorted.find((e) => e.type === 'file_open'),
    'run-tests-first': sorted.find(isVisibleTestRun),
    'plan-note': sorted.find((e) => e.type === 'note'),
    'scoped-prompt': sorted.find((e) => e.type === 'ai_prompt' && (e.contextFiles.length > 0 || namesRepo(e.text))),
    'read-before-apply': sorted.find((e) => {
      if (e.type !== 'apply') return false;
      const answeredAt = responseT.get(e.responseId);
      return answeredAt !== undefined && e.t - answeredAt >= READ_BEFORE_APPLY_MS;
    }),
    'test-after-apply': firstAfter(firstApply, isVisibleTestRun),
    'note-changes': firstAfter(firstChange, (e) => e.type === 'note'),
    // Judged from the files, not from one event, so it carries no seq.
    'caught-planted': planted.some((p) => p.status === 'caught') ? 'done' : undefined,
    submit: sorted.find((e) => e.type === 'session_end' && e.reason === 'submitted'),
  };

  return PLAYBOOK_STEPS.map(({ id, title, detail }): PlaybookStep => {
    const tick = ticks[id];
    const step: PlaybookStep = { id, title, detail, done: tick !== undefined };
    if (tick !== undefined && tick !== 'done') step.doneAtSeq = tick.seq;
    return step;
  });
}

/** The Guide panel's state (Learn mode). Pure: everything comes from `input`. */
export function computeLearnState(input: LearnStateInput): LearnStateResponse {
  const sorted = sortEvents(input.events);
  const planted = plantedBugs(input, sorted);
  return {
    playbook: playbook(input, sorted, planted),
    scenarioBugs: scenarioBugs(input, sorted),
    plantedBugs: planted,
  };
}

/** D53: the keys are left out (not set to undefined), so they cannot reach the client or the coach. */
function withoutTopicAndStatus({ topic: _topic, status: _status, ...bug }: ScenarioBugView): ScenarioBugView {
  return bug;
}

/**
 * The Hints tab's state (Practice mode, D42, D53): scenario-bug ladders only, never a playbook or planted
 * bugs. While the session is active (`live`) no bug carries a topic or status; once ended (`final`) the bugs
 * are as in Learn's ended view. Pure: everything comes from `input`.
 */
export function computePracticeState(input: ScenarioBugInput): LearnStateResponse {
  const bugs = scenarioBugs(input, sortEvents(input.events));
  return {
    playbook: [],
    scenarioBugs: input.mode === 'live' ? bugs.map(withoutTopicAndStatus) : bugs,
    plantedBugs: [],
  };
}

/** The state a Learn or Practice session shows. */
export function stateFor(helpMode: HelpMode, input: LearnStateInput): LearnStateResponse {
  return helpMode === 'practice' ? computePracticeState(input) : computeLearnState(input);
}

/** Every in-session coach question (`coach_question`, D55), by t then seq. */
export function coachQuestionEvents(events: readonly SessionEvent[]): SessionEventOf<'coach_question'>[] {
  return ofType(sortEvents(events), 'coach_question');
}

/** The scenario's hint ladders; null when `hints.json` is missing or invalid. */
export async function readScenarioHints(scenario: LoadedScenario): Promise<HintsFile | null> {
  const file = await readHintsFile(scenario.dir);
  return file.present && file.result.ok ? file.result.hints : null;
}

/**
 * Reads the learn-state input fresh from the session and its scenario. Never reads notes, reference or hidden
 * tests; a Practice session's flaws.json is not read either.
 */
export async function readLearnInput(
  services: PracticeServices,
  sessionId: string,
  scenario: LoadedScenario,
  mode: LearnStateInput['mode'],
  helpMode: HelpMode,
): Promise<LearnStateInput> {
  const [events, flaws, hints, starterFiles, workspaceFiles] = await Promise.all([
    services.store.readEvents(sessionId),
    helpMode === 'learn' ? services.store.readFlaws(sessionId) : [],
    readScenarioHints(scenario),
    readFiles(starterDir(scenario)),
    readFiles(workspaceDir(services, sessionId)),
  ]);
  return { events, manifest: scenario.manifest, hints, flaws, workspaceFiles, starterFiles, mode };
}

/** The session's mode when it is Learn or Practice; 409 for a Test session (old summaries without a mode included). */
function requireHelpMode(summary: SessionSummary): HelpMode {
  const mode = sessionMode(summary);
  if (mode === 'test') throw conflict('Hints are only available in Learn and Practice sessions.');
  return mode;
}

/** GET /api/learn/:sessionId — live while the session is active, final once it has ended. */
export async function getLearnState(services: PracticeServices, sessionId: string): Promise<LearnStateResponse> {
  const summary = await services.store.readSummary(sessionId);
  const helpMode = requireHelpMode(summary);
  const scenario = await loadScenarioById(services.scenariosDir, summary.scenarioId);
  const mode = summary.status === 'active' ? 'live' : 'final';
  return stateFor(helpMode, await readLearnInput(services, sessionId, scenario, mode, helpMode));
}

function parseOpenHint(body: unknown): OpenHintRequest {
  const input = isRecord(body) ? body : {};
  const { target, bugId } = input;
  if (target !== 'scenario' && target !== 'planted') throw badRequest('target must be "scenario" or "planted"');
  if (typeof bugId !== 'string' || bugId.trim() === '') throw badRequest('bugId must be a non-empty string');
  return { target, bugId };
}

/** Scenario bugs are matched by their public `bug-<number>` id (the state carries no authored ids). */
function findBug(state: LearnStateResponse, request: OpenHintRequest): { hints: HintView[] } | undefined {
  return request.target === 'scenario'
    ? state.scenarioBugs.find((bug) => bug.bugId === request.bugId)
    : state.plantedBugs.find((bug) => bug.flawId === request.bugId);
}

/**
 * POST /api/learn/:sessionId/hints — opens the next level for one bug and logs `hint_open` (scenario bugs by
 * their public `bug-<number>` id, planted bugs by flaw id; Practice has scenario bugs only).
 * 400 bad body · 404 unknown bug · 409 a Test session, a planted bug in Practice, not active, or all levels
 * open. One at a time per session.
 */
export function openHint(services: PracticeServices, sessionId: string, body: unknown): Promise<OpenHintResponse> {
  const request = parseOpenHint(body);
  return exclusive(services, hintKey(sessionId), 'A hint is already being opened', async () => {
    const helpMode = requireHelpMode(await services.store.readSummary(sessionId));
    // Before any lookup, whatever the id: the answer never says whether a flaw id exists (D33, D42).
    if (helpMode === 'practice' && request.target === 'planted') throw conflict('Planted bugs have no hints in Practice.');
    const summary = await requireActive(services, sessionId);
    const scenario = await loadScenarioById(services.scenariosDir, summary.scenarioId);
    const input = await readLearnInput(services, sessionId, scenario, 'live', helpMode);
    const bug = findBug(stateFor(helpMode, input), request);
    if (!bug) {
      throw new PracticeError(404, `Unknown ${request.target === 'scenario' ? 'bug' : 'planted bug'}: ${request.bugId}`);
    }
    if (bug.hints.length >= LEVELS) throw conflict(`All ${LEVELS} hint levels are already open.`);

    const level = (bug.hints.length + 1) as HintView['level'];
    await services.store.appendServer(
      sessionId,
      { type: 'hint_open', target: request.target, bugId: request.bugId, level },
      services.now(),
    );
    const state = stateFor(helpMode, { ...input, events: await services.store.readEvents(sessionId) });
    const hint = findBug(state, request)?.hints[level - 1];
    if (!hint) throw new Error(`Hint level ${level} for ${request.bugId} did not open`);
    return { hint, state };
  });
}
