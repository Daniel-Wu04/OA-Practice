// Validates a scenario folder (docs/contracts.md → Scenario folders) and prints one line per check.
// Usage: pnpm validate <dir-or-id>   (an argument without "/" is an id under <dataDir>/scenarios)
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig } from '../src/config';
import { runTests } from '../src/runner';
import { validateScenario } from '../src/scenarios';

const USAGE = 'Usage: pnpm validate <scenario-dir-or-id>';

/** Returns the process exit code: 0 when every check passes, 1 otherwise. */
export async function main(argv: string[]): Promise<number> {
  const target = argv[0];
  if (target === undefined || target === '' || argv.length > 1) {
    console.error(USAGE);
    return 1;
  }
  const dir = target.includes('/') ? path.resolve(target) : path.join(loadConfig().dataDir, 'scenarios', target);
  const report = await validateScenario(dir, runTests);
  for (const check of report.checks) {
    console.log(`${check.ok ? '✔' : '✘'} ${check.name} — ${check.detail}`);
  }
  return report.ok ? 0 : 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      process.exitCode = 1;
    },
  );
}
