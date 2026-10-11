import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ScenarioListItem, SessionSummary } from '@lp/shared';
import type { HomePageProps } from '../contracts';
import { HomePage } from './HomePage';
import { formatDateTime } from './format';
import { makeSummary } from './testData';

afterEach(cleanup);

const scenarios: ScenarioListItem[] = [
  {
    id: 'tasks-api',
    title: 'Tasks API',
    profile: 'amazon-oa',
    summary: 'Fix two bugs in a small tasks API.',
    timeLimitMinutes: 60,
    stageCount: 1,
    kind: 'practice',
    valid: true,
  },
  {
    id: 'cart',
    title: 'Shopping cart',
    profile: 'meta',
    summary: 'Three stages on a cart service.',
    timeLimitMinutes: 45,
    stageCount: 3,
    kind: 'practice',
    valid: true,
  },
  {
    id: 'broken',
    title: 'Broken scenario',
    profile: 'amazon-oa',
    summary: 'Has a malformed manifest.',
    timeLimitMinutes: 30,
    stageCount: 0,
    kind: 'practice',
    valid: false,
    problem: 'scenario.json is not valid JSON',
  },
];

const learning: ScenarioListItem[] = [
  {
    id: 'guard-walk',
    title: 'Guard walkthrough',
    profile: 'amazon-oa',
    summary: 'Find a missing guard with a coach beside you.',
    timeLimitMinutes: 45,
    stageCount: 1,
    kind: 'learning',
    topics: ['workflow', 'validation-guards', 'boundaries'],
    valid: true,
  },
  {
    id: 'broken-lesson',
    title: 'Broken lesson',
    profile: 'amazon-oa',
    summary: 'Has a malformed manifest.',
    timeLimitMinutes: 45,
    stageCount: 0,
    kind: 'learning',
    valid: false,
    problem: 'hints.json is missing',
  },
];

function renderHome(props: Partial<HomePageProps> = {}) {
  const onStart = vi.fn();
  const onOpenSession = vi.fn();
  render(
    <HomePage
      scenarios={scenarios}
      sessions={[]}
      starting={false}
      onStart={onStart}
      onOpenSession={onOpenSession}
      {...props}
    />,
  );
  return { onStart, onOpenSession };
}

function card(title: string): HTMLElement {
  return screen.getByRole('heading', { name: title }).closest('li') as HTMLElement;
}

