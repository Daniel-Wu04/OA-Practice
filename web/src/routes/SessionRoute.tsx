import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { JuniorMessageView, ProfileId, SessionView, TestRunResult } from '@lp/shared';
import type { AiBlockRef, ApplyRequest, ApplyResult, NoteView, StageInfo, WorkspaceHandle } from '../contracts';
import {
  ApiError,
  endSession,
  errorMessage,
  getFile,
  getSession,
  getStarterFile,
  listJuniorMessages,
  runTests,
  saveFile,
  sendJuniorMessage,
} from '../api';
import { useEventQueue } from '../hooks/useEventQueue';
import { useResource } from '../hooks/useResource';
import { JuniorPanel } from '../junior';
import { NotesPanel, TaskPanel, TestPanel, Timer } from '../session';
import { LoadError, Loading, NotFound } from '../ui/LoadState';
import { ToastList, useToasts } from '../ui/Toasts';
import { Workspace } from '../workspace';
import { navigate, reportHash } from './navigate';

export const SAVE_FAILED_MESSAGE = "Couldn't save your latest changes — try again";
export const EVENTS_DROPPED_MESSAGE = "Some activity couldn't be logged";
const AI_OFF_REASON = 'AI is off for this stage';
const CONTEXT_NOTES: Record<ProfileId, string> = {
  meta: 'Sees the whole project',
  'amazon-oa': 'Sees only the files you attach',
};

type Tab = 'task' | 'tests';
const TABS: { id: Tab; label: string }[] = [
  { id: 'task', label: 'Task' },
  { id: 'tests', label: 'Tests' },
];

function stageInfo(view: SessionView): StageInfo | undefined {
  const stages = view.manifest.stages;
  const index = stages.findIndex((stage) => stage.id === view.currentStageId);
  const stage = stages[index];
  if (!stage) return undefined;
  return {
    index,
    total: stages.length,
    title: stage.title,
    description: stage.description,
    aiAllowed: stage.aiAllowed,
  };
}

/** The toast for a stage the candidate just got past, or null when the stage did not change. */
function stageClearedMessage(previous: SessionView, next: SessionView): string | null {
  if (next.currentStageId === previous.currentStageId) return null;
  const cleared = previous.manifest.stages.findIndex((stage) => stage.id === previous.currentStageId);
  const upcoming = next.manifest.stages.find((stage) => stage.id === next.currentStageId);
  if (cleared < 0 || !upcoming) return null;
  return `Stage ${cleared + 1} cleared — next: ${upcoming.title}`;
}

function aiBlocksOf(messages: JuniorMessageView[]): AiBlockRef[] {
  return messages.flatMap((message) =>
    message.role === 'assistant'
      ? (message.codeBlocks ?? []).map((block) => ({
          responseId: message.messageId,
          blockIndex: block.index,
          code: block.code,
        }))
      : [],
  );
}

