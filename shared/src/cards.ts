/**
 * DSA theory cards (PLAN.md D60): one deck, practised as flip cards (Study) or multiple choice (Quiz).
 * The deck itself lives in `web/src/cards/deck/`; the server stores only the latest answer per card id.
 */

/** The deck's topics, in display order. A card id starts with its topic's `prefix` and a hyphen. */
export const CARD_TOPICS = [
  { id: 'big-o', prefix: 'bigo', title: 'Big-O and analysing code' },
  { id: 'arrays-strings', prefix: 'arr', title: 'Arrays and strings' },
  { id: 'lists-stacks-queues', prefix: 'lsq', title: 'Linked lists, stacks and queues' },
  { id: 'hash-tables', prefix: 'hash', title: 'Hash tables' },
  { id: 'trees-heaps', prefix: 'tree', title: 'Trees, BSTs, heaps and tries' },
  { id: 'graphs', prefix: 'graph', title: 'Graphs' },
  { id: 'sorting', prefix: 'sort', title: 'Sorting' },
  { id: 'searching', prefix: 'search', title: 'Searching' },
  { id: 'patterns', prefix: 'pat', title: 'Recursion, DP, greedy and patterns' },
] as const;
export type CardTopicId = (typeof CARD_TOPICS)[number]['id'];
export const CARD_TOPIC_IDS: readonly CardTopicId[] = CARD_TOPICS.map((t) => t.id);
export function isCardTopicId(x: unknown): x is CardTopicId {
  return typeof x === 'string' && (CARD_TOPIC_IDS as readonly string[]).includes(x);
}

/** Lower-case words joined by hyphens, at least two words (`sort-quick-worst`), at most 64 characters. */
export const CARD_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;
export const CARD_ID_MAX_CHARS = 64;
export function isCardId(x: unknown): x is string {
  return typeof x === 'string' && x.length <= CARD_ID_MAX_CHARS && CARD_ID_PATTERN.test(x);
}

/** One card. All text is plain text (line breaks kept); nothing here is markdown or HTML. */
export interface Card {
  id: string;
  topic: CardTopicId;
  question: string;
  /** Preformatted block shown under the question: a short Python snippet, or a small diagram. */
  code?: string;
  /** Study mode: shown after "Show answer". Quiz mode: shown as the explanation after "Check". */
  answer: string;
  /** Quiz mode: the correct choice. */
  right: string;
  /** Quiz mode: the three wrong choices. The four choices are shuffled when shown. */
  wrong: [string, string, string];
}

export type CardMode = 'study' | 'quiz';

/** The latest answer given to a card, in either mode. A card is "known" when `correct` is true. */
export interface CardMark {
  correct: boolean;
  mode: CardMode;
  /** ISO 8601, server clock. */
  at: string;
}

/** `GET /api/cards/progress`: the latest mark per card id. A card never answered has no entry. */
export type CardProgressResponse = Record<string, CardMark>;

/** `PUT /api/cards/progress/:cardId`. */
export interface SaveCardAnswerRequest {
  mode: CardMode;
  correct: boolean;
}
export type SaveCardAnswerResponse = CardMark;
