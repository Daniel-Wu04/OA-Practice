import oodRoundMethod from './content/ood-round-method.md?raw';
import systemDesignMethod from './content/system-design-method.md?raw';
import lruCache from './content/lru-cache.md?raw';
import movingAverage from './content/moving-average.md?raw';
import latestQuoteStore from './content/latest-quote-store.md?raw';
import boundedBlockingQueue from './content/bounded-blocking-queue.md?raw';
import animalShelter from './content/animal-shelter.md?raw';
import parkingLot from './content/parking-lot.md?raw';
import urlShortener from './content/url-shortener.md?raw';
import rateLimiter from './content/rate-limiter.md?raw';

/** The groups on the Design notes page, in the order they are listed. */
export const NOTE_GROUPS = [
  { id: 'method', title: 'How to run a round' },
  { id: 'class-design', title: 'Class design' },
  { id: 'system-design', title: 'System design' },
] as const;
export type NoteGroupId = (typeof NOTE_GROUPS)[number]['id'];

export interface Note {
  /** The address part (`#/notes/<id>`) and the content file name: lower-case words joined by hyphens. */
  id: string;
  group: NoteGroupId;
  title: string;
  /** One line shown under the title in the list. */
  summary: string;
  /** Markdown, from `content/<id>.md`. */
  body: string;
}

export const NOTES: readonly Note[] = [
  {
    id: 'ood-round-method',
    group: 'method',
    title: 'How to run an object-oriented design round',
    summary: 'Six steps, a time plan, and where behaviour belongs.',
    body: oodRoundMethod,
  },
  {
    id: 'system-design-method',
    group: 'method',
    title: 'How to run a system design round',
    summary: 'Six steps, numbers worth remembering, and what each building block is for.',
    body: systemDesignMethod,
  },
  {
    id: 'lru-cache',
    group: 'class-design',
    title: 'LRU cache',
    summary: 'A hash map plus a doubly linked list: get and put in O(1).',
    body: lruCache,
  },
  {
    id: 'moving-average',
    group: 'class-design',
    title: 'Moving average over a fixed window',
    summary: 'A queue and a running sum: O(1) per number.',
    body: movingAverage,
  },
  {
    id: 'latest-quote-store',
    group: 'class-design',
    title: 'Latest value per key, and the value at a time',
    summary: 'A history per key in time order, read with binary search.',
    body: latestQuoteStore,
  },
  {
    id: 'bounded-blocking-queue',
    group: 'class-design',
    title: 'Bounded blocking queue (producer and consumer)',
    summary: 'One lock, two conditions, and a clean shutdown.',
    body: boundedBlockingQueue,
  },
  {
    id: 'animal-shelter',
    group: 'class-design',
    title: 'Animal shelter: adopt the oldest',
    summary: 'A queue per species and one arrival counter.',
    body: animalShelter,
  },
  {
    id: 'parking-lot',
    group: 'class-design',
    title: 'Parking lot',
    summary: 'Levels, spots, tickets, and who owns finding a spot.',
    body: parkingLot,
  },
  {
    id: 'url-shortener',
    group: 'system-design',
    title: 'URL shortener',
    summary: 'Base-62 codes, a key-value lookup and a cache for redirects.',
    body: urlShortener,
  },
  {
    id: 'rate-limiter',
    group: 'system-design',
    title: 'Rate limiter',
    summary: 'The token bucket, and making it work across servers.',
    body: rateLimiter,
  },
];

export function findNote(id: string): Note | undefined {
  return NOTES.find((note) => note.id === id);
}
