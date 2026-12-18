/**
 * Theory cards (PLAN.md D60 to D62): one deck in four subjects (DSA, object-oriented design, software
 * fundamentals, system design), practised as flip cards (Study), multiple choice (Quiz) or a timed round.
 * The deck itself lives in `web/src/cards/deck/`; the server stores only the latest answer per card id.
 */

/** The deck's subjects, in display order. A subject id is never a topic id, `all` or `missed`. */
export const CARD_SUBJECTS = [
  { id: 'dsa', title: 'DSA' },
  { id: 'ood', title: 'Object-oriented design' },
  { id: 'fundamentals', title: 'Software fundamentals' },
  { id: 'system-design', title: 'System design' },
] as const;
export type CardSubjectId = (typeof CARD_SUBJECTS)[number]['id'];
export const CARD_SUBJECT_IDS: readonly CardSubjectId[] = CARD_SUBJECTS.map((s) => s.id);
export function isCardSubjectId(x: unknown): x is CardSubjectId {
  return typeof x === 'string' && (CARD_SUBJECT_IDS as readonly string[]).includes(x);
}

/**
 * The deck's topics, in display order: a subject's topics sit together, in CARD_SUBJECTS order.
 * A card id starts with its topic's `prefix` and a hyphen.
 */
export const CARD_TOPICS = [
  { id: 'big-o', subject: 'dsa', prefix: 'bigo', title: 'Big-O and analysing code' },
  { id: 'arrays-strings', subject: 'dsa', prefix: 'arr', title: 'Arrays and strings' },
  { id: 'lists-stacks-queues', subject: 'dsa', prefix: 'lsq', title: 'Linked lists, stacks and queues' },
  { id: 'hash-tables', subject: 'dsa', prefix: 'hash', title: 'Hash tables' },
  { id: 'trees-heaps', subject: 'dsa', prefix: 'tree', title: 'Trees, BSTs, heaps and tries' },
  { id: 'graphs', subject: 'dsa', prefix: 'graph', title: 'Graphs' },
  { id: 'sorting', subject: 'dsa', prefix: 'sort', title: 'Sorting' },
  { id: 'searching', subject: 'dsa', prefix: 'search', title: 'Searching' },
  { id: 'patterns', subject: 'dsa', prefix: 'pat', title: 'Recursion, DP, greedy and patterns' },
  { id: 'oop-basics', subject: 'ood', prefix: 'oop', title: 'OOP basics' },
  { id: 'design-principles', subject: 'ood', prefix: 'prin', title: 'SOLID and design principles' },
  { id: 'design-patterns', subject: 'ood', prefix: 'ptn', title: 'Design patterns' },
  { id: 'design-problems', subject: 'ood', prefix: 'ood', title: 'Classic design problems' },
  { id: 'concurrency', subject: 'fundamentals', prefix: 'conc', title: 'Concurrency' },
  { id: 'memory-machine', subject: 'fundamentals', prefix: 'mem', title: 'Memory and the machine' },
  { id: 'networking', subject: 'fundamentals', prefix: 'net', title: 'Networking and the web' },
  { id: 'software-engineering', subject: 'fundamentals', prefix: 'swe', title: 'General software engineering' },
  { id: 'sd-building-blocks', subject: 'system-design', prefix: 'sdb', title: 'Building blocks' },
  { id: 'sd-data', subject: 'system-design', prefix: 'sdd', title: 'Data storage' },
  { id: 'sd-scaling', subject: 'system-design', prefix: 'sds', title: 'Scaling, reliability and estimation' },
  { id: 'sd-scenarios', subject: 'system-design', prefix: 'sdx', title: 'Trade-off scenarios and classic designs' },
] as const satisfies readonly { id: string; subject: CardSubjectId; prefix: string; title: string }[];
export type CardTopicId = (typeof CARD_TOPICS)[number]['id'];
export const CARD_TOPIC_IDS: readonly CardTopicId[] = CARD_TOPICS.map((t) => t.id);
export function isCardTopicId(x: unknown): x is CardTopicId {
  return typeof x === 'string' && (CARD_TOPIC_IDS as readonly string[]).includes(x);
}
/** The subject a topic belongs to. */
export function cardSubjectOf(topic: CardTopicId): CardSubjectId {
  return CARD_TOPICS.find((t) => t.id === topic)!.subject;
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
  /** Preformatted block shown under the question: a short Python or pseudocode snippet, or a small diagram. */
  code?: string;
  /** Study mode: shown after "Show answer". Quiz mode: shown as the explanation after "Check". */
  answer: string;
  /** Quiz mode: the correct choice. */
  right: string;
  /**
   * Quiz mode: the three wrong choices; the four choices are shuffled when shown.
   * A true/false card has one wrong choice instead: `right` is 'True' or 'False', `wrong[0]` is the other,
   * and the two are always shown as True, then False.
   */
  wrong: [string, string, string] | [string];
}

/** True for a true/false card (one wrong choice). */
export function isTrueFalseCard(card: Card): boolean {
  return card.wrong.length === 1;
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
