import { useState } from 'react';
import type { SessionSettings } from '@lp/shared';
import { createSession, errorMessage, getRoadmap, listScenarios, listSessions } from '../api';
import { useResource } from '../hooks/useResource';
import { HomePage } from '../report';
import { LoadError, Loading } from '../ui/LoadState';
import { navigate, openSessionHash, sessionHash } from './navigate';

const loadHome = () => Promise.all([listScenarios(), listSessions(), getRoadmap()]);

export function HomeRoute() {
  const { state, reload } = useResource(loadHome, 'home');
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <LoadError error={state.error} onRetry={reload} />;
  const [scenarios, sessions, roadmap] = state.data;

  async function start(scenarioId: string, settings: Partial<SessionSettings>) {
    if (starting) return;
    setStarting(true);
    setStartError(null);
    try {
      const { session } = await createSession({ scenarioId, settings });
      navigate(sessionHash(session.summary.sessionId));
    } catch (error) {
      setStartError(`Could not start the session: ${errorMessage(error)}`);
      setStarting(false);
    }
  }

  return (
    <>
      {startError && (
        <p role="alert" className="route-error">
          {startError}
        </p>
      )}
      <HomePage
        scenarios={scenarios}
        sessions={sessions}
        roadmap={roadmap}
        starting={starting}
        onStart={(scenarioId, settings) => void start(scenarioId, settings)}
        onOpenSession={(sessionId) => navigate(openSessionHash(sessions, sessionId))}
      />
    </>
  );
}
