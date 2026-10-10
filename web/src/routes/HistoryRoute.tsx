import { listSessions } from '../api';
import { useResource } from '../hooks/useResource';
import { HistoryPage } from '../report';
import { LoadError, Loading } from '../ui/LoadState';
import { navigate, openSessionHash } from './navigate';

export function HistoryRoute() {
  const { state, reload } = useResource(listSessions, 'history');

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <LoadError error={state.error} onRetry={reload} />;
  const sessions = state.data;

  return (
    <HistoryPage sessions={sessions} onOpenSession={(sessionId) => navigate(openSessionHash(sessions, sessionId))} />
  );
}
