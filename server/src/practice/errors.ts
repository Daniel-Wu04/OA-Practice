import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { EventValidationError, SessionClosedError, SessionNotFoundError } from '../sessions';

/** An error that carries the HTTP status its route answers with. */
export class PracticeError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'PracticeError';
    this.status = status;
  }
}

export const badRequest = (message: string) => new PracticeError(400, message);
export const conflict = (message: string) => new PracticeError(409, message);

function statusFor(err: unknown): number | null {
  if (err instanceof PracticeError) return err.status;
  if (err instanceof EventValidationError) return 400;
  if (err instanceof SessionNotFoundError) return 404;
  if (err instanceof SessionClosedError) return 409;
  return null;
}

/** Answers known errors with `{ error }` and their status; anything else goes to the app's error handler. */
export function sendError(err: unknown, res: Response, next: NextFunction): void {
  const status = statusFor(err);
  if (status === null) next(err);
  else res.status(status).json({ error: (err as Error).message });
}

/** Wraps an async handler so its errors are mapped by `sendError`. */
export function route(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return async (req, res, next) => {
    try {
      await handler(req, res);
    } catch (err) {
      sendError(err, res, next);
    }
  };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
