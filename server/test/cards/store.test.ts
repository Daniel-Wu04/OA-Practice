import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { CardMark } from '@lp/shared';
import { createCardStore, MAX_CARD_MARKS } from '../../src/cards/store';
import { PracticeError } from '../../src/practice/errors';

const tmpDirs: string[] = [];
afterAll(async () => {
  await Promise.all(tmpDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })));
});

/** A store on a `cards` folder that does not exist yet (the store creates it on the first save). */
async function makeStore() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'lp-cards-test-'));
  tmpDirs.push(root);
  const dir = path.join(root, 'cards');
  return { dir, file: path.join(dir, 'progress.json'), store: createCardStore(dir) };
}

const mark = (correct: boolean, mode: CardMark['mode'] = 'study', at = '2026-12-01T10:00:00.000Z'): CardMark => ({
  correct,
  mode,
  at,
});

async function writeRaw(dir: string, file: string, content: unknown): Promise<string> {
  await fs.mkdir(dir, { recursive: true });
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  await fs.writeFile(file, text);
  return text;
}

describe('card store: read and save', () => {
  it('reads {} when there is no file', async () => {
    const { store } = await makeStore();
    await expect(store.read()).resolves.toEqual({});
  });

  it('saves and reads back, in the documented file format', async () => {
    const { store, file } = await makeStore();
    await store.save('sort-quick', mark(true, 'quiz'));
    await expect(store.read()).resolves.toEqual({ 'sort-quick': mark(true, 'quiz') });
    const onDisk: unknown = JSON.parse(await fs.readFile(file, 'utf8'));
    expect(onDisk).toEqual({ v: 1, marks: { 'sort-quick': mark(true, 'quiz') } });
  });

  it('replaces the mark when a card is saved again, and keeps the other cards', async () => {
    const { store } = await makeStore();
    await store.save('sort-quick', mark(false));
    await store.save('sort-merge', mark(true));
    await store.save('sort-quick', mark(true, 'quiz', '2026-12-02T10:00:00.000Z'));
    await expect(store.read()).resolves.toEqual({
      'sort-quick': mark(true, 'quiz', '2026-12-02T10:00:00.000Z'),
      'sort-merge': mark(true),
    });
  });

  it('keeps every entry when 20 saves start together', async () => {
    const { store } = await makeStore();
    const ids = Array.from({ length: 20 }, (_, i) => `sort-card${i}`);
    await Promise.all(ids.map((id, i) => store.save(id, mark(i % 2 === 0))));
    const marks = await store.read();
    expect(Object.keys(marks).sort()).toEqual([...ids].sort());
    expect(marks['sort-card3']).toEqual(mark(false));
    expect(marks['sort-card4']).toEqual(mark(true));
  });

  it('does not let a failed save block the next one', async () => {
    const { store, dir, file } = await makeStore();
    await writeRaw(dir, file, 'not json');
    await expect(store.save('sort-quick', mark(true))).rejects.toMatchObject({ status: 500 });
    await fs.rm(file);
    await store.save('sort-quick', mark(true));
    await expect(store.read()).resolves.toEqual({ 'sort-quick': mark(true) });
  });
});

describe('card store: a file it cannot use', () => {
  const bad: [string, unknown][] = [
    ['text that is not JSON', '{ nope'],
    ['an empty file', ''],
    ['JSON that is not an object', '[]'],
    ['a different version', { v: 2, marks: {} }],
    ['no version', { marks: {} }],
    ['marks that is not an object', { v: 1, marks: [] }],
    ['no marks', { v: 1 }],
  ];

  it.each(bad)('rejects read and save with a 500 for %s, and leaves the bytes alone', async (_name, content) => {
    const { store, dir, file } = await makeStore();
    const bytes = await writeRaw(dir, file, content);

    const readError = await store.read().catch((e: unknown) => e);
    expect(readError).toBeInstanceOf(PracticeError);
    expect(readError).toMatchObject({ status: 500 });
    expect((readError as Error).message).toContain(file);
    expect((readError as Error).message).toMatch(/fix it or delete it/);

    await expect(store.save('sort-quick', mark(true))).rejects.toMatchObject({ status: 500 });
    expect(await fs.readFile(file, 'utf8')).toBe(bytes);
  });
});

