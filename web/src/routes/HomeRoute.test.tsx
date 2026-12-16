import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoadmapResponse, ScenarioListItem } from '@lp/shared';
import { HomeRoute } from './HomeRoute';
import { deferred, makeSummary, makeView, mockFetch, resetLocation } from './testUtils';
import type { Handler, Reply } from './testUtils';

const scenario: ScenarioListItem = {
  id: 'toy',
  title: 'Tasks API',
  profile: 'amazon-oa',
  summary: 'Fix two bugs in a small tasks API.',
  timeLimitMinutes: 60,
  stageCount: 1,
  kind: 'practice',
  valid: true,
};
const lesson: ScenarioListItem = {
  id: 'guard-walk',
  title: 'Guard walkthrough',
  profile: 'amazon-oa',
  summary: 'Find a missing guard with a coach beside you.',
  timeLimitMinutes: 45,
  stageCount: 1,
  kind: 'learning',
  topics: ['validation-guards'],
  valid: true,
};
const roadmap: RoadmapResponse = [
  {
    id: 'validation-guards',
    title: 'Validation & guards',
    blurb: 'Missing input, existence and ownership checks.',
    step: 1,
    learningScenarios: [{ scenarioId: 'guard-walk', title: 'Guard walkthrough' }],
    marks: { learned: false, practised: false, tested: false },
  },
];
const active = makeSummary({ sessionId: 's-active', scenarioTitle: 'Live one', status: 'active' });
const ended = makeSummary({ sessionId: 's-ended', scenarioTitle: 'Old one', status: 'ended' });
const created = makeView({ summary: makeSummary({ sessionId: 's-new' }) });

function setup(overrides: Record<string, Handler> = {}) {
  return mockFetch({
    'GET /api/scenarios': { body: [scenario] },
    'GET /api/sessions': { body: [active, ended] },
    'GET /api/roadmap': { body: roadmap },
    'POST /api/sessions': { status: 201, body: { session: created } },
    ...overrides,
  });
}

