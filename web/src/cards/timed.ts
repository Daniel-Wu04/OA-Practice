import { CARD_SUBJECTS, cardSubjectOf, isTrueFalseCard, type Card, type CardSubjectId } from '@lp/shared';
import { shuffle } from './round';

export const TIMED_QUESTIONS = 20;
export const TIMED_SECONDS = 20;
/** A card is quick to read when its question and four choices hold at most this many words. */
export const QUICK_MAX_WORDS = 50;
export const QUICK_MAX_CODE_LINES = 8;
/** How a 20-question round over the whole deck is split by subject. Sums to TIMED_QUESTIONS. */
export const TIMED_MIX: Record<CardSubjectId, number> = { dsa: 8, fundamentals: 6, ood: 4, 'system-design': 2 };
export type TimedScope = 'all' | CardSubjectId;

function wordCount(text: string): number {
  return text.split(/\s+/).filter((word) => word !== '').length;
}

/** A card that can be read and answered in 20 seconds: any true/false card, or a short one with a short snippet. */
export function isQuickCard(card: Card): boolean {
  if (isTrueFalseCard(card)) return true;
  const words = [card.question, card.right, ...card.wrong].reduce((sum, text) => sum + wordCount(text), 0);
  if (words > QUICK_MAX_WORDS) return false;
  // A trailing line break is not a line of code.
  return card.code === undefined || card.code.replace(/\n+$/, '').split('\n').length <= QUICK_MAX_CODE_LINES;
}

/** The quick cards of the whole deck or of one subject, in deck order. */
export function quickCards(deck: readonly Card[], scope: TimedScope): Card[] {
  return deck.filter((card) => isQuickCard(card) && (scope === 'all' || cardSubjectOf(card.topic) === scope));
}

/** The cards of one timed round: up to 20 quick cards, never a card twice. */
export function drawTimed(deck: readonly Card[], scope: TimedScope, rng: () => number): Card[] {
  if (scope !== 'all') return shuffle(quickCards(deck, scope), rng).slice(0, TIMED_QUESTIONS);

  const taken: Card[] = [];
  for (const subject of CARD_SUBJECTS) {
    taken.push(...shuffle(quickCards(deck, subject.id), rng).slice(0, TIMED_MIX[subject.id]));
  }
  if (taken.length < TIMED_QUESTIONS) {
    const takenIds = new Set(taken.map((card) => card.id));
    const rest = shuffle(
      quickCards(deck, 'all').filter((card) => !takenIds.has(card.id)),
      rng,
    );
    taken.push(...rest.slice(0, TIMED_QUESTIONS - taken.length));
  }
  return shuffle(taken, rng);
}

export function timedTitle(scope: TimedScope): string {
  if (scope === 'all') return 'Timed 20';
  return `Timed 20: ${CARD_SUBJECTS.find((subject) => subject.id === scope)?.title ?? scope}`;
}
