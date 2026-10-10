import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientEvent, JuniorMessageView, SessionView } from '@lp/shared';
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
  within(screen.getByRole('region', { name: 'Task and tests' })).getByRole('button', { name: 'Run tests', hidden: true });
const topBar = () => within(document.querySelector<HTMLElement>('.session-bar')!);
const barRunButton = () => topBar().getByRole('button', { name: 'Run tests' });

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
    for (const name of ['Workspace', 'Junior AI', 'Task and tests', 'Notes']) {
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
    await user.type(screen.getByLabelText('Think-aloud notes'), 'checking the 404 path');
    await user.click(screen.getByRole('button', { name: 'Add note' }));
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
