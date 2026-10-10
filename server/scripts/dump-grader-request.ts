// Dumps the exact CompletionRequest the grader model would receive for a fixture session, so stand-in
// agents can answer the same payload the API would see. Plain fs only: no network, no model call.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { loadFixtureGraderInput, type FixtureName } from '../src/grader/judge/fixtureInput';
import { buildGraderRequest } from '../src/grader/judge';

const USAGE = `Usage: tsx scripts/dump-grader-request.ts --fixture strong|weak [options]

  --fixture strong|weak  scripted session under fixtures/sessions/   required
  --answers <file>       JSON object mapping explain blockId -> answer (default: no answers)
  --model <id>           model id written into the request (default: stand-in)
  --out <file>           also write the JSON to this file`;

export async function main(argv: string[]): Promise<string> {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        fixture: { type: 'string' },
        answers: { type: 'string' },
        model: { type: 'string' },
        out: { type: 'string' },
      },
      strict: true,
    }));
  } catch (err) {
    throw new Error(`${(err as Error).message}\n\n${USAGE}`);
  }
  if (values.fixture !== 'strong' && values.fixture !== 'weak') {
    throw new Error(`--fixture must be "strong" or "weak"\n\n${USAGE}`);
  }

  let answers: Record<string, string> | undefined;
  if (values.answers !== undefined) {
    const parsed: unknown = JSON.parse(await readFile(values.answers, 'utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed) || !Object.values(parsed).every((v) => typeof v === 'string')) {
      throw new Error('--answers file must be a JSON object mapping blockId to an answer string');
    }
    answers = parsed as Record<string, string>;
  }

  const name: FixtureName = values.fixture;
  const request = buildGraderRequest(loadFixtureGraderInput(name, { model: values.model, answers }));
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
