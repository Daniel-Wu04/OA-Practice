import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientEvent, HintView, JuniorMessageView, OpenHintRequest, SessionView } from '@lp/shared';
import {
  HINT_TEXTS,
  makeLearnState,
  makePlantedBug,
  makePlaybook,
  makePracticeBug,
  makePracticeState,
  makeScenarioBug,
} from '../learn/testData';
import SessionRoute, { EVENTS_DROPPED_MESSAGE, SAVE_FAILED_MESSAGE } from './SessionRoute';
import {
  SESSION_ID,
  callLog,
  deferred,
  fakeWorkspace,
  makeManifest,
  makeSummary,
  makeTestResult,
  makeView,
  mockFetch,
  resetFakeWorkspace,
  resetLocation,
} from './testUtils';
import type { Handler, Reply } from './testUtils';

vi.mock('../workspace', async () => {
  const { FakeWorkspace } = await import('./testUtils');
  return { Workspace: FakeWorkspace };
});

const BASE = `/api/sessions/${SESSION_ID}`;
const JUNIOR = `/api/junior/${SESSION_ID}/messages`;
const fileEdit: ClientEvent = {
  type: 'file_edit',
  path: 'src/app.js',
  patch: '@@ -1 +1 @@\n-a\n+b\n',
  added: 1,
  removed: 1,
  at: '2026-10-10T09:00:30.000Z',
};

const assistant: JuniorMessageView = {
  messageId: 'a1',
  role: 'assistant',
  at: '2026-10-10T09:00:20.000Z',
  text: 'Try this:\n\n```js\nreturn tasks;\n```',
  codeBlocks: [{ index: 0, lang: 'js', code: 'return tasks;' }],
  model: 'fake-junior',
};

function routes(overrides: Record<string, Handler> = {}): Record<string, Handler> {
  return {
    [`GET ${BASE}`]: { body: makeView() },
    [`GET ${JUNIOR}`]: { body: [] },
    [`POST ${BASE}/events`]: { body: { accepted: 1, lastSeq: 10 } },
    [`POST ${BASE}/tests`]: { body: makeTestResult() },
    [`POST ${BASE}/end`]: { body: { summary: makeSummary({ status: 'ended' }), explainBlocks: [] } },
    [`POST ${JUNIOR}`]: ({ body }) => {
      const { text, contextFiles } = body as { text: string; contextFiles: string[] };
      return {
        body: {
          prompt: { messageId: 'u1', role: 'user', at: '2026-10-10T09:01:00.000Z', text, contextFiles },
          response: { ...assistant, messageId: 'a2', text: 'Reply to: ' + text, codeBlocks: [] },
        },
      };
    },
    ...overrides,
  };
}

async function setup(overrides: Record<string, Handler> = {}) {
  const fetch = mockFetch(routes(overrides));
  const user = userEvent.setup();
  render(<SessionRoute sessionId={SESSION_ID} />);
  await screen.findByRole('button', { name: 'Submit' });
  callLog.length = 0; // keep only what happens after the initial load
  return { ...fetch, user };
}

/** Two "Run tests" buttons exist: the one in the Tests tab's panel (found even when that tab is hidden) and the one in the top bar. */
const tabRunButton = () =>
  within(screen.getByRole('region', { name: 'Task, tests and notes' })).getByRole('button', { name: 'Run tests', hidden: true });
const topBar = () => within(document.querySelector<HTMLElement>('.session-bar')!);
const barRunButton = () => topBar().getByRole('button', { name: 'Run tests' });
/** The session grid's panels in DOM order (the notes live in a tab now, so they are not a panel of their own). */
const panelLabels = () =>
  Array.from(document.querySelectorAll('.session > section')).map((section) => section.getAttribute('aria-label'));

/** The order of flushes and writes (GETs left out). */
const actions = () => callLog.filter((entry) => !entry.startsWith('GET '));
const eventBodies = (calls: ReturnType<typeof mockFetch>['calls']) =>
  calls.filter((c) => c.path === `${BASE}/events`).flatMap((c) => (c.body as { events: ClientEvent[] }).events);

