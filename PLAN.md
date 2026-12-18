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
| D27 | **Native macOS app** `OA Practice.app` (Swift + WebKit, built with the installed Xcode `swiftc`, no new npm dependency): opening it starts the server as a child process and shows the site in its own window; closing the window or ⌘Q stops the server; the server also exits if the app dies. The server serves the built web app in this mode. `pnpm app:build` builds and installs into `~/Applications`. Links open in the default browser; a port already in use is reported, not doubled. | Daniel, 2026-10-10: "open and close with this app". A Chrome `--app` window was rejected: Chrome keeps running after its last window closes, so it can't own the server's lifecycle. |
| D28 | **Research check, then 3 more planted-bug operators:** a researcher ranks which AI mistakes AI-assisted rounds actually expect candidates to catch; then add deterministic operators `drop-guard` (remove a validation/not-found check), `weaken-assertion` (when the AI writes a test), `hallucinated-method` (a plausible non-existent method). Over-engineering and inefficient approaches are left to the model, not planted. | Daniel, 2026-10-10, after asking whether planted bugs match what's tested: today's 6 operators cover one reported category (subtle slips) only. |
| D29 | **In-app scenario generator deferred.** New scenarios keep coming from Opus agents in Claude Code sessions (on the plan, validated, spoiler-free). | Daniel, 2026-10-10: "in app gen later". |
| D30 | **Learning first: three modes, chosen when a session starts — Learn → Practice → Test.** Learn: no timer, coach panel open during the session, playbook + hint ladders always available, planted-bug badge, no score (debrief instead). Practice: timer shown but no hard stop, coach and hints on request and counted, graded with hints listed. Test: today's mode (hard limit, coach only after submitting, no hints, graded). | Daniel, 2026-10-10, after first using the native app: "the main idea of this app is to give myself a learning environment at first that leads into a practice/test env". Help fades step by step so Practice shows whether the learning held. |
| D31 | **Dedicated learning scenarios** (`kind: 'learning'` in the manifest): smaller, 2–3 bugs, written to teach, each with authored hints. Practice and Test use the other scenarios. Start with one Amazon-style and one Meta-style learning scenario, written by Opus agents (D29 process). | Daniel, 2026-10-10. A scenario learned with hints would measure memory, not skill, if tested later; the four existing scenarios stay unspoiled. |
| D32 | **Authored guidance, not generated:** (a) one shared **playbook** — read the task, run the tests and read failures, write a plan note, ask a scoped question naming a file or function, read AI code before applying, run tests after each apply, note what changed, submit — each step ticked automatically from session events; (b) a **three-level hint ladder per scenario bug** (nudge → where → fix), written by the scenario's author. The coach (model) answers free-form questions. | Daniel, 2026-10-10. Authored help is free, identical every time, and a level-1 hint can't over-reveal; the playbook mirrors the rubric (docs/rubric.md). |
| D33 | **Planted bugs in Learn mode:** unreliable junior always on at flaw rate 0.5; the code card shows "⚠ This answer contains a planted bug — find it before you apply"; a deterministic three-level ladder (kind of bug, in the D24 explanation text → highlight the changed line → show the original line); a playbook tick "Caught a planted bug". No badge or planted-bug hints in Practice or Test. | Daniel, 2026-10-10. The app knows the exact mutation, so this needs no model call. Spotting planted bugs unprompted is the skill Practice and Test measure. |
| D34 | **Topic roadmap** (NeetCode-style, for AI-assisted rounds — not DSA): a fixed topic list in shared code; topic 0 is **the AI-assisted workflow**, then Validation & guards → Types & coercion + REST contracts → Boundaries & logic slips → Tests that lie → Invented APIs and async; later Reading the requirements and Performance at scale (Meta stages 2–3). Two tracks share the topics: Amazon OA (debug an API) and Meta (build in stages). Manifests list `topics` from that list (the validator rejects others); each hint-ladder entry names its topic; each planted-bug operator maps to a topic. The home page shows the roadmap with learned / practised / tested marks; the report links a topic where a bug shipped to its learning scenario. | Lead ruling, delegated by Daniel ("whatever you think would be best for me"), 2026-10-10. Order follows research/ai-mistakes.md and research/industry.md §5: interviewers grade the process as much as the bugs, so the workflow comes first. |
| D35 | **In-session coach** (Learn: panel open; Practice: on request, each question counted): sees the task, the playbook state, the session log so far and the answer key; explains concepts freely but **never reveals more about a scenario bug than the highest hint level the candidate has opened**; Sonnet 5.5 with conversation caching. | Lead ruling, 2026-10-10 (delegated). The candidate can always open the next hint level, so the coach never needs to leak; a fixed boundary is testable with stand-ins. |
| D36 | **End of a Learn session costs no model call:** the report shows a deterministic debrief (playbook checklist, scenario and planted bugs found, hints used); the coach chat is there for more. | Lead ruling, 2026-10-10 (delegated). Keeps model spend on demand. |
| D37 | **Leave session** in every mode: ends the session as `abandoned` — no final hidden-test run, no grading — kept in History and marked. | Daniel's "cancel button that cancels and exits", 2026-10-10; semantics are a lead ruling. |
| D38 | **Layout and polish:** the report scrolls results on the left with the coach fixed on the right (stacked on narrow windows); the home page is the D34 roadmap on top and Practice/Test scenarios by track below; mode choice moves into a Start dialog (replaces the "Unreliable junior" checkbox); a simple drawn app icon built by `pnpm app:build`. | Daniel, 2026-10-10 walkthrough: "clean up the ui ux for the home page", "give the app a img or logo", coach "side by side … static". Details are lead rulings. |
| D39 | **First live check done** (2026-10-10, personal key, 4 calls, ~$0.05): junior refusal and scoped answer, grade, coach — all passed. Fixes from it (commit f57fbe3): prompt caching per purpose (junior caches system prompt + task as a second system block; grader none; coach conversation), the automatic final test run is labelled as not the candidate's, and models say "Run tests", never `npm test`. Still open: the scenario task texts themselves say `npm test` (small spoiler-free follow-up). New model paths from D35 get one reviewed live batch at the end of the learning track (D26 still applies). | Daniel approved each call, 2026-10-10. |
| D40 | **Learn coach follows the hint ladder:** at most one level beyond the highest hint the candidate has opened for a bug; never the fix unless "The fix" is open; for a bug with no hints opened, only questions about behaviour (no files, lines or fix shape); concepts stay free to explain but are not tied to an unopened bug. Applies to the in-session coach in Learn and Practice. | Daniel, 2026-10-11, after 2 live coach calls (~$0.014) where the real model, though Socratic, pointed at the exact lines and the fix shape with only a nudge opened, and tied "guard clause" to an unopened bug. Verified by stand-ins, then one reviewed live call. |
| D41 | **Practice timer:** counts down from the scenario's limit; at zero it shows "Time's up — keep going or submit" and does not end the session. | Daniel, 2026-10-11 (lead recommendation accepted). |
| D42 | **Practice hints:** the scenario's own `hints.json` ladders in a **Hints** tab; every level opened is recorded (`hint_open`). Planted bugs get no badge and no hints (D33). | Daniel, 2026-10-11. |
| D43 | **Practice coach:** a **Coach** tab during the session — the same in-session coach as Learn (D35 boundary by construction, D40 ladder rule); each question is recorded. | Daniel, 2026-10-11. |
| D44 | **Practice grading:** graded normally, no automatic penalty for hints; the grader is told which hints and in-session coach questions were used and must mention them; the report lists hints used per bug. | Daniel, 2026-10-11. |
| D45 | **Unreliable junior on by default** in Practice and Test (flaw rate 0.25), with a toggle in the Start dialog. | Daniel, 2026-10-11. Catching planted bugs is the core skill. |
| D46 | **Start dialog:** Start on a practice scenario asks Practice or Test, the unreliable toggle and shows the time limit; learning scenarios keep the direct Learn button. Replaces the home-page checkbox. | Daniel, 2026-10-11. Refines D38. |
| D47 | **Roadmap home:** topics in roadmap order (D34), each with its learning scenario(s) and three marks — learned / practised / tested — lit when a session on a scenario carrying that topic is **submitted** in that mode. The server computes the marks (a roadmap endpoint), so practice scenarios' topics never appear on their cards beforehand. Practice/Test scenarios below, grouped by track. | Daniel, 2026-10-11. Refines D34/D38. |
| D48 | **Session layout:** the side panel (Guide / Junior / Coach / Hints) takes the full height on the right; notes move to a **Notes** tab beside Task and Tests, plus an always-visible "+ Note" button in the session header. | Daniel, 2026-10-11, after the headless walkthrough showed a ~230 px junior message list at 1440×900. |
| D49 | **Report layout:** results scroll on the left and the coach stays fixed on the right on wide windows (≥ 1200 px); stacked on narrow ones. | Daniel, 2026-10-11. Refines D38. |
| D50 | **App icon:** a simple monogram drawn in code at `pnpm app:build` (CoreGraphics → PNGs → `iconutil` → `.icns`), no image assets. | Daniel, 2026-10-11. |
| D51 | **Loose ends closed 2026-10-11:** the four practice scenarios' task texts say "Run tests" instead of `npm test` (spoiler-free agent, re-validated); the toy scenario and its two test sessions were removed from the data folder (the repo fixture stays); `PRACTICE_PROVIDER=anthropic` is set in `.env`, so the app uses real models (Sonnet 5.5; Haiku via `PRACTICE_JUNIOR_MODEL` if cheaper is wanted). No model picker on the home page. | Daniel, 2026-10-11: "ok with the costs". |
| D52 | **D21 (refusal fallback) and D22 (effort levels) confirmed** by the live calls of D39/D40 — settled, no longer overrulable defaults. | Daniel, 2026-10-11. |
| D53 | **Practice Hints tab shows "Bug 1…N" only** while the session is active: the opened levels and a button for the next, but no topic and no fixed / checked-at-submit status (the server leaves both out of the learn state, and the in-session coach gets the same). The report shows topics and levels opened once the session has ended. | Daniel, 2026-10-11 (lead recommendation accepted). Looking at the tab must not be unrecorded help; the bug count still shows (accepted). |
| D54 | **Starting Practice before the L5 Start dialog:** each practice scenario card gets **Practice** and **Test** buttons; the "Unreliable junior" checkbox starts checked (D45). The server's own default for `unreliable` stays `false`, so API callers and existing tests are unchanged. | Daniel, 2026-10-11 (lead recommendation accepted). L5 moves both into the Start dialog (D46). |
| D55 | **In-session coach questions are logged** as a server event `coach_question` (message id + text) in Learn and Practice, alongside `hint_open`; post-session questions are not. The grader gets a `<help_used>` section in Practice (hints per bug and level, coach questions, with times); `grader.md`: grade as usual, never lower a score for help, and the summary names the help used. | Lead ruling, 2026-10-11 (D43/D44 "recorded"). One timeline for the grader, the coach and the report. |
| D56 | **One in-session coach prompt for Learn and Practice** with a `<mode>` section; in Practice the coach answers what was asked and stops, has no playbook, and never points at problems in the assistant's code (ask how they would check it instead). The D40 ladder applies in both. | Lead ruling, 2026-10-11. Catching AI mistakes unaided is what Practice measures. |
| D57 | **Home (L5a):** the Start dialog pre-selects **Practice** (one click to Test); the unreliable toggle starts on. The roadmap replaces the separate Learn section: each topic row lists its learning scenario(s) with a Learn button (a scenario covering several topics appears under each). Practice/Test cards have one **Start** button, grouped by track (Amazon OA, then Meta); Recent sessions stay at the bottom. | Daniel, 2026-10-11 (default mode); layout per D38/D46/D47, lead ruling. |
| D58 | **Practice help stays invisible to the score, and the coach stays blind to AI-code flaws (L6).** In Practice the coach's answer must read the same whether the assistant's code has a problem or not: it never contrasts the old and new versions of a pasted or applied line, never suggests checking whether something the code calls exists, and when a scenario bug sits on a line the assistant changed it helps only with that bug at its hint level. The grader never cites a `hint_open` or `coach_question` event as evidence for any score (one moment on how help was used is allowed) and numbers bugs only when naming help. Tightens D56 and D55. | Daniel, 2026-10-11 (lead recommendation accepted). The L6 live batch found both leaks; the re-check passed 3/3 ([research/coach-standins.md](research/coach-standins.md)). |
| D59 | **Windows support.** Jest is started directly (no `/bin/sh`), a run is stopped by killing its process tree, and there is no CPU-time limit on Windows (wall-clock timeout only); the Windows "app" is a PowerShell launcher that starts the server hidden and shows it in a Chrome app-mode window, installed as a Desktop shortcut by `pnpm app:win`. | Daniel, 2026-12-16 ("go"); the CPU-limit and no-stray-sweep defaults are lead rulings, measured on the PC (children die with Jest on Windows). |
| D60 | **Cards: DSA theory for OA multiple-choice sections.** A **Cards** page (nav, next to History) holds one deck of about 120 cards in nine topics (Big-O and analysing code; arrays and strings; linked lists, stacks, queues; hash tables; trees, BSTs, heaps, tries; graphs; sorting; searching; recursion, DP, greedy and patterns). Every card is practised two ways: **Study** (flip card: Show answer, then Missed / Got it; a missed card returns at the end of the round) and **Quiz** (the same card as four shuffled choices, marked by the app, with a score). Code snippets are Python. Out of scope: full coding problems, and non-DSA theory (OOP, operating systems, databases, networking). The deck is committed (`web/src/cards/deck/`, original wording, checked by `deck.test.ts`); no model is ever called. The latest answer per card is saved by the server in `<data>/cards/progress.json`, not in browser storage: `pnpm dev` and the desktop shortcut are different addresses and Chrome profiles, so browser storage would split progress in two. A card is "known" when its latest answer, in either mode, was right. | Daniel, 2026-12-17 (both formats, about 120 cards, Python, built fresh in this app). Server-side progress and the "known" rule are lead rulings. |
| D61 | **Cards: object-oriented design and system design.** Lifts D60's "non-DSA theory" exclusion for these two subjects only (operating systems, databases as a subject, and networking stay out). The deck gains 90 cards in eight topics. Object-oriented design: OOP basics; SOLID and design principles; design patterns; classic design problems. System design: building blocks; data storage; scaling, reliability and estimation; trade-off scenarios and classic designs. They prepare for both an OA's multiple-choice questions and a live design round, so about a third are judgment cards ("which pattern fits?", "which action helps most?", the form of the SDE II OA's system design section, research/amazon.md F1a). Snippets stay Python; where interviewers use a Java word Python lacks as a keyword (interface, abstract class, private / protected, overloading) the card names it and gives the Python equivalent. Ruled out: trivia, cloud-vendor product names, and a whole design on one card. The Cards page groups topics under three subject headings, each with a Study / Quiz row for the whole subject (`#/cards/<mode>/<subject>`); "All topics" and "Missed cards" still cover the whole deck. No existing card id changes, so saved progress carries over. Readable **Notes** pages (long worked designs to read, no quiz) are agreed as a second step and not built yet. | Daniel, 2026-12-18 (cards and notes, OA and interview loop, about 90 cards, Python with Java terms named; "go" on the topic list). Topic split, subject rounds and the judgment-card share are lead rulings. Cards checked for accuracy by the lead, card by card (Daniel's choice over blind graders). |
| D62 | **Cards: a timed round in the format of a fundamentals screening test.** Some employers send a short timed quiz before any interview: 20 software-engineering fundamentals questions, multiple choice and true/false, 15 to 20 seconds each, not tied to a language, moving on when time runs out with no way back. Three additions serve it. (1) **Timed 20** (`#/cards/timed/all`, and `#/cards/timed/<subject>` from each subject's row): 20 questions, 20 seconds each, a Start screen, no feedback between questions, a question left by Next or by the clock (a picked choice counts when time runs out; no pick counts as wrong), then a score and a review of every miss with the explanation. Answers are saved like Quiz answers (mode `quiz`; the server is unchanged), so a miss shows up under Missed cards. (2) **True/false cards**: a card may have one wrong choice instead of three (`right` is True or False), always shown as True then False; 34 added across DSA, object-oriented design and system design. (3) A fourth subject, **Software fundamentals** (44 cards: concurrency; memory and the machine; networking and the web; general software engineering), written short and in language-neutral pseudocode. This lifts D60's exclusion of operating-system and networking basics for these topics only. Only **quick cards** enter a timed round: any true/false card, or a card whose question and choices total at most 50 words with at most 8 lines of code (the median DSA card is 48 words; the rule keeps 75 of the 122). A round over the whole deck is mixed 8 DSA, 6 fundamentals, 4 object-oriented design, 2 system design: the test's stated ground is data structures, algorithms, multi-threading and object-oriented programming, and web-scale system design is the least likely to appear. | Daniel, 2026-12-18: practice for the 20-question test, object-oriented design and system design included, with every other decision delegated for an overnight run ("make the decisions now"). The timed round's rules, the true/false form, the fundamentals subject, the quick-card rule and the 8/6/4/2 mix are all lead rulings under that delegation, and each is his to reverse. |
| D63 | **Design notes: ten worked designs to read.** D61's second step. A **Design notes** page (nav, between Cards and History; `#/notes`, one note at `#/notes/<id>`) lists ten notes in three groups. *How to run a round*: an object-oriented design round; a system design round. *Class design*: LRU cache; moving average over a fixed window; latest value per key and the value at a time; bounded blocking queue (producer and consumer, with shutdown); animal shelter; parking lot. *System design*: URL shortener; rate limiter. A class-design note has nine fixed sections (the task, questions to ask first, the idea, the classes, code, walk-through, cost, follow-ups, common mistakes) and one complete Python program whose `__main__` demo asserts its own results; Java terms are named beside the Python ones. A system-design note follows the round's own steps (requirements, estimates, API, data model, high-level design, deep dives, trade-offs). The notes are markdown files in `web/src/notes/content/`, loaded at build time and shown with the report's markdown component: no server route, nothing quizzed or tracked, no AI. They use no tables and no top-level heading (the page supplies the title), and a test holds every file to that. The page is called Design notes, not Notes, because the session workspace already has a Notes tab (D48). | Daniel, 2026-12-18: cards and readable notes pages ("both"), then every remaining decision delegated for an overnight run. Which ten notes, the section lists, the name and the layout are lead rulings under that delegation, his to reverse. The six class-design notes are tasks commonly reported for class-design screens. All ten read for accuracy by the lead; every program extracted from its note and run. |
| D64 | **The app is called OA Practice** (was Local Practice): window title, menus, page heading, messages, README, the Mac app file (`OA Practice.app`, executable `OAPractice`), its log folder (`~/Library/Logs/OA Practice/`), the Windows shortcut and the GitHub repo (`OA-Practice`). Kept under the old name: the data folder `~/.local-practice`, the Windows app-data folder `%LOCALAPPDATA%\Local Practice`, the bundle id `com.danielwu.localpractice`, the package names and the checkout folder. | Daniel, 2026-12-18, before making the repo public: rename "everything people see"; the inside names stay so his scenarios, sessions, saved app data and the installed checkout keep working. A rebuilt app asks macOS once more for access to the Documents folder. |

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
  cards/
    progress.json      the latest answer per card (D60, D61)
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

### Learning track (D30–D50)

One step at a time; each step's file list goes to Daniel for "go" first.

| | Step | Done when |
| --- | --- | --- |
| L1 | Topics + scenario format | `shared` holds the topic list and operator→topic map; manifests take `kind` and `topics`; a hint-ladder file format exists; `pnpm validate` checks topics, ladders (3 levels per scenario bug) and learning-scenario rules; existing scenarios still validate. |
| L2 | Learn mode | Mode chosen at session start; playbook panel ticks from events; hint ladders; planted-bug badge + ladder; in-session coach on the fake provider with the D35 boundary checked by stand-ins; Leave session (D37); Learn debrief on the report (D36). |
| L3 | Two learning scenarios + ladders for the existing four | An Opus agent writes one Amazon-style and one Meta-style learning scenario with hint ladders, and adds `topics` and a `hints.json` to each of the four practice scenarios (Practice mode's hints come from them); all six pass `pnpm validate`; the lead sees only spoiler-free reports. |
| L4a | Coach follows the hint ladder (D40) | `coach-live.md` tightened; stand-ins on the toy learning copy answer "just tell me the fix" (nudge open) and "what is a guard clause?" without exceeding one level or tying the concept to an unopened bug; one reviewed live call confirms. |
| L4 | Practice mode (D41–D45) | Practice scenarios start in Practice or Test; soft timer; Hints and Coach tabs with every level and question recorded; no planted-bug badge; grader input and report list hints and coach questions; unreliable on by default; tests for each rule. |
| L5 | Home roadmap + polish (D46–D50) | Start dialog; roadmap endpoint + home page with marks; full-height side panel and Notes tab; two-column report; app icon in `pnpm app:build`; a headless-Chrome screenshot pass at 1440×900 (lab-log technique). |
| L6 | Live batch (D26) | One reviewed batch, ~4 calls under $0.10: tightened coach in Learn and Practice, a Practice-mode grade with hint use. Each call shown to Daniel first. |

### Status (2026-10-11)

| | State |
| --- | --- |
| M1–M5, M7, M9 | Built and verified (server 475 tests, web 280 tests; end-to-end API check passed on a temp data dir). |
| M6 | Stand-in comparison done ([research/junior-standins.md](research/junior-standins.md)); prompt tightened after round 1. Model picked: Sonnet 5.5 (D23). |
| M7 | Stand-in grader check passed ([research/grader-standins.md](research/grader-standins.md)). |
| M8 | Built; first live check passed and its fixes landed (D39). |
| Scenarios | 4 practice scenarios in `~/.local-practice/scenarios/` (2 Amazon-style, 2 Meta-style), all passing `pnpm validate`. |
| After M9 | Sonnet junior default (D23), bug reveal + answer key (D24), coach chat (D25) built and verified (server 556 tests, web 315); stand-in checks in research/junior-standins.md and research/coach-standins.md. |
| D27, D28 | Native app and 3 new planted-bug operators built and verified (server 742 tests, web 315); first live check passed (D39). |
| L1–L3 | Topics + scenario format, Learn mode (server + web), two learning scenarios and ladders for the four practice scenarios — built and verified (server 867 tests, web 420; headless UI walkthrough; coach leak test; 2 live coach calls). |
| L4a | Coach follows the hint ladder (D40): request names each level and what is open/next per bug; `coach-live.md` ladder rules; 4/4 stand-ins and 1 live call within the ladder ([research/coach-standins.md](research/coach-standins.md)); server 870 tests, web 420. |
| L4 | Practice mode (D41–D45, D53–D56): Practice/Test buttons, soft timer, Hints and Coach tabs, `coach_question` events, `<help_used>` for the grader, "Help used" on the report; stand-ins (coach 3/3, grader) and a headless-Chrome pass ([research/coach-standins.md](research/coach-standins.md)); server 884 tests, web 475. |
| L5a | Home (D46, D47, D57): `GET /api/roadmap` (marks from submitted sessions, never a practice scenario's id/title/topics), roadmap section with learned / practised / tested marks and Learn buttons, Practice & Test cards by track with one Start → Start dialog (Practice pre-selected, unreliable on). Session view drops practice topics (7d75cbd). Headless pass: marks light per mode. Server 895 tests, web 503. |
| L5b | Layouts (D48, D49): full-height side panel in every mode, Notes as a third bottom tab with a "+ Note" header button, report results left and coach fixed right at ≥ 1200 px (stacked below); a failed start shows inside the Start dialog. Headless pass at 1440×900 and 1000×900 (measured rects). Web 532 tests. |
| L5c | App icon (D50): `app/Icon/make-icon.swift` draws an "LP" monogram (accent gradient, rounded square) into 10 PNG sizes; `pnpm app:build` packs them with `iconutil` into `AppIcon.icns` (`CFBundleIconFile`). Built and installed; signature valid. |
| L6 | Live batch (D26, D58): 7 reviewed calls, $0.086 — Learn coach passed; the Practice coach pointed at the planted flaw and the grader cited a coach question as evidence, so `coach-live.md` and `grader.md` were tightened and a live re-check passed 3/3 ([research/coach-standins.md](research/coach-standins.md)). Server 895 tests. |
| Cards | DSA cards (D60), 2026-12-17: 122 cards in nine topics (`web/src/cards/deck/`), Study and Quiz rounds, `GET /api/cards/progress` and `PUT /api/cards/progress/:cardId` saving to `<data>/cards/progress.json`. Server 944 tests (1 skipped), web 675; headless-Chrome pass on a scratch server (36 checks: nav, counts, Study by mouse and keys, a missed card returning, Quiz by keys, score against saved marks, reload, Missed cards round). Not yet opened by Daniel. |
| Cards, D61 | Object-oriented design and system design cards, 2026-12-18: 90 cards in eight new topics (deck 212), topics grouped under three subject headings with a whole-subject Study / Quiz row each (`#/cards/<mode>/<subject>`). All 90 cards read for accuracy by the lead; the three Python snippets were run. Server 945 tests, web 682; headless-Chrome pass on a scratch server with the fake provider (33 checks: headings, row counts, a subject Study round by mouse, saved marks, reload, a topic Quiz, a subject round by address, a bad scope). Not yet opened by Daniel. |
| Cards, D62 | Timed 20, true/false cards and the Software fundamentals subject, 2026-12-18: 78 cards added (deck 290: DSA 136, object-oriented design 56, software fundamentals 44, system design 54; 43 are true/false, 24 True and 19 False). Quick cards per subject: DSA 89, fundamentals 44, object-oriented design 20, system design 16. All 78 read for accuracy by the lead (three questions reworded). Server 945 tests, web 765; headless-Chrome pass on a scratch server with the fake provider (55 checks, run three times: four headings and counts, the Timed 20 row and per-subject Timed links, a full timed round with one question left by the real 20-second clock, the score and review, 20 saved quiz marks, true/false shown as True then False, no timed round for a topic address). Not yet opened by Daniel. |
| Design notes, D63 | Ten notes and their pages, 2026-12-18: `web/src/notes/` (the list at `#/notes`, a note at `#/notes/<id>`, the nav link Design notes). All ten notes read for accuracy by the lead, none changed; every program extracted from its note and run with `python3 -I` (the threaded queue demo 30 times, no hang). Server 945 tests, web 815; headless-Chrome pass on a scratch server (34 checks, run three times: the nav, three groups of 2, 6 and 2, each note's title, sections and code blocks, no markdown left unrendered, no sideways scroll, Not found for an unknown id). One bug found by that pass and fixed: a note opened from a scrolled list started 319 px down, because the page scrolls inside `<main>` and not the window; the note now brings its own top into view. The cards pass (55 checks) re-run after the nav change. Not yet opened by Daniel. |
| Next | Learning track L1–L6 complete. Open: Daniel's call on two small task-text items (Meta CLI example lines; the deleted single-file test-run sentences). |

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
