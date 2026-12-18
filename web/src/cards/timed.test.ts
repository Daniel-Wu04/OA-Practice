import { describe, expect, it } from 'vitest';
import { cardSubjectOf, CARD_SUBJECTS, type Card, type CardSubjectId, type CardTopicId } from '@lp/shared';
import { DECK } from './deck';
import {
  QUICK_MAX_CODE_LINES,
  QUICK_MAX_WORDS,
  TIMED_MIX,
  TIMED_QUESTIONS,
  TIMED_SECONDS,
  drawTimed,
  isQuickCard,
  quickCards,
  timedTitle,
} from './timed';

const TOPIC_OF: Record<CardSubjectId, CardTopicId> = {
  dsa: 'sorting',
  ood: 'design-patterns',
  fundamentals: 'concurrency',
  'system-design': 'sd-data',
};

/** A short four-choice card: 4 words in all. */
function card(id: string, subject: CardSubjectId = 'dsa', extra: Partial<Card> = {}): Card {
  return { id, topic: TOPIC_OF[subject], question: 'q', answer: 'a', right: 'r', wrong: ['w1', 'w2', 'w3'], ...extra };
}

/** A card too long to be quick. */
const longCard = (id: string, subject: CardSubjectId = 'dsa') =>
  card(id, subject, { question: Array(QUICK_MAX_WORDS + 1).fill('word').join(' ') });

/** `n` quick cards in a subject, ids `<subject>-<i>` (two parts, like a real id). */
const quickIn = (subject: CardSubjectId, n: number) =>
  Array.from({ length: n }, (_, i) => card(`${subject}-${i}`, subject));

/** A small seeded rng (mulberry32): the same seed always gives the same sequence. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ids = (cards: readonly Card[]) => cards.map((c) => c.id);
const bySubject = (cards: readonly Card[], subject: CardSubjectId) =>
  cards.filter((c) => cardSubjectOf(c.topic) === subject).length;

/** `n` words: `w w w`. */
const words = (n: number) => Array(n).fill('w').join(' ');

describe('constants', () => {
  it('has a mix that sums to the round length, one entry per subject', () => {
    expect(TIMED_QUESTIONS).toBe(20);
    expect(TIMED_SECONDS).toBe(20);
    expect(Object.values(TIMED_MIX).reduce((a, b) => a + b, 0)).toBe(TIMED_QUESTIONS);
    expect(Object.keys(TIMED_MIX).sort()).toEqual(CARD_SUBJECTS.map((s) => s.id).sort());
  });
});

