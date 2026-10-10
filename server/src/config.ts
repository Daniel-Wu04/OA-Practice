import os from 'node:os';
import path from 'node:path';

export interface Config {
  host: string;
  port: number;
  dataDir: string;
}

const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 5180;
const DEFAULT_DATA_DIR = '~/.local-practice';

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

function expandHome(p: string): string {
  return path.resolve(p.replace(/^~(?=$|[\\/])/, os.homedir()));
}

// Pure: reads only the env object it is given, never files.
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const host = env.PRACTICE_HOST ?? DEFAULT_HOST;
  if (!isLoopback(host)) {
    throw new Error(`Refusing to bind to non-loopback host: ${host}`);
  }
  return {
    host,
    port: parsePort(env.PRACTICE_PORT),
    dataDir: expandHome(env.PRACTICE_DATA_DIR ?? DEFAULT_DATA_DIR),
  };
}
