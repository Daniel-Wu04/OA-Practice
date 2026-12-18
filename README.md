# OA Practice

A local, single-user simulator for AI-assisted coding interview rounds (Amazon's "Code Repository" OA task, Meta's AI-native round). You fix and extend a small repo against failing tests while a deliberately limited "junior AI dev" assistant helps. Every action is logged, and at the end you get your test score, process metrics and (with the API enabled) a coaching report.

The design and every decision behind it are in [PLAN.md](PLAN.md); the grading rubric is [docs/rubric.md](docs/rubric.md). The research notes the plan cites as `research/<name>.md` are kept private and are not in this repo.

## Requirements

- macOS, Linux or Windows 11, Node 24, pnpm (via `corepack enable pnpm`). On Windows, turn on **Developer Mode** (Settings > System > For developers): the server links each workspace's `node_modules` with a symlink, which Windows only allows without admin rights in Developer Mode.
- Practice scenarios: nine come with the repo and are installed by `pnpm scenarios:install` (see "Run it"). More can be written in Claude Code sessions (see "New scenarios").

## Run it

```sh
pnpm install
pnpm scenarios:install   # copies the bundled scenarios into your data folder and installs their packages
pnpm dev            # server on 127.0.0.1:5180, app on http://127.0.0.1:5173
```

Open <http://127.0.0.1:5173>, pick a scenario, and practise. Both processes listen on `127.0.0.1` only — nothing on your network can reach them.

Your data (scenarios, session logs, workspaces) lives in `~/.local-practice/`, outside the repo, so solutions never show up in git or in your editor's file tree. Change it with `PRACTICE_DATA_DIR` in `.env`.

## The bundled scenarios

The nine scenarios in [scenarios/](scenarios/) were written for practice from public candidate reports and guesswork about the format. They are not real assessment questions and may not resemble the real thing.

`pnpm scenarios:install` copies them into your data folder and runs `npm install` in each one (a download from the npm registry, about 50 MB per scenario). It never overwrites a scenario that is already in your data folder, so it is safe to run again. Each folder in `scenarios/` contains its answer key: open it only after you have practised that scenario.

## Native app (macOS)

```sh
pnpm app:build      # builds the web app and OA Practice.app, installs it in ~/Applications
```

