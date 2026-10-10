import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ComputedMetrics, ExplainBlock, FlawOutcomeRecord, InjectedFlaw, MetricsInput, ScenarioManifest, SessionEvent } from '@lp/shared';

// Own fixture loader (docs/contracts.md "Fixtures"); deliberately does not use the scenarios module.
const FIXTURES = fileURLToPath(new URL('../../../fixtures/', import.meta.url));
const TOY = join(FIXTURES, 'scenarios', 'toy');

/** Every text file under `dir` as workspace-relative path → content, skipping node_modules and package-lock.json. */
export function walk(dir: string): Record<string, string> {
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

export interface Expected {
  exact: { [K in keyof ComputedMetrics]: ComputedMetrics[K] | null };
  flawOutcomes: FlawOutcomeRecord[];
  explainBlocks: Pick<ExplainBlock, 'blockId' | 'responseId' | 'blockIndex' | 'path' | 'startLine' | 'endLine'>[];
  directions?: string[];
}

export function loadFixture(name: 'strong' | 'weak'): { input: MetricsInput; expected: Expected } {
  const dir = join(FIXTURES, 'sessions', name);
  const starterFiles = walk(join(TOY, 'starter'));
  const events = readFileSync(join(dir, 'events.jsonl'), 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as SessionEvent);
  const input: MetricsInput = {
    events,
    flaws: JSON.parse(readFileSync(join(dir, 'flaws.json'), 'utf8')) as InjectedFlaw[],
    manifest: JSON.parse(readFileSync(join(TOY, 'scenario.json'), 'utf8')) as ScenarioManifest,
    taskText: starterFiles['README.md'] ?? '',
    starterFiles,
    finalFiles: { ...starterFiles, ...walk(join(dir, 'final')) },
    referenceFiles: walk(join(TOY, 'reference')),
  };
  return { input, expected: JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as Expected };
}
