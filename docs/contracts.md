# Contracts — the written agreement between parallel builders

Wave 0, 2026-10-10. Rulings live in [PLAN.md](../PLAN.md) → Decisions; this file is the interface every Wave 1 builder builds against. **If a contract here or in `shared/src/` / `web/src/contracts.ts` is wrong or missing something, stop and report — never change a contract file yourself.**

## Rules for every Wave 1 builder

- Write only inside the folders your track owns (table below), plus your own tests.
- Never run `pnpm install` / `pnpm add`; every dependency is already installed. Need another one → stop and report.
- Run only your own tests, e.g. `pnpm --filter ./server exec vitest run src/runner test/runner`. Other tracks are mid-build; their failures are not yours.
- `pnpm --filter <pkg> run typecheck` must pass for your package before you report.
- No live model calls, no LLM SDKs, no network except what your spec allows. No git commands. Never read `.env`.
- Import shared types from `@lp/shared`; never redefine them.

## Folder ownership (Wave 1)

| Track | Owns | Exports (from the folder's `index.ts`) |
| --- | --- | --- |
| 1 Runner | `server/src/runner/`, `server/test/runner/` | `runTests` |
| 2 Scenarios | `server/src/scenarios/` (incl. `router.ts`), `server/test/scenarios/` | `listScenarios`, `loadScenario`, `parseManifest`, `isReadOnly`, `isTestPath`, `safeJoin`, `listFiles`, `readFiles`, `createWorkspace`, `prepareFinalRun`, `validateScenario` |
| 3 Sessions | `server/src/sessions/` (incl. `router.ts`), `server/test/sessions/` | `createSessionStore`, `SessionStore`, `EventValidationError` |
| 4 Flaws | `server/src/junior/flaws/`, `server/test/flaws/` | `extractCodeBlocks`, `mutateCode`, `maybeInjectFlaw`, `createRng` |
| 5 Metrics | `server/src/grader/metrics/`, `server/test/metrics/` | `computeMetrics`, `computeFlawOutcomes`, `selectExplainBlocks` |
| 6 Providers | `server/src/providers/`, `server/src/junior/request.ts`, `server/src/junior/prompts.ts`, `server/scripts/dump-junior-request.ts`, `server/test/providers/` | `FakeProvider`, `createProvider`, `buildJuniorRequest`, `loadJuniorSystemPrompt` |
| 7 Editor UI | `web/src/workspace/` | `Workspace` |
| 8 Session UI | `web/src/session/` | `TaskPanel`, `Timer`, `TestPanel`, `NotesPanel` |
| 9 Junior UI | `web/src/junior/` | `JuniorPanel` |
| 10 Report UI | `web/src/report/` | `HomePage`, `ReportPage`, `HistoryPage` |
| 11–12 Scenarios | `~/.local-practice/scenarios/<id>/` (the app reads them only from there); the bundled ones are also in `scenarios/<id>/` and are copied in by `pnpm scenarios:install` (D65) | — |

Lead-owned, read-only for builders: `shared/src/`, `web/src/contracts.ts`, `docs/`, `fixtures/`, `server/src/junior/prompts/*.md`, `server/src/app.ts`, `server/src/index.ts`, `web/src/App.tsx`.

## Server module signatures

```ts
// Track 1 — server/src/runner/
interface RunTestsOptions {
  cwd: string;                 // a prepared directory with node_modules present (symlink is fine)
  testRunner: 'jest';
  testPaths?: string[];        // relative to cwd; default: all tests
  timeoutMs?: number;          // default 60_000; kill the whole process group when exceeded
  cpuSeconds?: number;         // default 60; enforced with `ulimit -t` via /bin/sh
}
function runTests(opts: RunTestsOptions): Promise<TestRunResult>;

// Track 2 — server/src/scenarios/
interface LoadedScenario { dir: string; manifest: ScenarioManifest }
function listScenarios(scenariosDir: string): Promise<ScenarioListItem[]>;            // sorted by title; malformed → valid: false
function loadScenario(scenarioDir: string): Promise<LoadedScenario>;                   // throws if the manifest is invalid
function parseManifest(json: unknown, folderName: string): { ok: true; manifest: ScenarioManifest } | { ok: false; problem: string };
function isReadOnly(path: string, manifest: ScenarioManifest): boolean;
function isTestPath(path: string, manifest: ScenarioManifest): boolean;
function safeJoin(root: string, relPath: string): string;                              // throws on absolute paths, `..` escapes, NUL bytes
function listFiles(dir: string, manifest: ScenarioManifest): Promise<FileEntry[]>;     // recursive, sorted; excludes node_modules/, .git/, package-lock.json
function readFiles(dir: string): Promise<Record<string, string>>;                      // same exclusions; UTF-8 text files only
function createWorkspace(scenario: LoadedScenario, destDir: string): Promise<void>;    // copy starter/ (minus node_modules) + symlink node_modules → <scenario>/starter/node_modules
function prepareFinalRun(workspaceDir: string, scenario: LoadedScenario, destDir: string): Promise<void>; // copy workspace + overlay hidden-tests/ + symlink node_modules
function validateScenario(scenarioDir: string, run: (o: RunTestsOptions) => Promise<TestRunResult>): Promise<ValidationReport>;

// Track 3 — server/src/sessions/
function createSessionStore(sessionsDir: string): SessionStore;
interface SessionStore {
  create(init: { scenarioId: string; scenarioTitle: string; profile: ProfileId; timeLimitMinutes: number;
                 firstStageId: string; settings: SessionSettings; now?: Date }): Promise<SessionSummary>;
  dir(sessionId: string): string;
  appendServer(sessionId: string, payload: ServerEventPayload, at?: Date): Promise<SessionEvent>;
  appendClient(sessionId: string, events: ClientEvent[]): Promise<SessionEvent[]>; // throws EventValidationError (whole batch rejected)
  readEvents(sessionId: string): Promise<SessionEvent[]>;
  readSummary(sessionId: string): Promise<SessionSummary>;
  writeSummary(summary: SessionSummary): Promise<void>;     // atomic: temp file + rename
  list(): Promise<SessionSummary[]>;                        // newest first
  appendFlaw(sessionId: string, flaw: InjectedFlaw): Promise<void>;
  readFlaws(sessionId: string): Promise<InjectedFlaw[]>;
  writeExplainAnswers(sessionId: string, answers: Record<string, string>): Promise<void>;
  readExplainAnswers(sessionId: string): Promise<Record<string, string> | null>;
}

// Track 4 — server/src/junior/flaws/
function createRng(seed: number): () => number;            // deterministic, e.g. mulberry32
function extractCodeBlocks(text: string): CodeBlock[];
function mutateCode(code: string, rng: () => number):
  { code: string; operator: MutationOperator; originalLine: string; mutatedLine: string; description: string } | null;
function maybeInjectFlaw(text: string, opts: { rate: number; rng: () => number; responseMessageId: string; flawId: string }):
  { text: string; codeBlocks: CodeBlock[]; flaw: InjectedFlaw | null };

// Track 5 — server/src/grader/metrics/
function computeMetrics(input: MetricsInput): ComputedMetrics;
function computeFlawOutcomes(input: MetricsInput): FlawOutcomeRecord[];
function selectExplainBlocks(input: MetricsInput, max?: number): ExplainBlock[];   // max defaults to 2

// Track 6 — server/src/providers/, server/src/junior/
class FakeProvider implements LLMProvider {
  constructor(script: string[] | ((req: CompletionRequest, callIndex: number) => string), opts?: { latencyMs?: number });
  readonly calls: CompletionRequest[];
}
function createProvider(config: Config): LLMProvider;      // FakeProvider with the default dev script until M8
interface JuniorRequestInput { profile: ProfileId; model: string; taskText: string;
  contextFiles: { path: string; content: string }[]; history: ChatMessage[]; userText: string; maxTokens?: number }
function buildJuniorRequest(input: JuniorRequestInput): CompletionRequest;
function loadJuniorSystemPrompt(profile: ProfileId): string;   // reads server/src/junior/prompts/<profile>.md
```

## Routes

| Method & path | Owner | Wave |
| --- | --- | --- |
| `GET /api/health` | scaffold | 0 ✓ |
| `GET /api/scenarios` | Track 2 | 1 |
| `GET /api/sessions` | Track 3 | 1 |
| `POST /api/sessions/:id/events` | Track 3 (400 invalid batch · 404 unknown session · 409 session ended) | 1 |
| `POST /api/sessions` | integration | 2 |
| `GET /api/sessions/:id` | integration | 2 |
| `GET /api/sessions/:id/file`, `GET …/starter-file`, `PUT …/file` | integration | 2 |
| `POST /api/sessions/:id/tests` | integration | 2 |
| `POST /api/sessions/:id/end` | integration | 2 |
| `GET` / `POST /api/junior/:sessionId/messages` | integration | 2 |
| `GET /api/grader/:sessionId/report`, `POST …/explain` | integration | 2 |
| `POST /api/grader/:sessionId/grade` | M8 (501 on the fake provider) | 3 |
| `GET` / `POST /api/coach/:sessionId/messages` | coach (409 while a Test session is active — Learn and Practice sessions have the in-session coach (D35, D43); stored in `coach.jsonl`; an in-session question is also logged as `coach_question`) | post-M9, L2, L4 |
| `GET /api/roadmap` | L5a → `RoadmapResponse` (topics in roadmap order, learning scenarios per topic, learned / practised / tested marks from submitted sessions; never a practice scenario's id, title or topics) | L5a |
| `GET /api/learn/:sessionId` | L2, L4 (409 for a Test session) → `LearnStateResponse` (Practice: no playbook, no planted bugs, no bug topic/status while active) | L2, L4 |
| `POST /api/learn/:sessionId/hints` | L2, L4 (404 unknown bug · 409 Test session / not active / all levels open / `planted` target in Practice) → `OpenHintResponse` | L2, L4 |
| `GET /api/cards/progress` | Cards (D60) → `CardProgressResponse`: the latest mark per card id, `{}` when nothing is saved (500 when `<data>/cards/progress.json` is unreadable; the file is never overwritten in that state) | D60 |
| `PUT /api/cards/progress/:cardId` | Cards (D60): body `SaveCardAnswerRequest` → the saved `CardMark` (400 bad card id, `mode` or `correct`, or more than 2000 ids). The server does not know the deck: any well-formed id (`isCardId`) is accepted | D60 |

Request/response types for every route are in `shared/src/api.ts`; the cards types are in `shared/src/cards.ts`. Every route that takes a workspace path resolves it with `safeJoin`.

## Modes

`SessionSettings.mode` (shared/src/session.ts; absent = `test`). Learning scenarios run only in `learn`; practice scenarios in `practice` or `test` (`learn` → 400).

| | Learn | Practice | Test |
| --- | --- | --- | --- |
| Deadline | none (`deadlineAt` absent) | `deadlineAt` set; the client shows "Time's up — keep going or submit" at zero and never ends the session (D41) | `deadlineAt` set; the client ends the session with `timeout` |
| Unreliable junior | forced on, rate 0.5 | as sent (home page sends on, rate 0.25, D45/D54) | as sent (same) |
| Planted-bug badge + hints | yes (D33) | no | no |
| Scenario-bug hints | Guide tab, with topic and status | Hints tab, "Bug 1…N" only while active — no topic, no status (D53) | none |
| In-session coach | yes, with playbook | yes, no playbook (D43) | no (after the end only) |
| `hint_open` / `coach_question` events | yes | yes | never |
| Graded | no (debrief, D36) | yes; grader gets `<help_used>` (D44) | yes |
| Report extras | `learn` (debrief) | `practice` (`PracticeHelpView`: bugs with topic + levels opened, coach questions) | none |

## Session log rules

- **Server-emitted:** `session_start`, `stage_start`, `stage_complete`, `ai_prompt`, `ai_response`, `test_run`, `hint_open` (Learn and Practice), `coach_question` (Learn and Practice, active sessions only, L4), `session_end`. **Client-emitted:** everything in `CLIENT_EVENT_TYPES`.
- The server assigns `seq` (arrival order) and `t` (`at` − session start, floored at 0). Consumers process events sorted by `t`, ties broken by `seq`.
- **Ordering guarantee:** the client flushes pending edits (`WorkspaceHandle.flush()`) before every test run, prompt and session end, so a `file_edit` never arrives after the server event it preceded.
- **Edits:** `file_edit` covers typing only. Flush pending typing for a file on 1.5 s idle, on switching files, on `flush()`, and immediately before an apply, paste or revert in that file. After apply / paste / revert, the snapshot is updated without emitting `file_edit`.
- **Saves:** the Workspace calls `saveFile` on the same schedule as edit flushes; `flush()` waits for saves to finish.
- **Paste matching:** normalise both sides by trimming each line and dropping blank lines; equal → set `matchedResponseId` / `matchedBlockIndex` (latest response wins).
- **Read-only:** attempts to type in a read-only file emit `readonly_violation`, at most once per file per 10 s.
- **Secrets:** `events.jsonl` never contains flaw details; `flaws.json` and `notes.md` content never reach the client before the session ends. `hints.json` content never reaches the client before the candidate opens a level (L1 sends none; enforced from L2). The client never receives hidden tests or reference files.

## Scenario folders

Layout: `shared/src/scenario.ts` → `SCENARIO_LAYOUT`. Dependencies are installed once in `starter/` (`npm install`); every copy (workspace, reference run, final run) gets `node_modules` as a **symlink** to `<scenario>/starter/node_modules`.

Manifest `kind` and `topics` (optional in the JSON; both always present after parsing):

- `kind` — `"learning"` or `"practice"`; default `"practice"`. A learning scenario is small (2–3 planted bugs) and written to teach; it needs a `hints.json`.
- `topics` — ids from the fixed list in `shared/src/topics.ts` (`TOPICS`, PLAN.md D34); default `[]`. Unknown ids and duplicates are rejected. A learning scenario lists at least one.
- The scenario list (`ScenarioListItem`) always carries `kind`, but carries `topics` only for learning scenarios: on a practice card they would hint at the bugs.

`hints.json` (scenario root, next to `scenario.json`; never inside `starter/`) holds the authored hint ladders (PLAN.md D32). Types: `HintsFile` / `HintBug` in `shared/src/topics.ts`; parser: `server/src/scenarios/hints.ts`. Optional for practice scenarios, required for learning ones.

```json
{ "schemaVersion": 1, "bugs": [ { "id": "wrong-status", "topic": "rest-contracts", "hints": ["nudge", "where", "fix"], "tests": ["tests/tasks.test.js > tasks API POST /tasks creates a task and returns 201"] } ] }
```

- `schemaVersion` is 1; `bugs` is a non-empty array.
- Each bug: `id` kebab-case and unique in the file; `topic` a topic id other than `workflow` (a process topic taught by the playbook); `hints` exactly three non-empty strings (nudge → where → fix); `tests` a non-empty list of distinct test ids (`${file} > ${name}`, as in `TestCaseResult.id`) that pass only once this bug is fixed.
- `hints.json` content never reaches the client in L1: no route returns it and `ScenarioListItem` / `ScenarioManifest` do not carry it.

`validateScenario` checks, in order (stop running tests if 1–3 fail):

1. `manifest` — parses; `schemaVersion` 1; `id` equals the folder name; `amazon-oa` has exactly one stage; `timeLimitMinutes` > 0; `taskFile` exists in `starter/`.
2. `layout` — `starter/`, `reference/`, `hidden-tests/` and `notes.md` exist; `hidden-tests/` holds ≥ 1 `*.test.js`.
3. `deps` — `starter/node_modules/jest` exists (fix: `npm install` in `starter/`).
4. `tests-unchanged` — every file under `visibleTestPaths` and `readOnlyPaths` is byte-identical in `starter/` and `reference/`.
5. `hidden-not-in-starter` — no `hidden-tests/` path already exists in `starter/`.
6. `starter-fails` — visible tests on a copy of `starter/`: completed, no suite errors, failed ≥ 1.
7. `reference-passes` — visible + hidden tests on a copy of `reference/` with `hidden-tests/` overlaid: completed, no suite errors, failed = 0, total > the visible total.
8. `hints` — no `hints.json`: ok for a practice scenario, a failure for a learning one. A present file must parse (rules above); a learning scenario needs 2–3 bugs; every listed test id must be one of the reference run's test ids (so the reference run must have completed). Skipped when 1–3 fail.

## Runner

- Command: `node <cwd>/node_modules/jest/bin/jest.js --ci --json --outputFile=<temp file> [testPaths…]`, run through `/bin/sh -c 'ulimit -t <cpuSeconds>; exec …'` with `cwd`.
- **Environment:** pass only `PATH`, `HOME`, `NODE_ENV=test`, `CI=true`, `FORCE_COLOR=0`. Never pass anything else through — in particular no `PRACTICE_*` or `ANTHROPIC_*` variables.
- Spawn detached; on timeout kill the process group (`process.kill(-pid, 'SIGKILL')`) and return `timedOut: true`.
- A test file that fails to load becomes a `SuiteError` (Jest reports a failed file with no assertion results).

## Flaw injection

- Only responses with ≥ 1 code block are eligible; inject when `rng() < rate`. Mutate the **largest** block (most lines; ties → first).
- `mutateCode` collects every candidate site across all operators, then picks one uniformly with `rng`. Never mutate inside comments, string literals or template literals. Return `null` when no site exists (then no flaw).
- The returned text is the original text with only that block's code replaced; `codeBlocks` reflects the mutated code.

## Metrics and explain blocks

Definitions are the doc comments in `shared/src/metrics.ts`. `selectExplainBlocks`:

1. Candidates: the first AI insert of each `(responseId, blockIndex)`.
2. Surviving lines: the insert's non-blank lines whose trimmed text matches a trimmed line of the final file at the insert's path. Keep candidates with ≥ 3 surviving lines.
3. `startLine`: the first final-file line matching the first surviving line that has ≥ 8 non-whitespace characters.
4. `endLine` = min(startLine + Lines(insert text) − 1, startLine + 19, final line count). `code` = those final-file lines.
5. Rank by surviving-line count (desc), then insert `seq` (desc). Take the first `max`.

## Fixtures

- `fixtures/scenarios/toy/` — a valid scenario in the exact layout above. Install its deps with `pnpm fixtures:install`. Starter: 1 of 4 visible tests pass. Reference + hidden: 7 of 7 pass.
- `fixtures/sessions/{strong,weak}/` — generated by `node fixtures/sessions/build.mjs`:
  - `events.jsonl`, `flaws.json`;
  - `final/` — the files that differ from the toy starter (final files = starter overlaid with `final/`);
  - `expected.json` — the metrics oracle: assert every non-null value in `exact`, plus `flawOutcomes`, `explainBlocks` and `directions`;
  - `summary.json` — an illustrative graded `SessionSummary` for UI tests.
- Build a `MetricsInput` from a fixture with: manifest = toy `scenario.json`; taskText = toy `starter/README.md`; starterFiles = every file under toy `starter/` (excluding `node_modules/` and `package-lock.json`); finalFiles = starterFiles overlaid with `final/`; referenceFiles = the same walk of toy `reference/`. Track 5 writes this small loader in its own test folder — it must not import Track 2.