describe('card store: entries it leaves out', () => {
  it('drops entries with a bad key or a bad value', async () => {
    const { store, dir, file } = await makeStore();
    await writeRaw(dir, file, {
      v: 1,
      marks: {
        'sort-quick': mark(true),
        'Sort-Quick': mark(true),
        sort_merge: mark(true),
        single: mark(true),
        'sort-nocorrect': { mode: 'study', at: 'x' },
        'sort-badcorrect': { correct: 'yes', mode: 'study', at: 'x' },
        'sort-badmode': { correct: true, mode: 'flip', at: 'x' },
        'sort-noat': { correct: true, mode: 'study' },
        'sort-badat': { correct: true, mode: 'study', at: 5 },
        'sort-null': null,
        'sort-array': [],
        'sort-string': 'known',
      },
    });
    await expect(store.read()).resolves.toEqual({ 'sort-quick': mark(true) });
  });

  it('ignores extra fields on an entry, and writes the cleaned file on the next save', async () => {
    const { store, dir, file } = await makeStore();
    await writeRaw(dir, file, {
      v: 1,
      marks: { 'sort-quick': { ...mark(true), extra: 1 }, 'bad key': mark(true) },
    });
    await expect(store.read()).resolves.toEqual({ 'sort-quick': mark(true) });
    await store.save('sort-merge', mark(false));
    const onDisk = JSON.parse(await fs.readFile(file, 'utf8')) as { marks: Record<string, unknown> };
    expect(onDisk.marks).toEqual({ 'sort-quick': mark(true), 'sort-merge': mark(false) });
  });
});

describe('card store: prototype safety', () => {
  it('never lets a key reach Object.prototype', async () => {
    const { store, dir, file } = await makeStore();
    await writeRaw(
      dir,
      file,
      [
        '{"v":1,"marks":{',
        '"__proto__":{"correct":true,"mode":"study","at":"x"},',
        '"constructor":{"correct":true,"mode":"study","at":"x"}}}',
      ].join(''),
    );
    const marks = await store.read();
    expect(Object.keys(marks)).toEqual([]);
    expect(Object.getPrototypeOf(marks)).toBe(Object.prototype);

    await store.save('__proto__', mark(true));
    await store.save('constructor', mark(true));
    await store.save('sort-quick', mark(true));
    expect(Object.prototype).not.toHaveProperty('correct');
    expect(({} as Record<string, unknown>).correct).toBeUndefined();
    expect(Object.keys(await store.read())).toEqual(['sort-quick']);
  });
});

describe('card store: the size limit', () => {
  async function fullFile() {
    const test = await makeStore();
    const marks: Record<string, CardMark> = {};
    for (let i = 0; i < MAX_CARD_MARKS; i++) marks[`sort-card${i}`] = mark(true);
    await writeRaw(test.dir, test.file, { v: 1, marks });
    return test;
  }

  it('is 2000 entries', () => {
    expect(MAX_CARD_MARKS).toBe(2000);
  });

  it('rejects a new id with a 400 when the file already holds 2000 entries', async () => {
    const { store, file } = await fullFile();
    const bytes = await fs.readFile(file, 'utf8');
    await expect(store.save('sort-new', mark(true))).rejects.toMatchObject({ status: 400, message: 'Too many cards' });
    expect(await fs.readFile(file, 'utf8')).toBe(bytes);
  });

  it('still saves an id that is already in the file', async () => {
    const { store } = await fullFile();
    await store.save('sort-card7', mark(false, 'quiz'));
    const marks = await store.read();
    expect(Object.keys(marks)).toHaveLength(MAX_CARD_MARKS);
    expect(marks['sort-card7']).toEqual(mark(false, 'quiz'));
  });
});
