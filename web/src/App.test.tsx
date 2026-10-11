import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { strong } from './report/testData';
import { SESSION_ID, makeView, mockFetch, resetFakeWorkspace, resetLocation } from './routes/testUtils';

vi.mock('./workspace', async () => {
  const { FakeWorkspace } = await import('./routes/testUtils');
  return { Workspace: FakeWorkspace };
});

function goTo(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

beforeEach(() => {
  resetLocation();
  resetFakeWorkspace();
  mockFetch({
    'GET /api/scenarios': { body: [] },
    'GET /api/sessions': { body: [] },
    'GET /api/roadmap': { body: [] },
    [`GET /api/sessions/${SESSION_ID}`]: { body: makeView() },
    [`GET /api/junior/${SESSION_ID}/messages`]: { body: [] },
    [`GET /api/grader/${strong.summary.sessionId}/report`]: {
      body: { summary: strong.summary, explainBlocks: [], explainAnswers: null, events: strong.events },
    },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App top bar', () => {
  it('links the title home and has a History link', () => {
    render(<App />);
    const bar = screen.getByRole('banner');
    expect(within(bar).getByRole('heading', { level: 1, name: 'Local Practice' })).toBeInTheDocument();
    expect(within(bar).getByRole('link', { name: 'Local Practice' })).toHaveAttribute('href', '#/');
    expect(within(bar).getByRole('link', { name: 'History' })).toHaveAttribute('href', '#/history');
  });

  it('stays on every page', async () => {
    render(<App />);
    goTo('#/history');
    await screen.findByRole('heading', { name: 'History', level: 1 });
    expect(screen.getByRole('link', { name: 'Local Practice' })).toBeInTheDocument();
    goTo('#/nowhere');
    expect(screen.getByRole('link', { name: 'History' })).toBeInTheDocument();
  });
});

describe('App routing', () => {
  it('renders Home at #/ and with no hash', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Practice & Test' })).toBeInTheDocument();
  });

  it('renders History at #/history', async () => {
    render(<App />);
    goTo('#/history');
    expect(await screen.findByText(/No sessions yet\. Finish a practice session/)).toBeInTheDocument();
  });

  it('lazy-loads the Session route at #/session/<id>', async () => {
    render(<App />);
    goTo(`#/session/${SESSION_ID}`);
    expect(await screen.findByRole('button', { name: 'Submit' })).toBeInTheDocument();
    expect(screen.getByTestId('workspace')).toBeInTheDocument();
  });

  it('renders the Report route at #/report/<id>', async () => {
    render(<App />);
    goTo(`#/report/${strong.summary.sessionId}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Toy: tasks API' })).toBeInTheDocument();
  });

  it('renders Not found for an unknown hash', () => {
    render(<App />);
    goTo('#/nowhere');
    expect(screen.getByRole('heading', { name: 'Not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '#/');
  });
});