beforeEach(() => {
  resetFakeWorkspace();
  callLog.length = 0;
  resetLocation();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('SessionRoute loading', () => {
  it('loads the view and the junior messages, and lays out every panel', async () => {
    const { callsTo } = await setup({ [`GET ${JUNIOR}`]: { body: [assistant] } });
    expect(callsTo('GET', BASE)).toHaveLength(1);
    expect(callsTo('GET', JUNIOR)).toHaveLength(1);

    expect(screen.getByText('Toy: tasks API', { selector: '.session-bar h2' })).toBeInTheDocument();
    expect(screen.getByText('Stage 1 of 1 · Fix the API', { selector: '.session-stage' })).toBeInTheDocument();
    expect(screen.getByRole('timer')).toBeInTheDocument();
    for (const name of ['Workspace', 'Junior AI', 'Task, tests and notes']) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    }
    // Task tab first, with the task text and the stage.
    expect(screen.getByRole('tab', { name: 'Task' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Tasks API', level: 1 })).toBeInTheDocument();
    // Junior panel: model label, the earlier reply, Apply for the Amazon profile.
    expect(screen.getByText('fake-junior')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply code block 1' })).toBeInTheDocument();
  });

  it('shows Loading… first, then an error with Retry', async () => {
    const { routes: table } = mockFetch(routes({ [`GET ${BASE}`]: { status: 500, body: { error: 'Disk full' } } }));
    render(<SessionRoute sessionId={SESSION_ID} />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Disk full');

    table[`GET ${BASE}`] = { body: makeView() };
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: 'Submit' })).toBeInTheDocument();
  });

  it('shows Not found for an unknown session', async () => {
    mockFetch(routes({ [`GET ${BASE}`]: { status: 404, body: { error: 'No such session' } } }));
    render(<SessionRoute sessionId={SESSION_ID} />);
    expect(await screen.findByRole('heading', { name: 'Not found' })).toBeInTheDocument();
  });

  it('redirects a session that is no longer active to its report', async () => {
    mockFetch(routes({ [`GET ${BASE}`]: { body: makeView({ summary: makeSummary({ status: 'ended' }) }) } }));
    render(<SessionRoute sessionId={SESSION_ID} />);
    await waitFor(() => expect(window.location.hash).toBe(`#/report/${SESSION_ID}`));
    expect(screen.queryByRole('button', { name: 'Submit' })).not.toBeInTheDocument();
  });
});

describe('SessionRoute workspace wiring', () => {
  it('passes files and loads, saves and reverts through the API', async () => {
    const { calls, routes: table } = await setup({
      [`GET ${BASE}/file`]: ({ search }) => ({ body: { path: search.get('path'), content: 'current', readOnly: false } }),
      [`GET ${BASE}/starter-file`]: ({ search }) => ({
        body: { path: search.get('path'), content: 'starter', readOnly: false },
      }),
      [`PUT ${BASE}/file`]: { body: { ok: true } },
    });
    const props = fakeWorkspace.props!;
    expect(props.files.map((f) => f.path)).toEqual(['README.md', 'src/app.js', 'test/app.test.js']);

    await expect(props.loadFile('src/my app.js')).resolves.toBe('current');
    expect(calls.at(-1)?.search.get('path')).toBe('src/my app.js');
    await expect(props.loadStarterFile('src/app.js')).resolves.toBe('starter');
    await expect(props.saveFile('src/app.js', 'new')).resolves.toBeUndefined();
    expect(calls.at(-1)?.body).toEqual({ path: 'src/app.js', content: 'new' });

    // Read-only: the server answers 403 (and logs it); that is not an error for the editor.
    table[`PUT ${BASE}/file`] = { status: 403, body: { error: 'Read-only' } };
    await expect(props.saveFile('test/app.test.js', 'x')).resolves.toBeUndefined();
    table[`PUT ${BASE}/file`] = { status: 500, body: { error: 'Disk full' } };
    await expect(props.saveFile('src/app.js', 'x')).rejects.toThrow('Disk full');
  });

  it('gives the Workspace every assistant code block for paste matching', async () => {
    await setup({ [`GET ${JUNIOR}`]: { body: [assistant] } });
    expect(fakeWorkspace.props!.aiBlocks).toEqual([{ responseId: 'a1', blockIndex: 0, code: 'return tasks;' }]);
  });

  it('offers the active file to the junior panel', async () => {
    await setup();
    act(() => fakeWorkspace.props!.onActivePathChange?.('src/app.js'));
    expect(screen.getByRole('button', { name: '+ src/app.js' })).toBeInTheDocument();
  });

  it('turns each Apply click into a new applyRequest and toasts a failed apply', async () => {
    const { user } = await setup({ [`GET ${JUNIOR}`]: { body: [assistant] } });
    expect(fakeWorkspace.props!.applyRequest).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Apply code block 1' }));
    const first = fakeWorkspace.props!.applyRequest;
    expect(first).toMatchObject({ responseId: 'a1', blockIndex: 0, code: 'return tasks;' });
    expect(first?.id).toEqual(expect.any(String));

    await user.click(screen.getByRole('button', { name: 'Apply code block 1' }));
    const second = fakeWorkspace.props!.applyRequest;
    expect(second?.id).not.toBe(first?.id);

    act(() => fakeWorkspace.props!.onApplyDone({ requestId: second!.id, ok: false, reason: 'Open a file first' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Open a file first');
  });

  it('logs the events the Workspace emits', async () => {
    const { calls } = await setup();
    act(() => fakeWorkspace.props!.onEvents([fileEdit]));
    await waitFor(() => expect(eventBodies(calls)).toEqual([fileEdit]), { timeout: 2500 });
  });
});

describe('SessionRoute ordering guarantee', () => {
  it('Run tests: workspace flush, then buffered events, then the test run', async () => {
    const { user, calls } = await setup();
    // A note waits in the event queue, and the Workspace holds pending typing until it is flushed.
    await user.click(screen.getByRole('tab', { name: 'Notes' }));
    await user.type(screen.getByLabelText('Think-aloud notes'), 'checking the 404 path');
    await user.click(screen.getByRole('button', { name: 'Add note' }));
    fakeWorkspace.pendingEvents = [fileEdit];

    await user.click(screen.getByRole('tab', { name: 'Tests' }));
    await user.click(tabRunButton());
    await waitFor(() => expect(callLog).toContain(`GET ${BASE}`));

    expect(actions()).toEqual(['workspace.flush', `POST ${BASE}/events`, `POST ${BASE}/tests`]);
    expect(eventBodies(calls)).toEqual([expect.objectContaining({ type: 'note', text: 'checking the 404 path' }), fileEdit]);
  });

  it('Run tests with nothing buffered goes straight to the test run', async () => {
    const { user } = await setup();
    await user.click(screen.getByRole('tab', { name: 'Tests' }));
    await user.click(tabRunButton());
    await waitFor(() => expect(callLog).toContain(`POST ${BASE}/tests`));
    expect(actions()).toEqual(['workspace.flush', `POST ${BASE}/tests`]);
  });

  it('sending a junior message: workspace flush, then events, then the message', async () => {
    const { user, calls } = await setup();
    fakeWorkspace.pendingEvents = [fileEdit];
    await user.type(screen.getByLabelText('Message the junior AI'), 'Why does GET /tasks/1 404?');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Reply to: Why does GET /tasks/1 404?')).toBeInTheDocument();
    expect(actions()).toEqual(['workspace.flush', `POST ${BASE}/events`, `POST ${JUNIOR}`]);
    expect(calls.find((c) => c.path === JUNIOR && c.method === 'POST')?.body).toEqual({
      text: 'Why does GET /tasks/1 404?',
      contextFiles: [],
    });
    const log = screen.getByRole('log', { name: 'Conversation' });
    expect(within(log).getByText('Why does GET /tasks/1 404?')).toBeInTheDocument();
  });

  it('Submit: confirm, overlay, flush, events, end, then the report', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const endReply = deferred<Reply>();
    const { user, callsTo } = await setup({ [`POST ${BASE}/end`]: () => endReply.promise });
    fakeWorkspace.pendingEvents = [fileEdit];

    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(confirm).toHaveBeenCalledWith('Submit and end this session?');
    expect(await screen.findByText('Running the final tests…')).toBeInTheDocument();
    await waitFor(() => expect(callLog).toContain(`POST ${BASE}/end`));
    expect(actions()).toEqual(['workspace.flush', `POST ${BASE}/events`, `POST ${BASE}/end`]);
    expect(callsTo('POST', `${BASE}/end`)[0]?.body).toEqual({ reason: 'submitted' });

    // A second click while ending does nothing.
    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(confirm).toHaveBeenCalledTimes(1);

    endReply.resolve({ body: { summary: makeSummary({ status: 'ended' }), explainBlocks: [] } });
    await waitFor(() => expect(window.location.hash).toBe(`#/report/${SESSION_ID}`));
    expect(callsTo('POST', `${BASE}/end`)).toHaveLength(1);
  });

  it('Submit does nothing when the confirm is declined', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { user, callsTo } = await setup();
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(fakeWorkspace.flush).not.toHaveBeenCalled();
    expect(callsTo('POST', `${BASE}/end`)).toHaveLength(0);
    expect(screen.queryByText('Running the final tests…')).not.toBeInTheDocument();
  });
});

describe('SessionRoute when saving fails', () => {
  beforeEach(() => {
    fakeWorkspace.flush.mockImplementation(async () => {
      callLog.push('workspace.flush');
      throw new Error('save failed');
    });
  });

  it('does not run the tests and shows a toast', async () => {
    const { user, callsTo } = await setup();
    await user.click(screen.getByRole('tab', { name: 'Tests' }));
    await user.click(tabRunButton());
    expect(await screen.findByText(SAVE_FAILED_MESSAGE, { selector: '[role="alert"] span' })).toBeInTheDocument();
    expect(callsTo('POST', `${BASE}/tests`)).toHaveLength(0);
  });

  it('does not run the tests from the top bar either, and shows one toast', async () => {
    const { user, callsTo } = await setup();
    await user.click(barRunButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(SAVE_FAILED_MESSAGE);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(callsTo('POST', `${BASE}/tests`)).toHaveLength(0);
    expect(barRunButton()).toBeEnabled();
  });

  it('does not send the junior message and shows a toast', async () => {
    const { user, callsTo } = await setup();
    await user.type(screen.getByLabelText('Message the junior AI'), 'hello');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(SAVE_FAILED_MESSAGE);
    expect(callsTo('POST', JUNIOR)).toHaveLength(0);
    expect(screen.getByLabelText('Message the junior AI')).toBeEnabled();
  });

  it('does not end on Submit and lets the candidate try again', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { user, callsTo } = await setup();
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(SAVE_FAILED_MESSAGE);
    expect(callsTo('POST', `${BASE}/end`)).toHaveLength(0);
    expect(screen.queryByText('Running the final tests…')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled();
  });
});

describe('SessionRoute tests panel', () => {
  it('shows the result on the Tests tab and re-fetches the view (stage, files, AI switch)', async () => {
    const stages = [
      { id: 's1', title: 'Read the code', description: 'Find the bug.', aiAllowed: true },
      { id: 's2', title: 'No AI', description: 'Fix it alone.', aiAllowed: false },
    ];
    const metaView = (stageId: string, extraFile = false): SessionView =>
      makeView({
        summary: makeSummary({ profile: 'meta' }),
        manifest: makeManifest({ profile: 'meta', stages }),
        currentStageId: stageId,
        files: [
          { path: 'src/app.js', readOnly: false, isTest: false },
          ...(extraFile ? [{ path: 'src/new.js', readOnly: false, isTest: false }] : []),
        ],
      });
    const run = deferred<Reply>();
    const { user, routes: table } = await setup({
      [`GET ${BASE}`]: { body: metaView('s1') },
      [`POST ${BASE}/tests`]: () => run.promise,
    });
    expect(screen.getByText('Stage 1 of 2 · Read the code', { selector: '.session-stage' })).toBeInTheDocument();
    expect(screen.getByLabelText('Message the junior AI')).toBeEnabled();

    table[`GET ${BASE}`] = { body: metaView('s2', true) };
    await user.click(screen.getByRole('tab', { name: 'Tests' }));
    await user.click(tabRunButton());
    // The candidate goes back to the task while the run is in progress …
    await user.click(screen.getByRole('tab', { name: 'Task' }));
    run.resolve({ body: makeTestResult() });

    // … and the result brings the Tests tab back.
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Tests' })).toHaveAttribute('aria-selected', 'true'));
    expect(screen.getByText(/1 failed · 3 passed · 4 total/)).toBeInTheDocument();
    expect(await screen.findByText('Stage 2 of 2 · No AI', { selector: '.session-stage' })).toBeInTheDocument();
    expect(screen.getByText('AI is off for this stage')).toBeInTheDocument();
    expect(screen.getByLabelText('Message the junior AI')).toBeDisabled();
    expect(fakeWorkspace.props!.files.map((f) => f.path)).toEqual(['src/app.js', 'src/new.js']);
  });

  it('shows a run error in the Tests panel', async () => {
    const { user } = await setup({ [`POST ${BASE}/tests`]: { status: 500, body: { error: 'Runner crashed' } } });
    await user.click(screen.getByRole('tab', { name: 'Tests' }));
    await user.click(tabRunButton());
    expect(await screen.findByText('Runner crashed')).toBeInTheDocument();
  });
});

describe('SessionRoute top-bar Run tests', () => {
  it('runs like the Tests tab: workspace flush, buffered events, then the test run, and shows the Tests tab', async () => {
    const { user, calls } = await setup();
    await user.click(screen.getByRole('tab', { name: 'Notes' }));
    await user.type(screen.getByLabelText('Think-aloud notes'), 'checking the 404 path');
    await user.click(screen.getByRole('button', { name: 'Add note' }));
    await user.click(screen.getByRole('tab', { name: 'Task' }));
    fakeWorkspace.pendingEvents = [fileEdit];
    expect(screen.getByRole('tab', { name: 'Task' })).toHaveAttribute('aria-selected', 'true');

    await user.click(barRunButton());
    await waitFor(() => expect(callLog).toContain(`GET ${BASE}`));

    expect(actions()).toEqual(['workspace.flush', `POST ${BASE}/events`, `POST ${BASE}/tests`]);
    expect(eventBodies(calls)).toEqual([expect.objectContaining({ type: 'note', text: 'checking the 404 path' }), fileEdit]);
    expect(screen.getByRole('tab', { name: 'Tests' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/1 failed · 3 passed · 4 total/)).toBeInTheDocument();
  });

  it('shows Running… and is disabled, with the Tests tab button too, until the run finishes', async () => {
    const run = deferred<Reply>();
    const { user, callsTo } = await setup({ [`POST ${BASE}/tests`]: () => run.promise });
    await user.click(barRunButton());
    await waitFor(() => expect(callsTo('POST', `${BASE}/tests`)).toHaveLength(1));

    const running = topBar().getByRole('button', { name: 'Running…' });
    expect(running).toBeDisabled();
    expect(tabRunButton()).toBeDisabled();
    fireEvent.click(running);
    await act(async () => {});
    expect(callsTo('POST', `${BASE}/tests`)).toHaveLength(1);

    run.resolve({ body: makeTestResult() });
    await waitFor(() => expect(barRunButton()).toBeEnabled());
    expect(tabRunButton()).toBeEnabled();
    expect(callsTo('POST', `${BASE}/tests`)).toHaveLength(1);
  });

  it('is also disabled while a run started from the Tests tab is in flight', async () => {
    const run = deferred<Reply>();
    const { user, callsTo } = await setup({ [`POST ${BASE}/tests`]: () => run.promise });
    await user.click(screen.getByRole('tab', { name: 'Tests' }));
    await user.click(tabRunButton());
    await waitFor(() => expect(callsTo('POST', `${BASE}/tests`)).toHaveLength(1));
    expect(topBar().getByRole('button', { name: 'Running…' })).toBeDisabled();

    run.resolve({ body: makeTestResult() });
    await waitFor(() => expect(barRunButton()).toBeEnabled());
  });

  it('toasts the server message when the run fails, and can be run again', async () => {
    const { user } = await setup({ [`POST ${BASE}/tests`]: { status: 500, body: { error: 'Runner crashed' } } });
    await user.click(barRunButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Runner crashed');
    expect(barRunButton()).toBeEnabled();
  });
});

describe('SessionRoute stage cleared notice', () => {
  const stages = [
    { id: 's1', title: 'Read the code', description: 'Find the bug.', aiAllowed: true },
    { id: 's2', title: 'Fix it', description: 'Fix the bug.', aiAllowed: true },
    { id: 's3', title: 'Ship it', description: 'Add the test.', aiAllowed: true },
  ];
  const metaView = (stageId: string): SessionView =>
    makeView({
      summary: makeSummary({ profile: 'meta' }),
      manifest: makeManifest({ profile: 'meta', stages }),
      currentStageId: stageId,
    });

  it('toasts which stage was cleared and what comes next, after the post-run re-fetch', async () => {
    const { user, routes: table } = await setup({ [`GET ${BASE}`]: { body: metaView('s2') } });
    table[`GET ${BASE}`] = { body: metaView('s3') };
    await user.click(barRunButton());
    expect(await screen.findByText('Stage 2 cleared — next: Ship it')).toBeInTheDocument();
    expect(screen.getByText('Stage 3 of 3 · Ship it', { selector: '.session-stage' })).toBeInTheDocument();
  });

  it('shows no notice while the stage stays the same', async () => {
    const { user, callsTo } = await setup({ [`GET ${BASE}`]: { body: metaView('s1') } });
    await user.click(screen.getByRole('tab', { name: 'Tests' }));
    await user.click(tabRunButton());
    await waitFor(() => expect(callsTo('GET', BASE)).toHaveLength(2));
    await screen.findByText(/1 failed · 3 passed · 4 total/);
    expect(screen.queryByText(/cleared/)).not.toBeInTheDocument();
  });
});

describe('SessionRoute junior context note', () => {
  const junior = () => screen.getByRole('region', { name: 'Junior AI' });

  it('says the junior sees the whole project in the Meta profile', async () => {
    await setup({ [`GET ${BASE}`]: { body: makeView({ summary: makeSummary({ profile: 'meta' }) }) } });
    expect(within(junior()).getByText('Sees the whole project')).toBeInTheDocument();
    expect(within(junior()).queryByText('Sees only the files you attach')).not.toBeInTheDocument();
  });

  it('says the junior sees only attached files in the Amazon profile', async () => {
    await setup();
    expect(within(junior()).getByText('Sees only the files you attach')).toBeInTheDocument();
    expect(within(junior()).queryByText('Sees the whole project')).not.toBeInTheDocument();
  });
});

describe('SessionRoute when the server rejects logged activity', () => {
  async function addNote(user: ReturnType<typeof userEvent.setup>, text: string) {
    await user.click(screen.getByRole('tab', { name: 'Notes' }));
    await user.type(screen.getByLabelText('Think-aloud notes'), text);
    await user.click(screen.getByRole('button', { name: 'Add note' }));
  }

  it('toasts once, never blocks the test run, and logs the server message', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { user, callsTo } = await setup({
      [`POST ${BASE}/events`]: { status: 400, body: { error: 'Invalid event' } },
    });
    await user.click(screen.getByRole('tab', { name: 'Tests' }));

    await addNote(user, 'first');
    await user.click(tabRunButton());
    expect(await screen.findByText(EVENTS_DROPPED_MESSAGE)).toBeInTheDocument();
    await waitFor(() => expect(callsTo('POST', `${BASE}/tests`)).toHaveLength(1));
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('Invalid event'));

    // A second rejected batch does not toast again.
    await addNote(user, 'second');
    await waitFor(() => expect(tabRunButton()).toBeEnabled());
    await user.click(tabRunButton());
    await waitFor(() => expect(callsTo('POST', `${BASE}/tests`)).toHaveLength(2));
    expect(callsTo('POST', `${BASE}/events`)).toHaveLength(2);
    expect(screen.getAllByText(EVENTS_DROPPED_MESSAGE)).toHaveLength(1);
    expect(consoleError).toHaveBeenCalledTimes(2);
  });

  it('drops a batch silently on 409 (session no longer active)', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { user, callsTo } = await setup({
      [`POST ${BASE}/events`]: { status: 409, body: { error: 'Session is not active' } },
    });
    await user.click(screen.getByRole('tab', { name: 'Tests' }));
    await addNote(user, 'first');
    await user.click(tabRunButton());
    await waitFor(() => expect(callsTo('POST', `${BASE}/tests`)).toHaveLength(1));
    expect(callsTo('POST', `${BASE}/events`)).toHaveLength(1);
    expect(screen.queryByText(EVENTS_DROPPED_MESSAGE)).not.toBeInTheDocument();
    expect(consoleError).not.toHaveBeenCalled();
  });
});

describe('SessionRoute junior panel', () => {
  it('is disabled with a reason when the stage has aiAllowed: false', async () => {
    const manifest = makeManifest({
      stages: [{ id: 'main', title: 'Solo', description: '', aiAllowed: false }],
    });
    await setup({ [`GET ${BASE}`]: { body: makeView({ manifest }) } });
    expect(screen.getByText('AI is off for this stage')).toBeInTheDocument();
    expect(screen.getByLabelText('Message the junior AI')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('hides Apply outside the Amazon profile', async () => {
    await setup({
      [`GET ${BASE}`]: { body: makeView({ summary: makeSummary({ profile: 'meta' }) }) },
      [`GET ${JUNIOR}`]: { body: [assistant] },
    });
    expect(screen.queryByRole('button', { name: 'Apply code block 1' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy code block 1' })).toBeInTheDocument();
  });

  it('toasts the server message when sending fails', async () => {
    const { user } = await setup({ [`POST ${JUNIOR}`]: { status: 429, body: { error: 'Message limit reached' } } });
    await user.type(screen.getByLabelText('Message the junior AI'), 'hello');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Message limit reached');
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
  });
});

describe('SessionRoute notes', () => {
  it('shows notes from the view plus new ones', async () => {
    const view = makeView({ notes: [{ at: makeSummary().startedAt, text: 'plan: read the tests' }] });
    const { user } = await setup({ [`GET ${BASE}`]: { body: view } });
    await user.click(screen.getByRole('tab', { name: 'Notes' }));
    expect(screen.getByText('plan: read the tests')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Think-aloud notes'), 'second note');
    await user.click(screen.getByRole('button', { name: 'Add note' }));
    const saved = screen.getByRole('region', { name: 'Saved notes' });
    expect(within(saved).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('plan: read the tests'),
      expect.stringContaining('second note'),
    ]);
  });
});

describe('SessionRoute layout (D48)', () => {
  const bottomTabs = () => within(screen.getByRole('tablist', { name: 'Task, tests and notes' })).getAllByRole('tab');
  const notesTab = () => screen.getByRole('tab', { name: 'Notes' });
  const notesBox = () => screen.getByLabelText('Think-aloud notes');
  const addNoteButton = () => screen.getByRole('button', { name: 'Add a note' });

  it('has Task | Tests | Notes below the workspace, Task first, and the arrow keys cycle through them', async () => {
    const { user } = await setup();
    expect(bottomTabs().map((tab) => tab.textContent)).toEqual(['Task', 'Tests', 'Notes']);
    expect(bottomTabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);

    screen.getByRole('tab', { name: 'Task' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Tests' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Tests' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(notesTab()).toHaveAttribute('aria-selected', 'true');
    expect(notesTab()).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Task' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowLeft}');
    expect(notesTab()).toHaveAttribute('aria-selected', 'true');
  });

  it('keeps the notes panel mounted, shows it only on the Notes tab and keeps a draft across tabs', async () => {
    const { user } = await setup();
    const panel = document.getElementById(notesTab().getAttribute('aria-controls')!)!;
    expect(panel).toHaveAttribute('hidden');
    expect(within(panel).getByLabelText('Think-aloud notes')).toBeInTheDocument();

    await user.click(notesTab());
    expect(panel).not.toHaveAttribute('hidden');
    expect(notesBox()).toBeVisible();
    await user.type(notesBox(), 'half a thought');
    await user.click(screen.getByRole('tab', { name: 'Tests' }));
    expect(panel).toHaveAttribute('hidden');
    await user.click(notesTab());
    expect(notesBox()).toHaveValue('half a thought');
  });

  it('still posts a note added from the Notes tab', async () => {
    const { user, calls } = await setup();
    await user.click(notesTab());
    await user.type(notesBox(), 'checking the 404 path');
    await user.click(screen.getByRole('button', { name: 'Add note' }));
    expect(notesBox()).toHaveValue('');

    // Run tests flushes the event queue first, so the note must reach the server by then.
    await user.click(barRunButton());
    await waitFor(() => expect(callLog).toContain(`POST ${BASE}/tests`));
    expect(eventBodies(calls)).toContainEqual(expect.objectContaining({ type: 'note', text: 'checking the 404 path' }));
    const saved = screen.getByRole('region', { name: 'Saved notes', hidden: true });
    expect(within(saved).getByText('checking the 404 path')).toBeInTheDocument();
  });

  it('has no separate Notes section any more', async () => {
    await setup();
    expect(panelLabels()).toEqual(['Workspace', 'Junior AI', 'Task, tests and notes']);
    expect(screen.queryByRole('region', { name: 'Notes' })).not.toBeInTheDocument();
  });

  it('puts + Note in the bar: it selects the Notes tab and focuses the note box, from any tab', async () => {
    const { user } = await setup();
    expect(addNoteButton()).toHaveTextContent('+ Note');
    expect(topBar().getByRole('button', { name: 'Add a note' })).toBe(addNoteButton());
    expect(addNoteButton()).toBeEnabled();

    await user.click(addNoteButton());
    expect(notesTab()).toHaveAttribute('aria-selected', 'true');
    expect(notesBox()).toHaveFocus();
    await user.keyboard('typed straight away');
    expect(notesBox()).toHaveValue('typed straight away');

    // From another tab, and again after focus moved away from the box.
    await user.click(screen.getByRole('tab', { name: 'Tests' }));
    expect(notesBox()).not.toHaveFocus();
    await user.click(addNoteButton());
    expect(notesTab()).toHaveAttribute('aria-selected', 'true');
    expect(notesBox()).toHaveFocus();
    screen.getByRole('tab', { name: 'Task' }).focus();
    await user.click(addNoteButton());
    expect(notesBox()).toHaveFocus();
  });

  it('disables + Note while the session is ending', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const endReply = deferred<Reply>();
    const { user } = await setup({ [`POST ${BASE}/end`]: () => endReply.promise });
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByText('Running the final tests…')).toBeInTheDocument();
    expect(addNoteButton()).toBeDisabled();

    endReply.resolve({ body: { summary: makeSummary({ status: 'ended' }), explainBlocks: [] } });
    await waitFor(() => expect(window.location.hash).toBe(`#/report/${SESSION_ID}`));
  });

  it('keeps the full-height side section in Test mode', async () => {
    await setup();
    expect(screen.getByRole('region', { name: 'Junior AI' })).toHaveClass('session-junior');
  });
});

describe('SessionRoute timer', () => {
  it('ends with reason timeout once, without a confirm, even if the last save fails', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    fakeWorkspace.flush.mockRejectedValue(new Error('save failed'));
    const expired = makeView({ summary: makeSummary({ deadlineAt: new Date(Date.now() - 1000).toISOString() }) });
    const fetch = mockFetch(routes({ [`GET ${BASE}`]: { body: expired } }));
    render(<SessionRoute sessionId={SESSION_ID} />);

    await waitFor(() => expect(window.location.hash).toBe(`#/report/${SESSION_ID}`));
    const ends = fetch.callsTo('POST', `${BASE}/end`);
    expect(ends).toHaveLength(1);
    expect(ends[0]?.body).toEqual({ reason: 'timeout' });
    expect(confirm).not.toHaveBeenCalled();

    // Submit after the timeout cannot end it a second time.
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await act(async () => {});
    expect(fetch.callsTo('POST', `${BASE}/end`)).toHaveLength(1);
  });
});

describe('SessionRoute Leave', () => {
  it('asks first; on OK it ends with reason abandoned and goes to the report', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { user, callsTo, calls } = await setup();
    fakeWorkspace.pendingEvents = [fileEdit];
    await user.click(screen.getByRole('button', { name: 'Leave' }));

    expect(confirm).toHaveBeenCalledWith("Leave this session? It ends now and won't be graded.");
    await waitFor(() => expect(window.location.hash).toBe(`#/report/${SESSION_ID}`));
    // Same path as Submit: the last edits are flushed and sent before the session ends. (Earlier tests'
    // event queues can still be delivering into this fetch mock, so check the order, not the exact list.)
    const log = actions();
    expect(log.indexOf('workspace.flush')).toBeGreaterThan(-1);
    expect(log.indexOf('workspace.flush')).toBeLessThan(log.indexOf(`POST ${BASE}/end`));
    expect(log.indexOf(`POST ${BASE}/events`)).toBeLessThan(log.indexOf(`POST ${BASE}/end`));
    expect(eventBodies(calls)).toContainEqual(fileEdit);
    expect(callsTo('POST', `${BASE}/end`)).toHaveLength(1);
    expect(callsTo('POST', `${BASE}/end`)[0]?.body).toEqual({ reason: 'abandoned' });
  });

  it('says "Leaving the session…" while it ends, not "Running the final tests…"', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const endReply = deferred<Reply>();
    const { user } = await setup({ [`POST ${BASE}/end`]: () => endReply.promise });
    await user.click(screen.getByRole('button', { name: 'Leave' }));

    const overlay = await screen.findByRole('dialog', { name: 'Ending session' });
    expect(within(overlay).getByText('Leaving the session…')).toBeInTheDocument();
    expect(screen.queryByText('Running the final tests…')).not.toBeInTheDocument();

    endReply.resolve({ body: { summary: makeSummary({ status: 'ended' }), explainBlocks: [] } });
    await waitFor(() => expect(window.location.hash).toBe(`#/report/${SESSION_ID}`));
  });

  it('keeps "Running the final tests…" for Submit', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const endReply = deferred<Reply>();
    const { user } = await setup({ [`POST ${BASE}/end`]: () => endReply.promise });
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByText('Running the final tests…')).toBeInTheDocument();
    expect(screen.queryByText('Leaving the session…')).not.toBeInTheDocument();
    endReply.resolve({ body: { summary: makeSummary({ status: 'ended' }), explainBlocks: [] } });
    await waitFor(() => expect(window.location.hash).toBe(`#/report/${SESSION_ID}`));
  });

  it('posts nothing when the confirm is cancelled', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { user, callsTo } = await setup();
    await user.click(screen.getByRole('button', { name: 'Leave' }));
    expect(fakeWorkspace.flush).not.toHaveBeenCalled();
    expect(callsTo('POST', `${BASE}/end`)).toHaveLength(0);
    expect(window.location.hash).toBe('');
    expect(screen.queryByText('Running the final tests…')).not.toBeInTheDocument();
  });

  it('sits before Submit in the bar', async () => {
    await setup();
    const labels = within(document.querySelector<HTMLElement>('.session-bar')!)
      .getAllByRole('button')
      .map((button) => button.textContent);
    // Leave leads the group, away from Submit (and before the timer), so it is not hit by mistake.
    expect(labels).toEqual(['Leave', '+ Note', 'Run tests', 'Submit']);
  });
});

describe('SessionRoute Test mode is unchanged by Learn', () => {
  it('has the timer, one Junior AI region with no Guide/Coach tabs, and never asks for the learn state', async () => {
    const { calls } = await setup();
    expect(screen.getByRole('timer')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Junior AI' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Guide' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Coach' })).not.toBeInTheDocument();
    expect(screen.queryByText('Learn mode')).not.toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/api/learn') || c.path.startsWith('/api/coach'))).toBe(false);
  });

  it('treats an explicit test mode the same way', async () => {
    await setup({
      [`GET ${BASE}`]: {
        body: makeView({ summary: makeSummary({ settings: { juniorModel: 'fake-junior', unreliable: false, flawRate: 0.25, mode: 'test' } }) }),
      },
    });
    expect(screen.queryByRole('tab', { name: 'Guide' })).not.toBeInTheDocument();
    expect(screen.getByRole('timer')).toBeInTheDocument();
  });

  it('shows no timer and never ends by timeout when the summary has no deadline', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { callsTo } = await setup({
      [`GET ${BASE}`]: { body: makeView({ summary: makeSummary({ deadlineAt: undefined }) }) },
    });
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    await act(async () => {});
    expect(callsTo('POST', `${BASE}/end`)).toHaveLength(0);
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('SessionRoute Learn mode', () => {
  const LEARN = `/api/learn/${SESSION_ID}`;
  const COACH = `/api/coach/${SESSION_ID}/messages`;

  const learnView = (overrides: Partial<SessionView> = {}): SessionView =>
    makeView({
      summary: makeSummary({
        settings: { juniorModel: 'fake-junior', unreliable: true, flawRate: 0.5, mode: 'learn' },
        deadlineAt: undefined,
      }),
      ...overrides,
    });

  const coachReply: JuniorMessageView = {
    messageId: 'c1',
    role: 'assistant',
    at: '2026-10-10T09:02:00.000Z',
    text: 'Start by running the tests.',
    model: 'fake-coach',
  };

  async function setupLearn(overrides: Record<string, Handler> = {}) {
    const fetch = mockFetch(
      routes({
        [`GET ${BASE}`]: { body: learnView() },
        [`GET ${LEARN}`]: { body: makeLearnState({ playbook: makePlaybook(2) }) },
        [`GET ${COACH}`]: { body: [] },
        [`POST ${COACH}`]: ({ body }) => ({
          body: {
            prompt: { messageId: 'cu1', role: 'user', at: '2026-10-10T09:03:00.000Z', text: (body as { text: string }).text },
            response: coachReply,
          },
        }),
        ...overrides,
      }),
    );
    const user = userEvent.setup();
    render(<SessionRoute sessionId={SESSION_ID} />);
    await screen.findByRole('button', { name: 'Submit' });
    await screen.findByRole('heading', { name: 'Playbook 2 / 9' });
    callLog.length = 0;
    // The mount loads (learn state, coach history) are done; tests count what happens after.
    const baseline = { learn: fetch.callsTo('GET', LEARN).length, coach: fetch.callsTo('GET', COACH).length };
    return {
      ...fetch,
      user,
      learnReads: () => fetch.callsTo('GET', LEARN).length - baseline.learn,
      coachReads: () => fetch.callsTo('GET', COACH).length - baseline.coach,
    };
  }

  const sideTab = (name: string) => screen.getByRole('tab', { name });

  describe('layout', () => {
    it('shows the Learn mode pill, no timer, and Guide | Junior | Coach tabs with Guide first', async () => {
      await setupLearn();
      expect(screen.getByText('Learn mode', { selector: '.session-bar *' })).toBeInTheDocument();
      expect(screen.queryByRole('timer')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Leave' })).toBeInTheDocument();

      const tabs = within(screen.getByRole('tablist', { name: 'Guide, Junior AI and Coach' })).getAllByRole('tab');
      expect(tabs.map((tab) => tab.textContent)).toEqual(['Guide', 'Junior', 'Coach']);
      expect(sideTab('Guide')).toHaveAttribute('aria-selected', 'true');
      expect(sideTab('Junior')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByRole('heading', { name: 'Playbook 2 / 9' })).toBeVisible();
    });

    it('keeps all three panels mounted and hides the ones that are not selected', async () => {
      const { user } = await setupLearn();
      const panel = (name: string) => document.getElementById(sideTab(name).getAttribute('aria-controls')!)!;
      expect(panel('Guide')).not.toHaveAttribute('hidden');
      expect(panel('Junior')).toHaveAttribute('hidden');
      expect(panel('Coach')).toHaveAttribute('hidden');
      expect(within(panel('Junior')).getByLabelText('Message the junior AI')).toBeInTheDocument();

      await user.click(sideTab('Junior'));
      expect(panel('Guide')).toHaveAttribute('hidden');
      expect(panel('Junior')).not.toHaveAttribute('hidden');
      expect(screen.getByLabelText('Message the junior AI')).toBeVisible();

      // A draft survives a trip to another tab.
      await user.type(screen.getByLabelText('Message the junior AI'), 'half a thought');
      await user.click(sideTab('Coach'));
      await user.click(sideTab('Junior'));
      expect(screen.getByLabelText('Message the junior AI')).toHaveValue('half a thought');
    });

    it('moves between the side tabs with the arrow keys', async () => {
      const { user } = await setupLearn();
      sideTab('Guide').focus();
      await user.keyboard('{ArrowRight}');
      expect(sideTab('Junior')).toHaveAttribute('aria-selected', 'true');
      expect(sideTab('Junior')).toHaveFocus();
      await user.keyboard('{ArrowLeft}{ArrowLeft}');
      expect(sideTab('Coach')).toHaveAttribute('aria-selected', 'true');
    });

    it('opens the Coach tab from the Guide footer', async () => {
      const { user } = await setupLearn();
      await user.click(screen.getByRole('button', { name: 'Open the Coach tab' }));
      expect(sideTab('Coach')).toHaveAttribute('aria-selected', 'true');
    });

    it('still has the Task and Tests tabs below the workspace', async () => {
      await setupLearn();
      expect(screen.getByRole('tab', { name: 'Task' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tab', { name: 'Tests' })).toBeInTheDocument();
    });

    it('keeps the full-height side section, and has the Notes tab and + Note like the other modes', async () => {
      await setupLearn();
      expect(screen.getByRole('region', { name: 'Guide, Junior AI and Coach' })).toHaveClass('session-junior');
      expect(screen.getByRole('tab', { name: 'Notes' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Add a note' })).toBeInTheDocument();
      expect(panelLabels()).toEqual(['Workspace', 'Guide, Junior AI and Coach', 'Task, tests and notes']);
    });
  });

  describe('refreshing the guide', () => {
    it('loads the learn state and the coach history once on mount', async () => {
      const { callsTo } = await setupLearn();
      expect(callsTo('GET', LEARN)).toHaveLength(1);
      expect(callsTo('GET', COACH)).toHaveLength(1);
      expect(screen.getByText('Open the code')).toBeInTheDocument();
    });

    it('refreshes after a test run finishes', async () => {
      const { user, learnReads, routes: table } = await setupLearn();
      table[`GET ${LEARN}`] = { body: makeLearnState({ playbook: makePlaybook(3) }) };
      await user.click(barRunButton());
      expect(await screen.findByRole('heading', { name: 'Playbook 3 / 9' })).toBeInTheDocument();
      expect(learnReads()).toBe(1);
    });

    it('refreshes after a junior reply arrives', async () => {
      const { user, learnReads, routes: table } = await setupLearn();
      table[`GET ${LEARN}`] = { body: makeLearnState({ playbook: makePlaybook(4) }) };
      await user.click(sideTab('Junior'));
      await user.type(screen.getByLabelText('Message the junior AI'), 'Why does GET /tasks/1 404?');
      await user.click(screen.getByRole('button', { name: 'Send' }));
      // The Guide tab is hidden while the candidate is on the Junior tab, but it is kept up to date.
      expect(await screen.findByRole('heading', { name: 'Playbook 4 / 9', hidden: true })).toBeInTheDocument();
      expect(learnReads()).toBe(1);
    });

    it('refreshes after an apply succeeds, but not after one that failed', async () => {
      const { learnReads } = await setupLearn({ [`GET ${JUNIOR}`]: { body: [assistant] } });
      act(() => fakeWorkspace.props!.onApplyDone({ requestId: 'r1', ok: false, reason: 'Open a file first' }));
      await act(async () => {});
      expect(learnReads()).toBe(0);

      act(() => fakeWorkspace.props!.onApplyDone({ requestId: 'r2', ok: true, path: 'src/app.js', line: 1, column: 1 }));
      await waitFor(() => expect(learnReads()).toBe(1));
    });

    it('refreshes after a note is added, once the note has reached the server', async () => {
      const { user, learnReads, calls } = await setupLearn();
      await user.click(screen.getByRole('tab', { name: 'Notes' }));
      await user.type(screen.getByLabelText('Think-aloud notes'), 'plan: read the tests');
      await user.click(screen.getByRole('button', { name: 'Add note' }));
      await waitFor(() => expect(learnReads()).toBe(1));
      // (Earlier tests' event queues can still be delivering into this test's fetch mock, so pick our note out.)
      const noteSent = (call: (typeof calls)[number]) =>
        call.path === `${BASE}/events` &&
        (call.body as { events: ClientEvent[] }).events.some((e) => e.type === 'note' && e.text === 'plan: read the tests');
      const sentAt = calls.findIndex(noteSent);
      expect(sentAt).toBeGreaterThan(-1);
      expect(sentAt).toBeLessThan(calls.map((c) => c.path).lastIndexOf(LEARN));
    });

    it("shows Couldn't refresh the guide and keeps the last state when a refresh fails", async () => {
      const { user, routes: table } = await setupLearn();
      table[`GET ${LEARN}`] = { status: 500, body: { error: 'Server down' } };
      await user.click(barRunButton());
      expect(await screen.findByText("Couldn't refresh the guide")).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Playbook 2 / 9' })).toBeInTheDocument();
    });
  });

  describe('hints', () => {
    it('opens a scenario hint from the Guide and shows it from the response state', async () => {
      const opened = makeLearnState({
        playbook: makePlaybook(2),
        scenarioBugs: [makeScenarioBug({ hints: [{ level: 1, text: HINT_TEXTS[1] }] }), makeScenarioBug({ bugId: 'b2', number: 2 })],
      });
      const { user, callsTo } = await setupLearn({
        [`GET ${LEARN}`]: { body: makeLearnState({ playbook: makePlaybook(2) }) },
        [`POST ${LEARN}/hints`]: { body: { hint: { level: 1, text: HINT_TEXTS[1] }, state: opened } },
      });
      const bug1 = screen.getAllByRole('listitem').find((li) => li.textContent?.includes('Bug 1'))!;
      await user.click(within(bug1).getByRole('button', { name: 'Show a nudge' }));
      expect(await screen.findByText(HINT_TEXTS[1])).toBeInTheDocument();
      expect(callsTo('POST', `${LEARN}/hints`)[0]?.body).toEqual({ target: 'scenario', bugId: 'missing-guard' } satisfies OpenHintRequest);
    });

    it('shows a planted-bug badge on the junior answer and opens its hints', async () => {
      const marked: JuniorMessageView = {
        ...assistant,
        text: 'Here:\n\n```js\nline one\nline two\n```',
        codeBlocks: [{ index: 0, lang: 'js', code: 'line one\nline two' }],
        planted: { flawId: 'f-1', blockIndex: 0 },
      };
      const ladder: HintView[] = [
        { level: 1, text: 'A comparison is off.' },
        { level: 2, text: 'Second line.', line: 2 },
      ];
      const withHints = (n: number) =>
        makeLearnState({ playbook: makePlaybook(2), plantedBugs: [makePlantedBug({ hints: ladder.slice(0, n) })] });
      const { user, callsTo } = await setupLearn({
        [`GET ${JUNIOR}`]: { body: [marked] },
        [`GET ${LEARN}`]: { body: withHints(0) },
        [`POST ${LEARN}/hints`]: { body: { hint: { level: 1, text: 'A comparison is off.' }, state: withHints(1) } },
      });
      await user.click(sideTab('Junior'));
      expect(screen.getByText('⚠ This answer contains a planted bug. Find it before you apply.')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'What kind of bug?' }));
      expect(await screen.findByText('A comparison is off.')).toBeInTheDocument();
      expect(callsTo('POST', `${LEARN}/hints`)[0]?.body).toEqual({ target: 'planted', bugId: 'f-1' });
      expect(screen.getByRole('button', { name: 'Which line?' })).toBeEnabled();
    });

    it('shows the caught state from the learn state', async () => {
      const marked: JuniorMessageView = { ...assistant, planted: { flawId: 'f-1', blockIndex: 0 } };
      await setupLearn({
        [`GET ${JUNIOR}`]: { body: [marked] },
        [`GET ${LEARN}`]: {
          body: makeLearnState({ playbook: makePlaybook(2), plantedBugs: [makePlantedBug({ status: 'caught' })] }),
        },
      });
      await screen.findByText('✓ You caught the planted bug.');
    });

    it('shows no badge for an answer that carries no planted marker', async () => {
      const { user } = await setupLearn({ [`GET ${JUNIOR}`]: { body: [assistant] } });
      await user.click(sideTab('Junior'));
      expect(screen.queryByText(/This answer contains a planted bug/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'What kind of bug?' })).not.toBeInTheDocument();
    });
  });

  describe('coach', () => {
    it('lists the earlier questions and answers while the session is active', async () => {
      const earlier: JuniorMessageView[] = [
        { messageId: 'cu0', role: 'user', at: '2026-10-10T09:01:00.000Z', text: 'Where do I start?' },
        coachReply,
      ];
      const { user, coachReads } = await setupLearn({ [`GET ${COACH}`]: { body: earlier } });
      await user.click(sideTab('Coach'));
      expect(coachReads()).toBe(0); // already loaded on mount
      expect(await screen.findByText('Where do I start?')).toBeVisible();
      expect(screen.getByText('Start by running the tests.')).toBeVisible();
      expect(screen.getByText('fake-coach')).toBeInTheDocument();
    });

    it('offers the in-session suggestions and sends one', async () => {
      const { user, callsTo } = await setupLearn();
      await user.click(sideTab('Coach'));
      const list = await screen.findByRole('list', { name: 'Example questions' });
      expect(within(list).getAllByRole('button').map((b) => b.textContent)).toEqual([
        'What should I do next?',
        'Explain the failing test in plain words.',
        'What does this error mean?',
      ]);

      await user.click(within(list).getByRole('button', { name: 'What should I do next?' }));
      expect(await screen.findByText('Start by running the tests.')).toBeInTheDocument();
      expect(callsTo('POST', COACH)[0]?.body).toEqual({ text: 'What should I do next?' });
      expect(screen.getByText('What should I do next?', { selector: 'p' })).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Example questions' })).not.toBeInTheDocument();
    });

    it('sends a typed question', async () => {
      const { user, callsTo } = await setupLearn();
      await user.click(sideTab('Coach'));
      await user.type(await screen.findByRole('textbox', { name: 'Ask the coach' }), 'Is my plan okay?');
      await user.click(within(screen.getByRole('region', { name: 'Coach chat' })).getByRole('button', { name: 'Send' }));
      expect(await screen.findByText('Start by running the tests.')).toBeInTheDocument();
      expect(callsTo('POST', COACH)[0]?.body).toEqual({ text: 'Is my plan okay?' });
    });

    it('toasts the server message when a question fails', async () => {
      const { user } = await setupLearn({ [`POST ${COACH}`]: { status: 429, body: { error: 'Question limit reached' } } });
      await user.click(sideTab('Coach'));
      await user.click(await screen.findByRole('button', { name: 'What should I do next?' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Question limit reached');
    });

    it('says so when the coach chat cannot load, and Retry loads it', async () => {
      const { user, routes: table } = await setupLearn({ [`GET ${COACH}`]: { status: 500, body: { error: 'Coach store unreadable' } } });
      await user.click(sideTab('Coach'));
      expect(await screen.findByText(/Couldn't load the coach chat: Coach store unreadable/)).toBeInTheDocument();
      table[`GET ${COACH}`] = { body: [] };
      await user.click(screen.getByRole('button', { name: 'Retry' }));
      expect(await screen.findByRole('textbox', { name: 'Ask the coach' })).toBeInTheDocument();
    });
  });
});

describe('SessionRoute Practice mode', () => {
  const LEARN = `/api/learn/${SESSION_ID}`;
  const COACH = `/api/coach/${SESSION_ID}/messages`;
  const TIME_UP = "Time's up — keep going or submit";

  const practiceView = (deadlineAt?: string): SessionView =>
    makeView({
      summary: makeSummary({
        settings: { juniorModel: 'fake-junior', unreliable: true, flawRate: 0.25, mode: 'practice' },
        ...(deadlineAt === undefined ? {} : { deadlineAt }),
      }),
    });

  const coachReply: JuniorMessageView = {
    messageId: 'c1',
    role: 'assistant',
    at: '2026-10-10T09:02:00.000Z',
    text: 'Start by running the tests.',
    model: 'fake-coach',
  };

  async function setupPractice(overrides: Record<string, Handler> = {}, { hasBugs = true } = {}) {
    const fetch = mockFetch(
      routes({
        [`GET ${BASE}`]: { body: practiceView() },
        [`GET ${LEARN}`]: { body: makePracticeState() },
        [`GET ${COACH}`]: { body: [] },
        [`POST ${COACH}`]: ({ body }) => ({
          body: {
            prompt: { messageId: 'cu1', role: 'user', at: '2026-10-10T09:03:00.000Z', text: (body as { text: string }).text },
            response: coachReply,
          },
        }),
        ...overrides,
      }),
    );
    const user = userEvent.setup();
    render(<SessionRoute sessionId={SESSION_ID} />);
    await screen.findByRole('button', { name: 'Submit' });
    // The Hints tab is hidden at first, so look it up with { hidden: true }.
    if (hasBugs) await screen.findByRole('heading', { name: 'Bugs to find', hidden: true });
    else await screen.findByText('This scenario has no hints.'); // (findByText also sees hidden panels)
    callLog.length = 0;
    const baseline = fetch.callsTo('GET', LEARN).length;
    return { ...fetch, user, learnReads: () => fetch.callsTo('GET', LEARN).length - baseline };
  }

  const sideTab = (name: string) => screen.getByRole('tab', { name });
  const panelOf = (name: string) => document.getElementById(sideTab(name).getAttribute('aria-controls')!)!;

  describe('layout', () => {
    it('shows the Practice mode pill, the timer, and Junior | Hints | Coach tabs with Junior first', async () => {
      await setupPractice();
      expect(screen.getByText('Practice mode', { selector: '.session-bar *' })).toBeInTheDocument();
      expect(screen.queryByText('Learn mode')).not.toBeInTheDocument();
      expect(screen.getByRole('timer')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Leave' })).toBeInTheDocument();

      const tabs = within(screen.getByRole('tablist', { name: 'Junior AI, Hints and Coach' })).getAllByRole('tab');
      expect(tabs.map((tab) => tab.textContent)).toEqual(['Junior', 'Hints', 'Coach']);
      expect(sideTab('Junior')).toHaveAttribute('aria-selected', 'true');
      expect(sideTab('Hints')).toHaveAttribute('aria-selected', 'false');
      expect(sideTab('Coach')).toHaveAttribute('aria-selected', 'false');
      expect(screen.queryByRole('tab', { name: 'Guide' })).not.toBeInTheDocument();
      expect(screen.getByLabelText('Message the junior AI')).toBeVisible();
    });

    it('keeps all three panels mounted and hides the ones that are not selected', async () => {
      const { user } = await setupPractice();
      expect(panelOf('Junior')).not.toHaveAttribute('hidden');
      expect(panelOf('Hints')).toHaveAttribute('hidden');
      expect(panelOf('Coach')).toHaveAttribute('hidden');

      await user.click(sideTab('Hints'));
      expect(panelOf('Junior')).toHaveAttribute('hidden');
      expect(panelOf('Hints')).not.toHaveAttribute('hidden');
      expect(screen.getByRole('heading', { name: 'Bugs to find' })).toBeVisible();
    });

    it('moves between the side tabs with the arrow keys in tab order', async () => {
      const { user } = await setupPractice();
      sideTab('Junior').focus();
      await user.keyboard('{ArrowRight}');
      expect(sideTab('Hints')).toHaveAttribute('aria-selected', 'true');
      expect(sideTab('Hints')).toHaveFocus();
      await user.keyboard('{ArrowRight}');
      expect(sideTab('Coach')).toHaveAttribute('aria-selected', 'true');
      await user.keyboard('{ArrowRight}');
      expect(sideTab('Junior')).toHaveAttribute('aria-selected', 'true');
      await user.keyboard('{ArrowLeft}');
      expect(sideTab('Coach')).toHaveAttribute('aria-selected', 'true');
    });

    it('keeps the full-height side section, and has the Notes tab and + Note like the other modes', async () => {
      await setupPractice();
      expect(screen.getByRole('region', { name: 'Junior AI, Hints and Coach' })).toHaveClass('session-junior');
      expect(screen.getByRole('tab', { name: 'Notes' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Add a note' })).toBeInTheDocument();
      expect(panelLabels()).toEqual(['Workspace', 'Junior AI, Hints and Coach', 'Task, tests and notes']);
    });

    it('loads the learn state and the coach history once on mount', async () => {
      const { callsTo } = await setupPractice();
      expect(callsTo('GET', LEARN)).toHaveLength(1);
      expect(callsTo('GET', COACH)).toHaveLength(1);
    });

    it('refreshes the hints after a test run finishes', async () => {
      const { user, learnReads, routes: table } = await setupPractice();
      table[`GET ${LEARN}`] = { body: makePracticeState([makePracticeBug(), makePracticeBug({ bugId: 'bug-2', number: 2 }), makePracticeBug({ bugId: 'bug-3', number: 3 })]) };
      await user.click(barRunButton());
      expect(await screen.findByText('Bug 3', { selector: 'strong' })).toBeInTheDocument();
      expect(learnReads()).toBe(1);
    });
  });

  describe('hints', () => {
    it('lists Bug 1… with no topic and no status, and nothing from the Learn playbook', async () => {
      const { user } = await setupPractice();
      await user.click(sideTab('Hints'));
      const bugs = within(screen.getByRole('region', { name: 'Bugs to find' })).getAllByRole('listitem');
      expect(bugs.map((li) => li.querySelector('strong')?.textContent)).toEqual(['Bug 1', 'Bug 2']);
      expect(bugs[0]).not.toHaveAttribute('data-status');
      expect(screen.getByText("Hints are recorded and shown to the grader. Using them won't lower your score.")).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /Playbook/ })).not.toBeInTheDocument();
    });

    it('opens a level through the API and shows it from the response state', async () => {
      const opened = makePracticeState([
        makePracticeBug({ hints: [{ level: 1, text: HINT_TEXTS[1] }] }),
        makePracticeBug({ bugId: 'bug-2', number: 2 }),
      ]);
      const { user, callsTo } = await setupPractice({
        [`POST ${LEARN}/hints`]: { body: { hint: { level: 1, text: HINT_TEXTS[1] }, state: opened } },
      });
      await user.click(sideTab('Hints'));
      const bug1 = screen.getAllByRole('listitem').find((li) => li.textContent?.includes('Bug 1'))!;
      await user.click(within(bug1).getByRole('button', { name: 'Show a nudge' }));
      expect(await screen.findByText(HINT_TEXTS[1])).toBeInTheDocument();
      expect(callsTo('POST', `${LEARN}/hints`)[0]?.body).toEqual({ target: 'scenario', bugId: 'bug-1' } satisfies OpenHintRequest);
      expect(screen.getByRole('button', { name: 'Show where to look' })).toBeEnabled();
    });

    it('shows the server message when opening a level fails', async () => {
      const { user } = await setupPractice({ [`POST ${LEARN}/hints`]: { status: 409, body: { error: 'All hints are already open' } } });
      await user.click(sideTab('Hints'));
      await user.click(screen.getAllByRole('button', { name: 'Show a nudge' })[0]!);
      expect(await screen.findByRole('alert')).toHaveTextContent('All hints are already open');
    });

    it('says so when the scenario has no hints', async () => {
      const { user } = await setupPractice({ [`GET ${LEARN}`]: { body: makePracticeState([]) } }, { hasBugs: false });
      await user.click(sideTab('Hints'));
      expect(screen.getByText('This scenario has no hints.')).toBeVisible();
      expect(screen.queryByRole('heading', { name: 'Bugs to find' })).not.toBeInTheDocument();
    });

    it('opens the Coach tab from the Ask the coach button', async () => {
      const { user } = await setupPractice();
      await user.click(sideTab('Hints'));
      await user.click(screen.getByRole('button', { name: 'Ask the coach' }));
      expect(sideTab('Coach')).toHaveAttribute('aria-selected', 'true');
      expect(panelOf('Coach')).not.toHaveAttribute('hidden');
    });
  });

  describe('coach', () => {
    it('offers the in-session suggestions and sends one', async () => {
      const { user, callsTo } = await setupPractice();
      await user.click(sideTab('Coach'));
      const list = await screen.findByRole('list', { name: 'Example questions' });
      expect(within(list).getAllByRole('button').map((b) => b.textContent)).toEqual([
        'What should I do next?',
        'Explain the failing test in plain words.',
        'What does this error mean?',
      ]);
      await user.click(within(list).getByRole('button', { name: 'What does this error mean?' }));
      expect(await screen.findByText('Start by running the tests.')).toBeInTheDocument();
      expect(callsTo('POST', COACH)[0]?.body).toEqual({ text: 'What does this error mean?' });
    });

    it('sends a typed question', async () => {
      const { user, callsTo } = await setupPractice();
      await user.click(sideTab('Coach'));
      await user.type(await screen.findByRole('textbox', { name: 'Ask the coach' }), 'Is my plan okay?');
      await user.click(within(screen.getByRole('region', { name: 'Coach chat' })).getByRole('button', { name: 'Send' }));
      expect(await screen.findByText('Start by running the tests.')).toBeInTheDocument();
      expect(callsTo('POST', COACH)[0]?.body).toEqual({ text: 'Is my plan okay?' });
    });

    it('toasts the server message when a question fails', async () => {
      const { user } = await setupPractice({ [`POST ${COACH}`]: { status: 429, body: { error: 'Question limit reached' } } });
      await user.click(sideTab('Coach'));
      await user.click(await screen.findByRole('button', { name: 'What should I do next?' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Question limit reached');
    });
  });

  describe('planted bugs', () => {
    it('shows no planted-bug badge or planted hint button on the junior answers', async () => {
      await setupPractice({ [`GET ${JUNIOR}`]: { body: [assistant] } });
      expect(screen.getByRole('button', { name: 'Apply code block 1' })).toBeInTheDocument();
      expect(screen.queryByText(/planted bug/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'What kind of bug?' })).not.toBeInTheDocument();
    });
  });

  describe('timer', () => {
    it('counts down without a message, then at zero shows the time-up line and never ends the session', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
      const deadlineAt = new Date(Date.now() + 1500).toISOString();
      const { callsTo } = await setupPractice({ [`GET ${BASE}`]: { body: practiceView(deadlineAt) } });
      expect(screen.queryByText(TIME_UP)).not.toBeInTheDocument();

      const message = await screen.findByText(TIME_UP, {}, { timeout: 4000 });
      expect(message).toHaveAttribute('role', 'status');
      expect(topBar().getByRole('timer')).toHaveTextContent('0:00');
      expect(message.compareDocumentPosition(screen.getByRole('timer')) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
      expect(topBar().getByText(TIME_UP)).toBe(message);

      await act(async () => {});
      expect(callsTo('POST', `${BASE}/end`)).toHaveLength(0);
      expect(confirm).not.toHaveBeenCalled();
      expect(window.location.hash).toBe('');
      expect(screen.queryByRole('dialog', { name: 'Ending session' })).not.toBeInTheDocument();
    });

    it('shows the time-up line at once when the deadline had already passed, and does not end the session', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
      const expired = new Date(Date.now() - 1000).toISOString();
      const fetch = mockFetch(
        routes({
          [`GET ${BASE}`]: { body: practiceView(expired) },
          [`GET /api/learn/${SESSION_ID}`]: { body: makePracticeState() },
          [`GET /api/coach/${SESSION_ID}/messages`]: { body: [] },
        }),
      );
      render(<SessionRoute sessionId={SESSION_ID} />);
      expect(await screen.findByText(TIME_UP)).toHaveAttribute('role', 'status');

      await act(async () => {});
      expect(fetch.callsTo('POST', `${BASE}/end`)).toHaveLength(0);
      expect(confirm).not.toHaveBeenCalled();
      expect(window.location.hash).toBe('');
      expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled();
    });

    it('still lets the candidate submit after time is up', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      const expired = new Date(Date.now() - 1000).toISOString();
      const fetch = mockFetch(
        routes({
          [`GET ${BASE}`]: { body: practiceView(expired) },
          [`GET /api/learn/${SESSION_ID}`]: { body: makePracticeState() },
          [`GET /api/coach/${SESSION_ID}/messages`]: { body: [] },
        }),
      );
      const user = userEvent.setup();
      render(<SessionRoute sessionId={SESSION_ID} />);
      await screen.findByText(TIME_UP);
      await user.click(screen.getByRole('button', { name: 'Submit' }));
      await waitFor(() => expect(window.location.hash).toBe(`#/report/${SESSION_ID}`));
      expect(fetch.callsTo('POST', `${BASE}/end`).map((c) => c.body)).toEqual([{ reason: 'submitted' }]);
    });

    it('shows no time-up line in Test mode, where the timer ends the session instead', async () => {
      await setup();
      expect(screen.queryByText(TIME_UP)).not.toBeInTheDocument();
    });
  });
});
