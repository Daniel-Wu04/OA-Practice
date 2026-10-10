import { useEffect, useRef, useState } from 'react';
import { ApiError, errorMessage, getReport, submitExplain } from '../api';
import { useResource } from '../hooks/useResource';
import { ReportPage } from '../report';
import { LoadError, Loading, NotFound } from '../ui/LoadState';
import { navigate, sessionHash } from './navigate';

const isStatus = (error: unknown, status: number) => error instanceof ApiError && error.status === status;

export function ReportRoute({ sessionId }: { sessionId: string }) {
  const { state, reload, setData } = useResource(() => getReport(sessionId), sessionId);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  // 409: the session is still running, so there is no report yet.
  const stillActive = state.status === 'error' && isStatus(state.error, 409);
  useEffect(() => {
    if (stillActive) navigate(sessionHash(sessionId), { replace: true });
  }, [stillActive, sessionId]);

  if (state.status === 'loading' || stillActive) return <Loading />;
  if (state.status === 'error') {
    if (isStatus(state.error, 404)) return <NotFound message={`No session ${sessionId}.`} />;
    return <LoadError error={state.error} onRetry={reload} />;
  }
  const report = state.data;

  async function onSubmitExplain(answers: { blockId: string; answer: string }[]) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitError(null);
    try {
      await submitExplain(sessionId, answers);
      setData(await getReport(sessionId));
    } catch (error) {
      setSubmitError(`Could not submit your explanations: ${errorMessage(error)}`);
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <>
      {submitError && (
        <p role="alert" className="route-error">
          {submitError}
        </p>
      )}
      <ReportPage
        summary={report.summary}
        explainBlocks={report.explainBlocks}
        explainAnswers={report.explainAnswers}
        events={report.events}
        grading={false}
        onSubmitExplain={(answers) => void onSubmitExplain(answers)}
      />
    </>
  );
}
