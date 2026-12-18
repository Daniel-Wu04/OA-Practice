import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Card, CardMark, CardProgressResponse } from '@lp/shared';
import { CardsPage } from './CardsPage';
import { FIXTURE_DECK } from './testData';

afterEach(cleanup);

const mark = (correct: boolean): CardMark => ({ correct, mode: 'study', at: '2026-12-01T10:00:00.000Z' });

/** The fixture deck plus two Design patterns cards (OOD) and one Data storage card (system design). */
const MIXED_DECK: readonly Card[] = [
  ...FIXTURE_DECK,
  { ...FIXTURE_DECK[0]!, id: 'ptn-alpha', topic: 'design-patterns' },
  { ...FIXTURE_DECK[1]!, id: 'ptn-beta', topic: 'design-patterns' },
  { ...FIXTURE_DECK[2]!, id: 'sdd-alpha', topic: 'sd-data' },
];

function renderPage(progress: CardProgressResponse, deck = FIXTURE_DECK) {
  render(<CardsPage deck={deck} progress={progress} />);
}

/** The list item that holds the link with this accessible name. */
const rowOf = (linkName: string) => screen.getByRole('link', { name: linkName }).closest('li')!;

describe('CardsPage', () => {
  it('shows the heading and the one-line description', () => {
    renderPage({});
    expect(screen.getByRole('heading', { name: 'Cards', level: 1 })).toBeInTheDocument();
    expect(
      screen.getByText('Theory for online assessments and interviews. Study flips a card; Quiz is multiple choice.'),
    ).toBeInTheDocument();
  });

  it('counts known cards per row from the progress', () => {
    renderPage({
      'sort-alpha': mark(true),
      'sort-beta': mark(false),
      'search-gamma': mark(true),
      'search-loop': mark(true),
    });
    expect(within(rowOf('Study All topics')).getByText('All topics')).toBeInTheDocument();
    expect(within(rowOf('Study All topics')).getByText('3 / 4 known')).toBeInTheDocument();
    expect(within(rowOf('Study Sorting')).getByText('1 / 2 known')).toBeInTheDocument();
    expect(within(rowOf('Study Searching')).getByText('2 / 2 known')).toBeInTheDocument();
    expect(within(rowOf('Study Missed cards')).getByText('1 to review')).toBeInTheDocument();
  });

  it('counts every card as unknown when nothing was answered', () => {
    renderPage({});
    expect(within(rowOf('Study All topics')).getByText('0 / 4 known')).toBeInTheDocument();
    expect(within(rowOf('Study Sorting')).getByText('0 / 2 known')).toBeInTheDocument();
  });

  it('lists only the topics that have cards, in the deck topic order, under their full titles', () => {
    renderPage({});
    const topics = screen.getByRole('list', { name: 'DSA topics' });
    const names = within(topics)
      .getAllByRole('listitem')
      .map((li) => li.firstElementChild?.textContent);
    expect(names).toEqual(['All DSA', 'Sorting', 'Searching']);
    expect(screen.queryByText('Graphs')).not.toBeInTheDocument();
  });

  it('links Study and Quiz for every row, with an aria-label naming the row', () => {
    renderPage({ 'sort-beta': mark(false) });
    const expected: [string, string][] = [
      ['Start Timed 20', '#/cards/timed/all'],
      ['Study All topics', '#/cards/study/all'],
      ['Quiz All topics', '#/cards/quiz/all'],
      ['Study Missed cards', '#/cards/study/missed'],
      ['Quiz Missed cards', '#/cards/quiz/missed'],
      ['Study All DSA', '#/cards/study/dsa'],
      ['Quiz All DSA', '#/cards/quiz/dsa'],
      ['Timed All DSA', '#/cards/timed/dsa'],
      ['Study Sorting', '#/cards/study/sorting'],
      ['Quiz Sorting', '#/cards/quiz/sorting'],
      ['Study Searching', '#/cards/study/searching'],
      ['Quiz Searching', '#/cards/quiz/searching'],
    ];
    for (const [name, href] of expected) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    }
    expect(screen.getAllByRole('link')).toHaveLength(expected.length);
    const study = screen.getByRole('link', { name: 'Study Sorting' });
    expect(study).toHaveTextContent('Study');
    expect(study).toHaveClass('btn', 'btn-primary');
    expect(screen.getByRole('link', { name: 'Quiz Sorting' })).toHaveClass('btn');
    expect(screen.getByRole('link', { name: 'Quiz Sorting' })).not.toHaveClass('btn-primary');
  });

  it('says Nothing missed. and has no Missed links when no card was answered wrong', () => {
    renderPage({ 'sort-alpha': mark(true) });
    expect(screen.getByText('Nothing missed.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Study Missed cards' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Quiz Missed cards' })).not.toBeInTheDocument();
    expect(screen.getByText('Missed cards')).toBeInTheDocument();
  });

  it('ignores a mark for an id that is not in the deck', () => {
    renderPage({ 'ghost-card': mark(true), 'other-ghost': mark(false) });
    expect(within(rowOf('Study All topics')).getByText('0 / 4 known')).toBeInTheDocument();
    expect(screen.getByText('Nothing missed.')).toBeInTheDocument();
  });

  it('does not read Object.prototype for a card id such as constructor', () => {
    const deck = [{ ...FIXTURE_DECK[0]!, id: 'constructor' }];
    renderPage({}, deck);
    expect(within(rowOf('Study All topics')).getByText('0 / 1 known')).toBeInTheDocument();
    expect(screen.getByText('Nothing missed.')).toBeInTheDocument();
  });

  it('counts a card whose latest mark is wrong as missed and not known', () => {
    renderPage({ 'sort-alpha': mark(false), 'sort-beta': mark(false), 'search-gamma': mark(false) });
    expect(within(rowOf('Study Missed cards')).getByText('3 to review')).toBeInTheDocument();
    expect(within(rowOf('Study All topics')).getByText('0 / 4 known')).toBeInTheDocument();
  });

  it('groups the rows under one level-2 heading per subject, in subject order', () => {
    renderPage({}, MIXED_DECK);
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['DSA', 'Object-oriented design', 'System design']);
    const ood = within(screen.getByRole('list', { name: 'Object-oriented design topics' }));
    expect(ood.getAllByRole('listitem').map((li) => li.firstElementChild?.textContent)).toEqual([
      'All Object-oriented design',
      'Design patterns',
    ]);
    const systemDesign = within(screen.getByRole('list', { name: 'System design topics' }));
    expect(systemDesign.getAllByRole('listitem').map((li) => li.firstElementChild?.textContent)).toEqual([
      'All System design',
      'Data storage',
    ]);
    expect(screen.getByRole('list', { name: 'DSA topics' })).toBeInTheDocument();
  });

  it('shows no heading for a subject that has no cards in the deck', () => {
    renderPage({});
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['DSA']);
    expect(screen.queryByRole('heading', { name: 'Object-oriented design' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'System design' })).not.toBeInTheDocument();
  });

  it('counts a subject row over that subject only and links its whole-subject round', () => {
    renderPage(
      { 'ptn-alpha': mark(true), 'ptn-beta': mark(false), 'sdd-alpha': mark(true), 'sort-alpha': mark(true) },
      MIXED_DECK,
    );
    expect(within(rowOf('Study All Object-oriented design')).getByText('1 / 2 known')).toBeInTheDocument();
    expect(within(rowOf('Study All System design')).getByText('1 / 1 known')).toBeInTheDocument();
    expect(within(rowOf('Study All DSA')).getByText('1 / 4 known')).toBeInTheDocument();
    expect(within(rowOf('Study All topics')).getByText('3 / 7 known')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Study All Object-oriented design' })).toHaveAttribute(
      'href',
      '#/cards/study/ood',
    );
    expect(screen.getByRole('link', { name: 'Quiz All Object-oriented design' })).toHaveAttribute(
      'href',
      '#/cards/quiz/ood',
    );
    expect(screen.getByRole('link', { name: 'Study All System design' })).toHaveAttribute(
      'href',
      '#/cards/study/system-design',
    );
    expect(screen.getByRole('link', { name: 'Quiz All System design' })).toHaveAttribute(
      'href',
      '#/cards/quiz/system-design',
    );
  });

  it('has a Timed 20 row first, with its question count and a Start link', () => {
    renderPage({});
    const row = rowOf('Start Timed 20');
    expect(row.parentElement!.firstElementChild).toBe(row);
    expect(within(row).getByText('Timed 20')).toBeInTheDocument();
    // The fixture deck holds four cards, all quick: fewer than 20.
    expect(within(row).getByText('4 questions, 20 seconds each')).toBeInTheDocument();
    const start = screen.getByRole('link', { name: 'Start Timed 20' });
    expect(start).toHaveTextContent('Start');
    expect(start).toHaveAttribute('href', '#/cards/timed/all');
    expect(start).toHaveClass('btn', 'btn-primary');
  });

  it('counts the Timed 20 row at 20 questions at most', () => {
    const big: Card[] = Array.from({ length: 25 }, (_, i) => ({ ...FIXTURE_DECK[0]!, id: `sort-copy-${i}` }));
    renderPage({}, big);
    expect(within(rowOf('Start Timed 20')).getByText('20 questions, 20 seconds each')).toBeInTheDocument();
  });

  it('shows no Timed 20 row and no Timed link when no card in the deck is quick', () => {
    const long: Card = { ...FIXTURE_DECK[0]!, id: 'sort-long', question: Array(60).fill('word').join(' ') };
    renderPage({}, [long]);
    expect(screen.queryByText('Timed 20')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Start Timed 20' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Timed All DSA' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Study All DSA' })).toBeInTheDocument();
  });

  it('links a Timed round only on a subject row that holds a quick card', () => {
    const long: Card = { ...FIXTURE_DECK[0]!, id: 'sd-long', topic: 'sd-data', question: Array(60).fill('word').join(' ') };
    renderPage({}, [...FIXTURE_DECK, { ...FIXTURE_DECK[1]!, id: 'ptn-quick', topic: 'design-patterns' }, long]);
    const ood = screen.getByRole('link', { name: 'Timed All Object-oriented design' });
    expect(ood).toHaveAttribute('href', '#/cards/timed/ood');
    expect(ood).toHaveClass('btn');
    expect(ood).not.toHaveClass('btn-primary');
    expect(screen.getByRole('link', { name: 'Timed All DSA' })).toHaveAttribute('href', '#/cards/timed/dsa');
    // System design has a card, but it is too long to be quick.
    expect(screen.getByRole('link', { name: 'Study All System design' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Timed All System design' })).not.toBeInTheDocument();
  });

  it('gives topic rows, All topics and Missed cards no Timed link', () => {
    renderPage({ 'sort-beta': mark(false) });
    expect(screen.queryByRole('link', { name: 'Timed Sorting' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Timed All topics' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Timed Missed cards' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^Timed / })).toHaveLength(1);
  });
});
