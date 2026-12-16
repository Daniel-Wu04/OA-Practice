import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RoadmapResponse, ScenarioListItem, SessionSummary } from '@lp/shared';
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

const roadmap: RoadmapResponse = [
  {
    id: 'workflow',
    title: 'The AI-assisted workflow',
    blurb: 'Orient, plan, ask scoped questions.',
    step: 0,
    learningScenarios: [{ scenarioId: 'guard-walk', title: 'Guard walkthrough' }],
    marks: { learned: true, practised: false, tested: false },
  },
  {
    id: 'validation-guards',
    title: 'Validation & guards',
    blurb: 'Missing input, existence and ownership checks.',
    step: 1,
    learningScenarios: [{ scenarioId: 'guard-walk', title: 'Guard walkthrough' }],
    marks: { learned: false, practised: false, tested: false },
  },
  {
    id: 'async',
    title: 'Async',
    blurb: 'Missing await and ordering mistakes.',
    step: 5,
    learningScenarios: [],
    marks: { learned: false, practised: false, tested: false },
  },
];

function homeElement(props: Partial<HomePageProps>, onStart: HomePageProps['onStart'], onOpenSession: HomePageProps['onOpenSession']) {
  return (
    <HomePage
      scenarios={scenarios}
      sessions={[]}
      roadmap={roadmap}
      starting={false}
      startError={null}
      onStart={onStart}
      onOpenSession={onOpenSession}
      {...props}
    />
  );
}

function renderHome(props: Partial<HomePageProps> = {}) {
  const onStart = vi.fn();
  const onOpenSession = vi.fn();
  const { rerender } = render(homeElement(props, onStart, onOpenSession));
  return {
    onStart,
    onOpenSession,
    rerenderHome: (next: Partial<HomePageProps>) => rerender(homeElement({ ...props, ...next }, onStart, onOpenSession)),
  };
}

/** The card's list item, found by its title heading. */
function card(title: string): HTMLElement {
  return screen.getByRole('heading', { name: title }).closest('li') as HTMLElement;
}

function practiceRegion() {
  return within(screen.getByRole('region', { name: 'Practice & Test' }));
}

const all = [...scenarios, ...learning];

describe('HomePage layout', () => {
  it('shows Roadmap, then Practice & Test, then Recent sessions', () => {
    renderHome({ scenarios: all });
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Roadmap',
      'Practice & Test',
      'Recent sessions',
    ]);
  });

  it('has no separate Learn section and no session options checkbox', () => {
    renderHome({ scenarios: all });
    expect(screen.queryByRole('heading', { name: 'Learn' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Scenarios' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Practice|Test) / })).not.toBeInTheDocument();
  });

  it('renders the roadmap topics it is given', () => {
    renderHome();
    const section = within(screen.getByRole('region', { name: 'Roadmap' }));
    expect(section.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'The AI-assisted workflow',
      'Validation & guards',
      'Async',
    ]);
  });
});

