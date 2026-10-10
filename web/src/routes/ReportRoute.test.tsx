import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExplainBlock, ReportResponse } from '@lp/shared';
import { strong } from '../report/testData';
import { ReportRoute } from './ReportRoute';
import { deferred, mockFetch, resetLocation } from './testUtils';
import type { Reply } from './testUtils';

const ID = strong.summary.sessionId;
const REPORT = `/api/grader/${ID}/report`;
const EXPLAIN = `/api/grader/${ID}/explain`;
const GRADE = `/api/grader/${ID}/grade`;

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
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([`GET ${REPORT}`, `POST ${GRADE}`, `GET ${REPORT}`]);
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
