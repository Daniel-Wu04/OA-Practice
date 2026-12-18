import { describe, expect, it, vi } from 'vitest';
import type { Card, CardProgressResponse } from '@lp/shared';
import {
  cardsForScope,
  isKnown,
  isTypingTarget,
  markStudy,
  quizChoices,
  scopeTitle,
  shuffle,
  startStudy,
} from './round';
import { FIXTURE_DECK, KEEP_ORDER } from './testData';

const [alpha, beta, gamma] = FIXTURE_DECK;
const ids = (cards: readonly { id: string }[]) => cards.map((c) => c.id);
const mark = (correct: boolean) => ({ correct, mode: 'study' as const, at: '2026-12-01T10:00:00.000Z' });

describe('shuffle', () => {
  it('returns a new array and does not touch the input', () => {
    const input = [1, 2, 3, 4];
    const out = shuffle(input, () => 0);
    expect(out).not.toBe(input);
    expect(input).toEqual([1, 2, 3, 4]);
  });

  it('is deterministic for a fixed rng, and keeps every item', () => {
    const input = ['a', 'b', 'c', 'd', 'e'];
    // rng = 0 swaps each position with index 0 in turn: a left rotation.
    expect(shuffle(input, () => 0)).toEqual(['b', 'c', 'd', 'e', 'a']);
    expect(shuffle(input, () => 0)).toEqual(shuffle(input, () => 0));
    expect([...shuffle(input, () => 0.5)].sort()).toEqual(input);
    const sequence = [0.1, 0.9, 0.4, 0.7];
    const seeded = () => {
      let i = 0;
      return () => sequence[i++ % sequence.length]!;
    };
    expect(shuffle(input, seeded())).toEqual(shuffle(input, seeded()));
    expect([...shuffle(input, seeded())].sort()).toEqual(input);
  });

  it('keeps the order when rng stays just below 1', () => {
    expect(shuffle([1, 2, 3, 4], KEEP_ORDER)).toEqual([1, 2, 3, 4]);
  });

  it('handles empty and one-item lists without calling rng', () => {
    const rng = () => {
      throw new Error('rng should not be called');
    };
    expect(shuffle([], rng)).toEqual([]);
    expect(shuffle(['x'], rng)).toEqual(['x']);
  });

  it('can produce a different order than the input', () => {
    expect(shuffle([1, 2, 3, 4], () => 0)).not.toEqual([1, 2, 3, 4]);
  });
});

describe('isKnown', () => {
  it('is true only for an own entry with correct === true', () => {
    const progress: CardProgressResponse = { 'sort-alpha': mark(true), 'sort-beta': mark(false) };
    expect(isKnown(progress, 'sort-alpha')).toBe(true);
    expect(isKnown(progress, 'sort-beta')).toBe(false);
    expect(isKnown(progress, 'search-gamma')).toBe(false);
  });

  it('never reads Object.prototype', () => {
    expect(isKnown({}, 'constructor')).toBe(false);
    expect(isKnown({}, '__proto__')).toBe(false);
    expect(isKnown({}, 'toString')).toBe(false);
  });
});

