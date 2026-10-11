import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LearnStateResponse, OpenHintRequest, OpenHintResponse } from '@lp/shared';
import { deferred, mockFetch } from '../routes/testUtils';
import type { Reply } from '../routes/testUtils';
import { HintsPanel } from './HintsPanel';
import { HINT_TEXTS, makePracticeBug, makePracticeState } from './testData';
import { useLearnState } from './useLearnState';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const LEARN = '/api/learn/s1';
const NOTE = "Hints are recorded and shown to the grader. Using them won't lower your score.";

function renderPanel(state: LearnStateResponse | null, props: Partial<Parameters<typeof HintsPanel>[0]> = {}) {
  const onOpenHint = vi.fn<(body: OpenHintRequest) => Promise<unknown>>().mockResolvedValue(undefined);
  const onAskCoach = vi.fn();
  render(<HintsPanel state={state} refreshError={null} onOpenHint={onOpenHint} onAskCoach={onAskCoach} {...props} />);
  return { onOpenHint, onAskCoach };
}

describe('HintsPanel', () => {
  it('starts with the note that hints are recorded and will not lower the score', () => {
    renderPanel(makePracticeState());
    expect(screen.getByText(NOTE)).toBeInTheDocument();
    const note = screen.getByText(NOTE);
    const bugs = screen.getByRole('list');
    expect(note.compareDocumentPosition(bugs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('lists Bug 1…N with no topic and no status chip', () => {
    renderPanel(makePracticeState([makePracticeBug(), makePracticeBug({ bugId: 'bug-2', number: 2 }), makePracticeBug({ bugId: 'bug-3', number: 3 })]));
    const bugs = within(screen.getByRole('region', { name: 'Bugs to find' })).getAllByRole('listitem');
    expect(bugs.map((li) => li.querySelector('strong')?.textContent)).toEqual(['Bug 1', 'Bug 2', 'Bug 3']);
    for (const bug of bugs) {
      expect(bug).not.toHaveAttribute('data-status');
      expect(bug).not.toHaveTextContent('·');
      expect(bug).not.toHaveTextContent(/Open|Fixed|Checked when you submit/);
    }
  });

  it('shows the opened levels with their labels and offers the next level only', () => {
    renderPanel(
      makePracticeState([
        makePracticeBug({
          hints: [
            { level: 1, text: HINT_TEXTS[1] },
            { level: 2, text: HINT_TEXTS[2] },
          ],
        }),
      ]),
    );
    const hints = within(screen.getByRole('list', { name: 'Hints for bug 1' })).getAllByRole('listitem');
    expect(hints[0]).toHaveTextContent(`Nudge${HINT_TEXTS[1]}`);
    expect(hints[1]).toHaveTextContent(`Where to look${HINT_TEXTS[2]}`);
    expect(screen.getByRole('button', { name: 'Show the fix' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Show a nudge' })).not.toBeInTheDocument();
  });

  it('calls onOpenHint with the scenario target and the opaque bug id', async () => {
    const { onOpenHint } = renderPanel(makePracticeState());
    const second = screen.getAllByRole('listitem').find((li) => li.textContent?.includes('Bug 2'))!;
    await userEvent.click(within(second).getByRole('button', { name: 'Show a nudge' }));
    expect(onOpenHint).toHaveBeenCalledExactlyOnceWith({ target: 'scenario', bugId: 'bug-2' });
  });

  it('says so when the scenario has no hints, and still offers the coach', () => {
    renderPanel(makePracticeState([]));
    expect(screen.getByText('This scenario has no hints.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Bugs to find' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask the coach' })).toBeInTheDocument();
  });

  it('says Loading the hints… until the first state arrives', () => {
    renderPanel(null);
    expect(screen.getByText('Loading the hints…')).toBeInTheDocument();
    expect(screen.queryByText('This scenario has no hints.')).not.toBeInTheDocument();
  });

  it("shows Couldn't refresh the hints above the last good state", () => {
    renderPanel(makePracticeState(), { refreshError: 'Server down' });
    expect(screen.getByText("Couldn't refresh the hints")).toBeInTheDocument();
    expect(screen.getByText('Bug 1')).toBeInTheDocument();
  });

  it("shows the refresh line alone when the very first load failed", () => {
    renderPanel(null, { refreshError: 'Server down' });
    expect(screen.getByText("Couldn't refresh the hints")).toBeInTheDocument();
    expect(screen.queryByText('Loading the hints…')).not.toBeInTheDocument();
  });

  it('has an Ask the coach button that calls onAskCoach', async () => {
    const { onAskCoach } = renderPanel(makePracticeState());
    await userEvent.click(screen.getByRole('button', { name: 'Ask the coach' }));
    expect(onAskCoach).toHaveBeenCalledOnce();
  });
});

/** The panel wired to a mock server that hands out one level per POST, like the real route. */
function Harness() {
  const learn = useLearnState('s1', true);
  return <HintsPanel state={learn.state} refreshError={learn.error} onOpenHint={learn.openHint} onAskCoach={() => {}} />;
}

function hintServer(post?: () => Promise<Reply>) {
  let opened = 0;
  const view = () =>
    makePracticeState([
      makePracticeBug({ hints: ([1, 2, 3] as const).slice(0, opened).map((level) => ({ level, text: HINT_TEXTS[level] })) }),
    ]);
  return mockFetch({
    [`GET ${LEARN}`]: () => ({ body: view() }),
    [`POST ${LEARN}/hints`]: async () => {
      if (post) return post();
      const level = ++opened as 1 | 2 | 3;
      const response: OpenHintResponse = { hint: { level, text: HINT_TEXTS[level] }, state: view() };
      return { body: response };
    },
  });
}

describe('HintsPanel against the API', () => {
  it('opens a level, shows it from the server state and offers the next one', async () => {
    const { callsTo } = hintServer();
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(await screen.findByRole('button', { name: 'Show a nudge' }));
    expect(await screen.findByText(HINT_TEXTS[1])).toBeInTheDocument();
    expect(screen.getByText('Nudge')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show where to look' })).toBeEnabled();
    expect(callsTo('POST', `${LEARN}/hints`).map((c) => c.body)).toEqual([{ target: 'scenario', bugId: 'bug-1' }]);
  });

  it('disables the button while the request is pending and shows the server message on failure', async () => {
    const reply = deferred<Reply>();
    const { callsTo } = hintServer(() => reply.promise);
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(await screen.findByRole('button', { name: 'Show a nudge' }));
    expect(screen.getByRole('button', { name: 'Show a nudge' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Show a nudge' }));
    expect(callsTo('POST', `${LEARN}/hints`)).toHaveLength(1);

    reply.resolve({ status: 409, body: { error: 'The session has ended' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('The session has ended');
    expect(screen.getByRole('button', { name: 'Show a nudge' })).toBeEnabled();
  });
});
