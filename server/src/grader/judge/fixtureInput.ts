import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { InjectedFlaw, MetricsInput, ScenarioManifest, SessionEvent, SessionSummary } from '@lp/shared';
import { computeFlawOutcomes, computeMetrics, selectExplainBlocks } from '../metrics';
import type { GraderInput } from './request';

// Repo-root fixtures/. Used by scripts/dump-grader-request.ts and the judge tests.
const FIXTURES = fileURLToPath(new URL('../../../../fixtures/', import.meta.url));
const TOY = join(FIXTURES, 'scenarios', 'toy');

export type FixtureName = 'strong' | 'weak';

/** Every text file under `dir` as relative path → content, skipping node_modules and package-lock.json. */
function walk(dir: string): Record<string, string> {
  const files: Record<string, string> = {};
  const visit = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') visit(full);
      } else if (entry.name !== 'package-lock.json') {
        files[relative(dir, full).split('\\').join('/')] = readFileSync(full, 'utf8');
      }
    }
  };
  visit(dir);
  return files;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

/**
 * A GraderInput for a scripted fixture session on the toy scenario. `answers` maps blockId → the
 * candidate's explanation; blocks without an answer count as not submitted.
 */
export function loadFixtureGraderInput(
  name: FixtureName,
  opts: { model?: string; answers?: Record<string, string> } = {},
): GraderInput {
  const dir = join(FIXTURES, 'sessions', name);
  const summary = readJson<SessionSummary>(join(dir, 'summary.json'));
  if (summary.outcome === undefined) throw new Error(`Fixture "${name}" summary.json has no outcome`);
  const manifest = readJson<ScenarioManifest>(join(TOY, 'scenario.json'));
  const starterFiles = walk(join(TOY, 'starter'));

  const metricsInput: MetricsInput = {
    events: readFileSync(join(dir, 'events.jsonl'), 'utf8')
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line) as SessionEvent),
    flaws: readJson<InjectedFlaw[]>(join(dir, 'flaws.json')),
    manifest,
    taskText: starterFiles[manifest.taskFile] ?? '',
    starterFiles,
    finalFiles: { ...starterFiles, ...walk(join(dir, 'final')) },
    referenceFiles: walk(join(TOY, 'reference')),
  };

  const blocks = selectExplainBlocks(metricsInput);
  const answers = opts.answers ?? {};
  const unknown = Object.keys(answers).filter((id) => !blocks.some((block) => block.blockId === id));
  if (unknown.length > 0) {
    throw new Error(`Unknown block id(s) in answers: ${unknown.join(', ')}. Blocks in this fixture: ${blocks.map((b) => b.blockId).join(', ')}`);
  }

  return {
    model: opts.model ?? 'stand-in',
    profile: summary.profile,
    taskText: metricsInput.taskText,
    plantedBugs: readFileSync(join(TOY, 'notes.md'), 'utf8'),
    outcome: summary.outcome,
    metrics: computeMetrics(metricsInput),
    flaws: metricsInput.flaws,
    flawOutcomes: computeFlawOutcomes(metricsInput),
    events: metricsInput.events,
    starterFiles,
    finalFiles: metricsInput.finalFiles,
    referenceFiles: metricsInput.referenceFiles,
    explain: blocks.flatMap((block) => {
      const answer = answers[block.blockId];
      return answer === undefined ? [] : [{ block, answer }];
    }),
  };
}
