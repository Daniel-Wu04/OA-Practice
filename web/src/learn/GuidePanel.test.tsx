import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LearnStateResponse, OpenHintRequest, OpenHintResponse } from '@lp/shared';
import { deferred, mockFetch } from '../routes/testUtils';
import type { Reply } from '../routes/testUtils';
import { GuidePanel, PlaybookChecklist, ScenarioBugList } from './GuidePanel';
import { HINT_TEXTS, makeLearnState, makePlaybook, makePracticeBug, makeScenarioBug } from './testData';
import { useLearnState } from './useLearnState';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const LEARN = '/api/learn/s1';

function renderPanel(state: LearnStateResponse | null, props: Partial<Parameters<typeof GuidePanel>[0]> = {}) {
  const onOpenHint = vi.fn<(body: OpenHintRequest) => Promise<unknown>>().mockResolvedValue(undefined);
  const onAskCoach = vi.fn();
  render(<GuidePanel state={state} refreshError={null} onOpenHint={onOpenHint} onAskCoach={onAskCoach} {...props} />);
  return { onOpenHint, onAskCoach };
}

describe('GuidePanel playbook', () => {
  it('counts the done steps at the top', () => {
    renderPanel(makeLearnState({ playbook: makePlaybook(3) }));
    expect(screen.getByRole('heading', { name: 'Playbook 3 / 9' })).toBeInTheDocument();
  });

  it('lists one line per step, in order, ticked when done and open-circled when not, with no detail text inline', () => {
    renderPanel(makeLearnState({ playbook: makePlaybook(2) }));
    const items = within(screen.getByRole('list', { name: 'Playbook' })).getAllByRole('listitem');
    expect(items).toHaveLength(9);
    expect(items[0]).toHaveAttribute('data-done', 'true');
    expect(items[0]).toHaveTextContent('✓');
    expect(items[0]).toHaveTextContent('Open the code');
    expect(items[1]).toHaveAttribute('data-done', 'true');
    expect(items[2]).toHaveAttribute('data-done', 'false');
    expect(items[2]).toHaveTextContent('○');
    expect(items[2]).toHaveTextContent('Write a plan note');
    expect(within(items[2]!).queryByText('✓')).not.toBeInTheDocument();
    // Title is bold; the row is the mark and the title and nothing else.
    expect(within(items[2]!).getByText('Write a plan note').tagName).toBe('STRONG');
    expect(items[0]).toHaveTextContent(/^✓Open the code$/);
    expect(screen.queryByText('Read the task, then open the files it talks about.')).not.toBeInTheDocument();
  });

  it('puts each step\'s detail in the row\'s hover title', () => {
    renderPanel(makeLearnState({ playbook: makePlaybook(2) }));
    const items = within(screen.getByRole('list', { name: 'Playbook' })).getAllByRole('listitem');
    expect(items[0]).toHaveAttribute('title', 'Read the task, then open the files it talks about.');
    for (const [i, step] of makePlaybook(2).entries()) expect(items[i]).toHaveAttribute('title', step.detail);
  });

  it('shows the full look (title and detail beneath, no hover title) when not compact, as the debrief does', () => {
    const steps = makePlaybook(2);
    render(<PlaybookChecklist steps={steps} />);
    const items = within(screen.getByRole('list', { name: 'Playbook' })).getAllByRole('listitem');
    expect(items).toHaveLength(9);
    expect(items[0]).toHaveTextContent('Open the code');
    expect(items[0]).toHaveTextContent('Read the task, then open the files it talks about.');
    expect(items[0]).not.toHaveAttribute('title');
    expect(within(items[2]!).getByText('Write a plan note').tagName).toBe('STRONG');
  });
});

