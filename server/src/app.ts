import type http from 'node:http';
import path from 'node:path';
import express, { type ErrorRequestHandler, type Express } from 'express';
import { cardsRouter } from './cards/router';
import { coachRouter } from './coach/router';
import { isLoopback, type Config } from './config';
import type { AppContext } from './context';
import { graderRouter } from './grader/router';
import { juniorRouter } from './junior/router';
import { learnRouter } from './learn/router';
import { roadmapRouter } from './roadmap/router';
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
  app.use('/api/learn', learnRouter(ctx));
  app.use('/api/roadmap', roadmapRouter(ctx));
  app.use('/api/cards', cardsRouter(ctx));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // The native app's mode: serve the built web app. After the /api catch-all, so /api/* never reaches it.
  // index.html is revalidated on every load, so a rebuilt app is picked up; hashed assets keep the defaults.
  if (ctx.config.webDir !== undefined) {
    app.use(
      express.static(ctx.config.webDir, {
        setHeaders(res, filePath) {
          if (path.basename(filePath) === 'index.html') res.setHeader('Cache-Control', 'no-cache');
        },
      }),
    );
  }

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
