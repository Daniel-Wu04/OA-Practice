/** Maps to HTTP 400. */
export class EventValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EventValidationError';
  }
}

/** Maps to HTTP 404. Also thrown for ids that do not look like a session id. */
export class SessionNotFoundError extends Error {
  readonly sessionId: string;
  constructor(sessionId: string) {
    super(`Session not found: ${sessionId}`);
    this.name = 'SessionNotFoundError';
    this.sessionId = sessionId;
  }
}

/** Maps to HTTP 409. */
export class SessionClosedError extends Error {
  readonly sessionId: string;
  constructor(sessionId: string, status: string) {
    super(`Session ${sessionId} is ${status} and no longer accepts events`);
    this.name = 'SessionClosedError';
    this.sessionId = sessionId;
  }
}
