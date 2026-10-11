import os from 'node:os';
import path from 'node:path';

export type ProviderKind = 'fake' | 'anthropic';

/** Everything the server is configured with. The API key is deliberately not part of it (see readApiKey). */
export interface Config {
  host: string;
  port: number;
  dataDir: string;
  provider: ProviderKind;
  juniorModel: string;
  graderModel: string;
  coachModel: string;
  /** Built web app to serve (PRACTICE_WEB_DIR, absolute). Unset: the API only, as under `pnpm dev`. */
  webDir?: string;
  /** Process to watch (PRACTICE_PARENT_PID): the server shuts down when it exits. Set by the native app. */
  parentPid?: number;
}

const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 5180;
const DEFAULT_DATA_DIR = '~/.local-practice';
const DEFAULT_PROVIDER: ProviderKind = 'fake';
const DEFAULT_JUNIOR_MODEL = 'claude-sonnet-5-5';
const DEFAULT_GRADER_MODEL = 'claude-sonnet-5-5';
const DEFAULT_COACH_MODEL = 'claude-sonnet-5-5';
const MAX_MODEL_CHARS = 100;

export function isLoopback(host: string): boolean {
  return host === '127.0.0.1' || host === '::1';
}

function parsePort(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_PORT;
  const port = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PRACTICE_PORT: ${raw}`);
  }
  return port;
}

function parseProvider(raw: string | undefined): ProviderKind {
  if (raw === undefined) return DEFAULT_PROVIDER;
  if (raw === 'fake' || raw === 'anthropic') return raw;
  throw new Error(`Invalid PRACTICE_PROVIDER: ${JSON.stringify(raw)} (expected fake or anthropic)`);
}

function parseModel(name: string, raw: string | undefined, fallback: string): string {
  if (raw === undefined) return fallback;
  const model = raw.trim();
  if (model === '' || model.length > MAX_MODEL_CHARS) {
    throw new Error(`Invalid ${name}: must be a non-empty model id of at most ${MAX_MODEL_CHARS} characters`);
  }
  return model;
}

function expandHome(p: string): string {
  return path.resolve(p.replace(/^~(?=$|[\\/])/, os.homedir()));
}

function parseWebDir(raw: string | undefined): string | undefined {
  return raw === undefined || raw === '' ? undefined : expandHome(raw);
}

function parseParentPid(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const pid = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isInteger(pid) || pid <= 1) {
    throw new Error(`Invalid PRACTICE_PARENT_PID: ${raw}`);
  }
  return pid;
}

// Pure: reads only the env object it is given, never files.
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const host = env.PRACTICE_HOST ?? DEFAULT_HOST;
  if (!isLoopback(host)) {
    throw new Error(`Refusing to bind to non-loopback host: ${host}`);
  }
  const webDir = parseWebDir(env.PRACTICE_WEB_DIR);
  const parentPid = parseParentPid(env.PRACTICE_PARENT_PID);
  return {
    host,
    port: parsePort(env.PRACTICE_PORT),
    dataDir: expandHome(env.PRACTICE_DATA_DIR ?? DEFAULT_DATA_DIR),
    provider: parseProvider(env.PRACTICE_PROVIDER),
    juniorModel: parseModel('PRACTICE_JUNIOR_MODEL', env.PRACTICE_JUNIOR_MODEL, DEFAULT_JUNIOR_MODEL),
    graderModel: parseModel('PRACTICE_GRADER_MODEL', env.PRACTICE_GRADER_MODEL, DEFAULT_GRADER_MODEL),
    coachModel: parseModel('PRACTICE_COACH_MODEL', env.PRACTICE_COACH_MODEL, DEFAULT_COACH_MODEL),
    ...(webDir === undefined ? {} : { webDir }),
    ...(parentPid === undefined ? {} : { parentPid }),
  };
}

/**
 * The app's API key: PRACTICE_ANTHROPIC_API_KEY only, trimmed; empty → undefined.
 * Never ANTHROPIC_API_KEY (PLAN.md D13). Kept out of Config so it is never logged or passed around.
 */
export function readApiKey(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const key = env.PRACTICE_ANTHROPIC_API_KEY?.trim();
  return key === undefined || key === '' ? undefined : key;
}

export const ANTHROPIC_API_KEY_WARNING =
  'ANTHROPIC_API_KEY is set in this environment. Claude Code launched from this shell would bill the API ' +
  'instead of your subscription. This app uses PRACTICE_ANTHROPIC_API_KEY.';

/** The start-up lines: which provider runs, and a warning (never the value) when ANTHROPIC_API_KEY is set. */
export function logStartup(config: Config, env: NodeJS.ProcessEnv = process.env): void {
  console.log(
    config.provider === 'anthropic'
      ? `Provider: anthropic (junior: ${config.juniorModel}, grader: ${config.graderModel}, coach: ${config.coachModel})`
      : 'Provider: fake',
  );
  if (env.ANTHROPIC_API_KEY) console.warn(ANTHROPIC_API_KEY_WARNING);
}