describe('HomePage scenarios', () => {
  it('shows a card per scenario with summary, profile badge and minutes', () => {
    renderHome();
    expect(screen.getByRole('heading', { name: 'Scenarios' })).toBeInTheDocument();

    const tasks = within(card('Tasks API'));
    expect(tasks.getByText('Fix two bugs in a small tasks API.')).toBeInTheDocument();
    expect(tasks.getByText('Amazon OA')).toBeInTheDocument();
    expect(tasks.getByText('60 min')).toBeInTheDocument();

    const cart = within(card('Shopping cart'));
    expect(cart.getByText('Meta')).toBeInTheDocument();
    expect(cart.getByText('45 min')).toBeInTheDocument();
  });

  it('greys an invalid scenario, shows its problem and gives it no Practice or Test button', () => {
    renderHome();
    const broken = card('Broken scenario');
    expect(broken).toHaveAttribute('data-valid', 'false');
    expect(within(broken).getByText(/scenario\.json is not valid JSON/)).toBeInTheDocument();
    expect(within(broken).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^(Practice|Test) / })).toHaveLength(4);
  });

  it('has the unreliable checkbox checked by default', () => {
    renderHome();
    expect(screen.getByRole('checkbox', { name: /Unreliable junior \(plants subtle bugs in some answers\)/ })).toBeChecked();
  });

  it('gives each valid scenario a Practice and a Test button named after it', () => {
    renderHome();
    const tasks = within(card('Tasks API'));
    expect(tasks.getAllByRole('button').map((b) => b.textContent)).toEqual(['Practice', 'Test']);
    expect(tasks.getByRole('button', { name: 'Practice Tasks API' })).toBeInTheDocument();
    expect(tasks.getByRole('button', { name: 'Test Tasks API' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Start / })).not.toBeInTheDocument();
  });

  it('explains Practice and Test under the Scenarios heading', () => {
    renderHome();
    const note =
      "Practice: the timer won't stop you, and hints and a coach are there on request (recorded, shown to the grader). Test: hard time limit, no help until you submit.";
    const region = within(screen.getByRole('region', { name: 'Scenarios' }));
    expect(region.getByText(note)).toBeInTheDocument();
    const heading = region.getByRole('heading', { name: 'Scenarios' });
    expect(heading.compareDocumentPosition(region.getByText(note)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('starts Practice with unreliable on by default', async () => {
    const { onStart } = renderHome();
    await userEvent.click(screen.getByRole('button', { name: 'Practice Tasks API' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith('tasks-api', { mode: 'practice', unreliable: true });
  });

  it('starts Test with unreliable on by default', async () => {
    const { onStart } = renderHome();
    await userEvent.click(screen.getByRole('button', { name: 'Test Shopping cart' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith('cart', { mode: 'test', unreliable: true });
  });

  it('sends unreliable: false to both buttons once the checkbox is unticked', async () => {
    const { onStart } = renderHome();
    await userEvent.click(screen.getByRole('checkbox', { name: /Unreliable junior/ }));
    expect(screen.getByRole('checkbox', { name: /Unreliable junior/ })).not.toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Practice Shopping cart' }));
    await userEvent.click(screen.getByRole('button', { name: 'Test Shopping cart' }));
    expect(onStart.mock.calls).toEqual([
      ['cart', { mode: 'practice', unreliable: false }],
      ['cart', { mode: 'test', unreliable: false }],
    ]);
  });

  it('disables every Practice and Test button while starting', () => {
    renderHome({ starting: true });
    const buttons = screen.getAllByRole('button', { name: /^(Practice|Test) / });
    expect(buttons).toHaveLength(4);
    for (const button of buttons) {
      expect(button).toBeDisabled();
    }
  });

  it('shows an empty state when there are no scenarios', () => {
    renderHome({ scenarios: [] });
    expect(screen.getByText('No scenarios found.')).toBeInTheDocument();
  });
});

describe('HomePage Learn section', () => {
  const all = [...scenarios, ...learning];

  it('sits above Scenarios with a one-line explanation', () => {
    renderHome({ scenarios: all });
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['Learn', 'Scenarios', 'Recent sessions']);
    expect(
      screen.getByText('Guided sessions: a step-by-step playbook, hints and a coach beside you. No timer, no score.'),
    ).toBeInTheDocument();
  });

  it('lists only learning scenarios in Learn and only practice scenarios in Scenarios', () => {
    renderHome({ scenarios: all });
    const learn = within(screen.getByRole('region', { name: 'Learn' }));
    expect(learn.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Guard walkthrough',
      'Broken lesson',
    ]);
    const practice = within(screen.getByRole('region', { name: 'Scenarios' }));
    expect(practice.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Tasks API',
      'Shopping cart',
      'Broken scenario',
    ]);
    expect(practice.getAllByRole('button', { name: /^(Practice|Test) / })).toHaveLength(4);
    expect(learn.queryByRole('button', { name: /^(Practice|Test) / })).not.toBeInTheDocument();
  });

  it('shows the summary and the topic titles as chips', () => {
    renderHome({ scenarios: all });
    const guard = within(card('Guard walkthrough'));
    expect(guard.getByText('Find a missing guard with a coach beside you.')).toBeInTheDocument();
    const chips = guard.getByRole('list', { name: 'Topics' });
    expect(within(chips).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'The AI-assisted workflow',
      'Validation & guards',
      'Boundaries',
    ]);
  });

  it('starts a Learn session in learn mode, without the unreliable checkbox', async () => {
    const { onStart } = renderHome({ scenarios: all });
    await userEvent.click(screen.getByRole('checkbox', { name: /Unreliable junior/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Learn Guard walkthrough' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith('guard-walk', { mode: 'learn' });
  });

  it('greys an invalid learning scenario and gives it no Learn button', () => {
    renderHome({ scenarios: all });
    const broken = card('Broken lesson');
    expect(broken).toHaveAttribute('data-valid', 'false');
    expect(within(broken).getByText(/hints\.json is missing/)).toBeInTheDocument();
    expect(within(broken).queryByRole('button')).not.toBeInTheDocument();
  });

  it('disables the Learn buttons while starting', () => {
    renderHome({ scenarios: all, starting: true });
    expect(screen.getByRole('button', { name: 'Learn Guard walkthrough' })).toBeDisabled();
  });

  it('is left out when there are no learning scenarios, and practice cards stay as they were', async () => {
    const { onStart } = renderHome();
    expect(screen.queryByRole('heading', { name: 'Learn' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Learn / })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Practice Tasks API' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith('tasks-api', { mode: 'practice', unreliable: true });
  });
});

describe('HomePage recent sessions', () => {
  function sessions(n: number): SessionSummary[] {
    return Array.from({ length: n }, (_, i) =>
      makeSummary(`s-${i + 1}`, {
        scenarioTitle: `Run ${i + 1}`,
        startedAt: `2026-10-${String(20 - i).padStart(2, '0')}T09:00:00.000Z`,
        status: 'ended',
        outcome: { kind: 'tests', passed: 5, total: 7 },
      }),
    );
  }

  it('shows an empty state when there are no sessions', () => {
    renderHome();
    expect(screen.getByRole('heading', { name: 'Recent sessions' })).toBeInTheDocument();
    expect(screen.getByText(/No sessions yet/)).toBeInTheDocument();
  });

  it('shows title, local date, status and outcome for a session', () => {
    renderHome({ sessions: sessions(1) });
    const row = screen.getByRole('button', { name: /Run 1/ });
    expect(row).toHaveTextContent('Run 1');
    expect(row).toHaveTextContent(formatDateTime('2026-10-20T09:00:00.000Z'));
    expect(row).toHaveTextContent('Ended');
    expect(row).toHaveTextContent('Tests 5/7');
  });

  it('limits the list to the newest 5', () => {
    renderHome({ sessions: sessions(8) });
    for (let i = 1; i <= 5; i++) expect(screen.getByRole('button', { name: new RegExp(`Run ${i}\\b`) })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Run 6\b/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Run 8\b/ })).not.toBeInTheDocument();
  });

  it('opens a session when its row is clicked', async () => {
    const { onOpenSession } = renderHome({ sessions: sessions(3) });
    await userEvent.click(screen.getByRole('button', { name: /Run 2\b/ }));
    expect(onOpenSession).toHaveBeenCalledExactlyOnceWith('s-2');
  });

  it('shows a dash when a session has no outcome yet', () => {
    renderHome({ sessions: [makeSummary('s-x', { scenarioTitle: 'Live one', status: 'active', outcome: undefined })] });
    const row = screen.getByRole('button', { name: /Live one/ });
    expect(row).toHaveTextContent('In progress');
    expect(row).toHaveTextContent('—');
  });
});
