import { fileURLToPath } from 'node:url';
import { createApp, startServer } from './app';
import { loadConfig } from './config';

// Repo-root .env (server/src/index.ts -> ../../.env). Optional; no dotenv dependency.
try {
  process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)));
} catch (err) {
  if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
}

const config = loadConfig();
const app = createApp({ config });
await startServer(app, config);
console.log(`Listening on http://${config.host}:${config.port}`);