describe('cardsForScope', () => {
  const progress: CardProgressResponse = {
    'sort-alpha': mark(false),
    'sort-beta': mark(true),
    'search-loop': mark(false),
    'ghost-card': mark(false),
  };

  it('returns a topic id scope as that topic only, in deck order', () => {
    expect(ids(cardsForScope(FIXTURE_DECK, 'sorting', progress))).toEqual(['sort-alpha', 'sort-beta']);
    expect(ids(cardsForScope(FIXTURE_DECK, 'searching', progress))).toEqual(['search-gamma', 'search-loop']);
    expect(cardsForScope(FIXTURE_DECK, 'graphs', progress)).toEqual([]);
  });

  it('returns a subject scope as that subject\'s cards only, in deck order', () => {
    expect(ids(cardsForScope(FIXTURE_DECK, 'dsa', progress))).toEqual(ids(FIXTURE_DECK));
    expect(cardsForScope(FIXTURE_DECK, 'ood', progress)).toEqual([]);
    const mixed: Card[] = [
      alpha!,
      { ...beta!, id: 'ptn-one', topic: 'design-patterns' },
      gamma!,
      { ...beta!, id: 'sdd-one', topic: 'sd-data' },
      { ...gamma!, id: 'oop-one', topic: 'oop-basics' },
    ];
    expect(ids(cardsForScope(mixed, 'dsa', progress))).toEqual(['sort-alpha', 'search-gamma']);
    expect(ids(cardsForScope(mixed, 'ood', progress))).toEqual(['ptn-one', 'oop-one']);
    expect(ids(cardsForScope(mixed, 'system-design', progress))).toEqual(['sdd-one']);
  });

  it('returns every card for all, as a new array', () => {
    const all = cardsForScope(FIXTURE_DECK, 'all', progress);
    expect(ids(all)).toEqual(ids(FIXTURE_DECK));
    expect(all).not.toBe(FIXTURE_DECK);
  });

  it('returns the cards whose mark exists and is wrong, in deck order, ignoring marks for unknown ids', () => {
    expect(ids(cardsForScope(FIXTURE_DECK, 'missed', progress))).toEqual(['sort-alpha', 'search-loop']);
    expect(cardsForScope(FIXTURE_DECK, 'missed', {})).toEqual([]);
  });

  it('does not read Object.prototype for a card id such as constructor', () => {
    const deck = [{ ...alpha!, id: 'constructor' }, { ...beta!, id: '__proto__' }];
    expect(cardsForScope(deck, 'missed', {})).toEqual([]);
  });
});

describe('scopeTitle', () => {
  it('names a topic by its title, and the two special scopes', () => {
    expect(scopeTitle('sorting')).toBe('Sorting');
    expect(scopeTitle('big-o')).toBe('Big-O and analysing code');
    expect(scopeTitle('all')).toBe('All topics');
    expect(scopeTitle('missed')).toBe('Missed cards');
  });

  it('names a subject by its title', () => {
    expect(scopeTitle('dsa')).toBe('DSA');
    expect(scopeTitle('ood')).toBe('Object-oriented design');
    expect(scopeTitle('system-design')).toBe('System design');
  });
});

describe('quizChoices', () => {
  it('returns the right answer and the three wrong ones, four in all', () => {
    const choices = quizChoices(alpha!, () => 0);
    expect(choices).toHaveLength(4);
    expect([...choices].sort()).toEqual([alpha!.right, ...alpha!.wrong].sort());
  });

  it('is deterministic for a fixed rng', () => {
    expect(quizChoices(alpha!, KEEP_ORDER)).toEqual([alpha!.right, ...alpha!.wrong]);
    expect(quizChoices(alpha!, () => 0)).toEqual([...alpha!.wrong, alpha!.right]);
  });

  it('returns True then False for a true/false card, in that order whatever the rng, without calling it', () => {
    const rng = vi.fn(() => 0);
    const falseCard = { ...alpha!, right: 'False', wrong: ['True'] as [string] };
    const trueCard = { ...alpha!, right: 'True', wrong: ['False'] as [string] };
    expect(quizChoices(falseCard, rng)).toEqual(['True', 'False']);
    expect(quizChoices(trueCard, rng)).toEqual(['True', 'False']);
    expect(rng).not.toHaveBeenCalled();
  });
});

describe('startStudy', () => {
  it('queues the shuffled cards with zeroed counters', () => {
    const state = startStudy(FIXTURE_DECK, KEEP_ORDER);
    expect(ids(state.queue)).toEqual(ids(FIXTURE_DECK));
    expect(state).toMatchObject({ total: 4, done: 0, firstTry: 0, missedIds: [] });
    expect(ids(startStudy(FIXTURE_DECK, () => 0).queue)).toEqual([
      'sort-beta',
      'search-gamma',
      'search-loop',
      'sort-alpha',
    ]);
  });

  it('does not touch the cards it was given', () => {
    const cards = [alpha!, beta!];
    startStudy(cards, () => 0);
    expect(cards).toEqual([alpha, beta]);
  });
});

