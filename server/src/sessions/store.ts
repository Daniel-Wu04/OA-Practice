import { appendFile, mkdir, readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  SESSION_LAYOUT,
  type ClientEvent,
  type EventPayload,
  type InjectedFlaw,
  type JuniorMessageView,
  type ProfileId,
  type ServerEventPayload,
  type SessionEvent,
  type SessionSettings,
  type SessionStatus,
  type SessionSummary,
} from '@lp/shared';
import { SessionClosedError, SessionNotFoundError } from './errors';
import { isErrno, writeJsonAtomic } from './fsutil';
import { isSessionId, makeSessionId } from './ids';
import { createKeyedQueue } from './queue';
import { validateClientEvents } from './validate';

export interface SessionStore {
  create(init: {
    scenarioId: string;
    scenarioTitle: string;
    profile: ProfileId;
    timeLimitMinutes: number;
    firstStageId: string;
    settings: SessionSettings;
    now?: Date;
    /** Default true. False (Learn mode, no timer): the summary has no `deadlineAt`. */
    timed?: boolean;
  }): Promise<SessionSummary>;
  dir(sessionId: string): string;
  appendServer(sessionId: string, payload: ServerEventPayload, at?: Date): Promise<SessionEvent>;
  appendClient(sessionId: string, events: ClientEvent[]): Promise<SessionEvent[]>; // throws EventValidationError (whole batch rejected)
  readEvents(sessionId: string): Promise<SessionEvent[]>;
  readSummary(sessionId: string): Promise<SessionSummary>;
  writeSummary(summary: SessionSummary): Promise<void>; // atomic: temp file + rename
  list(): Promise<SessionSummary[]>; // newest first
  appendFlaw(sessionId: string, flaw: InjectedFlaw): Promise<void>;
  readFlaws(sessionId: string): Promise<InjectedFlaw[]>;
  writeExplainAnswers(sessionId: string, answers: Record<string, string>): Promise<void>;
  readExplainAnswers(sessionId: string): Promise<Record<string, string> | null>;
  /** One line of coach.jsonl, appended in the session's queue. Never touches events.jsonl. */
  appendCoachMessage(sessionId: string, message: JuniorMessageView): Promise<void>;
  readCoachMessages(sessionId: string): Promise<JuniorMessageView[]>; // [] before the first message
}

const MAX_ID_ATTEMPTS = 50;

// The explain check happens after the session ends, so a batch made only of explain_check
// events is still accepted once the session is ended or graded.
function isLateExplainBatch(status: SessionStatus, events: unknown): boolean {
  return (
    (status === 'ended' || status === 'graded') &&
    Array.isArray(events) &&
    events.length > 0 &&
    events.every((e: unknown) => typeof e === 'object' && e !== null && (e as { type?: unknown }).type === 'explain_check')
  );
}