beforeEach(resetLocation);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('HomeRoute', () => {
  it('loads scenarios, sessions and the roadmap in parallel', async () => {
    const scenarios = deferred<Reply>();
    const { calls } = setup({ 'GET /api/scenarios': () => scenarios.promise });
    render(<HomeRoute />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    // All three requests are out before any one answers.
    await waitFor(() =>
      expect(calls.map((c) => c.path)).toEqual(
        expect.arrayContaining(['/api/scenarios', '/api/sessions', '/api/roadmap']),
      ),
    );
    scenarios.resolve({ body: [scenario] });
    expect(await screen.findByRole('heading', { name: 'Tasks API' })).toBeInTheDocument();
    // The recent-session row (its name starts with the title), not the Continue banner's "Continue Live one".
    expect(screen.getByRole('button', { name: /^Live one/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Validation & guards' })).toBeInTheDocument();
  });

  async function startFromDialog(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Start Tasks API' }));
    return within(screen.getByRole('dialog', { name: 'Start Tasks API' }));
  }

  it('starts a Practice session from the Start dialog with unreliable on by default and opens it', async () => {
    const reply = deferred<Reply>();
    const { callsTo } = setup({ 'POST /api/sessions': () => reply.promise });
    const user = userEvent.setup();
    render(<HomeRoute />);
    const dialog = await startFromDialog(user);
    expect(dialog.getByRole('radio', { name: 'Practice' })).toBeChecked();
    await user.click(dialog.getByRole('button', { name: 'Start' }));

    expect(callsTo('POST', '/api/sessions')[0]?.body).toEqual({
      scenarioId: 'toy',
      settings: { mode: 'practice', unreliable: true },
    });
    // The dialog stays open, locked, until the server answers.
    expect(dialog.getByRole('button', { name: 'Start' })).toBeDisabled();
    expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Start Tasks API' })).toBeDisabled();
    reply.resolve({ status: 201, body: { session: created } });
    await waitFor(() => expect(window.location.hash).toBe('#/session/s-new'));
  });

  it('starts a Test session with the unticked unreliable setting', async () => {
    const { callsTo } = setup();
    const user = userEvent.setup();
    render(<HomeRoute />);
    const dialog = await startFromDialog(user);
    await user.click(dialog.getByRole('radio', { name: 'Test' }));
    await user.click(dialog.getByRole('checkbox', { name: /Unreliable junior/ }));
    await user.click(dialog.getByRole('button', { name: 'Start' }));

    expect(callsTo('POST', '/api/sessions')[0]?.body).toEqual({
      scenarioId: 'toy',
      settings: { mode: 'test', unreliable: false },
    });
    await waitFor(() => expect(window.location.hash).toBe('#/session/s-new'));
  });

  it('closes the Start dialog on Cancel without creating a session', async () => {
    const { callsTo } = setup();
    const user = userEvent.setup();
    render(<HomeRoute />);
    const dialog = await startFromDialog(user);
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(callsTo('POST', '/api/sessions')).toHaveLength(0);
  });

  it('lists a learning scenario under its roadmap topic and its Learn button starts a learn-mode session', async () => {
    const { callsTo } = setup({ 'GET /api/scenarios': { body: [lesson, scenario] } });
    const user = userEvent.setup();
    render(<HomeRoute />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Roadmap' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Validation & guards' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Learn Guard walkthrough — Validation & guards' }));
    expect(callsTo('POST', '/api/sessions')[0]?.body).toEqual({ scenarioId: 'guard-walk', settings: { mode: 'learn' } });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe('#/session/s-new'));
  });

  it('shows the server error when a session cannot start, and the dialog is usable again', async () => {
    setup({ 'POST /api/sessions': { status: 409, body: { error: 'Scenario dependencies are missing: run npm install' } } });
    const user = userEvent.setup();
    render(<HomeRoute />);
    const dialog = await startFromDialog(user);
    await user.click(dialog.getByRole('button', { name: 'Start' }));
    // The error shows inside the dialog (D57), not at the top of the page.
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'Could not start the session: Scenario dependencies are missing: run npm install',
    );
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(dialog.getByRole('button', { name: 'Start' })).toBeEnabled();
    expect(dialog.getByRole('button', { name: 'Cancel' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Start Tasks API' })).toBeEnabled();
    expect(window.location.hash).toBe('');
  });

  it('clears the error at the next start', async () => {
    const { routes: table } = setup({
      'POST /api/sessions': { status: 409, body: { error: 'Scenario dependencies are missing' } },
    });
    const user = userEvent.setup();
    render(<HomeRoute />);
    const dialog = await startFromDialog(user);
    await user.click(dialog.getByRole('button', { name: 'Start' }));
    expect(await dialog.findByRole('alert')).toBeInTheDocument();

    table['POST /api/sessions'] = { status: 201, body: { session: created } };
    await user.click(dialog.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(window.location.hash).toBe('#/session/s-new'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('drops the error when the failed start\'s dialog is cancelled', async () => {
    setup({ 'POST /api/sessions': { status: 409, body: { error: 'Scenario dependencies are missing' } } });
    const user = userEvent.setup();
    render(<HomeRoute />);
    const dialog = await startFromDialog(user);
    await user.click(dialog.getByRole('button', { name: 'Start' }));
    expect(await dialog.findByRole('alert')).toBeInTheDocument();

    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  const LEARN_BUTTON = 'Learn Guard walkthrough — Validation & guards';
  const DEPENDENCIES_MISSING = 'Could not start the session: Scenario dependencies are missing';

  async function failLearnStart(user: ReturnType<typeof userEvent.setup>) {
    setup({
      'GET /api/scenarios': { body: [lesson, scenario] },
      'POST /api/sessions': { status: 409, body: { error: 'Scenario dependencies are missing' } },
    });
    render(<HomeRoute />);
    await user.click(await screen.findByRole('button', { name: LEARN_BUTTON }));
    expect(await screen.findByRole('alert')).toHaveTextContent(DEPENDENCIES_MISSING);
  }

  it('does not show an earlier failed Learn start in a Start dialog opened afterwards, and the page alert goes', async () => {
    const user = userEvent.setup();
    await failLearnStart(user);

    const dialog = await startFromDialog(user);
    expect(dialog.getByRole('button', { name: 'Start' })).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a failed start inside that dialog even when it repeats the earlier message', async () => {
    const user = userEvent.setup();
    await failLearnStart(user);

    const dialog = await startFromDialog(user);
    await user.click(dialog.getByRole('button', { name: 'Start' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(DEPENDENCIES_MISSING);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(dialog.getByRole('button', { name: 'Start' })).toBeEnabled();
    expect(dialog.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  });

  it('shows a Learn start that fails with the same message as an earlier dismissed error', async () => {
    setup({
      'GET /api/scenarios': { body: [lesson, scenario] },
      'POST /api/sessions': { status: 409, body: { error: 'Scenario dependencies are missing' } },
    });
    const user = userEvent.setup();
    render(<HomeRoute />);
    const dialog = await startFromDialog(user);
    await user.click(dialog.getByRole('button', { name: 'Start' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Scenario dependencies are missing');
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Learn Guard walkthrough — Validation & guards' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not start the session: Scenario dependencies are missing');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a failed Learn start as an alert at the top of the page, since no dialog is open', async () => {
    setup({
      'GET /api/scenarios': { body: [lesson, scenario] },
      'POST /api/sessions': { status: 409, body: { error: 'Scenario dependencies are missing' } },
    });
    const user = userEvent.setup();
    render(<HomeRoute />);
    await user.click(await screen.findByRole('button', { name: 'Learn Guard walkthrough — Validation & guards' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not start the session: Scenario dependencies are missing');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Learn Guard walkthrough — Validation & guards' })).toBeEnabled();
    expect(window.location.hash).toBe('');
  });

  it('opens an active session in the workspace and an ended one as a report', async () => {
    setup();
    const user = userEvent.setup();
    render(<HomeRoute />);
    await user.click(await screen.findByRole('button', { name: /^Live one/ }));
    await waitFor(() => expect(window.location.hash).toBe('#/session/s-active'));
    await user.click(screen.getByRole('button', { name: /Old one/ }));
    await waitFor(() => expect(window.location.hash).toBe('#/report/s-ended'));
  });

  it('shows a load error with Retry', async () => {
    const { routes } = setup({ 'GET /api/sessions': { status: 500, body: { error: 'Sessions folder unreadable' } } });
    render(<HomeRoute />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Sessions folder unreadable');
    routes['GET /api/sessions'] = { body: [] };
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Practice & Test' })).toBeInTheDocument();
  });

  it('shows the load error when only the roadmap fails to load, and recovers on Retry', async () => {
    const { routes } = setup({ 'GET /api/roadmap': { status: 500, body: { error: 'Roadmap unavailable' } } });
    render(<HomeRoute />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Roadmap unavailable');
    expect(screen.queryByRole('heading', { name: 'Practice & Test' })).not.toBeInTheDocument();
    routes['GET /api/roadmap'] = { body: roadmap };
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Roadmap' })).toBeInTheDocument();
  });
});