describe('markStudy', () => {
  it('Got it drops the first card, counts it done, and counts a first-time right', () => {
    const state = markStudy(startStudy([alpha!, beta!], KEEP_ORDER), true);
    expect(ids(state.queue)).toEqual(['sort-beta']);
    expect(state).toMatchObject({ total: 2, done: 1, firstTry: 1, missedIds: [] });
  });

  it('Missed sends the first card to the back and records its id', () => {
    const state = markStudy(startStudy([alpha!, beta!, gamma!], KEEP_ORDER), false);
    expect(ids(state.queue)).toEqual(['sort-beta', 'search-gamma', 'sort-alpha']);
    expect(state).toMatchObject({ total: 3, done: 0, firstTry: 0, missedIds: ['sort-alpha'] });
  });

  it('a card missed and then got right counts as done but not first time', () => {
    let state = startStudy([alpha!, beta!], KEEP_ORDER);
    state = markStudy(state, false); // alpha missed -> beta, alpha
    state = markStudy(state, true); // beta right first time
    state = markStudy(state, true); // alpha right on its second turn
    expect(state.queue).toEqual([]);
    expect(state).toMatchObject({ total: 2, done: 2, firstTry: 1, missedIds: ['sort-alpha'] });
  });

  it('a one-card queue marked Missed shows the same card again', () => {
    const state = markStudy(startStudy([alpha!], KEEP_ORDER), false);
    expect(ids(state.queue)).toEqual(['sort-alpha']);
    expect(state.done).toBe(0);
  });

  it('a card missed twice is in missedIds once', () => {
    let state = startStudy([alpha!], KEEP_ORDER);
    state = markStudy(state, false);
    state = markStudy(state, false);
    expect(state.missedIds).toEqual(['sort-alpha']);
    expect(ids(state.queue)).toEqual(['sort-alpha']);
  });

  it('never mutates the state it is given', () => {
    const before = startStudy([alpha!, beta!], KEEP_ORDER);
    const snapshot = structuredClone(before);
    const missed = markStudy(before, false);
    const right = markStudy(before, true);
    expect(before).toEqual(snapshot);
    expect(missed).not.toBe(before);
    expect(right).not.toBe(before);
    expect(missed.queue).not.toBe(before.queue);
    expect(missed.missedIds).not.toBe(before.missedIds);
  });

  it('returns an empty queue unchanged', () => {
    const empty = startStudy([], KEEP_ORDER);
    expect(markStudy(empty, true)).toEqual(empty);
    expect(markStudy(empty, false)).toEqual(empty);
  });

  it('works through the whole fixture deck', () => {
    let state = startStudy(FIXTURE_DECK, KEEP_ORDER);
    for (const correct of [true, false, true, true, true]) state = markStudy(state, correct);
    expect(state.queue).toEqual([]);
    expect(state).toMatchObject({ total: 4, done: 4, firstTry: 3, missedIds: ['sort-beta'] });
  });
});

describe('isTypingTarget', () => {
  it('is true for an input, textarea or select', () => {
    for (const tag of ['input', 'textarea', 'select']) {
      expect(isTypingTarget(document.createElement(tag)), tag).toBe(true);
    }
  });

  it('is false for other elements, the document and null', () => {
    for (const tag of ['button', 'div', 'a', 'body']) {
      expect(isTypingTarget(document.createElement(tag)), tag).toBe(false);
    }
    expect(isTypingTarget(document)).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });

  it('is false for inputs that take no typing (a quiz choice is a radio), true for text-like ones', () => {
    const input = (type: string) => Object.assign(document.createElement('input'), { type });
    for (const type of ['radio', 'checkbox', 'button']) expect(isTypingTarget(input(type)), type).toBe(false);
    for (const type of ['text', 'search', 'number', 'password']) expect(isTypingTarget(input(type)), type).toBe(true);
  });
});
