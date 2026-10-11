import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScenarioListItem } from '@lp/shared';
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
const active = makeSummary({ sessionId: 's-active', scenarioTitle: 'Live one', status: 'active' });
const ended = makeSummary({ sessionId: 's-ended', scenarioTitle: 'Old one', status: 'ended' });
const created = makeView({ summary: makeSummary({ sessionId: 's-new' }) });

function setup(overrides: Record<string, Handler> = {}) {
  return mockFetch({
    'GET /api/scenarios': { body: [scenario] },
    'GET /api/sessions': { body: [active, ended] },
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
  it('loads scenarios and sessions in parallel', async () => {
    const scenarios = deferred<Reply>();
    const { calls } = setup({ 'GET /api/scenarios': () => scenarios.promise });
    render(<HomeRoute />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    // Both requests are out before either answers.
    await waitFor(() => expect(calls.map((c) => c.path)).toEqual(['/api/scenarios', '/api/sessions']));
    scenarios.resolve({ body: [scenario] });
    expect(await screen.findByRole('heading', { name: 'Tasks API' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Live one/ })).toBeInTheDocument();
  });

  it('starts a Practice session with unreliable on by default and opens it', async () => {
    const reply = deferred<Reply>();
    const { callsTo } = setup({ 'POST /api/sessions': () => reply.promise });
    const user = userEvent.setup();
    render(<HomeRoute />);
    await user.click(await screen.findByRole('button', { name: 'Practice Tasks API' }));

    expect(callsTo('POST', '/api/sessions')[0]?.body).toEqual({
      scenarioId: 'toy',
      settings: { mode: 'practice', unreliable: true },
    });
    expect(screen.getByRole('button', { name: 'Practice Tasks API' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Test Tasks API' })).toBeDisabled();
    reply.resolve({ status: 201, body: { session: created } });
    await waitFor(() => expect(window.location.hash).toBe('#/session/s-new'));
  });

  it('starts a Test session with the unticked unreliable setting', async () => {
    const { callsTo } = setup();
    const user = userEvent.setup();
    render(<HomeRoute />);
    await user.click(await screen.findByRole('checkbox', { name: /Unreliable junior/ }));
    await user.click(screen.getByRole('button', { name: 'Test Tasks API' }));

    expect(callsTo('POST', '/api/sessions')[0]?.body).toEqual({
      scenarioId: 'toy',
      settings: { mode: 'test', unreliable: false },
    });
    await waitFor(() => expect(window.location.hash).toBe('#/session/s-new'));
  });

  it('lists a learning scenario under Learn and its button starts a learn-mode session', async () => {
    const { callsTo } = setup({ 'GET /api/scenarios': { body: [lesson, scenario] } });
    const user = userEvent.setup();
    render(<HomeRoute />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Learn' })).toBeInTheDocument();
    expect(screen.getByText('Validation & guards')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Learn Guard walkthrough' }));
    expect(callsTo('POST', '/api/sessions')[0]?.body).toEqual({ scenarioId: 'guard-walk', settings: { mode: 'learn' } });
    await waitFor(() => expect(window.location.hash).toBe('#/session/s-new'));
  });

  it('shows the server error when a session cannot start, and re-enables Start', async () => {
    setup({ 'POST /api/sessions': { status: 409, body: { error: 'Scenario dependencies are missing: run npm install' } } });
    const user = userEvent.setup();
    render(<HomeRoute />);
    await user.click(await screen.findByRole('button', { name: 'Practice Tasks API' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not start the session: Scenario dependencies are missing: run npm install',
    );
    expect(screen.getByRole('button', { name: 'Practice Tasks API' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Test Tasks API' })).toBeEnabled();
    expect(window.location.hash).toBe('');
  });

  it('opens an active session in the workspace and an ended one as a report', async () => {
    setup();
    const user = userEvent.setup();
    render(<HomeRoute />);
    await user.click(await screen.findByRole('button', { name: /Live one/ }));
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
    expect(await screen.findByRole('heading', { name: 'Scenarios' })).toBeInTheDocument();
  });
});
