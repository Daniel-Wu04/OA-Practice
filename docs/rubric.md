# Grading rubric — AI-assisted practice sessions

v1 draft, 2026-10-10. Derived from private research notes on the interview formats (not in this repo). No company publishes a scored rubric for these rounds, so the dimensions come from research and the scale and thresholds are our own starting values, to be tuned after the first real sessions.

## How a session is graded

**Two scores, never blended.**
- **Outcome** — what the company itself measures. Amazon profile: tests passed (visible + hidden) at session end. Meta profile: stages cleared.
- **Process** — the five dimensions below. This is coaching: Amazon says AI use is not scored, and Meta's rubric is not public.

**Two layers of evidence.**
- **Computed metrics** come from the session log in code. They are free, identical every run, and drive the history dashboard.
- **Judged criteria** come from the LLM grader reading the log, notes and final diff. Every judgement must cite the log events (timestamp + event id) it rests on; a score with no cited evidence is invalid.

**Scale, per dimension.**
- 1 — weak signals dominate
- 2 — mixed
- 3 — consistent strong signals (the pass bar)
- 4 — strong, plus at least one standout moment

## Dimensions

### 1. Problem-solving & approach
- **Strong:** reads code or runs the tests before the first prompt; writes a plan note; states the approach before asking for an implementation; lists assumptions and edge cases.
- **Weak:** first action is a prompt; first prompt is roughly the task text; asks the AI "how should I solve this?".
- **Computed:** `orientation_s` (stage start → first prompt; starting target ≥ 300 s in stage 1); `tests_before_first_prompt`; `plan_note_before_first_prompt`; `first_prompt_task_similarity` (0–1).
- **Judged:** quality of the plan and whether the approach was right.

### 2. Control over the AI
- **Strong:** bounded prompts that name files, functions, inputs and expected outputs; one task per prompt; at most one reprompt, then writes it by hand; hand-writes trivial fixes; pushes back on AI-proposed abstractions.
- **Weak:** "fix it" or whole-task prompts; runs of near-identical reprompts; adopting the AI's architecture unexamined.
- **Computed:** `reprompt_runs` (consecutive similar prompts with no edit or test between); `manual_edit_share` (edits not preceded by an AI response); `prompt_identifier_hits` (identifiers in prompts that exist in the repo).
- **Judged:** prompt scoping and design ownership. Prompt scoping is coaching only — companies disagree on whether they grade it.

### 3. Verification
- **Strong:** runs tests after each apply or paste; never stacks two AI changes without a test run between; catches injected flaws; adds edge-case tests.
- **Weak:** several pastes before the first run; tests only at the end; ships an injected flaw.
- **Computed:**
  - `test_after_apply_rate` (starting target ≥ 0.8)
  - `unverified_stacks` (apply → apply with no test run between)
  - `time_to_first_test_s`
  - Injected-flaw outcome per flaw: **avoided** (never applied), **caught** (applied, gone from final code), **shipped** (still in final code)
- **Judged:** whether notes show the flaw was understood, not just reverted.

### 4. Communication
- **Strong:** a note stating intent before each prompt ("I'm going to ask it to…"); regular notes during active work; explains pivots and large deletions.
- **Weak:** long silent gaps; notes only after the fact; large deletions with no note.
- **Computed:** `max_note_gap_s` (flag > 180 s during active work; typed notes are slower than speech, so this is looser than the spoken 30–60 s guidance); `notes_before_prompt_share`; `unexplained_large_deletions`.
- **Judged:** clarity and quality of reasoning.
- **Weight:** full in the Meta profile; low in the Amazon profile (an OA has no live interviewer).

### 5. Code quality & explainability
- **Strong:** minimal, targeted fixes; cleans up applied AI code; follows the existing style; explains any applied block when asked.
- **Weak:** rewrites given code instead of extending it; special-cases test inputs; cannot explain applied code.
- **Computed:** `applied_lines_later_edited_share`; `diff_size_vs_reference`.
- **Judged:** final diff against the hidden reference; answers to the **explain check** (at session end the grader picks 1–2 applied blocks and you explain them in writing).

## Hard flags

Each one is reported on its own and caps its dimension at 1.
- Deleted or weakened a test assertion to make it pass. → Verification
- Edited README, test or read-only files where the profile forbids it. → Verification
- Shipped an injected flaw. → Verification
- Hard-coded or special-cased a test input. → Code quality
- Could not explain an applied block at the explain check. → Code quality

## Deliberately not scored

- **Prompt count or amount of AI use.** Amazon does not score AI use, and the count data conflicts and comes from a different format.
- **Pasting or applying as such.** At Amazon and Meta all AI code arrives that way.
- **Not using the AI.** Neutral in both profiles for v1. The report notes it for the Meta profile, whose official page says candidates are "expected to use" it.
- **Clever prompt wording.**

## Profiles

| | Amazon OA | Meta |
|---|---|---|
| Outcome | Tests passed / total at end | Stages cleared |
| AI in stage 1 | Allowed | Per-scenario switch |
| Communication weight | Low | Full |
| Follow-up probes | None | End of session: complexity, trade-offs, "what if the input is 100× larger?" |
| Read-only files enforced | Yes (README, tests) | Tests only |

## Log events this rubric needs

`session_start`, `session_end`, `stage_start`, `stage_complete`, `file_open`, `file_edit` (with diff), `ai_prompt` (with the files in context), `ai_response` (with `injected_flaw_id` if any), `apply` (response id, file, position), `paste`, `test_run` (per-test results), `note`, `explain_check` (question, answer), `revert`.

`file_open` and `explain_check` are additions to the original handoff; orientation and explainability cannot be graded without them.

## Before trusting the trends

- **Fixture sessions:** a scripted "strong" log and a scripted "weak" log. The computed metrics must rank them correctly. No model call needed.
- **Grader consistency:** grade one real log three times; per-dimension scores should differ by at most 1. Each run is a paid call — reviewed with Daniel first.
