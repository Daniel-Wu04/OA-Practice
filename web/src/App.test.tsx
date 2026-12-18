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
    'GET /api/cards/progress': { body: {} },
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

  it('has a Cards link before History, marked current on the cards pages only', async () => {
    render(<App />);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Cards', 'Design notes', 'History']);
    expect(within(nav).getByRole('link', { name: 'Cards' })).toHaveAttribute('href', '#/cards');
    expect(within(nav).getByRole('link', { name: 'Cards' })).not.toHaveAttribute('aria-current');

    goTo('#/cards');
    expect(within(nav).getByRole('link', { name: 'Cards' })).toHaveAttribute('aria-current', 'page');
    goTo('#/cards/study/sorting');
    expect(within(nav).getByRole('link', { name: 'Cards' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'History' })).not.toHaveAttribute('aria-current');
    await screen.findByRole('button', { name: 'Show answer' });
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

describe('App design notes', () => {
  it('renders the Design notes page at #/notes, with its nav link marked current', () => {
    render(<App />);
    goTo('#/notes');
    expect(screen.getByRole('heading', { name: 'Design notes', level: 1 })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Design notes' })).toHaveAttribute('href', '#/notes');
    expect(within(nav).getByRole('link', { name: 'Design notes' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Cards' })).not.toHaveAttribute('aria-current');
  });

  it('renders one note at #/notes/<id>, with the nav link still marked current', () => {
    render(<App />);
    goTo('#/notes/lru-cache');
    expect(screen.getByRole('heading', { name: 'LRU cache', level: 1 })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Design notes' })).toHaveAttribute('aria-current', 'page');
  });

  it('renders Not found at #/notes/<unknown id>', () => {
    render(<App />);
    goTo('#/notes/no-such-note');
    expect(screen.getByRole('heading', { name: 'Not found' })).toBeInTheDocument();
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

  it('renders the Cards page at #/cards', async () => {
    render(<App />);
    goTo('#/cards');
    expect(await screen.findByRole('heading', { name: 'Cards', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Study All topics' })).toHaveAttribute('href', '#/cards/study/all');
  });

  it('renders a study round at #/cards/study/<topic>', async () => {
    render(<App />);
    goTo('#/cards/study/sorting');
    expect(await screen.findByRole('heading', { name: 'Sorting', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show answer' })).toBeInTheDocument();
  });

  it('renders a study round at #/cards/study/dsa', async () => {
    render(<App />);
    goTo('#/cards/study/dsa');
    expect(await screen.findByRole('heading', { name: 'DSA', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show answer' })).toBeInTheDocument();
  });

  it('renders a quiz round at #/cards/quiz/all', async () => {
    render(<App />);
    goTo('#/cards/quiz/all');
    expect(await screen.findByRole('heading', { name: 'All topics', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
  });

  it('renders the whole-deck timed round at #/cards/timed/all, on its Ready screen', async () => {
    render(<App />);
    goTo('#/cards/timed/all');
    expect(await screen.findByRole('heading', { name: 'Timed 20', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Cards' })).toHaveAttribute('aria-current', 'page');
  });

  it('renders a subject timed round at #/cards/timed/dsa', async () => {
    render(<App />);
    goTo('#/cards/timed/dsa');
    expect(await screen.findByRole('heading', { name: 'Timed 20: DSA', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('renders the Cards round afresh when the hash moves to another round', async () => {
    render(<App />);
    goTo('#/cards/study/sorting');
    await screen.findByRole('heading', { name: 'Sorting', level: 1 });
    goTo('#/cards/quiz/graphs');
    expect(await screen.findByRole('heading', { name: 'Graphs', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
  });

  it.each(['#/cards/quiz/nope', '#/cards/flip/sorting', '#/cards/study', '#/cards/', '#/cards/study/sorting/x'])(
    'renders Not found at %s',
    (hash) => {
      render(<App />);
      goTo(hash);
      expect(screen.getByRole('heading', { name: 'Not found' })).toBeInTheDocument();
    },
  );

  it.each([
    '#/cards/timed/sorting',
    '#/cards/timed/missed',
    '#/cards/timed/nope',
    '#/cards/timed',
    '#/cards/timed/all/x',
  ])('renders Not found at the timed address %s', (hash) => {
    render(<App />);
    goTo(hash);
    expect(screen.getByRole('heading', { name: 'Not found' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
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