function SessionScreen({
  sessionId,
  initialView,
  initialMessages,
}: {
  sessionId: string;
  initialView: SessionView;
  initialMessages: JuniorMessageView[];
}) {
  const [view, setView] = useState(initialView);
  const [messages, setMessages] = useState(initialMessages);
  // Only this page adds notes, so the first load plus local additions is the full list.
  const [notes, setNotes] = useState<NoteView[]>(initialView.notes);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [applyRequest, setApplyRequest] = useState<ApplyRequest | null>(null);
  const [lastResult, setLastResult] = useState<TestRunResult | null>(null);
  const [tab, setTab] = useState<Tab>('task');
  const [ending, setEnding] = useState(false);
  const endingRef = useRef(false);
  const [runningTests, setRunningTests] = useState(false);
  const runningTestsRef = useRef(false);
  const workspaceRef = useRef<WorkspaceHandle>(null);
  const { toasts, show: toast, dismiss } = useToasts();
  const queue = useEventQueue(sessionId, () => toast(EVENTS_DROPPED_MESSAGE));
  const baseId = useId();

  const stage = stageInfo(view);
  const aiBlocks = useMemo(() => aiBlocksOf(messages), [messages]);
  const summary = view.summary;

  /** The ordering guarantee: edits and buffered events reach the server before the action they precede. */
  async function beforeServerAction(): Promise<void> {
    await workspaceRef.current?.flush();
    await queue.flush();
  }

  async function savedFirst(): Promise<boolean> {
    try {
      await beforeServerAction();
      return true;
    } catch {
      toast(SAVE_FAILED_MESSAGE);
      return false;
    }
  }

  async function refreshView() {
    const previous = view;
    try {
      const next = await getSession(sessionId);
      if (next.summary.status !== 'active') {
        navigate(reportHash(sessionId), { replace: true });
        return;
      }
      setView(next);
      const cleared = stageClearedMessage(previous, next);
      if (cleared) toast(cleared);
    } catch (error) {
      toast(`Couldn't refresh the session: ${errorMessage(error)}`);
    }
  }

  /**
   * Save, run the visible tests, show the result. Resolves null when the latest edits could not be
   * saved first (already toasted); throws when the run itself fails.
   */
  async function runAndShowTests(): Promise<TestRunResult | null> {
    runningTestsRef.current = true;
    setRunningTests(true);
    try {
      if (!(await savedFirst())) return null;
      const result = await runTests(sessionId);
      setLastResult(result);
      setTab('tests');
      void refreshView();
      return result;
    } finally {
      runningTestsRef.current = false;
      setRunningTests(false);
    }
  }

  async function runVisibleTests(): Promise<TestRunResult> {
    // TestPanel shows a thrown error in its own banner.
    const result = await runAndShowTests();
    if (!result) throw new Error(SAVE_FAILED_MESSAGE);
    return result;
  }

  function runFromTopBar() {
    if (runningTestsRef.current || endingRef.current) return;
    void runAndShowTests().catch((error: unknown) => toast(errorMessage(error)));
  }

  async function sendToJunior(text: string, contextFiles: string[]) {
    if (sending) return;
    setSending(true);
    try {
      if (!(await savedFirst())) return;
      const { prompt, response } = await sendJuniorMessage(sessionId, { text, contextFiles });
      setMessages((current) => [...current, prompt, response]);
    } catch (error) {
      toast(errorMessage(error));
    } finally {
      setSending(false);
    }
  }

  async function end(reason: 'submitted' | 'timeout') {
    if (endingRef.current) return;
    endingRef.current = true;
    setEnding(true);
    const stopEnding = () => {
      endingRef.current = false;
      setEnding(false);
    };
    try {
      await beforeServerAction();
    } catch {
      // Time is up either way, so a timeout ends the session even if the last edits did not save.
      if (reason !== 'timeout') {
        toast(SAVE_FAILED_MESSAGE);
        stopEnding();
        return;
      }
    }
    try {
      await endSession(sessionId, reason);
    } catch (error) {
      toast(`Couldn't end the session: ${errorMessage(error)}`);
      stopEnding();
      return;
    }
    navigate(reportHash(sessionId), { replace: true });
  }

  function submit() {
    if (endingRef.current) return;
    if (!window.confirm('Submit and end this session?')) return;
    void end('submitted');
  }

  function addNote(text: string) {
    const at = new Date().toISOString();
    queue.enqueue([{ type: 'note', text, at }]);
    setNotes((current) => [...current, { at, text }]);
  }

  async function saveWorkspaceFile(path: string, content: string) {
    try {
      await saveFile(sessionId, path, content);
    } catch (error) {
      // Read-only paths answer 403 and the server logs the attempt; nothing more to do here.
      if (error instanceof ApiError && error.status === 403) return;
      throw error;
    }
  }

  function onApplyDone(result: ApplyResult) {
    if (!result.ok) toast(result.reason);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next: Tab = tab === 'task' ? 'tests' : 'task';
    setTab(next);
    document.getElementById(`${baseId}-tab-${next}`)?.focus();
  }

  return (
    <>
      <div className="session" inert={ending}>
        <div className="session-bar">
          <h2 className="session-title">{summary.scenarioTitle}</h2>
          {stage && (
            <span className="session-stage">{`Stage ${stage.index + 1} of ${stage.total} · ${stage.title}`}</span>
          )}
          <span className="session-bar-spacer" />
          <Timer deadlineAt={summary.deadlineAt} onExpire={() => void end('timeout')} />
          <button type="button" className="session-run" disabled={ending || runningTests} onClick={runFromTopBar}>
            {runningTests ? 'Running…' : 'Run tests'}
          </button>
          <button type="button" className="session-submit" disabled={ending} onClick={submit}>
            Submit
          </button>
        </div>

        <section className="session-panel session-workspace" aria-label="Workspace">
          <Workspace
            files={view.files}
            loadFile={async (path) => (await getFile(sessionId, path)).content}
            loadStarterFile={async (path) => (await getStarterFile(sessionId, path)).content}
            saveFile={saveWorkspaceFile}
            onEvents={queue.enqueue}
            aiBlocks={aiBlocks}
            applyRequest={applyRequest}
            onApplyDone={onApplyDone}
            onActivePathChange={setActivePath}
            handleRef={workspaceRef}
          />
        </section>

        <section className="session-panel session-junior" aria-label="Junior AI">
          <JuniorPanel
            messages={messages}
            files={view.files}
            activePath={activePath}
            disabled={stage && !stage.aiAllowed ? { reason: AI_OFF_REASON } : undefined}
            sending={sending}
            modelLabel={summary.settings.juniorModel}
            showApply={summary.profile === 'amazon-oa'}
            contextNote={CONTEXT_NOTES[summary.profile]}
            onSend={(text, contextFiles) => void sendToJunior(text, contextFiles)}
            onApply={(block) => setApplyRequest({ ...block, id: crypto.randomUUID() })}
            onCopy={() => {}}
          />
        </section>

        <section className="session-panel session-bottom" aria-label="Task and tests">
          <div className="session-tabs" role="tablist" aria-label="Task and tests" onKeyDown={onTabKeyDown}>
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`${baseId}-tab-${id}`}
                aria-selected={tab === id}
                aria-controls={`${baseId}-panel-${id}`}
                tabIndex={tab === id ? 0 : -1}
                className="session-tab"
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {/* Both panels stay mounted so switching tabs keeps their state. */}
          <div
            role="tabpanel"
            id={`${baseId}-panel-task`}
            aria-labelledby={`${baseId}-tab-task`}
            className="session-tabpanel"
            hidden={tab !== 'task'}
          >
            <TaskPanel title={summary.scenarioTitle} markdown={view.taskText} stage={stage} />
          </div>
          <div
            role="tabpanel"
            id={`${baseId}-panel-tests`}
            aria-labelledby={`${baseId}-tab-tests`}
            className="session-tabpanel"
            hidden={tab !== 'tests'}
          >
            <TestPanel onRun={runVisibleTests} lastResult={lastResult} disabled={runningTests} />
          </div>
        </section>

        <section className="session-panel session-notes" aria-label="Notes">
          <NotesPanel notes={notes} startedAt={summary.startedAt} onAddNote={addNote} />
        </section>
      </div>

      {ending && (
        <div className="session-overlay" role="dialog" aria-modal="true" aria-label="Ending session">
          <p className="session-overlay-text" role="status">
            Running the final tests…
          </p>
        </div>
      )}
      <ToastList toasts={toasts} onDismiss={dismiss} />
    </>
  );
}

/** Default export so App can lazy-load it: this route pulls in Monaco. */
export default function SessionRoute({ sessionId }: { sessionId: string }) {
  const { state, reload } = useResource(
    () => Promise.all([getSession(sessionId), listJuniorMessages(sessionId)]),
    sessionId,
  );

  const ended = state.status === 'ready' && state.data[0].summary.status !== 'active';
  useEffect(() => {
    if (ended) navigate(reportHash(sessionId), { replace: true });
  }, [ended, sessionId]);

  if (state.status === 'loading' || ended) return <Loading />;
  if (state.status === 'error') {
    if (state.error instanceof ApiError && state.error.status === 404) {
      return <NotFound message={`No session ${sessionId}.`} />;
    }
    return <LoadError error={state.error} onRetry={reload} />;
  }
  const [view, messages] = state.data;
  return <SessionScreen key={sessionId} sessionId={sessionId} initialView={view} initialMessages={messages} />;
}
