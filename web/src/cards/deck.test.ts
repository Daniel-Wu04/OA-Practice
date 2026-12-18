import { describe, expect, it } from 'vitest';
import { CARD_TOPICS, isCardId, isCardTopicId, type CardTopicId } from '@lp/shared';
import { DECK } from './deck';

/** How many cards each topic holds. Changing a topic file means changing its number here. */
const EXPECTED_COUNTS: Record<CardTopicId, number> = {
  'big-o': 20,
  'arrays-strings': 10,
  'lists-stacks-queues': 12,
  'hash-tables': 10,
  'trees-heaps': 18,
  graphs: 16,
  sorting: 16,
  searching: 8,
  patterns: 12,
  'oop-basics': 12,
  'design-principles': 10,
  'design-patterns': 12,
  'design-problems': 11,
  'sd-building-blocks': 12,
  'sd-data': 12,
  'sd-scaling': 11,
  'sd-scenarios': 10,
};

const PREFIX = new Map<string, string>(CARD_TOPICS.map((t) => [t.id, t.prefix]));

describe('the cards deck', () => {
  it('has the expected number of cards per topic, in topic order', () => {
    const counts: Record<string, number> = {};
    for (const card of DECK) counts[card.topic] = (counts[card.topic] ?? 0) + 1;
    expect(counts).toEqual(EXPECTED_COUNTS);
    expect(DECK).toHaveLength(212);

    const order = CARD_TOPICS.map((t) => t.id as string);
    const seen = DECK.map((card) => order.indexOf(card.topic));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  });

  it('gives every card a unique, well-formed id that starts with its topic prefix', () => {
    const ids = DECK.map((card) => card.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const card of DECK) {
      expect(isCardTopicId(card.topic), card.id).toBe(true);
      expect(isCardId(card.id), card.id).toBe(true);
      expect(card.id.startsWith(`${PREFIX.get(card.topic)}-`), card.id).toBe(true);
    }
  });

  it('gives every card a question, an answer and four distinct choices', () => {
    for (const card of DECK) {
      const texts = [card.question, card.answer, card.right, ...card.wrong];
      for (const text of texts) {
        expect(text.trim().length, card.id).toBeGreaterThan(0);
        expect(text, card.id).toBe(text.trim());
      }
      expect(card.wrong, card.id).toHaveLength(3);
      expect(new Set([card.right, ...card.wrong]).size, card.id).toBe(4);
      if (card.code !== undefined) {
        expect(card.code.trim().length, card.id).toBeGreaterThan(0);
        expect(card.code, card.id).not.toMatch(/\t/);
      }
    }
  });

  it('never repeats a question', () => {
    const questions = DECK.map((card) => `${card.question}\n${card.code ?? ''}`);
    expect(new Set(questions).size).toBe(questions.length);
  });
});
