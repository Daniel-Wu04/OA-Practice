// Dumps the exact CompletionRequest the junior model would receive, so stand-in agents
// can answer the same payload the API would see. Plain fs only: no scenario module, no network.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import type { ProfileId } from '@lp/shared';
import { buildJuniorRequest, type JuniorRequestInput } from '../src/junior/request';

const USAGE = `Usage: tsx scripts/dump-junior-request.ts --scenario <dir> --question "<text>" [options]

  --scenario <dir>    scenario folder (contains scenario.json and starter/)   required
  --question "<text>" the candidate's message                                 required
  --files a,b         attached files, paths relative to starter/
  --stage <id>        the current stage id from scenario.json (default: none; single-stage scenarios send no stage block)
  --model <id>        model id written into the request (default: stand-in)
  --out <file>        also write the JSON to this file`;

// Paths are relative to starter/; absolute paths and `..` segments are refused.
function assertSafeRelative(p: string): void {
  if (p === '' || path.isAbsolute(p) || p.split(/[\\/]/).includes('..')) {
    throw new Error(`Unsafe path "${p}": must be relative to starter/ and must not contain ".."`);
  }
}

export async function main(argv: string[]): Promise<string> {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        scenario: { type: 'string' },
        question: { type: 'string' },
        files: { type: 'string' },
        stage: { type: 'string' },
        model: { type: 'string' },
        out: { type: 'string' },
      },
      strict: true,
    }));
  } catch (err) {
    throw new Error(`${(err as Error).message}\n\n${USAGE}`);
  }
  if (values.scenario === undefined) throw new Error(`Missing --scenario\n\n${USAGE}`);
  if (values.question === undefined) throw new Error(`Missing --question\n\n${USAGE}`);

  const files = (values.files ?? '')
    .split(',')
    .map((f) => f.trim())
    .filter((f) => f !== '');
  files.forEach(assertSafeRelative);

  const scenarioDir = path.resolve(values.scenario);
  const starterDir = path.join(scenarioDir, 'starter');
  const manifest = JSON.parse(await readFile(path.join(scenarioDir, 'scenario.json'), 'utf8')) as {
    profile?: unknown;
    taskFile?: unknown;
    stages?: unknown;
  };
  if (typeof manifest.profile !== 'string') throw new Error('scenario.json has no "profile"');
  if (typeof manifest.taskFile !== 'string') throw new Error('scenario.json has no "taskFile"');
  assertSafeRelative(manifest.taskFile);

  const taskText = await readFile(path.join(starterDir, manifest.taskFile), 'utf8');
  const contextFiles = await Promise.all(
    files.map(async (p) => ({ path: p, content: await readFile(path.join(starterDir, p), 'utf8') })),
  );

  let stage: JuniorRequestInput['stage'];
  if (values.stage !== undefined) {
    const stages = Array.isArray(manifest.stages)
      ? (manifest.stages as { id?: unknown; title?: unknown; description?: unknown }[])
      : [];
    const index = stages.findIndex((s) => s.id === values.stage);
    const found = stages[index];
    if (found === undefined) throw new Error(`Unknown stage "${values.stage}" in scenario.json\n\n${USAGE}`);
    if (typeof found.title !== 'string' || typeof found.description !== 'string') {
      throw new Error(`Stage "${values.stage}" in scenario.json has no "title" or "description"`);
    }
    stage = { index, total: stages.length, title: found.title, description: found.description };
  }

  const request = buildJuniorRequest({
    profile: manifest.profile as ProfileId,
    model: values.model ?? 'stand-in',
    taskText,
    contextFiles,
    stage,
    history: [],
    userText: values.question,
  });
  const json = JSON.stringify(request, null, 2);
  if (values.out !== undefined) await writeFile(values.out, `${json}\n`);
  return json;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (json) => console.log(json),
    (err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      process.exitCode = 1;
    },
  );
}
