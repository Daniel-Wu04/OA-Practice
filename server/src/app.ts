import type http from 'node:http';
import express, { type ErrorRequestHandler, type Express } from 'express';
import { coachRouter } from './coach/router';
import { isLoopback, type Config } from './config';
import type { AppContext } from './context';
import { graderRouter } from './grader/router';
import { juniorRouter } from './junior/router';
import { scenariosRouter } from './scenarios/router';
import { sessionsRouter } from './sessions/router';

export function createApp(ctx: AppContext): Express {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/scenarios', scenariosRouter(ctx));
  app.use('/api/sessions', sessionsRouter(ctx));
  app.use('/api/junior', juniorRouter(ctx));
  app.use('/api/grader', graderRouter(ctx));
  app.use('/api/coach', coachRouter(ctx));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Errors that carry an HTTP status (e.g. body-parser: 400 malformed JSON, 413 too large) keep it.
  const onError: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const message = err instanceof Error ? err.message : String(err);
    res.status(httpStatusOf(err)).json({ error: message });
  };
  app.use(onError);

  return app;
}

function httpStatusOf(err: unknown): number {
  const candidate = err as { status?: unknown; statusCode?: unknown } | null;
  const status = candidate?.status ?? candidate?.statusCode;
  return typeof status === 'number' && Number.isInteger(status) && status >= 400 && status <= 599 ? status : 500;
}

export async function startServer(app: Express, config: Config): Promise<http.Server> {
  if (!isLoopback(config.host)) {
    throw new Error(`Refusing to bind to non-loopback host: ${config.host}`);
  }
  return new Promise<http.Server>((resolve, reject) => {
    const server = app.listen(config.port, config.host, (err?: Error) => {
      if (err) reject(err);
      else resolve(server);
    });
  });
}