describe('isQuickCard', () => {
  it('always counts a true/false card, however long', () => {
    expect(isQuickCard(card('tf-short', 'dsa', { right: 'True', wrong: ['False'] }))).toBe(true);
    const long = card('tf-long', 'dsa', {
      question: words(200),
      code: Array(30).fill('x = 1').join('\n'),
      right: 'False',
      wrong: ['True'],
    });
    expect(isQuickCard(long)).toBe(true);
  });

  it('counts question, right and the three wrong choices together: 50 words is quick, 51 is not', () => {
    const fifty = card('w-50', 'dsa', { question: words(20), right: words(10), wrong: [words(10), words(5), words(5)] });
    const fiftyOne = { ...fifty, id: 'w-51', question: words(21) };
    expect(isQuickCard(fifty)).toBe(true);
    expect(isQuickCard(fiftyOne)).toBe(false);
  });

  it('counts a word as a run of non-whitespace, so extra spaces and line breaks add nothing', () => {
    const spaced = card('w-spaced', 'dsa', { question: `  ${words(50).replaceAll(' ', '  \n ')}  `, right: '', wrong: ['', '', ''] });
    expect(isQuickCard(spaced)).toBe(true);
    expect(isQuickCard({ ...spaced, right: 'one more' })).toBe(false);
  });

  it('does not count the answer explanation', () => {
    expect(isQuickCard(card('w-expl', 'dsa', { answer: words(300) }))).toBe(true);
  });

  it('allows code of 8 lines and not 9, and does not count the words inside code', () => {
    const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i} has many words in it, more than ${i}`).join('\n');
    expect(QUICK_MAX_CODE_LINES).toBe(8);
    expect(isQuickCard(card('c-8', 'dsa', { code: lines(8) }))).toBe(true);
    expect(isQuickCard(card('c-9', 'dsa', { code: lines(9) }))).toBe(false);
    // 8 lines with well over 50 words: still quick, because words in code are not counted.
    const wordy = Array(8).fill(words(30)).join('\n');
    expect(isQuickCard(card('c-wordy', 'dsa', { code: wordy }))).toBe(true);
  });

  it('does not count a trailing line break as a line of code', () => {
    const eight = Array(8).fill('x = 1').join('\n');
    expect(isQuickCard(card('c-trail', 'dsa', { code: `${eight}\n` }))).toBe(true);
  });

  it('counts a card without code by its words alone', () => {
    expect(isQuickCard(card('plain'))).toBe(true);
  });
});

describe('quickCards', () => {
  const deck = [
    card('dsa-a', 'dsa'),
    longCard('dsa-long'),
    card('ood-a', 'ood'),
    card('dsa-b', 'dsa'),
    card('sd-a', 'system-design'),
    longCard('sd-long', 'system-design'),
  ];

  it('returns the quick cards of the whole deck in deck order', () => {
    expect(ids(quickCards(deck, 'all'))).toEqual(['dsa-a', 'ood-a', 'dsa-b', 'sd-a']);
  });

  it('returns the quick cards of one subject in deck order', () => {
    expect(ids(quickCards(deck, 'dsa'))).toEqual(['dsa-a', 'dsa-b']);
    expect(ids(quickCards(deck, 'system-design'))).toEqual(['sd-a']);
    expect(quickCards(deck, 'fundamentals')).toEqual([]);
  });
});

describe('drawTimed: the whole deck', () => {
  const plenty = [
    ...quickIn('dsa', 30),
    ...quickIn('ood', 30),
    ...quickIn('fundamentals', 30),
    ...quickIn('system-design', 30),
    longCard('long-dsa'),
    longCard('long-ood', 'ood'),
    longCard('long-fund', 'fundamentals'),
    longCard('long-sd', 'system-design'),
  ];

  it('returns 20 cards: 8 DSA, 6 fundamentals, 4 object-oriented design, 2 system design', () => {
    const drawn = drawTimed(plenty, 'all', seeded(1));
    expect(drawn).toHaveLength(20);
    expect(bySubject(drawn, 'dsa')).toBe(8);
    expect(bySubject(drawn, 'fundamentals')).toBe(6);
    expect(bySubject(drawn, 'ood')).toBe(4);
    expect(bySubject(drawn, 'system-design')).toBe(2);
  });

  it('never returns a non-quick card or the same card twice, over many draws', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const drawn = drawTimed(plenty, 'all', seeded(seed));
      expect(drawn.every(isQuickCard)).toBe(true);
      expect(new Set(ids(drawn)).size).toBe(drawn.length);
    }
  });

  it('gives the same cards in the same order for the same rng, and other cards for another', () => {
    expect(ids(drawTimed(plenty, 'all', seeded(7)))).toEqual(ids(drawTimed(plenty, 'all', seeded(7))));
    expect(ids(drawTimed(plenty, 'all', seeded(7)))).not.toEqual(ids(drawTimed(plenty, 'all', seeded(8))));
  });

  it('mixes the subjects instead of listing them one after another', () => {
    const order = drawTimed(plenty, 'all', seeded(3)).map((c) => cardSubjectOf(c.topic));
    const blocks = order.filter((subject, i) => i === 0 || subject !== order[i - 1]).length;
    expect(blocks).toBeGreaterThan(CARD_SUBJECTS.length);
  });

  it('does not change the deck it is given', () => {
    const before = ids(plenty);
    drawTimed(plenty, 'all', seeded(5));
    expect(ids(plenty)).toEqual(before);
  });

  it('tops up to 20 from the other subjects when one has too few quick cards', () => {
    const deck = [
      ...quickIn('dsa', 30),
      ...quickIn('ood', 30),
      ...quickIn('fundamentals', 30),
      ...quickIn('system-design', 1),
      longCard('long-sd', 'system-design'),
    ];
    const drawn = drawTimed(deck, 'all', seeded(2));
    expect(drawn).toHaveLength(20);
    expect(bySubject(drawn, 'system-design')).toBe(1);
    expect(new Set(ids(drawn)).size).toBe(20);
    expect(drawn.every(isQuickCard)).toBe(true);
  });

  it('tops up from every subject when a whole subject is missing', () => {
    const drawn = drawTimed([...quickIn('dsa', 30), ...quickIn('ood', 30)], 'all', seeded(4));
    expect(drawn).toHaveLength(20);
    expect(bySubject(drawn, 'dsa') + bySubject(drawn, 'ood')).toBe(20);
    expect(bySubject(drawn, 'dsa')).toBeGreaterThanOrEqual(TIMED_MIX.dsa);
    expect(bySubject(drawn, 'ood')).toBeGreaterThanOrEqual(TIMED_MIX.ood);
    expect(new Set(ids(drawn)).size).toBe(20);
  });

  it('returns every quick card when the deck holds fewer than 20', () => {
    const deck = [...quickIn('dsa', 3), ...quickIn('ood', 2), ...quickIn('system-design', 4), longCard('long-dsa')];
    const drawn = drawTimed(deck, 'all', seeded(6));
    expect(drawn).toHaveLength(9);
    expect([...ids(drawn)].sort()).toEqual([...ids(quickCards(deck, 'all'))].sort());
  });

  it('returns nothing for an empty deck or one with no quick card', () => {
    expect(drawTimed([], 'all', seeded(1))).toEqual([]);
    expect(drawTimed([longCard('a-long'), longCard('b-long', 'ood')], 'all', seeded(1))).toEqual([]);
  });
});

describe('drawTimed: one subject', () => {
  const deck = [...quickIn('dsa', 30), ...quickIn('ood', 5), longCard('long-dsa'), ...quickIn('system-design', 30)];

  it('returns at most 20 cards, all of that subject and all quick', () => {
    const drawn = drawTimed(deck, 'dsa', seeded(1));
    expect(drawn).toHaveLength(20);
    expect(bySubject(drawn, 'dsa')).toBe(20);
    expect(drawn.every(isQuickCard)).toBe(true);
    expect(new Set(ids(drawn)).size).toBe(20);
  });

  it('returns all of a small subject, and nothing for an empty one', () => {
    expect(drawTimed(deck, 'ood', seeded(1))).toHaveLength(5);
    expect(drawTimed(deck, 'fundamentals', seeded(1))).toEqual([]);
  });

  it('shuffles with the rng it is given', () => {
    expect(ids(drawTimed(deck, 'dsa', seeded(9)))).toEqual(ids(drawTimed(deck, 'dsa', seeded(9))));
    expect(ids(drawTimed(deck, 'dsa', seeded(9)))).not.toEqual(ids(drawTimed(deck, 'dsa', seeded(10))));
  });
});

describe('the real DSA cards', () => {
  it('has quick cards, and a DSA round holds at most 20 of them', () => {
    const quick = quickCards(DECK, 'dsa');
    expect(quick.length).toBeGreaterThan(0);
    const drawn = drawTimed(DECK, 'dsa', Math.random);
    expect(drawn).toHaveLength(Math.min(TIMED_QUESTIONS, quick.length));
    expect(drawn.every((c) => cardSubjectOf(c.topic) === 'dsa' && isQuickCard(c))).toBe(true);
  });
});

describe('timedTitle', () => {
  it('names the whole-deck round Timed 20 and a subject round after its subject', () => {
    expect(timedTitle('all')).toBe('Timed 20');
    expect(timedTitle('dsa')).toBe('Timed 20: DSA');
    expect(timedTitle('ood')).toBe('Timed 20: Object-oriented design');
    expect(timedTitle('fundamentals')).toBe('Timed 20: Software fundamentals');
    expect(timedTitle('system-design')).toBe('Timed 20: System design');
  });
});
