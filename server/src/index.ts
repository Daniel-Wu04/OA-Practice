import { fileURLToPath } from 'node:url';
import { createApp, startServer } from './app';
import { loadConfig, logStartup } from './config';
import { createServices } from './practice';

// Repo-root .env (server/src/index.ts -> ../../.env). Optional; no dotenv dependency.
try {
  process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)));
} catch (err) {
  if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
}

const config = loadConfig();
logStartup(config);
const services = createServices(config);
const app = createApp({ config, services });
await startServer(app, config);
console.log(`Listening on http://${config.host}:${config.port}`);
