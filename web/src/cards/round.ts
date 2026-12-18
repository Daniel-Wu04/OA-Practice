import {
  CARD_SUBJECTS,
  CARD_TOPICS,
  cardSubjectOf,
  isCardSubjectId,
  isTrueFalseCard,
  type Card,
  type CardProgressResponse,
} from '@lp/shared';
import type { CardScope } from '../routes/navigate';

/** Fisher–Yates on a copy. `rng` returns a number in [0, 1), like Math.random. */
export function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}

/** True when the card has its own mark and the latest answer was right (own-property: `constructor` is safe). */
export function isKnown(progress: CardProgressResponse, cardId: string): boolean {
  return Object.hasOwn(progress, cardId) && progress[cardId]?.correct === true;
}

function isMissed(progress: CardProgressResponse, cardId: string): boolean {
  return Object.hasOwn(progress, cardId) && progress[cardId]?.correct === false;
}

/** The cards a scope holds, in deck order. `missed` is the cards whose latest answer was wrong. */
export function cardsForScope(deck: readonly Card[], scope: CardScope, progress: CardProgressResponse): Card[] {
  if (scope === 'all') return [...deck];
  if (scope === 'missed') return deck.filter((card) => isMissed(progress, card.id));
  if (isCardSubjectId(scope)) return deck.filter((card) => cardSubjectOf(card.topic) === scope);
  return deck.filter((card) => card.topic === scope);
}

export function scopeTitle(scope: CardScope): string {
  if (scope === 'all') return 'All topics';
  if (scope === 'missed') return 'Missed cards';
  if (isCardSubjectId(scope)) return CARD_SUBJECTS.find((subject) => subject.id === scope)?.title ?? scope;
  return CARD_TOPICS.find((topic) => topic.id === scope)?.title ?? scope;
}

/** The right answer and the three wrong ones, shuffled. A true/false card is always True, then False (rng unused). */
export function quizChoices(card: Card, rng: () => number): string[] {
  if (isTrueFalseCard(card)) return ['True', 'False'];
  return shuffle([card.right, ...card.wrong], rng);
}

export interface StudyState {
  /** The card to show is `queue[0]`; a missed card goes to the back. */
  queue: Card[];
  total: number;
  /** Cards finished (marked Got it). */
  done: number;
  /** Cards finished without ever being marked Missed in this round. */
  firstTry: number;
  missedIds: string[];
}

export function startStudy(cards: readonly Card[], rng: () => number): StudyState {
  return { queue: shuffle(cards, rng), total: cards.length, done: 0, firstTry: 0, missedIds: [] };
}

/** Marks `queue[0]`: Got it drops it, Missed sends it to the back. Returns a new state (an empty queue as is). */
export function markStudy(state: StudyState, correct: boolean): StudyState {
  const [current, ...rest] = state.queue;
  if (current === undefined) return state;
  const alreadyMissed = state.missedIds.includes(current.id);
  if (correct) {
    return { ...state, queue: rest, done: state.done + 1, firstTry: state.firstTry + (alreadyMissed ? 0 : 1) };
  }
  return {
    ...state,
    queue: [...rest, current],
    missedIds: alreadyMissed ? state.missedIds : [...state.missedIds, current.id],
  };
}

/** Inputs that take no typing: after a mouse click on a quiz choice the focus sits on its radio, and the keys must still work. */
const NON_TYPING_INPUTS = ['radio', 'checkbox', 'button'];

/** The round shortcuts leave keys alone when the event comes from a field you type in: a text input, textarea or select. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !NON_TYPING_INPUTS.includes(target.type);
  return ['TEXTAREA', 'SELECT'].includes(target.tagName);
}
