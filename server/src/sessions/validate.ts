import { CLIENT_EVENT_TYPES, type ClientEventPayload } from '@lp/shared';
import { EventValidationError } from './errors';

type ClientType = ClientEventPayload['type'];

interface FieldSpec {
  name: string;
  kind: 'string' | 'number';
  optional?: true;
}

const str = (name: string): FieldSpec => ({ name, kind: 'string' });
const num = (name: string): FieldSpec => ({ name, kind: 'number' });
const optStr = (name: string): FieldSpec => ({ name, kind: 'string', optional: true });
const optNum = (name: string): FieldSpec => ({ name, kind: 'number', optional: true });

// Payload fields per client event type, mirroring shared/src/events.ts. Anything else is dropped.
const FIELDS: Record<ClientType, readonly FieldSpec[]> = {
  file_open: [str('path')],
  file_edit: [str('path'), str('patch'), num('added'), num('removed')],
  apply: [str('responseId'), num('blockIndex'), str('path'), num('line'), num('column'), str('text')],
  paste: [
    str('path'),
    num('line'),
    num('column'),
    str('text'),
    optStr('matchedResponseId'),
    optNum('matchedBlockIndex'),
  ],
  note: [str('text')],
  explain_check: [
    str('blockId'),
    str('path'),
    num('startLine'),
    num('endLine'),
    str('code'),
    str('answer'),
  ],
  revert: [str('path')],
  readonly_violation: [str('path')],
};

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export interface ValidatedClientEvent {
  at: string;
  payload: ClientEventPayload;
}

function isClientType(type: unknown): type is ClientType {
  return typeof type === 'string' && (CLIENT_EVENT_TYPES as readonly string[]).includes(type);
}

/** Validates the whole batch; throws EventValidationError naming the first bad index and field. */
export function validateClientEvents(events: unknown): ValidatedClientEvent[] {
  if (!Array.isArray(events)) {
    throw new EventValidationError('events must be an array');
  }
  return events.map((raw: unknown, index) => {
    const where = `events[${index}]`;
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new EventValidationError(`${where}: expected an object`);
    }
    const event = raw as Record<string, unknown>;
    if (!isClientType(event.type)) {
      throw new EventValidationError(`${where}.type: unknown client event type`);
    }
    const at = event.at;
    if (typeof at !== 'string' || !ISO_TIMESTAMP.test(at) || Number.isNaN(Date.parse(at))) {
      throw new EventValidationError(`${where}.at: expected an ISO timestamp`);
    }
    const payload: Record<string, unknown> = { type: event.type };
    for (const field of FIELDS[event.type]) {
      const value = event[field.name];
      if (value === undefined) {
        if (field.optional) continue;
        throw new EventValidationError(`${where}.${field.name}: required ${field.kind}`);
      }
      const ok = field.kind === 'string' ? typeof value === 'string' : typeof value === 'number' && Number.isFinite(value);
      if (!ok) {
        throw new EventValidationError(`${where}.${field.name}: expected ${field.kind}`);
      }
      payload[field.name] = value;
    }
    return { at, payload: payload as unknown as ClientEventPayload };
  });
}
