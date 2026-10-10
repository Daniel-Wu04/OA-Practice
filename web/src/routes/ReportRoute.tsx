import { useEffect, useRef, useState } from 'react';
import { ApiError, errorMessage, getReport, gradeSession, submitExplain } from '../api';
import { useResource } from '../hooks/useResource';
import { ReportPage } from '../report';
import { LoadError, Loading, NotFound } from '../ui/LoadState';
import { ToastList, useToasts } from '../ui/Toasts';
import { navigate, sessionHash } from './navigate';

const isStatus = (error: unknown, status: number) => error instanceof ApiError && error.status === status;

export function ReportRoute({ sessionId }: { sessionId: string }) {
  const { state, reload, setData } = useResource(() => getReport(sessionId), sessionId);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const [grading, setGrading] = useState(false);
  const gradingRef = useRef(false);
  const { toasts, show: toast, dismiss } = useToasts();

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

  /** Grading calls the model and can take a few minutes; the report is re-fetched once it is done. */
  async function onGrade() {
    if (gradingRef.current) return;
    gradingRef.current = true;
    setGrading(true);
    try {
      await gradeSession(sessionId);
      setData(await getReport(sessionId));
    } catch (error) {
      toast(errorMessage(error));
    } finally {
      gradingRef.current = false;
      setGrading(false);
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
        grading={grading}
        onGrade={report.gradingAvailable ? () => void onGrade() : undefined}
        onSubmitExplain={(answers) => void onSubmitExplain(answers)}
      />
      <ToastList toasts={toasts} onDismiss={dismiss} />
    </>
  );
}
