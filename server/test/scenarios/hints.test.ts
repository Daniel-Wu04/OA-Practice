import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseHints, readHintsFile } from '../../src/scenarios/hints';
import { makeTmp, removeTmpDirs } from './helpers';

afterEach(removeTmpDirs);

function validJson(): Record<string, any> {
  return {
    schemaVersion: 1,
    bugs: [
      {
        id: 'wrong-status',
        topic: 'rest-contracts',
        hints: ['Look at what a create call returns.', 'Check the POST route in src/app.js.', 'Send 201 instead of 200.'],
        tests: ['tests/tasks.test.js > creates a task and returns 201'],
      },
      {
        id: 'missing-title',
        topic: 'validation-guards',
        hints: ['What if the body has no title?', 'The POST route never checks the body.', 'Return 400 when title is missing.'],
        tests: ['tests/tasks.test.js > a', 'tests/tasks.test.js > b'],
      },
    ],
  };
}

describe('parseHints', () => {
  it('accepts a valid file and returns a clean copy', () => {
    const json = validJson();
    json.extra = 'ignored';
    json.bugs[0].note = 'ignored';
    const res = parseHints(json);
    expect(res).toEqual({ ok: true, hints: validJson() });
  });

  const broken: [string, (h: Record<string, any>) => void, RegExp][] = [
    ['wrong schemaVersion', (h) => (h.schemaVersion = 2), /schemaVersion/],
    ['missing bugs', (h) => delete h.bugs, /"bugs"/],
    ['empty bugs', (h) => (h.bugs = []), /"bugs".*non-empty/],
    ['bugs not an array', (h) => (h.bugs = {}), /"bugs"/],
    ['a bug that is not an object', (h) => (h.bugs[1] = 'x'), /bugs\[1\]/],
    ['a missing id', (h) => delete h.bugs[0].id, /bugs\[0\]\.id/],
    ['an id that is not kebab-case', (h) => (h.bugs[1].id = 'Missing_Title'), /bugs\[1\]\.id.*kebab.*Missing_Title/],
    ['a duplicate id', (h) => (h.bugs[1].id = 'wrong-status'), /bugs\[1\]\.id.*"wrong-status"/],
    ['an unknown topic', (h) => (h.bugs[1].topic = 'nope'), /"topic".*bugs\[1\] \("missing-title"\)/],
    ['the workflow topic', (h) => (h.bugs[0].topic = 'workflow'), /"topic".*bugs\[0\] \("wrong-status"\).*workflow/],
    ['two hints', (h) => h.bugs[0].hints.pop(), /"hints".*bugs\[0\] \("wrong-status"\).*exactly 3/],
    ['four hints', (h) => h.bugs[1].hints.push('more'), /"hints".*bugs\[1\] \("missing-title"\).*exactly 3/],
    ['hints not an array', (h) => (h.bugs[0].hints = 'a b c'), /"hints".*exactly 3/],
    ['a blank hint', (h) => (h.bugs[1].hints[2] = '   '), /"hints\[2\]".*bugs\[1\] \("missing-title"\)/],
    ['a hint that is not a string', (h) => (h.bugs[0].hints[0] = 5), /"hints\[0\]".*bugs\[0\]/],
    ['missing tests', (h) => delete h.bugs[0].tests, /"tests".*bugs\[0\] \("wrong-status"\).*non-empty/],
    ['empty tests', (h) => (h.bugs[1].tests = []), /"tests".*bugs\[1\] \("missing-title"\).*non-empty/],
    ['a blank test id', (h) => (h.bugs[0].tests = ['']), /"tests".*bugs\[0\].*non-empty strings/],
    ['a test id that is not a string', (h) => (h.bugs[0].tests = [4]), /"tests".*bugs\[0\].*non-empty strings/],
    ['a duplicate test id', (h) => (h.bugs[1].tests = ['a > b', 'a > b']), /"tests".*bugs\[1\] \("missing-title"\).*duplicate.*"a > b"/],
  ];

  it.each(broken)('rejects %s and names the bug and field', (_label, mutate, pattern) => {
    const json = validJson();
    mutate(json);
    const res = parseHints(json);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.problem).toMatch(pattern);
  });

  it('rejects non-objects', () => {
    for (const value of [null, 'text', 42, [], undefined]) {
      expect(parseHints(value).ok).toBe(false);
    }
  });

  it('allows the same test id under two different bugs', () => {
    const json = validJson();
    json.bugs[1].tests = [json.bugs[0].tests[0]];
    expect(parseHints(json).ok).toBe(true);
  });
});

describe('readHintsFile', () => {
  it('reports a missing file as not present', async () => {
    const dir = await makeTmp();
    expect(await readHintsFile(dir)).toEqual({ present: false });
  });

  it('parses a present file', async () => {
    const dir = await makeTmp();
    await fs.writeFile(path.join(dir, 'hints.json'), JSON.stringify(validJson()));
    expect(await readHintsFile(dir)).toEqual({ present: true, result: { ok: true, hints: validJson() } });
  });

  it('reports a JSON syntax error as a failed parse', async () => {
    const dir = await makeTmp();
    await fs.writeFile(path.join(dir, 'hints.json'), '{ not json');
    const read = await readHintsFile(dir);
    expect(read.present).toBe(true);
    if (read.present) {
      expect(read.result.ok).toBe(false);
      if (!read.result.ok) expect(read.result.problem).toMatch(/hints\.json is not valid JSON/);
    }
  });

  it('reports a schema problem as a failed parse', async () => {
    const dir = await makeTmp();
    await fs.writeFile(path.join(dir, 'hints.json'), JSON.stringify({ schemaVersion: 1, bugs: [] }));
    const read = await readHintsFile(dir);
    expect(read).toMatchObject({ present: true, result: { ok: false } });
  });
});
