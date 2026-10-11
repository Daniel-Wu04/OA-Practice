import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ScenarioManifest, SessionSummary } from '@lp/shared';
import { makeUnifiedDiff } from '../grader/judge';
import { loadFixtureGraderInput, type FixtureName } from '../grader/judge/fixtureInput';
import { revealFlaws } from '../practice/flawExplain';
import { answerKeyFor } from '../practice/reveal';
import type { CoachRequestInput } from './request';

// Repo-root fixtures/. Used by scripts/dump-coach-request.ts and its test.
const FIXTURES = fileURLToPath(new URL('../../../fixtures/', import.meta.url));

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

/**
 * A CoachRequestInput for a scripted fixture session on the toy scenario, built from the grader's fixture
 * input plus the toy stages and the fixture summary's grader report. No earlier coach turns.
 */
export function loadFixtureCoachInput(
  name: FixtureName,
  opts: { question: string; model?: string; answers?: Record<string, string> },
): CoachRequestInput {
  const grader = loadFixtureGraderInput(name, { model: opts.model, answers: opts.answers });
  const manifest = readJson<ScenarioManifest>(join(FIXTURES, 'scenarios', 'toy', 'scenario.json'));
  const summary = readJson<SessionSummary>(join(FIXTURES, 'sessions', name, 'summary.json'));
  return {
    model: grader.model,
    taskText: grader.taskText,
    stages: manifest.stages.map(({ title, description }) => ({ title, description })),
    answerKey: answerKeyFor(grader.plantedBugs, grader),
    finalDiff: makeUnifiedDiff(grader.starterFiles, grader.finalFiles),
    outcome: grader.outcome,
    metrics: grader.metrics,
    revealedFlaws: revealFlaws(grader.flaws, grader.flawOutcomes),
    events: grader.events,
    explain: grader.explain,
    report: summary.report,
    history: [],
    question: opts.question,
  };
}
