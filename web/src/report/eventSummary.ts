import type { SessionEvent } from '@lp/shared';
import { truncate } from './format';

/** One short line saying what an event was, for the evidence lists. */
export function summarizeEvent(event: SessionEvent): string {
  switch (event.type) {
    case 'session_start':
      return 'Session started';
    case 'session_end':
      return `Session ended (${event.reason})`;
    case 'stage_start':
      return `Stage started: ${event.stageId}`;
    case 'stage_complete':
      return `Stage completed: ${event.stageId}`;
    case 'ai_prompt':
      return `Prompt: ${truncate(event.text)}`;
    case 'ai_response':
      return `AI response: ${truncate(event.text)}`;
    case 'test_run':
      return `${event.scope === 'final' ? 'Final test run' : 'Test run'}: ${event.failed} failed · ${event.passed} passed`;
    case 'file_open':
      return `Opened ${event.path}`;
    case 'file_edit':
      return `Edit: ${event.path} +${event.added} −${event.removed}`;
    case 'apply':
      return `Applied block from ${event.responseId} to ${event.path}`;
    case 'paste':
      return event.matchedResponseId
        ? `Pasted block from ${event.matchedResponseId} into ${event.path}`
        : `Pasted text into ${event.path}`;
    case 'note':
      return `Note: ${truncate(event.text)}`;
    case 'explain_check':
      return `Explain check answer for ${event.path}`;
    case 'revert':
      return `Reverted ${event.path}`;
    case 'readonly_violation':
      return `Tried to edit read-only ${event.path}`;
    case 'hint_open':
      return event.target === 'planted'
        ? `Opened hint ${event.level} for the planted bug`
        : `Opened hint ${event.level} for bug ${event.bugId}`;
    case 'coach_question':
      return `Coach question: ${truncate(event.text)}`;
    default: {
      const unreachable: never = event;
      return String((unreachable as { type?: string }).type ?? 'event');
    }
  }
}
