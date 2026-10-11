import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExplainBlock, JuniorMessageView, ReportResponse } from '@lp/shared';
import { makeLearnState, makePlaybook, makeScenarioBug } from '../learn/testData';
import { strong } from '../report/testData';
import { ReportRoute } from './ReportRoute';
import { deferred, mockFetch, resetLocation } from './testUtils';
import type { Reply } from './testUtils';

const ID = strong.summary.sessionId;
const REPORT = `/api/grader/${ID}/report`;
const EXPLAIN = `/api/grader/${ID}/explain`;
const GRADE = `/api/grader/${ID}/grade`;
const COACH = `/api/coach/${ID}/messages`;

const block: ExplainBlock = {
  blockId: 'a1:0',
  responseId: 'a1',
  blockIndex: 0,
  path: 'src/app.js',
  startLine: 3,
  endLine: 5,
  code: 'if (!task) return res.status(404).end();',
};

const report = (overrides: Partial<ReportResponse> = {}): ReportResponse => ({
  summary: strong.summary,
  explainBlocks: [block],
  explainAnswers: null,
  events: strong.events,
  ...overrides,
});

beforeEach(resetLocation);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ReportRoute', () => {
  it('renders the report with its events behind the evidence, and no Grade button', async () => {
    mockFetch({ [`GET ${REPORT}`]: { body: report() } });
    render(<ReportRoute sessionId={ID} />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'Toy: tasks API' })).toBeInTheDocument();
    // Only resolvable when the events were passed through.
    expect(screen.getByText('#18 7:10 Test run: 0 failed · 4 passed — tests after the apply')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Grade/ })).not.toBeInTheDocument();
  });

  it('shows the Learn debrief from the report, and no Grade button', async () => {
    mockFetch({
      [`GET ${REPORT}`]: {
        body: report({
          summary: { ...strong.summary, report: undefined },
          gradingAvailable: true,
          learn: makeLearnState({ playbook: makePlaybook(5) }),
        }),
      },
    });
    render(<ReportRoute sessionId={ID} />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Debrief' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Playbook 5/9' })).toBeInTheDocument();
    expect(screen.getByText("Learn sessions aren't graded — the debrief above is your feedback.")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Grade/ })).not.toBeInTheDocument();
  });

  it('shows the Help used section from the practice data in the report', async () => {
    mockFetch({
      [`GET ${REPORT}`]: {
        body: report({
          practice: {
            scenarioBugs: [makeScenarioBug({ hints: [{ level: 1, text: 'A nudge.' }] })],
            coachQuestions: [{ messageId: 'c1', text: 'What does this error mean?', t: 65_000 }],
          },
        }),
      },
    });
    render(<ReportRoute sessionId={ID} />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Help used' })).toBeInTheDocument();
    expect(screen.getByText('Bug 1 · Validation & guards — Nudge')).toBeInTheDocument();
    expect(screen.getByText('1:05 — What does this error mean?')).toBeInTheDocument();
  });

  it('shows no Help used section when the report carries no practice data', async () => {
    mockFetch({ [`GET ${REPORT}`]: { body: report() } });
    render(<ReportRoute sessionId={ID} />);
    await screen.findByRole('heading', { level: 1, name: 'Toy: tasks API' });
    expect(screen.queryByRole('heading', { name: 'Help used' })).not.toBeInTheDocument();
  });

  it('posts the explain answers and shows them from the updated report', async () => {
    const { calls, routes } = mockFetch({
      [`GET ${REPORT}`]: { body: report() },
      [`POST ${EXPLAIN}`]: { status: 204 },
    });
    const user = userEvent.setup();
    render(<ReportRoute sessionId={ID} />);
    await user.type(await screen.findByRole('textbox'), 'Returns 404 when the task is missing.');
    routes[`GET ${REPORT}`] = { body: report({ explainAnswers: { 'a1:0': 'Returns 404 when the task is missing.' } }) };
    await user.click(screen.getByRole('button', { name: 'Submit explanations' }));

    expect(await screen.findByText('Your answer')).toBeInTheDocument();
    expect(screen.getByText('Returns 404 when the task is missing.')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      answers: [{ blockId: 'a1:0', answer: 'Returns 404 when the task is missing.' }],
    });
    expect(calls.filter((c) => c.path === REPORT)).toHaveLength(2);
  });

  it('shows an error when the explain answers cannot be saved', async () => {
    mockFetch({
      [`GET ${REPORT}`]: { body: report() },
      [`POST ${EXPLAIN}`]: { status: 500, body: { error: 'Disk full' } },
    });
    const user = userEvent.setup();
    render(<ReportRoute sessionId={ID} />);
    await user.type(await screen.findByRole('textbox'), 'An answer');
    await user.click(screen.getByRole('button', { name: 'Submit explanations' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not submit your explanations: Disk full');
    expect(screen.getByRole('textbox')).toHaveValue('An answer');
  });

  it('redirects to the session while it is still running (409)', async () => {
    mockFetch({ [`GET ${REPORT}`]: { status: 409, body: { error: 'Session is still active' } } });
    render(<ReportRoute sessionId={ID} />);
    await waitFor(() => expect(window.location.hash).toBe(`#/session/${ID}`));
  });

  it('shows Not found for an unknown session (404)', async () => {
    mockFetch({ [`GET ${REPORT}`]: { status: 404, body: { error: 'No such session' } } });
    render(<ReportRoute sessionId={ID} />);
    expect(await screen.findByRole('heading', { name: 'Not found' })).toBeInTheDocument();
  });

  it('shows other load errors with Retry', async () => {
    const { routes } = mockFetch({ [`GET ${REPORT}`]: { status: 500, body: { error: 'Boom' } } });
    render(<ReportRoute sessionId={ID} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Boom');
    routes[`GET ${REPORT}`] = { body: report() };
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Toy: tasks API' })).toBeInTheDocument();
  });
});

describe('ReportRoute grading', () => {
  const ungraded = (overrides: Partial<ReportResponse> = {}) =>
    report({ summary: { ...strong.summary, report: undefined }, gradingAvailable: true, ...overrides });
  const graded = () => report({ gradingAvailable: true });

  it('shows the Grade button only when grading is available', async () => {
    const { routes } = mockFetch({ [`GET ${REPORT}`]: { body: ungraded({ gradingAvailable: false }) } });
    const { unmount } = render(<ReportRoute sessionId={ID} />);
    expect(await screen.findByText('Not graded yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Grade/ })).not.toBeInTheDocument();
    unmount();

    routes[`GET ${REPORT}`] = { body: ungraded({ gradingAvailable: undefined }) };
    const second = render(<ReportRoute sessionId={ID} />);
    expect(await screen.findByText('Not graded yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Grade/ })).not.toBeInTheDocument();
    second.unmount();

    routes[`GET ${REPORT}`] = { body: ungraded() };
    render(<ReportRoute sessionId={ID} />);
    expect(await screen.findByRole('button', { name: 'Grade this session' })).toBeEnabled();
  });

  it('shows the grading state while the call runs, then re-fetches and shows the graded report', async () => {
    const grade = deferred<Reply>();
    const { calls, callsTo, routes } = mockFetch({
      [`GET ${REPORT}`]: { body: ungraded() },
      [`POST ${GRADE}`]: () => grade.promise,
    });
    const user = userEvent.setup();
    render(<ReportRoute sessionId={ID} />);
    await user.click(await screen.findByRole('button', { name: 'Grade this session' }));

    expect(screen.getByRole('button', { name: 'Grading…' })).toBeDisabled();
    expect(screen.getByText('Grading… this can take a few minutes')).toBeInTheDocument();
    expect(callsTo('POST', GRADE)).toHaveLength(1);
    expect(callsTo('GET', REPORT)).toHaveLength(1);

    routes[`GET ${REPORT}`] = { body: graded() };
    grade.resolve({ body: { summary: strong.summary } });

    expect(await screen.findAllByRole('article')).toHaveLength(5);
    expect(screen.queryByText('Not graded yet.')).not.toBeInTheDocument();
    expect(screen.queryByText(/this can take a few minutes/)).not.toBeInTheDocument();
    expect(callsTo('GET', REPORT)).toHaveLength(2);
    expect(callsTo('POST', GRADE)).toHaveLength(1);
    // The coach history loads once, beside the first report fetch.
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      `GET ${REPORT}`,
      `GET ${COACH}`,
      `POST ${GRADE}`,
      `GET ${REPORT}`,
    ]);
  });

  it('toasts the server message when grading fails and lets the candidate try again', async () => {
    const { callsTo } = mockFetch({
      [`GET ${REPORT}`]: { body: ungraded() },
      [`POST ${GRADE}`]: { status: 502, body: { error: 'The model provider returned an error' } },
    });
    const user = userEvent.setup();
    render(<ReportRoute sessionId={ID} />);
    await user.click(await screen.findByRole('button', { name: 'Grade this session' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The model provider returned an error');
    expect(screen.getByRole('button', { name: 'Grade this session' })).toBeEnabled();
    expect(screen.getByText('Not graded yet.')).toBeInTheDocument();
    expect(callsTo('GET', REPORT)).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Grade this session' }));
    await waitFor(() => expect(callsTo('POST', GRADE)).toHaveLength(2));
  });
});

describe('ReportRoute planted-bug reveal', () => {
  it('passes the revealed bugs and the answer key through to the report', async () => {
    mockFetch({
      [`GET ${REPORT}`]: {
        body: report({
          revealedFlaws: [
            {
              flawId: 'f-1',
              operator: 'invert-condition',
              originalLine: 'if (!task) return res.status(404).end();',
              mutatedLine: 'if (task) return res.status(404).end();',
              outcome: 'caught',
              appliedAtSeq: 16,
              explanation: 'The guard was inverted.',
            },
          ],
          answerKey: { notes: 'Two bugs in the tasks API.', referenceDiff: '-old\n+new\n' },
        }),
      },
      [`GET ${COACH}`]: { body: [] },
    });
    render(<ReportRoute sessionId={ID} />);
    expect(await screen.findByRole('heading', { level: 3, name: 'Planted bug 1' })).toBeInTheDocument();
    expect(screen.getByText('The guard was inverted.')).toBeInTheDocument();
    expect(screen.getByText('Show the answer key (spoilers)')).toBeInTheDocument();
  });
});

describe('ReportRoute coach', () => {
  const at = '2026-10-10T10:00:00.000Z';
  const asked: JuniorMessageView = { messageId: 'c-u1', role: 'user', text: 'What went wrong?', at };
  const answered: JuniorMessageView = {
    messageId: 'c-a1',
    role: 'assistant',
    text: 'The **guard** was inverted.',
    at,
    model: 'claude-sonnet-5-5',
    usage: { inputTokens: 1200, outputTokens: 340 },
  };
  const nextPrompt: JuniorMessageView = { messageId: 'c-u2', role: 'user', text: 'How do I spot that sooner?', at };
  const nextResponse: JuniorMessageView = {
    messageId: 'c-a2',
    role: 'assistant',
    text: 'Run the tests before you apply anything.',
    at,
    model: 'claude-sonnet-5-5-next',
    usage: { inputTokens: 2000, outputTokens: 80 },
  };

  const conversation = () => screen.getByRole('log', { name: 'Conversation' });

  it('loads the earlier conversation below the report and labels it with the answering model', async () => {
    const { callsTo } = mockFetch({
      [`GET ${REPORT}`]: { body: report() },
      [`GET ${COACH}`]: { body: [asked, answered] },
    });
    render(<ReportRoute sessionId={ID} />);
    const heading = await screen.findByRole('heading', { name: 'Ask the coach' });

    expect(callsTo('GET', COACH)).toHaveLength(1);
    const grader = screen.getByRole('heading', { name: 'Grader report' });
    expect(grader.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(conversation()).getByText('What went wrong?')).toBeInTheDocument();
    expect(within(conversation()).getByText('guard').tagName).toBe('STRONG');
    expect(within(conversation()).getByText('1.2k in · 340 out tokens')).toBeInTheDocument();
    expect(screen.getByText('claude-sonnet-5-5')).toBeInTheDocument();
  });

  it('says Coach while the conversation is empty and offers the example questions', async () => {
    mockFetch({ [`GET ${REPORT}`]: { body: report() }, [`GET ${COACH}`]: { body: [] } });
    render(<ReportRoute sessionId={ID} />);
    await screen.findByRole('heading', { name: 'Ask the coach' });
    expect(screen.getByText('Coach')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Example questions' })).getAllByRole('button')).toHaveLength(3);
  });

  it('sends the question, shows Thinking… meanwhile, then appends the prompt and the response', async () => {
    const reply = deferred<Reply>();
    const { callsTo } = mockFetch({
      [`GET ${REPORT}`]: { body: report() },
      [`GET ${COACH}`]: { body: [asked, answered] },
      [`POST ${COACH}`]: () => reply.promise,
    });
    const user = userEvent.setup();
    render(<ReportRoute sessionId={ID} />);
    const input = await screen.findByRole('textbox', { name: 'Ask the coach' });
    await user.type(input, '  How do I spot that sooner?  ');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Thinking…')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Ask the coach' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    expect(callsTo('POST', COACH)).toHaveLength(1);
    expect(callsTo('POST', COACH)[0]?.body).toEqual({ text: 'How do I spot that sooner?' });

    reply.resolve({ body: { prompt: nextPrompt, response: nextResponse } });
    expect(await within(conversation()).findByText('Run the tests before you apply anything.')).toBeInTheDocument();
    expect(within(conversation()).getByText('How do I spot that sooner?')).toBeInTheDocument();
    // The earlier turns stay, and the label follows the latest answer.
    expect(within(conversation()).getByText('What went wrong?')).toBeInTheDocument();
    expect(screen.getByText('claude-sonnet-5-5-next')).toBeInTheDocument();
    expect(screen.queryByText('Thinking…')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Ask the coach' })).toBeEnabled();
    expect(screen.getByRole('textbox', { name: 'Ask the coach' })).toHaveValue('');
    expect(callsTo('POST', COACH)).toHaveLength(1);
  });

  it('sends an example question when it is clicked', async () => {
    const { callsTo } = mockFetch({
      [`GET ${REPORT}`]: { body: report() },
      [`GET ${COACH}`]: { body: [] },
      [`POST ${COACH}`]: { body: { prompt: nextPrompt, response: nextResponse } },
    });
    const user = userEvent.setup();
    render(<ReportRoute sessionId={ID} />);
    await user.click(await screen.findByRole('button', { name: 'Explain the bugs in this scenario simply.' }));

    expect(await within(conversation()).findByText('Run the tests before you apply anything.')).toBeInTheDocument();
    expect(callsTo('POST', COACH)[0]?.body).toEqual({ text: 'Explain the bugs in this scenario simply.' });
    expect(screen.queryByRole('list', { name: 'Example questions' })).not.toBeInTheDocument();
  });

  it.each([
    [429, 'You have used all 40 questions for this session'],
    [502, 'The model provider returned an error'],
  ])('toasts the server message on a %i and leaves the conversation as it was', async (status, error) => {
    const { callsTo } = mockFetch({
      [`GET ${REPORT}`]: { body: report() },
      [`GET ${COACH}`]: { body: [asked, answered] },
      [`POST ${COACH}`]: { status, body: { error } },
    });
    const user = userEvent.setup();
    render(<ReportRoute sessionId={ID} />);
    await user.type(await screen.findByRole('textbox', { name: 'Ask the coach' }), 'One more question');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(error);
    expect(screen.queryByText('Thinking…')).not.toBeInTheDocument();
    expect(within(conversation()).getAllByRole('article')).toHaveLength(2);
    expect(screen.getByRole('textbox', { name: 'Ask the coach' })).toBeEnabled();
    expect(callsTo('POST', COACH)).toHaveLength(1);
  });

  it('keeps the report and offers Retry when the conversation cannot be loaded', async () => {
    const { routes } = mockFetch({
      [`GET ${REPORT}`]: { body: report() },
      [`GET ${COACH}`]: { status: 500, body: { error: 'Coach store unavailable' } },
    });
    const user = userEvent.setup();
    render(<ReportRoute sessionId={ID} />);
    expect(await screen.findByRole('status')).toHaveTextContent('Could not load the coach chat: Coach store unavailable');
    expect(screen.getByRole('heading', { level: 1, name: 'Toy: tasks API' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Ask the coach' })).not.toBeInTheDocument();

    routes[`GET ${COACH}`] = { body: [asked, answered] };
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Ask the coach' })).toBeInTheDocument();
    expect(within(conversation()).getByText('What went wrong?')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('ReportRoute layout (D49)', () => {
  const layout = () => document.querySelector<HTMLElement>('.report-layout')!;

  it('puts the report in .report-main and the ready coach in an aside named Coach beside it', async () => {
    mockFetch({ [`GET ${REPORT}`]: { body: report() }, [`GET ${COACH}`]: { body: [] } });
    render(<ReportRoute sessionId={ID} />);
    const aside = await screen.findByRole('complementary', { name: 'Coach' });

    const main = layout().querySelector<HTMLElement>('.report-main')!;
    expect(main).not.toBeNull();
    expect(Array.from(layout().children)).toEqual([main, aside]);
    expect(aside.tagName).toBe('ASIDE');
    expect(aside).toHaveClass('report-coach');
    expect(layout()).toHaveClass('report-layout-split');
    expect(within(main).getByRole('heading', { level: 1, name: 'Toy: tasks API' })).toBeInTheDocument();
    expect(within(main).queryByRole('heading', { name: 'Ask the coach' })).not.toBeInTheDocument();
    expect(within(aside).getByRole('heading', { name: 'Ask the coach' })).toBeInTheDocument();
    expect(within(aside).getByRole('region', { name: 'Coach chat' })).toBeInTheDocument();
  });

  it('has no aside while the coach is loading, and gets one when it is ready', async () => {
    const coachReply = deferred<Reply>();
    mockFetch({ [`GET ${REPORT}`]: { body: report() }, [`GET ${COACH}`]: () => coachReply.promise });
    render(<ReportRoute sessionId={ID} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Toy: tasks API' })).toBeInTheDocument();

    expect(Array.from(layout().children).map((child) => child.className)).toEqual(['report-main']);
    expect(layout()).not.toHaveClass('report-layout-split');
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();

    coachReply.resolve({ body: [] });
    expect(await screen.findByRole('complementary', { name: 'Coach' })).toBeInTheDocument();
    expect(layout()).toHaveClass('report-layout-split');
  });

  it('has no aside when the coach failed to load, and keeps its error line in .report-main', async () => {
    mockFetch({
      [`GET ${REPORT}`]: { body: report() },
      [`GET ${COACH}`]: { status: 500, body: { error: 'Coach store unavailable' } },
    });
    render(<ReportRoute sessionId={ID} />);
    const status = await screen.findByRole('status');

    const main = layout().querySelector<HTMLElement>('.report-main')!;
    expect(main).toContainElement(status);
    expect(status).toHaveTextContent('Could not load the coach chat: Coach store unavailable');
    expect(Array.from(layout().children)).toEqual([main]);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(layout()).not.toHaveClass('report-layout-split');
  });
});
