import { describe, expect, it } from 'vitest';
import { NOTES, NOTE_GROUPS, findNote } from './notes';

const EXPECTED_IDS = [
  'ood-round-method',
  'system-design-method',
  'lru-cache',
  'moving-average',
  'latest-quote-store',
  'bounded-blocking-queue',
  'animal-shelter',
  'parking-lot',
  'url-shortener',
  'rate-limiter',
];

/** The lines of a body that are not inside a fenced code block (the fence lines themselves are left out). */
function proseLines(body: string): string[] {
  const lines: string[] = [];
  let inFence = false;
  for (const line of body.split('\n')) {
    if (line.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) lines.push(line);
  }
  return lines;
}

describe('NOTES', () => {
  it('lists the ten notes, in order', () => {
    expect(NOTES.map((note) => note.id)).toEqual(EXPECTED_IDS);
  });

  it('has unique ids made of lower-case words joined by hyphens', () => {
    const ids = NOTES.map((note) => note.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it('gives every note a known group, a title, a summary and a body', () => {
    const groupIds: string[] = NOTE_GROUPS.map((group) => group.id);
    for (const note of NOTES) {
      expect(groupIds, note.id).toContain(note.group);
      expect(note.title.trim(), `${note.id} title`).not.toBe('');
      expect(note.summary.trim(), `${note.id} summary`).not.toBe('');
      expect(note.body.trim(), `${note.id} body`).not.toBe('');
    }
  });

  it('registers every file in content/', () => {
    const files = Object.keys(import.meta.glob('./content/*.md'));
    expect(files.sort()).toEqual(NOTES.map((note) => `./content/${note.id}.md`).sort());
  });
});

describe.each(NOTES.map((note) => [note.id, note.body] as const))('the body of %s', (_id, body) => {
  it('has at least three level-2 sections', () => {
    const sections = body.split('\n').filter((line) => line.startsWith('## '));
    expect(sections.length).toBeGreaterThanOrEqual(3);
  });

  it('has no top-level heading and no table outside code blocks', () => {
    const prose = proseLines(body);
    expect(prose.filter((line) => line.startsWith('# '))).toEqual([]);
    expect(prose.filter((line) => line.startsWith('|'))).toEqual([]);
  });

  it('closes every fenced code block', () => {
    const fences = body.split('\n').filter((line) => line.startsWith('```'));
    expect(fences.length % 2).toBe(0);
  });
});

describe('findNote', () => {
  it('returns the note for a known id', () => {
    expect(findNote('lru-cache')).toBe(NOTES.find((note) => note.id === 'lru-cache'));
    expect(findNote('lru-cache')?.title).toBe('LRU cache');
  });

  it('returns undefined for an unknown id and for an inherited property name', () => {
    expect(findNote('no-such-note')).toBeUndefined();
    expect(findNote('constructor')).toBeUndefined();
  });
});
