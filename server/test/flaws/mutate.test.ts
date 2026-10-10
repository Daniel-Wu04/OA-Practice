import { MUTATION_OPERATORS } from '@lp/shared';
import { describe, expect, it } from 'vitest';
import { createRng, mutateCode } from '../../src/junior/flaws/index';

/** An rng that returns the given values in order, then repeats the last one. */
function scripted(...values: number[]): () => number {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)] ?? 0;
}

const first = () => 0;

describe('mutateCode operators (single site)', () => {
  it.each([
    ['a <= b', 'a < b', '<=', '<'],
    ['a < b', 'a <= b', '<', '<='],
    ['a >= b', 'a > b', '>=', '>'],
    ['a > b', 'a >= b', '>', '>='],
    ['a === b', 'a !== b', '===', '!=='],
    ['a !== b', 'a === b', '!==', '==='],
    ['a == b', 'a != b', '==', '!='],
    ['a != b', 'a == b', '!=', '=='],
  ])('flip-comparison: %s', (input, expected, from, to) => {
    const code = `  const ok = ${input};`;
    const result = mutateCode(code, first);
    expect(result).toEqual({
      code: `  const ok = ${expected};`,
      operator: 'flip-comparison',
      originalLine: code,
      mutatedLine: `  const ok = ${expected};`,
      description: `flipped \`${from}\` to \`${to}\``,
    });
  });

  it('off-by-one: sole index goes up when rng < 0.5 and down otherwise', () => {
    const code = 'const x = items[3];';
    expect(mutateCode(code, scripted(0, 0.2))).toMatchObject({
      operator: 'off-by-one',
      mutatedLine: 'const x = items[4];',
      description: 'changed `3` to `4` (off by one)',
    });
    expect(mutateCode(code, scripted(0, 0.7))?.mutatedLine).toBe('const x = items[2];');
  });

  it('off-by-one: 0 always goes up, never negative', () => {
    expect(mutateCode('const x = items[0];', scripted(0, 0.9))?.mutatedLine).toBe('const x = items[1];');
  });

  it('off-by-one: a comparison operand (picked after the `>`)', () => {
    // Sites in position order: the `>` flip, then the literal `5`.
    const code = 'while (n > 5) work();';
    expect(mutateCode(code, scripted(0.99, 0.2))?.mutatedLine).toBe('while (n > 6) work();');
    expect(mutateCode(code, scripted(0.99, 0.8))?.mutatedLine).toBe('while (n > 4) work();');
  });

  it('off-by-one: a literal on the left of the comparison counts too', () => {
    // Sites: the literal `10`, then the `<`.
    expect(mutateCode('if (10 < n) go();', scripted(0, 0.1))?.mutatedLine).toBe('if (11 < n) go();');
  });

  it('off-by-one: Number(…) and parseInt(…) get + 1', () => {
    expect(mutateCode('const id = Number(req.params.id);', first)).toMatchObject({
      operator: 'off-by-one',
      mutatedLine: 'const id = Number(req.params.id) + 1;',
      description: 'changed `Number(req.params.id)` to `Number(req.params.id) + 1` (off by one)',
    });
    expect(mutateCode('const n = parseInt(String(foo(1)), 10);', first)?.mutatedLine).toBe(
      'const n = parseInt(String(foo(1)), 10) + 1;',
    );
  });

  it('off-by-one: skips Number(…) that is followed by a member access or call', () => {
    expect(mutateCode('const s = Number(x).toFixed(2);', first)).toBeNull();
    expect(mutateCode('const d = parseInt(x)[i];', first)).toBeNull();
  });

  it.each([
    [200, 201],
    [201, 200],
    [204, 200],
    [400, 422],
    [401, 403],
    [403, 401],
    [404, 400],
    [409, 400],
    [422, 400],
    [500, 503],
  ])('swap-status-code: .status(%i) -> %i', (from, to) => {
    expect(mutateCode(`  res.status(${from}).send('x');`, first)).toMatchObject({
      operator: 'swap-status-code',
      originalLine: `  res.status(${from}).send('x');`,
      mutatedLine: `  res.status(${to}).send('x');`,
      description: `changed status code \`${from}\` to \`${to}\``,
    });
  });

  it('swap-status-code: sendStatus works', () => {
    expect(mutateCode('res.sendStatus(204);', first)?.mutatedLine).toBe('res.sendStatus(200);');
  });

  it('drop-await removes the keyword and one space', () => {
    expect(mutateCode('  const rows = await db.query(sql);', first)).toEqual({
      code: '  const rows = db.query(sql);',
      operator: 'drop-await',
      originalLine: '  const rows = await db.query(sql);',
      mutatedLine: '  const rows = db.query(sql);',
      description: 'removed `await`',
    });
  });

  it('invert-condition toggles the `!`', () => {
    expect(mutateCode('  if (task) return;', first)).toMatchObject({
      operator: 'invert-condition',
      mutatedLine: '  if (!task) return;',
      description: 'inverted condition `if (task)` to `if (!task)`',
    });
    expect(mutateCode('  if (!task) {', first)?.mutatedLine).toBe('  if (task) {');
    expect(mutateCode('if (req.user.isAdmin) {', first)?.mutatedLine).toBe('if (!req.user.isAdmin) {');
    expect(mutateCode('} else if (!user.isAdmin) {', first)?.mutatedLine).toBe('} else if (user.isAdmin) {');
  });

  it('swap-logical swaps && and ||', () => {
    expect(mutateCode('const ok = a && b;', first)).toMatchObject({
      operator: 'swap-logical',
      mutatedLine: 'const ok = a || b;',
      description: 'swapped `&&` to `||`',
    });
    expect(mutateCode('const ok = a || b;', first)?.mutatedLine).toBe('const ok = a && b;');
  });

  it('picks the site with sites[floor(rng * n)]', () => {
    const code = 'const ok = a && b || c;';
    expect(mutateCode(code, scripted(0))?.mutatedLine).toBe('const ok = a || b || c;');
    expect(mutateCode(code, scripted(0.5))?.mutatedLine).toBe('const ok = a && b && c;');
  });
});

