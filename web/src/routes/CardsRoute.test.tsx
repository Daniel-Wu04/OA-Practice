import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cardSubjectOf, type CardMark, type CardProgressResponse } from '@lp/shared';
import { DECK } from '../cards/deck';
import { CardsRoute } from './CardsRoute';
import { mockFetch, resetLocation, type FetchCall, type Reply } from './testUtils';

const AT = '2026-12-01T10:00:00.000Z';
const mark = (correct: boolean): CardMark => ({ correct, mode: 'study', at: AT });

const FIRST = DECK[0]!;
const SECOND = DECK[1]!;
const putPath = (id: string) => `/api/cards/progress/${id}`;
/** A PUT answer that succeeds: the server stores `{ mode, correct }` and adds the time. */
const saved = (call: FetchCall): Reply => ({ body: { ...(call.body as object), at: AT } });
/** Two cards of the real deck, both answered wrong, so the `missed` scope holds exactly them. */
const twoMissed: CardProgressResponse = { [FIRST.id]: mark(false), [SECOND.id]: mark(false) };

beforeEach(() => {
  resetLocation();
  // rng just below 1 keeps `shuffle` in order, so a round shows its cards in deck order.
  vi.spyOn(Math, 'random').mockReturnValue(0.999);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const rowOf = (linkName: string) => screen.getByRole('link', { name: linkName }).closest('li')!;
const show = () => userEvent.click(screen.getByRole('button', { name: 'Show answer' }));
const gotIt = () => userEvent.click(screen.getByRole('button', { name: 'Got it' }));
const missed = () => userEvent.click(screen.getByRole('button', { name: 'Missed' }));
/** Lets a mocked fetch settle and React apply what it returned. */
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 30)));

