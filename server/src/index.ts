import { existsSync } from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp, startServer } from './app';
import { loadConfig, logStartup } from './config';
import { installShutdown } from './lifecycle';
import { createServices } from './practice';
import { killAllDetached } from './runner/spawn';

// Repo-root .env (server/src/index.ts -> ../../.env). Optional; no dotenv dependency.
try {
  process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)));
} catch (err) {
  if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
}

const config = loadConfig();
logStartup(config);
if (config.webDir !== undefined && !existsSync(path.join(config.webDir, 'index.html'))) {
  console.error(`Built web app not found at ${config.webDir}. Run pnpm app:build.`);
  process.exit(1);
}
const services = createServices(config);
const app = createApp({ config, services });

let server: http.Server;
try {
  server = await startServer(app, config);
} catch (err) {
  if ((err as NodeJS.ErrnoException).code === 'EADDRINUSE') {
    console.error(
      `Port ${config.port} on ${config.host} is already in use. Is another Local Practice server (or pnpm dev) running?`,
    );
    process.exit(3);
  }
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
console.log(`Listening on http://${config.host}:${config.port}`);

installShutdown({
  server,
  parentPid: config.parentPid,
  killChildren: killAllDetached,
  exit: process.exit,
  log: console.log,
});
