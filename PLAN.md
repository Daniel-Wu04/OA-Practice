# PLAN — AI-assisted interview practice app

Status: **approved by Daniel, 2026-10-10**, including the recommendations for Q1–Q4 (now D15–D18).
Research behind it: [research/interview-formats.md](research/interview-formats.md), [research/claude-code-integration.md](research/claude-code-integration.md), [docs/rubric.md](docs/rubric.md).

## Goal

A local, single-user app for practising AI-assisted coding rounds: a realistic starter repo with failing tests, a deliberately limited "junior AI dev" assistant, a full session log, and a grader that coaches on how the session went. Classic DSA practice is out of scope (Daniel uses NeetCode).

## Decisions

This section is the one home for rulings. Other docs point here.

| # | Decision | Why |
| --- | --- | --- |
| D1 | AI-assisted mode only; no classic DSA mode. | NeetCode already covers it; the AI round is what no free tool simulates. |
| D2 | Build the **Amazon OA profile** first, the **Meta profile** second. | Amazon's OA comes earlier in hiring, is single-stage (simpler), and offers Daniel's stack. |
| D3 | Web: React + Vite + TypeScript + Monaco. Server: Express + TypeScript, bound to `127.0.0.1` only. pnpm workspace. | Daniel knows MERN and wants code he can explain in interviews. Monaco is VS Code's editor, matching Amazon's browser VS Code. |
| D4 | Session storage: one JSONL event log per session plus a `summary.json`. No database. | The log is append-only; tens of sessions, not millions; readable in any editor. |
| D5 | Scenario repos: Node/Express backends (JS vs TS: open question Q1). | Amazon offers Node/MERN; it is Daniel's stack. |
| D6 | Scenarios are written by **Opus subagents in Claude Code sessions**, on request. A validator gates each one (visible tests fail on starter, all tests pass on reference). Agent reports to the lead are spoiler-free. | No generator code to build; ordinary Claude Code use; practice starts sooner. |
| D7 | Default provider: **Anthropic Messages API** with a personal Console key in `.env`, read only by the server. `FakeProvider` for all tests. The `claude -p` CLI provider is dropped from v1. | Chat-only by construction (no tools, no CLAUDE.md, no MCP). The CLI route needs 5 flags + 5 env vars that are not documented together, the binary is not on PATH, and its terms reading is only MEDIUM. |
| D8 | **No API key use until everything passes with stand-in subagents on Daniel's plan.** The first live calls are reviewed with Daniel one by one. | Daniel's rule (2026-10-10). |
| D9 | Junior model (Haiku vs Sonnet) is chosen by a stand-in comparison in M6, and stays a setting. Realism comes from guardrails in the system prompt, not from a weak model. | Amazon's assistant is unhelpful because of guardrails; HackerRank's default model is strong. |
| D10 | "Unreliable junior" flaws are injected **by code** (a known mutation applied to the AI's code block), never by prompting. | The log records exactly what changed, so the grader can check catch rate reliably. |
| D11 | Grading follows [docs/rubric.md](docs/rubric.md): outcome and process scored separately; computed metrics in code; the LLM judges the rest with cited log events. | Computed metrics are free and stable, so trends mean something. |
| D12 | Code runner v1: temp workspace + timeout + CPU limit. Labelled "not a security boundary". Docker only if Daniel asks. | Code that runs is Daniel's and Opus-authored; Docker is not installed. |
| D13 | The API key comes from Daniel's **personal** Console organization, never an employer's; it is never exported in the shell profile, committed, or pasted into chat. | In `-p` mode Claude Code always uses `ANTHROPIC_API_KEY` when present, which would silently move Daniel's own Claude Code usage to API billing. |
| D14 | The app's name and logo use neither "Claude" nor "Anthropic". | Anthropic's naming rules. |
| D15 | Scenario repos are **JavaScript + Jest + supertest**. | Closest match to Amazon's "Node js with MERN" option; no compile step in the test loop. |
| D16 | App data lives **outside the repo** in `~/.local-practice/` (configurable). | Spoilers and personal logs stay out of git and out of VS Code's file tree. |
| D17 | **No MongoDB** in scenario repos: an in-memory data layer behind a repository module. | No database server, and Docker is not installed. Persistence bugs can still be planted in the repository layer. |
| D18 | **Monaco** approved, even though it is a heavy dependency. | Matches Amazon's browser VS Code. |
| D19 | **Parallel build waves** (see Build waves) override the "one step at a time" rule for this project. | Daniel's call, 2026-10-10, to get to a usable app faster. |
| D20 | The lead runs **all waves without a per-wave "go"** and dispatches reviews at its own judgement; it reports to Daniel when the system is complete or blocked. Still Daniel's: the junior model pick (M6) and every live API call (M8). | Daniel, 2026-10-10: "build everything, run review and checks as needed". |
| D21 | Sonnet 5.5 / Opus 5.5 calls send the server-side refusal fallback (`fallbacks: 'default'`, beta). The log records which model actually answered. | Anthropic's API guidance for these models; a refusal then reroutes instead of failing. Daniel may drop it. |
| D22 | Effort: junior `low`, grader `medium`. | Chat latency and cost for the junior; judgement depth for the grader. Confirmed or changed after the first live calls. |
| D23 | **Junior default is Sonnet 5.5** (was Haiku). | Daniel, 2026-10-10: match the level candidates reported — a capable current model held back by guardrails. Three stand-in rounds on the real scenarios passed ([research/junior-standins.md](research/junior-standins.md)). |
| D24 | After a session ends, the report **reveals every planted AI bug** (should-be vs AI-wrote line, plain-language explanation, outcome) and offers the scenario's **answer key** behind a spoiler toggle. | Daniel, 2026-10-10: "show the bug, and an explanation, but keep it easy to understand". Explanations are deterministic templates — no model call. |
| D25 | A **coach chat** on the report page, available only after a session ends: sees the log, diffs, answer key and grader report; plain-language answers; Sonnet 5.5; 40 questions per session. | Daniel, 2026-10-10: "let me ask questions in a chat agent in the app". Session material goes in the system prompt so caching makes follow-ups cheap. |
| D26 | All development and testing runs on the fake provider and stand-in subagents; **live API calls happen once, at the end**, each shown to Daniel first. | Daniel, 2026-10-10. Restates D8 for the remaining work. |
| D27 | **Native macOS app** `Local Practice.app` (Swift + WebKit, built with the installed Xcode `swiftc`, no new npm dependency): opening it starts the server as a child process and shows the site in its own window; closing the window or ⌘Q stops the server; the server also exits if the app dies. The server serves the built web app in this mode. `pnpm app:build` builds and installs into `~/Applications`. Links open in the default browser; a port already in use is reported, not doubled. | Daniel, 2026-10-10: "open and close with this app". A Chrome `--app` window was rejected: Chrome keeps running after its last window closes, so it can't own the server's lifecycle. |
| D28 | **Research check, then 3 more planted-bug operators:** a researcher ranks which AI mistakes AI-assisted rounds actually expect candidates to catch; then add deterministic operators `drop-guard` (remove a validation/not-found check), `weaken-assertion` (when the AI writes a test), `hallucinated-method` (a plausible non-existent method). Over-engineering and inefficient approaches are left to the model, not planted. | Daniel, 2026-10-10, after asking whether planted bugs match what's tested: today's 6 operators cover one reported category (subtle slips) only. |
| D29 | **In-app scenario generator deferred.** New scenarios keep coming from Opus agents in Claude Code sessions (on the plan, validated, spoiler-free). | Daniel, 2026-10-10: "in app gen later". |

## Architecture

```text
web/      React + Vite + Monaco  ──HTTP──▶  server/  Express (127.0.0.1)
                                              ├─ scenarios  (load, copy starter → workspace)
                                              ├─ runner     (run tests in workspace, parse results)
                                              ├─ sessions   (append events, write summary)
                                              ├─ junior     (build request, inject flaws, call provider)
                                              ├─ grader     (computed metrics + LLM judgement)
                                              └─ providers  (FakeProvider, AnthropicApiProvider)
shared/   TypeScript types: scenario.json schema, log events, provider interface
```

**Data lives outside the repo** (default `~/.local-practice/`, configurable; see Q2), so solutions never show up in git diffs or in VS Code's file tree:

```text
~/.local-practice/
  scenarios/<id>/
    scenario.json      profile, title, task text, time limit, read-only paths, stages (Meta)
    starter/           the repo you see, with visible tests
    hidden-tests/      run only at the end, for the outcome score
    reference/         the fixed repo, never shown in the UI
    notes.md           author's bug list for the grader (hidden)
  sessions/<id>/
    events.jsonl       one event per line (see the event list in docs/rubric.md)
    summary.json       outcome score, computed metrics, grader report
    workspace/         your working copy of the starter
```

## Junior AI assistant (Amazon profile)

- **Context:** the task README plus files you tag in the message. It never sees hidden tests, the reference, or `notes.md`. It cannot reach them: the server builds the request from tagged files only.
- **Guardrails (system prompt):** explains code, helps you navigate, interprets pasted errors and test output, gives syntax help, narrows down where a bug is when asked. It never writes the complete fix or a full file. Code snippets are short.
- **Apply button:** inserts a response's code block at the cursor and logs an `apply` event.
- **Flaw injection (toggle):** in "unreliable" mode, a set share of code-bearing responses get one mutation, such as a flipped comparison, an off-by-one, a swapped status code, a dropped `await` or a missing existence check. The original and the mutated snippet are logged secretly. At session end the code checks whether the flaw was **avoided**, **caught** or **shipped**.
  - Known limit: a mutation can be behaviourally harmless. That is acceptable in v1.
- **Exact payload:** one function, `buildJuniorRequest()`, produces the exact Messages API request. A dev script dumps it to a file so stand-in agents answer the same thing the API would see.

## Grader

- **Computed metrics** (code, from `events.jsonl`): orientation time, tests run after each apply, stacked unverified applies, reprompt runs, note gaps, flaw outcomes, read-only violations, and the rest listed in [docs/rubric.md](docs/rubric.md).
- **Explain check:** at session end, the app (code, not a model) picks the 1–2 largest applied blocks that survived into your final code, and you explain each in writing.
- **LLM judgement:** the input is the log, notes, final diff vs reference, computed metrics and explain-check answers. The output is JSON with a 1–4 score per dimension, the event ids cited as evidence, hard flags, and a written report. Every score needs evidence.
- **History page:** trends of the computed metrics and outcome score across sessions.

## Model usage

| Feature | During development | After M8 (runtime) |
| --- | --- | --- |
| Junior chat | `FakeProvider`; stand-in subagents (Haiku, Sonnet) on the plan | API, 1 call per message, Haiku or Sonnet |
| Grader | Computed metrics need no model; stand-in subagent on the plan | API, 1 call per session |
| Scenario creation | Opus subagent on the plan, per request | Same |
| Flaw injection, explain-check selection | No model | No model |

- **Runaway guards:** a max-output-token cap per call, a cap on messages per session, no automatic retry loops.
- **Usage display:** token usage is logged per call and shown in the UI.
- **Cost estimates** come at M8, after checking current prices.

## Development rules

- Every builder spec forbids live model calls. Tests use `FakeProvider` and fixture logs.
- Each wave lists its exact files in one message and waits for Daniel's "go".
- Parallel builders own disjoint folders, never run `pnpm install` (every dependency is installed in Wave 0), and run only their own test files.
- Commits are allowed after each verified step, on `main`. Reviews by the `reviewer` agent run only when Daniel asks.
- New dependencies: confirm the real package (name, publisher, downloads) before installing; heavy ones need Daniel's OK (list below).

## Milestones

| | Milestone | Done when |
| --- | --- | --- |
| M1 | Scaffold | `pnpm dev` serves web + server on 127.0.0.1; `pnpm test` passes; a test proves the server will not bind to a non-loopback address. |
| M2 | Scenario format, runner, validator | A toy fixture scenario (in the repo, for tests only): the validator reports visible tests failing on starter and all tests passing on reference; an infinite-loop test is killed by the timeout; results are parsed per test. |
| M3 | First two Amazon-style scenarios | An Opus subagent writes them to the data folder; the validator passes both; the lead sees only spoiler-free reports. |
| M4 | Workspace + session log | Daniel can do a full 60-minute session with **no AI**: file tree, editor, test panel, timer, notes. Read-only files are enforced; hidden tests run at the end; `events.jsonl` has every non-AI event type. |
| M5 | Junior panel on `FakeProvider` | Chat, file tagging, Apply, flaw injector. Unit tests cover each mutation and each flaw outcome (avoided / caught / shipped). |
| M6 | Junior prompt via stand-ins | A prompt file and a test-message set; Haiku and Sonnet stand-ins compared side by side; Daniel picks the model. |
| M7 | Grader + history | Computed metrics rank a scripted strong log above a weak one; the stand-in grader does the same, cites evidence, and stays within ±1 across 3 runs; report and history pages work. |
| M8 | API provider | Key in `.env` (server only); the first live calls are reviewed one by one; usage shown per call; runaway guards tested. |
| M9 | Meta profile | Multi-stage scenarios with test-gated stages, whole-repo context, a "no AI in stage 1" switch, end-of-session probes. |

**Later, only after M9:** an in-app scenario generator (Opus via API; deferred by D29), interviewer mode, a Gen AI fluency drill.

### Status (2026-10-10)

| | State |
| --- | --- |
| M1–M5, M7, M9 | Built and verified (server 475 tests, web 280 tests; end-to-end API check passed on a temp data dir). |
| M6 | Stand-in comparison done ([research/junior-standins.md](research/junior-standins.md)); prompt tightened after round 1. **Model pick is Daniel's** (default `claude-haiku-5-5` in config). |
| M7 | Stand-in grader check passed ([research/grader-standins.md](research/grader-standins.md)). |
| M8 | Provider code built and tested against a mocked SDK. **No live call has been made; the first ones wait for Daniel's OK** (D8). |
| Scenarios | 4 practice scenarios in `~/.local-practice/scenarios/` (2 Amazon-style, 2 Meta-style), all passing `pnpm validate`. |
| After M9 | Sonnet junior default (D23), bug reveal + answer key (D24), coach chat (D25) built and verified (server 556 tests, web 315); stand-in checks in research/junior-standins.md and research/coach-standins.md. |
| Next | D28 research check → 3 new planted-bug operators; D27 native app. Live API calls last (D26). |

## Build waves

The milestones above are the done-criteria. The waves are the order they are built in.

| Wave | Runs | What |
| --- | --- | --- |
| 0 | 1 builder + the lead, in parallel | Scaffold with every dependency installed, plus empty route and panel slots (builder). Contracts in `shared/`, `docs/contracts.md`, fixture session logs and a toy scenario (lead). |
| 1 | Up to 9 builders + 2 Opus scenario writers | Runner · scenarios + validator · session store · flaw injector · computed metrics · providers + `buildJuniorRequest()` · editor UI · test panel/timer/notes · junior chat UI · report/history pages · two Amazon-style scenarios. |
| 2 | 2–3 builders | Connect UI ↔ server (M4), junior panel end to end on `FakeProvider` (M5), grader pipeline without the LLM (M7). |
| 3 | Mostly sequential; Daniel decides | Stand-in comparison and model pick (M6), stand-in grader checks (M7), API provider and first live calls (M8), then M9. |

Wave 1's size depends on Daniel's plan tier (Q5): the full wave on Max; about 4 at a time on Pro, so the usage limit does not pause everything.

## Dependencies to approve

- **App:** `express`, `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `typescript`, `tsx`, `vitest`, `supertest`, `@monaco-editor/react` (heavy: Monaco is several MB).
- **Also installed during the build:** `diff` (jsdiff — server and web), `react-markdown`, `jsdom`, `@testing-library/react` / `user-event` / `jest-dom`, and at M8 `@anthropic-ai/sdk`.
- **Scenario repos:** `express`, `jest`, `supertest`.
- **M8:** `@anthropic-ai/sdk`.

## Open questions

All resolved: Q1–Q4 became D15–D18. Q5 (plan tier): **Max 20x** — Wave 1 runs at full size, and M8 can draw on the monthly API credits.