describe('CardsRoute: the Cards page', () => {
  it('shows Loading, then the page with counts from the whole deck', async () => {
    mockFetch({ 'GET /api/cards/progress': { body: {} } });
    render(<CardsRoute />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Cards', level: 1 })).toBeInTheDocument();
    expect(within(rowOf('Study All topics')).getByText(`0 / ${DECK.length} known`)).toBeInTheDocument();
    expect(screen.getByText('Nothing missed.')).toBeInTheDocument();
    const inDsa = DECK.filter((card) => cardSubjectOf(card.topic) === 'dsa').length;
    expect(within(rowOf('Study All DSA')).getByText(`0 / ${inDsa} known`)).toBeInTheDocument();
  });

  it('counts the progress it loaded', async () => {
    mockFetch({
      'GET /api/cards/progress': {
        body: { [FIRST.id]: mark(true), [SECOND.id]: mark(false), 'ghost-card': mark(true) },
      },
    });
    render(<CardsRoute />);
    await screen.findByRole('heading', { name: 'Cards', level: 1 });
    expect(within(rowOf('Study All topics')).getByText(`1 / ${DECK.length} known`)).toBeInTheDocument();
    expect(within(rowOf('Study Missed cards')).getByText('1 to review')).toBeInTheDocument();
    expect(FIRST.topic).toBe('big-o');
    const inBigO = DECK.filter((card) => card.topic === 'big-o').length;
    expect(within(rowOf('Study Big-O and analysing code')).getByText(`1 / ${inBigO} known`)).toBeInTheDocument();
  });

  it('shows a load error with Retry', async () => {
    const { routes } = mockFetch({ 'GET /api/cards/progress': { status: 500, body: { error: 'Boom' } } });
    render(<CardsRoute />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Boom');
    routes['GET /api/cards/progress'] = { body: {} };
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Cards', level: 1 })).toBeInTheDocument();
  });
});

describe('CardsRoute: a round', () => {
  it.each([
    ['study', 'sorting', 'Sorting'],
    ['study', 'dsa', 'DSA'],
    ['quiz', 'graphs', 'Graphs'],
    ['study', 'all', 'All topics'],
    ['quiz', 'missed', 'Missed cards'],
  ] as const)('%s / %s shows the title %s', async (mode, scope, title) => {
    mockFetch({ 'GET /api/cards/progress': { body: twoMissed } });
    render(<CardsRoute mode={mode} scope={scope} />);
    expect(await screen.findByRole('heading', { name: title, level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: mode === 'study' ? 'Show answer' : 'Check' })).toBeInTheDocument();
  });

  it('holds the scope\'s cards: the topic\'s count, or the missed cards only', async () => {
    mockFetch({ 'GET /api/cards/progress': { body: twoMissed } });
    const { unmount } = render(<CardsRoute mode="study" scope="sorting" />);
    const sorting = DECK.filter((card) => card.topic === 'sorting').length;
    expect(await screen.findByText(`0 of ${sorting} done`)).toBeInTheDocument();
    unmount();
    render(<CardsRoute mode="study" scope="dsa" />);
    const inDsa = DECK.filter((card) => cardSubjectOf(card.topic) === 'dsa').length;
    expect(await screen.findByText(`0 of ${inDsa} done`)).toBeInTheDocument();
    cleanup();
    render(<CardsRoute mode="study" scope="all" />);
    expect(await screen.findByText(`0 of ${DECK.length} done`)).toBeInTheDocument();
    cleanup();
    render(<CardsRoute mode="study" scope="missed" />);
    expect(await screen.findByText('0 of 2 done')).toBeInTheDocument();
  });

  it('loads the progress once and does not reload it after an answer', async () => {
    const { callsTo } = mockFetch({
      'GET /api/cards/progress': { body: twoMissed },
      [`PUT ${putPath(FIRST.id)}`]: saved,
    });
    render(<CardsRoute mode="study" scope="missed" />);
    await screen.findByText('0 of 2 done');
    await show();
    await gotIt();
    await waitFor(() => expect(callsTo('PUT', putPath(FIRST.id))).toHaveLength(1));
    await settle();
    expect(callsTo('GET', '/api/cards/progress')).toHaveLength(1);
  });

  it('sends a study answer as PUT { mode, correct } for that card, and does not wait for it', async () => {
    const pending = new Promise<Reply>(() => {});
    const { callsTo } = mockFetch({
      'GET /api/cards/progress': { body: twoMissed },
      [`PUT ${putPath(FIRST.id)}`]: () => pending,
      [`PUT ${putPath(SECOND.id)}`]: saved,
    });
    render(<CardsRoute mode="study" scope="missed" />);
    await screen.findByText('0 of 2 done');
    await show();
    await gotIt();
    // The first save never answers, and the round has still moved on.
    expect(screen.getByText('1 of 2 done')).toBeInTheDocument();
    expect(callsTo('PUT', putPath(FIRST.id))[0]?.body).toEqual({ mode: 'study', correct: true });
    await show();
    await missed();
    await waitFor(() => expect(callsTo('PUT', putPath(SECOND.id))).toHaveLength(1));
    expect(callsTo('PUT', putPath(SECOND.id))[0]?.body).toEqual({ mode: 'study', correct: false });
  });

  it('sends a quiz answer as PUT { mode: quiz, correct }', async () => {
    const { callsTo } = mockFetch({
      'GET /api/cards/progress': { body: twoMissed },
      [`PUT ${putPath(FIRST.id)}`]: saved,
      [`PUT ${putPath(SECOND.id)}`]: saved,
    });
    render(<CardsRoute mode="quiz" scope="missed" />);
    await screen.findByText('Question 1 of 2');
    // With rng just below 1 the right choice is choice 1.
    await userEvent.click(screen.getAllByRole('radio')[0]!);
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(screen.getAllByRole('radio')[1]!);
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    await waitFor(() => expect(callsTo('PUT', putPath(SECOND.id))).toHaveLength(1));
    expect(callsTo('PUT', putPath(FIRST.id))[0]?.body).toEqual({ mode: 'quiz', correct: true });
    expect(callsTo('PUT', putPath(SECOND.id))[0]?.body).toEqual({ mode: 'quiz', correct: false });
  });

  it('shows the empty state for missed cards when nothing was missed', async () => {
    mockFetch({ 'GET /api/cards/progress': { body: { [FIRST.id]: mark(true) } } });
    render(<CardsRoute mode="study" scope="missed" />);
    expect(await screen.findByRole('heading', { name: 'Missed cards', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('No cards to practise here.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to cards' })).toHaveAttribute('href', '#/cards');
  });

  it('shows the empty state in a quiz as well', async () => {
    mockFetch({ 'GET /api/cards/progress': { body: {} } });
    render(<CardsRoute mode="quiz" scope="missed" />);
    expect(await screen.findByText('No cards to practise here.')).toBeInTheDocument();
  });

  it('keeps the same cards when a saved mark arrives mid-round', async () => {
    const { callsTo } = mockFetch({
      'GET /api/cards/progress': { body: twoMissed },
      [`PUT ${putPath(FIRST.id)}`]: saved,
      [`PUT ${putPath(SECOND.id)}`]: saved,
    });
    render(<CardsRoute mode="study" scope="missed" />);
    await screen.findByText('0 of 2 done');
    await show();
    await gotIt(); // the server now has FIRST as right, so a fresh `missed` scope would hold one card
    await waitFor(() => expect(callsTo('PUT', putPath(FIRST.id))).toHaveLength(1));
    await settle();
    expect(screen.getByText('1 of 2 done')).toBeInTheDocument();
    await show();
    await gotIt();
    await waitFor(() => expect(callsTo('PUT', putPath(SECOND.id))).toHaveLength(1));
    await settle();
    expect(screen.getByRole('heading', { name: 'Round done' })).toBeInTheDocument();
    expect(screen.getByText('2 of 2 right first time.')).toBeInTheDocument();
  });
});

describe('CardsRoute: a save that fails', () => {
  it('shows an alert above the round, keeps going, and clears it after a later save works', async () => {
    const { callsTo } = mockFetch({
      'GET /api/cards/progress': { body: twoMissed },
      [`PUT ${putPath(FIRST.id)}`]: { status: 500, body: { error: 'Disk full' } },
      [`PUT ${putPath(SECOND.id)}`]: saved,
    });
    render(<CardsRoute mode="study" scope="missed" />);
    await screen.findByText('0 of 2 done');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await show();
    await gotIt();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not save your answer: Disk full');
    expect(alert).toHaveClass('route-error');
    // The round moved on regardless, and the alert sits above it.
    expect(screen.getByText('1 of 2 done')).toBeInTheDocument();
    expect(alert.compareDocumentPosition(screen.getByRole('heading', { level: 1 }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );

    // It stays while the next card is worked on, until a save succeeds.
    await show();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await gotIt();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(callsTo('PUT', putPath(SECOND.id))).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Round done' })).toBeInTheDocument();
  });

  it('shows the alert for a quiz answer too', async () => {
    mockFetch({
      'GET /api/cards/progress': { body: twoMissed },
      [`PUT ${putPath(FIRST.id)}`]: { status: 400, body: { error: 'Invalid card id' } },
    });
    render(<CardsRoute mode="quiz" scope="missed" />);
    await screen.findByText('Question 1 of 2');
    await userEvent.click(screen.getAllByRole('radio')[0]!);
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save your answer: Invalid card id');
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
  });
});
