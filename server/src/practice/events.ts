import type { ClientEvent, SessionEvent } from '@lp/shared';
import { isRecord } from './errors';
import type { PracticeServices } from './services';
import { requireActive } from './session';

/**
 * Appends a client batch. An explain_check batch is the one thing an ended session still takes (the store
 * allows it); any other batch needs the session active and not ending, like the other routes.
 */
export async function appendClientEvents(
  services: PracticeServices,
  sessionId: string,
  events: ClientEvent[],
): Promise<SessionEvent[]> {
  const explainOnly = events.every((event) => isRecord(event) && event.type === 'explain_check');
  if (!explainOnly) await requireActive(services, sessionId);
  return services.store.appendClient(sessionId, events);
}
