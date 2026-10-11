import type { SessionEvent, SessionEventOf } from '@lp/shared';
import { sortEvents } from '../metrics/sessionEvents';

const TRUNCATED = '…[truncated]';
const PATCH_MAX = 1200;
const RESPONSE_MAX = 1500;
const INSERT_MAX = 800;
const FAILING_MAX = 6;

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}${TRUNCATED}` : text;
}

/** `t` is milliseconds since session start; minutes are padded to 2 digits, never capped. */
export function clock(tMs: number): string {
  const total = Math.floor(tMs / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

interface Rendered {
  details: string;
  body?: string;
}

/** The mode and time limit; Test (and sessions from before modes) shows only the limit. */
function modeAndLimit(event: SessionEventOf<'session_start'>): string {
  const limit = `limit=${event.timeLimitMinutes}min`;
  switch (event.settings.mode) {
    case 'learn':
      // Learn mode has no timer, so the log must not suggest one.
      return 'mode=learn (no time limit)';
    case 'practice':
      return `mode=practice ${limit}`;
    default:
      return limit;
  }
}

function describe(event: SessionEvent): Rendered {
  switch (event.type) {
    case 'session_start': {
      const limit = modeAndLimit(event);
      return {
        details: `scenario=${event.scenarioId} profile=${event.profile} ${limit} unreliable=${event.settings.unreliable ? 'on' : 'off'}`,
      };
    }
    case 'session_end':
      return { details: event.reason };
    case 'stage_start':
    case 'stage_complete':
      return { details: event.stageId };
    case 'file_open':
    case 'revert':
    case 'readonly_violation':
      return { details: event.path };
    case 'file_edit':
      return { details: `${event.path} +${event.added} −${event.removed}`, body: truncate(event.patch, PATCH_MAX) };
    case 'ai_prompt':
      return { details: `${event.messageId} [${event.contextFiles.join(', ')}]`, body: event.text };
    case 'ai_response':
      return { details: `${event.messageId} → ${event.replyTo}`, body: truncate(event.text, RESPONSE_MAX) };
    case 'apply':
      return {
        details: `${event.responseId} block ${event.blockIndex} → ${event.path}:${event.line}`,
        body: truncate(event.text, INSERT_MAX),
      };
    case 'paste': {
      const matched =
        event.matchedResponseId === undefined ? '' : ` matches ${event.matchedResponseId} block ${event.matchedBlockIndex ?? '?'}`;
      return { details: `${event.path}:${event.line}${matched}`, body: truncate(event.text, INSERT_MAX) };
    }
    case 'test_run': {
      const counts = `${event.passed} passed, ${event.failed} failed, ${event.total} total`;
      const label =
        event.scope === 'final'
          ? 'final run at submission (automatic, not run by the candidate; its results were not shown during the session):'
          : event.scope;
      const parts = [`${label} ${counts}`];
      if (event.failingTests.length > 0) {
        const more = event.failingTests.length - FAILING_MAX;
        parts.push(`failing: ${event.failingTests.slice(0, FAILING_MAX).join(', ')}${more > 0 ? ` (+${more} more)` : ''}`);
      }
      if (event.timedOut) parts.push('TIMED OUT');
      if (event.suiteErrors > 0) parts.push(`suite errors: ${event.suiteErrors}`);
      return { details: parts.join(' | ') };
    }
    case 'note':
      return { details: '', body: event.text };
    case 'explain_check':
      return { details: `${event.blockId} ${event.path}:${event.startLine}-${event.endLine}`, body: event.answer };
    case 'hint_open':
      return { details: `opened hint ${event.level} for ${event.target === 'scenario' ? 'scenario bug' : 'planted bug'} ${event.bugId}` };
    case 'coach_question':
      return { details: event.messageId, body: event.text };
  }
}

function renderEvent(event: SessionEvent): string {
  const { details, body } = describe(event);
  const header = `#${event.seq} ${clock(event.t)} ${event.type}${details === '' ? '' : ` ${details}`}`;
  if (body === undefined || body.trim() === '') return header;
  const indented = body
    .replace(/\n+$/, '')
    .split('\n')
    .map((line) => `    ${line}`);
  return [header, ...indented].join('\n');
}

/** One header line per event (`#<seq> <mm:ss> <type> <details>`), body lines indented 4 spaces. */
export function renderEventLog(events: SessionEvent[]): string {
  return sortEvents(events).map(renderEvent).join('\n');
}