- Open **OA Practice** from `~/Applications`. It starts the server and shows the site in its own window; closing the window or ⌘Q stops the server.
- It uses the same data as `pnpm dev`: `~/.local-practice` (and the repo's `.env`).
- The app serves the *built* web app, so after changing `web/` run `pnpm app:build` again. Server changes apply the next time you open the app. It runs the server from this checkout, so rebuild if you move the repo.
- The server log is `~/Library/Logs/OA Practice/server.log` (rewritten at each launch).
- `pnpm dev` and the app can't run at the same time — both use port 5180. The app tells you if the port is taken.
- Building needs Xcode (its `swiftc`).

## Native app (Windows)

```powershell
pnpm app:win        # builds the web app and puts a "OA Practice" shortcut on your Desktop
```

- Double-click **OA Practice** on the Desktop. It starts the server (no console window) and shows the site in its own Chrome window with no tabs or address bar; closing that window stops the server a second or two later.
- It uses the same data as `pnpm dev`: `%USERPROFILE%\.local-practice` (and the repo's `.env`).
- The shortcut serves the *built* web app, so after changing `web/` run `pnpm app:win` again. Server changes apply the next time you open it. It runs the server from this checkout, so run `pnpm app:win` again if you move the repo.
- The server log is `%LOCALAPPDATA%\Local Practice\server.log` (rewritten at each launch). The launcher tells you in a message box if something is missing or the server does not start.
- `pnpm dev` and the shortcut can't run at the same time — both use port 5180. The launcher tells you if the port is taken.
- It needs Google Chrome. Microsoft Edge is used as a fallback if Chrome is missing, but that path has not been tested.
- Two limits compared with macOS: a test run has no CPU-time limit on Windows (only the wall-clock timeout stops it), and the shortcut shows the PowerShell icon.

## A session

1. **Read first.** The task is in the bottom-left "Task" tab; the code is in the editor. Run the tests before you ask the AI anything.
2. **Narrate** in the Notes box as you go — what you're checking, why, and what you'll do next.
3. **Use the junior AI** on the right: attach the files it should see, ask bounded questions. It explains, narrows down and writes small, specific snippets, but won't hand you the fix. **Apply** inserts its code at your cursor.
4. **Unreliable junior** (a checkbox on the home page) secretly plants a subtle bug in some of its code answers. Catching them is part of the score.
5. **Submit** (or let the timer run out). Hidden tests run, you explain one or two blocks of AI code you kept, and the report opens.
6. **Review.** The report shows every bug the junior planted (the line it should have been, the line it wrote, and a plain explanation), the scenario's answer key behind a spoiler toggle, and a **coach** you can ask anything about the session.

## Cards

**Cards** (top bar) is a deck of about 290 theory cards in four subjects, for the multiple-choice part of an online assessment and for the questions a live interview asks:

- **DSA** (136 cards): Big-O and analysing code, arrays and strings, linked lists / stacks / queues, hash tables, trees and heaps, graphs, sorting, searching, and recursion / DP / greedy patterns.
- **Object-oriented design** (56 cards): OOP basics, SOLID and design principles, design patterns, and classic design problems (parking lot, elevator, vending machine, library).
- **Software fundamentals** (44 cards): concurrency (threads, races, locks, deadlock), memory and the machine (stack and heap, leaks, virtual memory, floating point), networking and the web (TCP and UDP, HTTP), and general software engineering (testing, typing, Git, SQL joins). Written short, with language-neutral pseudocode.
- **System design** (54 cards): building blocks (DNS, load balancer, CDN, cache, queue), data storage, scaling / reliability / estimation, and trade-off scenarios ("which action helps most?").

Code snippets are Python; where interviewers use a Java word that Python lacks (interface, abstract class, private), the card names it and gives the Python equivalent.

- **Study** flips a card: read the question, press **Show answer** (Space), then mark **Missed** (1) or **Got it** (2). A missed card comes back at the end of the round.
- **Quiz** shows the same card as four shuffled choices (keys 1–4, Enter to check); you get the explanation after each one and a score at the end. Some cards are true/false: two choices, always True then False.
- **Timed 20** copies a timed fundamentals screening test: 20 questions, 20 seconds each, no feedback between questions and no way back. A question ends when you press Next or when its time runs out (a choice you had picked still counts; no pick counts as wrong). The end shows your score and every miss with its explanation. **Start** on the Timed 20 row mixes the subjects (8 DSA, 6 fundamentals, 4 object-oriented design, 2 system design); **Timed** on a subject’s row stays in that subject. Only short cards are used: true/false cards, and cards of at most 50 words with at most 8 lines of code.
- Topics are grouped by subject. Each subject starts with an **All …** row for a round over the whole subject, and each topic shows how many cards you know. A card counts as known when your latest answer to it, in either mode, was right. **Missed cards** gathers everything whose latest answer was wrong.
- Progress is saved in `~/.local-practice/cards/progress.json`, so it is the same under `pnpm dev` and the desktop app. Delete that file to start over.
- The deck is in `web/src/cards/deck/`, one file per topic. No AI is involved: Cards works the same with either provider and costs nothing.

## Design notes

**Design notes** (top bar, between Cards and History) is ten worked designs to read before a class-design task or a design interview. Nothing is quizzed or tracked.

- **How to run a round:** an object-oriented design round, and a system design round: six steps each, a time plan for 45 minutes, and what the interviewer listens for.
- **Class design:** LRU cache, moving average over a fixed window, latest value per key (and the value at a time), bounded blocking queue (producer and consumer), animal shelter, parking lot. Each note goes from the task and the questions to ask first, through the idea and the classes, to one complete Python program, a walk-through of its demo, the cost of each method, follow-ups and common mistakes. Java terms are named beside the Python ones.
- **System design:** URL shortener and rate limiter, in the order of the round: requirements, estimates, API, data model, high-level design, deep dives, trade-offs.

Every program in a note runs as it stands: copy the code block into a file and run it with `python3` (3.10 or later); its demo checks its own results. The notes are markdown files in `web/src/notes/content/`. No AI is involved.

## The AI provider

| `PRACTICE_PROVIDER` | What answers | Cost |
| --- | --- | --- |
| `fake` (default) | An offline canned assistant — good for trying the UI | Free |
| `anthropic` | Claude via the Anthropic API | API credits |

To use the API, copy the example settings file and put in your own key. Any Anthropic API key works; create one in the [Claude Console](https://platform.claude.com). `.env` is git-ignored, so your key never reaches git.

```sh
cp .env.example .env
```

Then set these lines in `.env`:

```sh
PRACTICE_PROVIDER=anthropic
PRACTICE_ANTHROPIC_API_KEY=<your key>
PRACTICE_JUNIOR_MODEL=claude-sonnet-5-5    # or claude-haiku-5-5
PRACTICE_GRADER_MODEL=claude-sonnet-5-5
PRACTICE_COACH_MODEL=claude-sonnet-5-5
```

- **Use your own key, from a personal Console organization**, never an employer's. If it is the organization linked to your Claude plan, the plan's monthly API credits pay for it.
- **Set a spend limit** in the Console, so the worst case is "the app stops answering".
- **Never name it `ANTHROPIC_API_KEY`.** Claude Code always uses that variable when it is set, which would silently move your own Claude Code usage onto API billing. The server warns at start-up if it sees it.
- **Leave `ANTHROPIC_CUSTOM_HEADERS` unset** in the shell you start the app from: the SDK adds those headers to every request. (`ANTHROPIC_AUTH_TOKEN` and `ANTHROPIC_BASE_URL` are ignored by design.)
- **Rough cost** (estimates at current list prices, 2026-10, with the default Sonnet 5.5): a junior message is about $0.02, grading a session about $0.04, and a coach question a few cents (the session material is cached after the first question). A typical Amazon-style session is well under $1. Meta-style sessions send the whole project with every junior message (up to ~50k tokens), so a long one can reach a few dollars; `PRACTICE_JUNIOR_MODEL=claude-haiku-5-5` cuts that by about 20×.

Guardrails in the code: one message in flight per session, at most 60 junior messages and 40 coach questions per session, one grading per session, capped output tokens, no automatic retry loops. Token usage is shown under each assistant message and on the report.

## Terms

This app is for one person on their own machine. It calls the Anthropic API with your own key and never reads, stores or forwards Claude login credentials. If it ever became multi-user or hosted, each user would need their own API key under Anthropic's Commercial Terms, and the app must not use "Claude" or "Anthropic" in its name or logo.

## New scenarios

Scenarios are written by an Opus agent in a Claude Code session ("make me a new Amazon-style debug scenario" / "a new Meta-style multi-stage one"), following the format in [docs/contracts.md](docs/contracts.md). The agent's report to you stays spoiler-free. Check any scenario with:

```sh
pnpm validate <scenario-id>      # or a path to a scenario folder
```

It confirms the visible tests fail on the starter and every test passes on the hidden reference.

## Development

```sh
pnpm test                # all tests (run `pnpm fixtures:install` once first)
pnpm typecheck
node fixtures/sessions/build.mjs    # regenerate the scripted strong/weak session fixtures
```

- `server/` — Express API: scenarios, sessions, test runner, junior assistant, metrics, grader.
- `web/` — React + Vite + Monaco UI.
- `shared/` — types shared by both (the contracts).
- `fixtures/` — a toy scenario and scripted sessions used by tests (never used for practice).
- `scenarios/` — the bundled practice scenarios, answer keys included (see "The bundled scenarios").

Builders never make live model calls: tests use a fake provider, and prompts are tuned with stand-in agents first.