describe('HomePage Practice & Test scenarios', () => {
  it('shows a card per scenario with summary, profile badge and minutes', () => {
    renderHome();
    const tasks = within(card('Tasks API'));
    expect(tasks.getByText('Fix two bugs in a small tasks API.')).toBeInTheDocument();
    expect(tasks.getByText('Amazon OA')).toBeInTheDocument();
    expect(tasks.getByText('60 min')).toBeInTheDocument();

    const cart = within(card('Shopping cart'));
    expect(cart.getByText('Meta')).toBeInTheDocument();
    expect(cart.getByText('45 min')).toBeInTheDocument();
  });

  it('groups the cards by track, Amazon OA first and then Meta, whatever the list order', () => {
    renderHome({ scenarios: [scenarios[1]!, scenarios[0]!, scenarios[2]!] });
    const region = practiceRegion();
    expect(region.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Amazon OA', 'Meta']);
    expect(region.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Tasks API',
      'Broken scenario',
      'Shopping cart',
    ]);
  });

  it('leaves out a track with no scenarios', () => {
    renderHome({ scenarios: [scenarios[1]!] });
    expect(practiceRegion().getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Meta']);
  });

  it('lists only practice scenarios here; learning scenarios appear on the roadmap only', () => {
    renderHome({ scenarios: all });
    expect(practiceRegion().getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Tasks API',
      'Broken scenario',
      'Shopping cart',
    ]);
    expect(screen.queryByRole('heading', { name: 'Guard walkthrough' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Broken lesson' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start Guard walkthrough' })).not.toBeInTheDocument();
  });

  it('greys an invalid scenario, shows its problem and gives it no Start button', () => {
    renderHome();
    const broken = card('Broken scenario');
    expect(broken).toHaveAttribute('data-valid', 'false');
    expect(within(broken).getByText(/scenario\.json is not valid JSON/)).toBeInTheDocument();
    expect(within(broken).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Start / })).toHaveLength(2);
  });

  it('gives each valid scenario one Start button named after it', () => {
    renderHome();
    const tasks = within(card('Tasks API'));
    expect(tasks.getAllByRole('button').map((b) => b.textContent)).toEqual(['Start']);
    expect(tasks.getByRole('button', { name: 'Start Tasks API' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Shopping cart' })).toBeInTheDocument();
  });

  it('explains Practice and Test under the Practice & Test heading', () => {
    renderHome();
    const note =
      "Practice: the timer won't stop you, and hints and a coach are there on request (recorded, shown to the grader). Test: hard time limit, no help until you submit.";
    const region = practiceRegion();
    expect(region.getByText(note)).toBeInTheDocument();
    const heading = region.getByRole('heading', { name: 'Practice & Test' });
    expect(heading.compareDocumentPosition(region.getByText(note)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('disables every Start button while starting', () => {
    renderHome({ starting: true });
    const buttons = screen.getAllByRole('button', { name: /^Start / });
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button).toBeDisabled();
    }
  });

  it('shows an empty state when there are no scenarios', () => {
    renderHome({ scenarios: [] });
    expect(screen.getByText('No scenarios found.')).toBeInTheDocument();
  });

  it('shows the empty state when only learning scenarios exist', () => {
    renderHome({ scenarios: learning });
    expect(screen.getByText('No scenarios found.')).toBeInTheDocument();
  });
});

describe('HomePage Start dialog', () => {
  it('is closed until a Start button is clicked, then opens for that scenario with Practice selected', async () => {
    const { onStart } = renderHome();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Start Tasks API' }));
    expect(dialog.getByText('Time limit: 60 min')).toBeInTheDocument();
    expect(dialog.getByRole('radio', { name: 'Practice' })).toBeChecked();
    expect(dialog.getByRole('radio', { name: 'Test' })).not.toBeChecked();
    expect(dialog.getByRole('checkbox', { name: /Unreliable junior/ })).toBeChecked();
    expect(onStart).not.toHaveBeenCalled();
  });

  it('starts Practice with unreliable on by default', async () => {
    const { onStart } = renderHome();
    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Start' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith('tasks-api', { mode: 'practice', unreliable: true });
  });

  it('starts Test with unreliable off once Test is chosen and the box unticked', async () => {
    const { onStart } = renderHome();
    await userEvent.click(screen.getByRole('button', { name: 'Start Shopping cart' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Start Shopping cart' }));
    await userEvent.click(dialog.getByRole('radio', { name: 'Test' }));
    await userEvent.click(dialog.getByRole('checkbox', { name: /Unreliable junior/ }));
    await userEvent.click(dialog.getByRole('button', { name: 'Start' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith('cart', { mode: 'test', unreliable: false });
  });

  it('closes on Cancel without starting', async () => {
    const { onStart } = renderHome();
    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onStart).not.toHaveBeenCalled();
  });

  it('closes on Escape without starting', async () => {
    const { onStart } = renderHome();
    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onStart).not.toHaveBeenCalled();
  });

  it('opens fresh for the next scenario after a cancel (Practice selected, unreliable on)', async () => {
    renderHome();
    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Test' }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Unreliable junior/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Start Shopping cart' }));
    expect(screen.getByRole('dialog', { name: 'Start Shopping cart' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Practice' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Unreliable junior/ })).toBeChecked();
  });

  it('stays open while starting, with its buttons disabled, and is usable again after a failed start', async () => {
    const { onStart, rerenderHome } = renderHome();
    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Test' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Start' }));
    expect(onStart).toHaveBeenCalledOnce();

    rerenderHome({ starting: true });
    const dialog = within(screen.getByRole('dialog', { name: 'Start Tasks API' }));
    expect(dialog.getByRole('button', { name: 'Start' })).toBeDisabled();
    expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();

    rerenderHome({ starting: false });
    expect(dialog.getByRole('button', { name: 'Start' })).toBeEnabled();
    expect(dialog.getByRole('radio', { name: 'Test' })).toBeChecked();
    await userEvent.click(dialog.getByRole('button', { name: 'Start' }));
    expect(onStart).toHaveBeenCalledTimes(2);
  });
});

describe('HomePage start error (D57)', () => {
  const ERROR = 'Could not start the session: Scenario dependencies are missing';

  it('shows nothing when there is no error', async () => {
    renderHome({ scenarios: all });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the error inside the Start dialog, and only there, while the dialog is open', async () => {
    const { rerenderHome } = renderHome({ scenarios: all });
    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    rerenderHome({ startError: ERROR });

    const alerts = screen.getAllByRole('alert');
    expect(alerts).toHaveLength(1);
    expect(within(screen.getByRole('dialog', { name: 'Start Tasks API' })).getByRole('alert')).toHaveTextContent(ERROR);
  });

  it('drops the error when the dialog is cancelled, so it does not come back as a page-level alert', async () => {
    const { rerenderHome } = renderHome({ scenarios: all });
    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    rerenderHome({ startError: ERROR });
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR);

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('drops the error when the dialog is closed with Escape too', async () => {
    const { rerenderHome } = renderHome({ scenarios: all });
    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    rerenderHome({ startError: ERROR });
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the same message again as a page-level alert when a later Learn start fails the same way', async () => {
    const { onStart, rerenderHome } = renderHome({ scenarios: all });
    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    rerenderHome({ startError: ERROR });
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Learn Guard walkthrough — Validation & guards' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith('guard-walk', { mode: 'learn' });
    // The parent clears the error when the start begins, then sets the same message when it fails.
    rerenderHome({ starting: true, startError: null });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    rerenderHome({ starting: false, startError: ERROR });
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not show an earlier failed Learn start in a Start dialog opened afterwards, and the page alert goes', async () => {
    const { rerenderHome } = renderHome({ scenarios: all });
    rerenderHome({ startError: ERROR });
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR);

    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    expect(screen.getByRole('dialog', { name: 'Start Tasks API' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a failed start inside that dialog even when it repeats the earlier message', async () => {
    const { onStart, rerenderHome } = renderHome({ scenarios: all });
    rerenderHome({ startError: ERROR });
    await userEvent.click(screen.getByRole('button', { name: 'Start Tasks API' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Start Tasks API' }));
    await userEvent.click(dialog.getByRole('button', { name: 'Start' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith('tasks-api', { mode: 'practice', unreliable: true });

    // The parent clears the error when the start begins, then sets the same message when it fails.
    rerenderHome({ starting: true, startError: null });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    rerenderHome({ starting: false, startError: ERROR });
    expect(dialog.getByRole('alert')).toHaveTextContent(ERROR);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('shows a failed Learn start (no dialog) as a page-level alert at the top of the page', async () => {
    const { rerenderHome } = renderHome({ scenarios: all });
    await userEvent.click(screen.getByRole('button', { name: 'Learn Guard walkthrough — Validation & guards' }));
    rerenderHome({ startError: ERROR });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(ERROR);
    expect(alert).toHaveClass('route-error');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const roadmapHeading = screen.getByRole('heading', { level: 2, name: 'Roadmap' });
    expect(alert.compareDocumentPosition(roadmapHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('HomePage roadmap Learn', () => {
  it('starts a Learn session in learn mode with no dialog', async () => {
    const { onStart } = renderHome({ scenarios: all });
    await userEvent.click(screen.getByRole('button', { name: 'Learn Guard walkthrough — Validation & guards' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith('guard-walk', { mode: 'learn' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('disables the Learn buttons while starting', () => {
    renderHome({ scenarios: all, starting: true });
    const buttons = within(screen.getByRole('region', { name: 'Roadmap' })).getAllByRole('button');
    expect(buttons).toHaveLength(2);
    for (const button of buttons) expect(button).toBeDisabled();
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
    // The row's name starts with the title; the Continue banner's button is "Continue Live one".
    const row = screen.getByRole('button', { name: /^Live one/ });
    expect(row).toHaveTextContent('In progress');
    expect(row).toHaveTextContent('—');
  });
});

describe('HomePage Continue banner', () => {
  const live = (id: string, title: string) =>
    makeSummary(id, { scenarioTitle: title, status: 'active', outcome: undefined });
  const done = (id: string, title: string) =>
    makeSummary(id, { scenarioTitle: title, status: 'graded', outcome: { kind: 'tests', passed: 7, total: 7 } });

  it('shows no banner when no session is in progress', () => {
    renderHome({ sessions: [done('s-1', 'Old run'), makeSummary('s-2', { scenarioTitle: 'Ended run', status: 'ended' })] });
    expect(screen.queryByText(/^Continue:/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Continue / })).not.toBeInTheDocument();
  });

  it('shows no banner when there are no sessions', () => {
    renderHome({ sessions: [] });
    expect(screen.queryByRole('button', { name: /^Continue / })).not.toBeInTheDocument();
  });

  it('shows the in-progress session above the Roadmap and opens it with Continue', async () => {
    const { onOpenSession } = renderHome({ sessions: [done('s-old', 'Old run'), live('s-live', 'Live run')] });
    expect(screen.getByText('Continue: Live run')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Continue Live run' });
    expect(button).toHaveTextContent('Continue');
    const roadmapHeading = screen.getByRole('heading', { level: 2, name: 'Roadmap' });
    expect(button.compareDocumentPosition(roadmapHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await userEvent.click(button);
    expect(onOpenSession).toHaveBeenCalledExactlyOnceWith('s-live');
  });

  it('uses the first in-progress session in the list (newest first) when there are two', async () => {
    const { onOpenSession } = renderHome({
      sessions: [done('s-3', 'Graded run'), live('s-2', 'Newer live'), live('s-1', 'Older live')],
    });
    expect(screen.getAllByRole('button', { name: /^Continue / })).toHaveLength(1);
    expect(screen.getByText('Continue: Newer live')).toBeInTheDocument();
    expect(screen.queryByText('Continue: Older live')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Continue Newer live' }));
    expect(onOpenSession).toHaveBeenCalledExactlyOnceWith('s-2');
  });

  it('keeps the page headings and their order', () => {
    renderHome({ sessions: [live('s-live', 'Live run')] });
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Roadmap',
      'Practice & Test',
      'Recent sessions',
    ]);
  });
});
