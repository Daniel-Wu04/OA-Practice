import { useEffect, useRef, useState } from 'react';
import type { JuniorMessageView } from '@lp/shared';
import {
  ApiError,
  errorMessage,
  getReport,
  gradeSession,
  listCoachMessages,
  sendCoachMessage,
  submitExplain,
} from '../api';
import { useResource } from '../hooks/useResource';
import { CoachPanel, ReportPage } from '../report';
import { LoadError, Loading, NotFound } from '../ui/LoadState';
import { ToastList, useToasts } from '../ui/Toasts';
import { navigate, sessionHash } from './navigate';

const isStatus = (error: unknown, status: number) => error instanceof ApiError && error.status === status;

const COACH_FALLBACK_LABEL = 'Coach';

/** The model that answered last, or a plain label while the chat is empty. */
function coachModelLabel(messages: JuniorMessageView[]): string {
  return messages.findLast((message) => message.role === 'assistant' && message.model)?.model ?? COACH_FALLBACK_LABEL;
}

export function ReportRoute({ sessionId }: { sessionId: string }) {
  const { state, reload, setData } = useResource(() => getReport(sessionId), sessionId);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const [grading, setGrading] = useState(false);
  const gradingRef = useRef(false);
  // Loaded beside the report; a failure here leaves the report usable.
  const coach = useResource(() => listCoachMessages(sessionId), sessionId);
  const [asking, setAsking] = useState(false);
  const askingRef = useRef(false);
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

  /** One question at a time: the server answers 409 while another is in flight. */
  async function onAsk(text: string) {
    if (askingRef.current || coach.state.status !== 'ready') return;
    const history = coach.state.data;
    askingRef.current = true;
    setAsking(true);
    try {
      const { prompt, response } = await sendCoachMessage(sessionId, text);
      coach.setData([...history, prompt, response]);
    } catch (error) {
      toast(errorMessage(error));
    } finally {
      askingRef.current = false;
      setAsking(false);
    }
  }

  const coachReady = coach.state.status === 'ready';

  return (
    <>
      <div className={coachReady ? 'report-layout report-layout-split' : 'report-layout'}>
        <div className="report-main">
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
            revealedFlaws={report.revealedFlaws}
            answerKey={report.answerKey}
            learn={report.learn}
            practice={report.practice}
          />
          {coach.state.status === 'error' && (
            <p role="status" className="route-error">
              Could not load the coach chat: {errorMessage(coach.state.error)}{' '}
              <button type="button" onClick={coach.reload}>
                Retry
              </button>
            </p>
          )}
        </div>
        {coach.state.status === 'ready' && (
          <aside className="report-coach" aria-label="Coach">
            <CoachPanel
              embedded
              messages={coach.state.data}
              sending={asking}
              modelLabel={coachModelLabel(coach.state.data)}
              onSend={(text) => void onAsk(text)}
            />
          </aside>
        )}
      </div>
      <ToastList toasts={toasts} onDismiss={dismiss} />
    </>
  );
}
