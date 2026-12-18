import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { isCardId, type CardMark, type CardProgressResponse } from '@lp/shared';
import { isRecord, PracticeError } from '../practice/errors';
import { isErrno, writeJsonAtomic } from '../sessions/fsutil';
import { createKeyedQueue } from '../sessions/queue';

const FILE_VERSION = 1;
/** How many cards one progress file may hold (the deck is about 210; this stops a runaway client). */
export const MAX_CARD_MARKS = 2000;

export interface CardStore {
  /** The latest mark per card id; `{}` before the first save. Rejects with a 500 when the file is unreadable. */
  read(): Promise<CardProgressResponse>;
  /** Sets the one entry. Saves run one at a time, so overlapping saves never lose each other's entry. */
  save(cardId: string, mark: CardMark): Promise<void>;
}

function isMark(value: unknown): value is CardMark {
  return (
    isRecord(value) &&
    typeof value.correct === 'boolean' &&
    (value.mode === 'study' || value.mode === 'quiz') &&
    typeof value.at === 'string'
  );
}

/**
 * Progress lives in `<dir>/progress.json`: `{ "v": 1, "marks": { "<cardId>": { correct, mode, at } } }`.
 * Marks are held in a Map while they are handled, so no card id can ever reach `Object.prototype`.
 */
export function createCardStore(dir: string): CardStore {
  const file = path.join(dir, 'progress.json');
  const enqueue = createKeyedQueue();

  const unreadable = () =>
    new PracticeError(500, `Cannot read the cards progress file ${file}: fix it or delete it, then try again.`);

  async function load(): Promise<Map<string, CardMark>> {
    let text: string;
    try {
      text = await readFile(file, 'utf8');
    } catch (err) {
      if (isErrno(err, 'ENOENT')) return new Map();
      throw err;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw unreadable();
    }
    if (!isRecord(parsed) || parsed.v !== FILE_VERSION || !isRecord(parsed.marks)) throw unreadable();
    const marks = new Map<string, CardMark>();
    for (const [id, value] of Object.entries(parsed.marks)) {
      if (isCardId(id) && isMark(value)) marks.set(id, { correct: value.correct, mode: value.mode, at: value.at });
    }
    return marks;
  }

  return {
    async read() {
      return Object.fromEntries(await load());
    },

    save(cardId, mark) {
      return enqueue('progress', async () => {
        await mkdir(dir, { recursive: true });
        const marks = await load();
        if (!marks.has(cardId) && marks.size >= MAX_CARD_MARKS) throw new PracticeError(400, 'Too many cards');
        marks.set(cardId, { correct: mark.correct, mode: mark.mode, at: mark.at });
        await writeJsonAtomic(file, { v: FILE_VERSION, marks: Object.fromEntries(marks) });
      });
    },
  };
}