describe('mutateCode exclusions', () => {
  it.each([
    ["a single-quoted string", "const s = 'a < b';"],
    ['a double-quoted string', 'const s = "x === y";'],
    ['a template literal interpolation', 'const s = `${a < b}`;'],
    ['a nested template in an interpolation', 'const s = `a ${`b ${c && d}`} e`;'],
    ['a line comment', '// if (x) return'],
    ['a trailing line comment', 'const a = b; // x && y'],
    ['a block comment', '/* a && b */'],
    ['a multi-line block comment', '/*\n if (x) {\n   await y\n */'],
    ['a string with an escaped quote', "const s = 'it\\'s a < b';"],
    ['an arrow', 'const f = x => x;'],
    ['a left shift', 'const y = a << 2;'],
    ['a right shift', 'const y = a >> 2;'],
    ['an unsigned right shift', 'const y = a >>> 2;'],
    ['a generic type', 'const xs: Array<string> = [];'],
    ['nested generics', 'const m: Map<string, Array<number>> = new Map();'],
    ['nullish coalescing', 'const v = a ?? b;'],
    ['a status call inside a string', "const s = 'res.status(404)';"],
    ['an await inside a string', "const s = 'await foo()';"],
    ['an unrelated status code', 'res.status(418).end();'],
    ['a literal that is not a comparison operand or sole index', 'const n = 5;'],
    ['no operators at all', "const x = 'hello';"],
    ['an empty string', ''],
  ])('finds no site in %s', (_name, code) => {
    expect(mutateCode(code, first)).toBeNull();
  });

  it('does not treat a float as an integer literal', () => {
    // Only the `<` is a site, so even an rng near 1 lands on it and `1.5` stays put.
    expect(mutateCode('if (x < 1.5) go();', scripted(0.99))?.mutatedLine).toBe('if (x <= 1.5) go();');
  });

  it('does not call rng when there is no site', () => {
    let calls = 0;
    mutateCode("const x = 'hello';", () => (calls++, 0));
    expect(calls).toBe(0);
  });

  it('mutates real code that follows an excluded region', () => {
    const code = "const s = 'a < b'; // x && y\nif (n >= 3) go();";
    const result = mutateCode(code, first);
    expect(result?.operator).toBe('flip-comparison');
    expect(result?.originalLine).toBe('if (n >= 3) go();');
    expect(result?.mutatedLine).toBe('if (n > 3) go();');
  });

  it('skips `a ?? b` but still finds && next to it', () => {
    expect(mutateCode('const v = (a ?? b) && c;', first)?.mutatedLine).toBe('const v = (a ?? b) || c;');
  });
});

describe('mutateCode on a realistic handler', () => {
  const handler = [
    "router.post('/tasks/:id/complete', async (req, res) => {",
    '  const id = Number(req.params.id);',
    '  const task = await store.find(id);',
    '  if (!task) {',
    "    return res.status(404).json({ error: 'not found' });",
    '  }',
    '  if (task.done && req.user.isAdmin) {',
    "    return res.status(409).json({ error: 'already done' });",
    '  }',
    '  if (task.items.length > 0 && task.items[0].pending) {',
    '    task.pending = task.items.length - 1;',
    '  }',
    '  await store.save(task);',
    '  res.status(200).json(task);',
    '});',
  ].join('\n');

  it('changes exactly one line, for 200 seeds', () => {
    const original = handler.split('\n');
    const operators = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      const result = mutateCode(handler, createRng(seed));
      expect(result).not.toBeNull();
      if (!result) continue;
      operators.add(result.operator);
      const mutated = result.code.split('\n');
      expect(mutated).toHaveLength(original.length);
      const diff = original.flatMap((line, i) => (line === mutated[i] ? [] : [i]));
      expect(diff).toHaveLength(1);
      const at = diff[0] ?? -1;
      expect(result.originalLine).toBe(original[at]);
      expect(result.mutatedLine).toBe(mutated[at]);
      expect(result.mutatedLine).not.toBe(result.originalLine);
      expect(result.description).toMatch(/`/);
    }
    // Over 200 seeds every operator should have been picked at least once.
    expect([...operators].sort()).toEqual([...MUTATION_OPERATORS].sort());
  });

  it('is deterministic for a given seed', () => {
    expect(mutateCode(handler, createRng(5))).toEqual(mutateCode(handler, createRng(5)));
  });
});