export function createSessionStore(sessionsDir: string): SessionStore {
  const enqueue = createKeyedQueue();
  // Last assigned seq per session; loaded from events.jsonl the first time a session is appended to.
  const lastSeqs = new Map<string, number>();

  function sessionDir(sessionId: string): string {
    if (!isSessionId(sessionId)) throw new SessionNotFoundError(String(sessionId));
    return path.join(sessionsDir, sessionId);
  }

  function filePath(sessionId: string, name: keyof typeof SESSION_LAYOUT): string {
    return path.join(sessionDir(sessionId), SESSION_LAYOUT[name]);
  }

  async function readTextOrNull(file: string): Promise<string | null> {
    try {
      return await readFile(file, 'utf8');
    } catch (err) {
      if (isErrno(err, 'ENOENT')) return null;
      throw err;
    }
  }

  async function readSummaryFile(sessionId: string): Promise<SessionSummary> {
    const raw = await readTextOrNull(filePath(sessionId, 'summary'));
    if (raw === null) throw new SessionNotFoundError(sessionId);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`Session ${sessionId}: summary.json is not valid JSON`);
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error(`Session ${sessionId}: summary.json is not an object`);
    }
    return parsed as SessionSummary;
  }

  async function requireSessionDir(sessionId: string): Promise<void> {
    try {
      await stat(sessionDir(sessionId));
    } catch (err) {
      if (isErrno(err, 'ENOENT')) throw new SessionNotFoundError(sessionId);
      throw err;
    }
  }

  async function requireActive(sessionId: string): Promise<SessionSummary> {
    const summary = await readSummaryFile(sessionId);
    if (summary.status !== 'active') throw new SessionClosedError(sessionId, summary.status);
    return summary;
  }

  async function lastSeq(sessionId: string): Promise<number> {
    const cached = lastSeqs.get(sessionId);
    if (cached !== undefined) return cached;
    const raw = await readTextOrNull(filePath(sessionId, 'events'));
    const count = raw === null ? 0 : raw.split('\n').filter((line) => line.trim() !== '').length;
    lastSeqs.set(sessionId, count);
    return count;
  }

  // Must run inside the session's queue. `t` = at − startedAt, floored at 0.
  async function writeEvents(
    sessionId: string,
    startedAt: string,
    entries: { at: string; payload: EventPayload }[],
  ): Promise<SessionEvent[]> {
    if (entries.length === 0) return [];
    let seq = await lastSeq(sessionId);
    const startMs = Date.parse(startedAt);
    const events = entries.map(({ at, payload }) => {
      seq += 1;
      const t = Math.max(0, Date.parse(at) - startMs);
      const { type, ...fields } = payload;
      return { v: 1, seq, t, at, type, ...fields } as SessionEvent;
    });
    try {
      await appendFile(
        filePath(sessionId, 'events'),
        events.map((event) => `${JSON.stringify(event)}\n`).join(''),
      );
    } catch (err) {
      lastSeqs.delete(sessionId); // unknown how much was written: recount next time
      throw err;
    }
    lastSeqs.set(sessionId, seq);
    return events;
  }

  async function claimSessionDir(now: Date): Promise<string> {
    await mkdir(sessionsDir, { recursive: true });
    for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt += 1) {
      const sessionId = makeSessionId(now);
      try {
        await mkdir(path.join(sessionsDir, sessionId));
        return sessionId;
      } catch (err) {
        if (!isErrno(err, 'EEXIST')) throw err;
      }
    }
    throw new Error('Could not allocate a unique session id');
  }

  return {
    async create(init) {
      const now = init.now ?? new Date();
      const sessionId = await claimSessionDir(now);
      const startedAt = now.toISOString();
      const summary: SessionSummary = {
        v: 1,
        sessionId,
        scenarioId: init.scenarioId,
        scenarioTitle: init.scenarioTitle,
        profile: init.profile,
        settings: init.settings,
        status: 'active',
        startedAt,
        ...(init.timed === false
          ? {}
          : { deadlineAt: new Date(now.getTime() + init.timeLimitMinutes * 60_000).toISOString() }),
      };
      return enqueue(sessionId, async () => {
        await writeJsonAtomic(filePath(sessionId, 'summary'), summary);
        lastSeqs.set(sessionId, 0);
        await writeEvents(sessionId, startedAt, [
          {
            at: startedAt,
            payload: {
              type: 'session_start',
              scenarioId: init.scenarioId,
              profile: init.profile,
              timeLimitMinutes: init.timeLimitMinutes,
              settings: init.settings,
            },
          },
          { at: startedAt, payload: { type: 'stage_start', stageId: init.firstStageId } },
        ]);
        return summary;
      });
    },

    dir: sessionDir,

    async appendServer(sessionId, payload, at = new Date()) {
      sessionDir(sessionId);
      return enqueue(sessionId, async () => {
        const summary = await requireActive(sessionId);
        const [event] = await writeEvents(sessionId, summary.startedAt, [
          { at: at.toISOString(), payload },
        ]);
        return event as SessionEvent;
      });
    },

    async appendClient(sessionId, events) {
      sessionDir(sessionId);
      return enqueue(sessionId, async () => {
        const summary = await readSummaryFile(sessionId);
        if (summary.status !== 'active' && !isLateExplainBatch(summary.status, events)) {
          throw new SessionClosedError(sessionId, summary.status);
        }
        return writeEvents(sessionId, summary.startedAt, validateClientEvents(events));
      });
    },

    async readEvents(sessionId) {
      const raw = await readTextOrNull(filePath(sessionId, 'events'));
      if (raw === null) throw new SessionNotFoundError(sessionId);
      return raw
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => JSON.parse(line) as SessionEvent);
    },

    readSummary: readSummaryFile,

    async writeSummary(summary) {
      const sessionId = summary.sessionId;
      sessionDir(sessionId);
      return enqueue(sessionId, async () => {
        await requireSessionDir(sessionId);
        await writeJsonAtomic(filePath(sessionId, 'summary'), summary);
      });
    },

    async list() {
      let names: string[];
      try {
        names = await readdir(sessionsDir);
      } catch (err) {
        if (isErrno(err, 'ENOENT')) return [];
        throw err;
      }
      const summaries: SessionSummary[] = [];
      for (const name of names) {
        try {
          summaries.push(await readSummaryFile(name));
        } catch {
          // not a session dir, or its summary is unreadable: skip
        }
      }
      return summaries.sort(
        (a, b) =>
          Date.parse(b.startedAt) - Date.parse(a.startedAt) || b.sessionId.localeCompare(a.sessionId),
      );
    },

    async appendFlaw(sessionId, flaw) {
      sessionDir(sessionId);
      return enqueue(sessionId, async () => {
        await requireSessionDir(sessionId);
        const raw = await readTextOrNull(filePath(sessionId, 'flaws'));
        const flaws: InjectedFlaw[] = raw === null ? [] : (JSON.parse(raw) as InjectedFlaw[]);
        flaws.push(flaw);
        await writeJsonAtomic(filePath(sessionId, 'flaws'), flaws);
      });
    },

    async readFlaws(sessionId) {
      const raw = await readTextOrNull(filePath(sessionId, 'flaws'));
      return raw === null ? [] : (JSON.parse(raw) as InjectedFlaw[]);
    },

    async writeExplainAnswers(sessionId, answers) {
      sessionDir(sessionId);
      return enqueue(sessionId, async () => {
        await requireSessionDir(sessionId);
        await writeJsonAtomic(filePath(sessionId, 'explain'), answers);
      });
    },

    async readExplainAnswers(sessionId) {
      const raw = await readTextOrNull(filePath(sessionId, 'explain'));
      return raw === null ? null : (JSON.parse(raw) as Record<string, string>);
    },

    async appendCoachMessage(sessionId, message) {
      sessionDir(sessionId);
      return enqueue(sessionId, async () => {
        await requireSessionDir(sessionId);
        await appendFile(filePath(sessionId, 'coach'), `${JSON.stringify(message)}\n`);
      });
    },

    async readCoachMessages(sessionId) {
      const raw = await readTextOrNull(filePath(sessionId, 'coach'));
      if (raw === null) return [];
      return raw
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => JSON.parse(line) as JuniorMessageView);
    },
  };
}
