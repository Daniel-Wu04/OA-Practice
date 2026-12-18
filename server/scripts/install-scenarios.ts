// Copies the bundled scenarios (repo-root scenarios/) into <dataDir>/scenarios and runs `npm install`
// in each scenario's starter/ folder. A scenario already in the data folder is never overwritten.
// Usage: pnpm scenarios:install   (no arguments)
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { SCENARIO_LAYOUT } from '@lp/shared';
import { loadConfig } from '../src/config';
import { copyBundledScenarios } from '../src/scenarios';
import { errorCode, exists } from '../src/scenarios/fsutil';

const USAGE = 'Usage: pnpm scenarios:install   (takes no arguments)';

export interface InstallDeps {
  /** Default process.env. */
  env?: NodeJS.ProcessEnv;
  /** Default: the repo-root scenarios/ folder. */
  sourceDir?: string;
  /** Default: the repo-root .env. Only its PRACTICE_DATA_DIR is used. */
  envFile?: string;
  /** Runs `npm install` in `cwd` and resolves with the exit code. Never rejects. */
  runNpmInstall?: (cwd: string) => Promise<number>;
  log?: (line: string) => void;
  logError?: (line: string) => void;
}

function runNpmInstall(cwd: string): Promise<number> {
  const win = process.platform === 'win32';
  // The install runs package scripts from the network: keep the API keys out of their environment.
  const childEnv = { ...process.env };
  delete childEnv.PRACTICE_ANTHROPIC_API_KEY;
  delete childEnv.ANTHROPIC_API_KEY;
  return new Promise((resolve) => {
    try {
      const child = spawn(win ? 'npm.cmd' : 'npm', ['install', '--no-audit', '--no-fund'], {
        cwd,
        stdio: 'inherit',
        shell: win,
        env: childEnv,
      });
      child.on('error', () => resolve(1));
      child.on('close', (code) => resolve(code ?? 1));
    } catch {
      resolve(1);
    }
  });
}

/** PRACTICE_DATA_DIR from the .env file, or undefined. Reads no other value from the file. */
async function readDataDirFromEnvFile(envFile: string): Promise<string | undefined> {
  let text: string;
  try {
    text = await fs.readFile(envFile, 'utf8');
  } catch (err) {
    if (errorCode(err) === 'ENOENT') return undefined;
    throw err;
  }
  return parseEnv(text).PRACTICE_DATA_DIR;
}

/** Returns the process exit code: 0 when every scenario is installed, 1 otherwise. */
export async function main(argv: string[], deps: InstallDeps = {}): Promise<number> {
  const log = deps.log ?? ((line: string) => console.log(line));
  const logError = deps.logError ?? ((line: string) => console.error(line));
  if (argv.length > 0) {
    logError(USAGE);
    return 1;
  }
  const env = deps.env ?? process.env;
  const sourceDir = deps.sourceDir ?? fileURLToPath(new URL('../../scenarios', import.meta.url));
  const npmInstall = deps.runNpmInstall ?? runNpmInstall;

  let fromFile: string | undefined;
  if (env.PRACTICE_DATA_DIR === undefined) {
    const envFile = deps.envFile ?? fileURLToPath(new URL('../../.env', import.meta.url));
    fromFile = await readDataDirFromEnvFile(envFile);
  }
  const config = loadConfig({ ...env, ...(fromFile === undefined ? {} : { PRACTICE_DATA_DIR: fromFile }) });
  const scenariosDir = path.join(config.dataDir, 'scenarios');

  const results = await copyBundledScenarios(sourceDir, scenariosDir);
  let failed = false;
  for (const { id, action } of results) {
    const first = action === 'copied' ? 'copied' : 'already there';
    const starter = path.join(scenariosDir, id, SCENARIO_LAYOUT.starter);
    let packagesText = 'packages already installed';
    let code = 0;
    if (!(await exists(path.join(starter, 'node_modules', 'jest')))) {
      code = await npmInstall(starter);
      packagesText = 'packages installed';
    }
    if (code === 0) {
      log(`✔ ${id} — ${first}, ${packagesText}`);
    } else {
      failed = true;
      logError(`✘ ${id} — ${first}, npm install failed (exit ${code}). Run it yourself in ${starter}`);
    }
  }
  log(`Scenarios folder: ${scenariosDir}`);
  return failed ? 1 : 0;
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