describe('GuidePanel order', () => {
  it('puts Bugs to find first, then the playbook, then the coach footer', () => {
    renderPanel(makeLearnState({ playbook: makePlaybook(1), scenarioBugs: [makeScenarioBug()] }));
    const bugs = screen.getByRole('heading', { name: 'Bugs to find' });
    const playbook = screen.getByRole('heading', { name: 'Playbook 1 / 9' });
    const footer = screen.getByText("Stuck? Ask the coach — it sees your code and the hints you've opened.");
    expect(bugs.compareDocumentPosition(playbook) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(playbook.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the playbook then the footer when the scenario has no bugs', () => {
    renderPanel(makeLearnState({ playbook: makePlaybook(1), scenarioBugs: [] }));
    expect(screen.queryByRole('heading', { name: 'Bugs to find' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Playbook 1 / 9' })).toBeInTheDocument();
  });
});

describe('GuidePanel bugs to find', () => {
  it('shows each bug with its number, topic title and a status chip', () => {
    renderPanel(
      makeLearnState({
        scenarioBugs: [
          makeScenarioBug(),
          makeScenarioBug({ bugId: 'b2', number: 2, topic: 'boundaries', status: 'fixed' }),
          makeScenarioBug({ bugId: 'b3', number: 3, topic: 'async', status: 'checked-at-submit' }),
        ],
      }),
    );
    const bugs = within(screen.getByRole('region', { name: 'Bugs to find' })).getAllByRole('listitem');
    expect(bugs).toHaveLength(3);
    expect(bugs[0]).toHaveTextContent('Bug 1 · Validation & guards');
    expect(bugs[0]).toHaveTextContent('Open');
    expect(bugs[1]).toHaveTextContent('Bug 2 · Boundaries');
    expect(bugs[1]).toHaveTextContent('Fixed ✓');
    expect(bugs[2]).toHaveTextContent('Bug 3 · Async');
    expect(bugs[2]).toHaveTextContent('Checked when you submit');
  });

  it('shows the opened hints with their level labels and offers the next level only', () => {
    renderPanel(
      makeLearnState({
        scenarioBugs: [
          makeScenarioBug({
            hints: [
              { level: 1, text: HINT_TEXTS[1] },
              { level: 2, text: HINT_TEXTS[2] },
            ],
          }),
        ],
      }),
    );
    const hints = within(screen.getByRole('list', { name: 'Hints for bug 1' })).getAllByRole('listitem');
    expect(hints[0]).toHaveTextContent(`Nudge${HINT_TEXTS[1]}`);
    expect(hints[1]).toHaveTextContent(`Where to look${HINT_TEXTS[2]}`);
    expect(screen.getByRole('button', { name: 'Show the fix' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Show a nudge' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show where to look' })).not.toBeInTheDocument();
  });

  it('offers no button once all three levels are open', () => {
    renderPanel(
      makeLearnState({
        scenarioBugs: [
          makeScenarioBug({ hints: [1, 2, 3].map((level) => ({ level: level as 1 | 2 | 3, text: HINT_TEXTS[level as 1 | 2 | 3] })) }),
        ],
      }),
    );
    expect(screen.getByText('The fix')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Show / })).not.toBeInTheDocument();
  });

  it('calls onOpenHint with the scenario target and the bug id', async () => {
    const { onOpenHint } = renderPanel(
      makeLearnState({ scenarioBugs: [makeScenarioBug({ bugId: 'a' }), makeScenarioBug({ bugId: 'b', number: 2 })] }),
    );
    const second = screen.getAllByRole('listitem').find((li) => li.textContent?.includes('Bug 2'))!;
    await userEvent.click(within(second).getByRole('button', { name: 'Show a nudge' }));
    expect(onOpenHint).toHaveBeenCalledExactlyOnceWith({ target: 'scenario', bugId: 'b' });
  });
});

describe('ScenarioBugList', () => {
  function renderList(bugs: Parameters<typeof ScenarioBugList>[0]['bugs']) {
    const onOpenHint = vi.fn<(body: OpenHintRequest) => Promise<unknown>>().mockResolvedValue(undefined);
    render(<ScenarioBugList bugs={bugs} onOpenHint={onOpenHint} />);
    return { onOpenHint };
  }

  it('labels a bug "Bug N · Topic" when the topic is present, with its status chip', () => {
    renderList([makeScenarioBug({ number: 3, topic: 'async', status: 'fixed' })]);
    const bug = screen.getByRole('listitem');
    expect(bug.querySelector('strong')).toHaveTextContent('Bug 3 · Async');
    expect(bug).toHaveTextContent('Fixed ✓');
    expect(bug).toHaveAttribute('data-status', 'fixed');
  });

  it('labels a bug just "Bug N" with no chip when topic and status are absent', () => {
    renderList([makePracticeBug({ number: 2 })]);
    const bug = screen.getByRole('listitem');
    expect(bug.querySelector('strong')?.textContent).toBe('Bug 2');
    expect(bug).not.toHaveAttribute('data-status');
    expect(bug).not.toHaveTextContent(/Open|Fixed|Checked when you submit/);
  });

  it('shows a topic without a status, and a status without a topic, independently', () => {
    renderList([makePracticeBug({ number: 1, topic: 'boundaries' }), makePracticeBug({ bugId: 'bug-2', number: 2, status: 'open' })]);
    const [first, second] = screen.getAllByRole('listitem');
    expect(first!.querySelector('strong')?.textContent).toBe('Bug 1 · Boundaries');
    expect(first).not.toHaveTextContent('Open');
    expect(second!.querySelector('strong')?.textContent).toBe('Bug 2');
    expect(second).toHaveTextContent('Open');
  });

  it('always sends the scenario target with the bug id', async () => {
    const { onOpenHint } = renderList([makePracticeBug({ bugId: 'bug-7', number: 7 })]);
    await userEvent.click(screen.getByRole('button', { name: 'Show a nudge' }));
    expect(onOpenHint).toHaveBeenCalledExactlyOnceWith({ target: 'scenario', bugId: 'bug-7' });
  });

  it('shows the message when opening fails and clears it on the next try', async () => {
    const onOpenHint = vi
      .fn<(body: OpenHintRequest) => Promise<unknown>>()
      .mockRejectedValueOnce(new Error('All hints are already open'))
      .mockResolvedValue(undefined);
    render(<ScenarioBugList bugs={[makePracticeBug()]} onOpenHint={onOpenHint} />);
    await userEvent.click(screen.getByRole('button', { name: 'Show a nudge' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('All hints are already open');
    await userEvent.click(screen.getByRole('button', { name: 'Show a nudge' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

/** The panel wired to a mock server that hands out one level per POST, like the real route. */
function Harness() {
  const learn = useLearnState('s1', true);
  return <GuidePanel state={learn.state} refreshError={learn.error} onOpenHint={learn.openHint} onAskCoach={() => {}} />;
}

function hintServer(post?: () => Promise<Reply>) {
  const opened: Record<string, number> = {};
  const view = () =>
    makeLearnState({
      scenarioBugs: [
        makeScenarioBug({
          hints: ([1, 2, 3] as const).slice(0, opened['missing-guard'] ?? 0).map((level) => ({ level, text: HINT_TEXTS[level] })),
        }),
      ],
    });
  return mockFetch({
    [`GET ${LEARN}`]: () => ({ body: view() }),
    [`POST ${LEARN}/hints`]: async ({ body }) => {
      if (post) return post();
      const { bugId } = body as OpenHintRequest;
      const level = (opened[bugId] = (opened[bugId] ?? 0) + 1) as 1 | 2 | 3;
      const response: OpenHintResponse = { hint: { level, text: HINT_TEXTS[level] }, state: view() };
      return { body: response };
    },
  });
}

describe('GuidePanel hint ladder against the API', () => {
  it('opens the levels in order with their labels and button texts, then stops after level 3', async () => {
    const { callsTo } = hintServer();
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(await screen.findByRole('button', { name: 'Show a nudge' }));
    expect(await screen.findByText(HINT_TEXTS[1])).toBeInTheDocument();
    expect(screen.getByText('Nudge')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show where to look' }));
    expect(await screen.findByText(HINT_TEXTS[2])).toBeInTheDocument();
    expect(screen.getByText('Where to look')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show the fix' }));
    expect(await screen.findByText(HINT_TEXTS[3])).toBeInTheDocument();
    expect(screen.getByText('The fix')).toBeInTheDocument();

    // Level 1 stayed visible, and there is nothing left to open for bug 1.
    expect(screen.getByText(HINT_TEXTS[1])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Show / })).not.toBeInTheDocument();
    expect(callsTo('POST', `${LEARN}/hints`).map((c) => c.body)).toEqual([
      { target: 'scenario', bugId: 'missing-guard' },
      { target: 'scenario', bugId: 'missing-guard' },
      { target: 'scenario', bugId: 'missing-guard' },
    ]);
  });

  it('disables the button while the request is pending', async () => {
    const reply = deferred<Reply>();
    const { callsTo } = hintServer(() => reply.promise);
    const user = userEvent.setup();
    render(<Harness />);
    const bug1 = async () => (await screen.findAllByRole('listitem')).find((li) => li.textContent?.includes('Bug 1'))!;

    await user.click(within(await bug1()).getByRole('button', { name: 'Show a nudge' }));
    expect(within(await bug1()).getByRole('button', { name: 'Show a nudge' })).toBeDisabled();
    await user.click(within(await bug1()).getByRole('button', { name: 'Show a nudge' }));
    expect(callsTo('POST', `${LEARN}/hints`)).toHaveLength(1);

    reply.resolve({ status: 409, body: { error: 'Done' } });
    await within(await bug1()).findByText('Done');
    expect(within(await bug1()).getByRole('button', { name: 'Show a nudge' })).toBeEnabled();
  });

  it('shows the server message when opening a hint fails, and lets the candidate retry', async () => {
    hintServer(async () => ({ status: 409, body: { error: 'All hints are already open' } }));
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(await screen.findByRole('button', { name: 'Show a nudge' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('All hints are already open');
    expect(screen.getByRole('button', { name: 'Show a nudge' })).toBeEnabled();
  });
});

describe('GuidePanel loading, errors and the coach link', () => {
  it('says Loading the guide… until the first state arrives', () => {
    renderPanel(null);
    expect(screen.getByText('Loading the guide…')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Playbook/ })).not.toBeInTheDocument();
  });

  it("shows Couldn't refresh the guide above the last good state", () => {
    renderPanel(makeLearnState({ playbook: makePlaybook(1) }), { refreshError: 'Server down' });
    expect(screen.getByText("Couldn't refresh the guide")).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Playbook 1 / 9' })).toBeInTheDocument();
  });

  it("shows the refresh line alone when the very first load failed", () => {
    renderPanel(null, { refreshError: 'Server down' });
    expect(screen.getByText("Couldn't refresh the guide")).toBeInTheDocument();
    expect(screen.queryByText('Loading the guide…')).not.toBeInTheDocument();
  });

  it('ends with the coach hint and a link-button that opens the Coach tab', async () => {
    const { onAskCoach } = renderPanel(makeLearnState());
    expect(screen.getByText("Stuck? Ask the coach — it sees your code and the hints you've opened.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open the Coach tab' }));
    expect(onAskCoach).toHaveBeenCalledOnce();
  });
});
