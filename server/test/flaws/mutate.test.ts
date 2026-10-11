import { MUTATION_OPERATORS, type MutationOperator } from '@lp/shared';
import { describe, expect, it } from 'vitest';
import { createRng, mutateCode, type MutationResult } from '../../src/junior/flaws/index';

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
    '  if (!req.body || !req.body.title) return res.status(400).end();',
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

  // A small Jest file: the only place `weaken-assertion` can apply.
  const specFile = [
    "describe('POST /tasks', () => {",
    "  it('creates a task', async () => {",
    "    const res = await post(app, { title: 'write tests' });",
    '    expect(res.status).toBe(201);',
    '    expect(res.body).toHaveLength(2);',
    '  });',
    '});',
  ].join('\n');

  it('changes exactly one line, for 200 seeds, and reaches every operator across both fixtures', () => {
    const operators = new Set<string>();
    for (const fixture of [handler, specFile]) {
      const original = fixture.split('\n');
      for (let seed = 0; seed < 200; seed++) {
        const result = mutateCode(fixture, createRng(seed));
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
    }
    // Over 200 seeds every operator should have been picked at least once.
    expect([...operators].sort()).toEqual([...MUTATION_OPERATORS].sort());
  });

  it('is deterministic for a given seed', () => {
    expect(mutateCode(handler, createRng(5))).toEqual(mutateCode(handler, createRng(5)));
  });
});

/**
 * Every distinct mutation `mutateCode` can make of `operator`, in site order: the rng is swept over
 * 0, 1/64, 2/64, … so each site (there are far fewer than 64) is picked at least once.
 */
function mutationsOf(
  operator: MutationOperator,
  code: string,
  knownCode: readonly string[] = [],
): MutationResult[] {
  const seen = new Map<string, MutationResult>();
  for (let k = 0; k < 64; k++) {
    const result = mutateCode(code, () => k / 64, knownCode);
    if (result && result.operator === operator && !seen.has(result.code)) seen.set(result.code, result);
  }
  return [...seen.values()];
}

const lines = (results: MutationResult[]) => results.map((r) => r.mutatedLine);

describe('drop-guard (A): early-exit || guard', () => {
  it('inline return: each operand is a site, with its joiner and spaces', () => {
    const code = '  if (!title || title.length > 200) return res.status(400).json(err);';
    const results = mutationsOf('drop-guard', code);
    expect(results.map((r) => [r.mutatedLine, r.description])).toEqual([
      ['  if (title.length > 200) return res.status(400).json(err);', 'dropped `!title` from a guard'],
      ['  if (!title) return res.status(400).json(err);', 'dropped `title.length > 200` from a guard'],
    ]);
    expect(results[0]).toMatchObject({ operator: 'drop-guard', originalLine: code });
  });

  it('inline throw', () => {
    const code = "  if (!id || Number.isNaN(id)) throw new Error('bad id');";
    expect(lines(mutationsOf('drop-guard', code))).toEqual([
      "  if (Number.isNaN(id)) throw new Error('bad id');",
      "  if (!id) throw new Error('bad id');",
    ]);
  });

  it('continue: first, middle and last operand, exact spacing', () => {
    const code = '  if (seen.has(x) || x < 0 || x > max) continue;';
    expect(mutationsOf('drop-guard', code).map((r) => [r.mutatedLine, r.description])).toEqual([
      ['  if (x < 0 || x > max) continue;', 'dropped `seen.has(x)` from a guard'],
      ['  if (seen.has(x) || x > max) continue;', 'dropped `x < 0` from a guard'],
      ['  if (seen.has(x) || x < 0) continue;', 'dropped `x > max` from a guard'],
    ]);
  });

  it('break, next( and res.sendStatus( also count as early exits', () => {
    expect(mutationsOf('drop-guard', 'if (a || b) break;')).toHaveLength(2);
    expect(mutationsOf('drop-guard', 'if (!ok || !user) next(new Error(msg));')).toHaveLength(2);
    expect(mutationsOf('drop-guard', 'if (!ok || !user) res.sendStatus(401);')).toHaveLength(2);
  });

  it('block: `{` at the end of the line and the next line returns', () => {
    const code = [
      'router.get(path, (req, res) => {',
      '  if (!task || task.ownerId !== userId) {',
      "    return res.status(404).json({ error: 'not found' });",
      '  }',
      '});',
    ].join('\n');
    const results = mutationsOf('drop-guard', code);
    expect(lines(results)).toEqual(['  if (task.ownerId !== userId) {', '  if (!task) {']);
    expect(results[1]?.originalLine).toBe('  if (!task || task.ownerId !== userId) {');
  });

  it('block: blank lines before the exit are skipped', () => {
    const code = 'if (!a || !b) {\n\n  throw new Error(msg);\n}';
    expect(lines(mutationsOf('drop-guard', code))).toEqual(['if (!b) {', 'if (!a) {']);
  });

  it('an operand may contain && (it binds tighter, so it is removed whole)', () => {
    const code = '  if (!user || user.isGuest && !user.invited) return null;';
    expect(mutationsOf('drop-guard', code).map((r) => [r.mutatedLine, r.description])).toEqual([
      ['  if (user.isGuest && !user.invited) return null;', 'dropped `!user` from a guard'],
      ['  if (!user) return null;', 'dropped `user.isGuest && !user.invited` from a guard'],
    ]);
  });

  it('parentheses, brackets and optional chaining do not split operands', () => {
    const code = '  if (!list?.length || (a || b) || items[i || 0]) return;';
    expect(lines(mutationsOf('drop-guard', code))).toEqual([
      '  if ((a || b) || items[i || 0]) return;',
      '  if (!list?.length || items[i || 0]) return;',
      '  if (!list?.length || (a || b)) return;',
    ]);
  });

  it('an operand with a string literal is not removed, but its siblings are', () => {
    expect(lines(mutationsOf('drop-guard', "if (!kind || kind === 'a') return;"))).toEqual([
      "if (kind === 'a') return;",
    ]);
  });

  it.each([
    ['a line comment', '// if (!a || b) return;'],
    ['a trailing comment', 'const x = 1; // if (!a || b) return;'],
    ['a block comment', '/* if (!a || b) return; */'],
    ['a string', 'const s = "if (!a || b) return;";'],
    ['a template literal', 'const s = `if (!a || b) return;`;'],
    ['operands that all contain strings', "if (kind === 'a' || kind === 'b') return;"],
    ['a single-operand guard', 'if (!a) return;'],
    ['an || guard with no early exit', 'if (!a || !b) { log(a); }'],
    ['an || guard whose branch is an assignment', 'if (a || b) returned = 1;'],
    ['an || guard whose block does not exit', 'if (a || b) {\n  log(a);\n}'],
    ['a condition that spans lines', 'if (!a ||\n    !b) return;'],
    ['a top-level ternary', 'if (a || b ? c : d) return;'],
    ['a top-level ??', 'if (a || b ?? c) return;'],
    ['an && guard', 'if (!a && !b) return;'],
  ])('drop-guard finds no site in %s', (_name, code) => {
    expect(mutationsOf('drop-guard', code)).toEqual([]);
  });
});

describe('drop-guard (B): && filter predicate', () => {
  it('.filter with a parenthesised parameter', () => {
    const code = 'const mine = tasks.filter((t) => t.ownerId === userId && !t.archived);';
    expect(mutationsOf('drop-guard', code).map((r) => [r.mutatedLine, r.description])).toEqual([
      ['const mine = tasks.filter((t) => !t.archived);', 'dropped `t.ownerId === userId` from a filter'],
      ['const mine = tasks.filter((t) => t.ownerId === userId);', 'dropped `!t.archived` from a filter'],
    ]);
  });

  it('.find', () => {
    expect(lines(mutationsOf('drop-guard', 'const hit = users.find((u) => u.active && u.id === id);'))).toEqual([
      'const hit = users.find((u) => u.id === id);',
      'const hit = users.find((u) => u.active);',
    ]);
  });

  it('.findIndex', () => {
    expect(lines(mutationsOf('drop-guard', 'const at = rows.findIndex((r) => r.id === id && r.live);'))).toEqual([
      'const at = rows.findIndex((r) => r.live);',
      'const at = rows.findIndex((r) => r.id === id);',
    ]);
  });

  it('a parameter without parentheses', () => {
    const code = 'const open = tasks.filter(t => !t.done && t.ownerId === me && t.live);';
    expect(lines(mutationsOf('drop-guard', code))).toEqual([
      'const open = tasks.filter(t => t.ownerId === me && t.live);',
      'const open = tasks.filter(t => !t.done && t.live);',
      'const open = tasks.filter(t => !t.done && t.ownerId === me);',
    ]);
  });

  it('a chained call after the filter is left alone', () => {
    const code = 'const ids = tasks.filter((t) => t.a && t.b).map((t) => t.id);';
    expect(lines(mutationsOf('drop-guard', code))).toEqual([
      'const ids = tasks.filter((t) => t.b).map((t) => t.id);',
      'const ids = tasks.filter((t) => t.a).map((t) => t.id);',
    ]);
  });

  it.each([
    ['a top-level ||', 'const r = tasks.filter((t) => t.a && t.b || t.c);'],
    ['a block body', 'const r = tasks.filter((t) => { return t.a && t.b; });'],
    ['a single operand', 'const r = tasks.filter((t) => t.a);'],
    ['a top-level ternary', 'const r = tasks.filter((t) => t.a && t.b ? 1 : 0);'],
    ['a top-level ??', 'const r = tasks.filter((t) => t.a && t.b ?? t.c);'],
    ['a function expression', 'const r = tasks.filter(function (t) { return t.a && t.b; });'],
    ['a predicate passed by name', 'const r = tasks.filter(isOpen);'],
    ['a body that continues on the next line', 'const r = tasks.filter((t) =>\n  t.a && t.b);'],
    ['a different method', 'const r = tasks.some((t) => t.a && t.b);'],
    ['a string operand', "const r = tasks.filter((t) => t.kind === 'a' && t.kind === 'b');"],
    ['a comment', '// const r = tasks.filter((t) => t.a && t.b);'],
    ['a template literal', 'const s = `tasks.filter((t) => t.a && t.b)`;'],
  ])('drop-guard finds no site in %s', (_name, code) => {
    expect(mutationsOf('drop-guard', code)).toEqual([]);
  });

  it('a string operand is skipped but the others are offered', () => {
    expect(lines(mutationsOf('drop-guard', "const r = tasks.filter((t) => t.live && t.kind === 'a');"))).toEqual([
      "const r = tasks.filter((t) => t.kind === 'a');",
    ]);
  });
});

describe('drop-guard: known-code filter', () => {
  const code = '  if (!title || title.length > 200) return res.status(400).json(err);';

  it('drops a site whose mutated line already exists in a known file', () => {
    const known = ['function x() {\n    if (!title) return res.status(400).json(err);\n}'];
    expect(lines(mutationsOf('drop-guard', code, known))).toEqual([
      '  if (title.length > 200) return res.status(400).json(err);',
    ]);
    expect(mutationsOf('drop-guard', code)).toHaveLength(2);
  });

  it('drops a site whose mutated line already exists elsewhere in the block', () => {
    const block = ['if (!t || t.x) return;', 'if (t.x) return;'].join('\n');
    expect(lines(mutationsOf('drop-guard', block))).toEqual(['if (!t) return;']);
  });

  it('offers nothing when every site collides', () => {
    expect(mutationsOf('drop-guard', 'if (a || b) return;', ['if (a) return;', 'if (b) return;'])).toEqual([]);
  });
});

describe('weaken-assertion', () => {
  it.each([
    ['  expect(res.status).toBe(201);', '  expect(res.status).toBeLessThan(300);', 'toBe(201)', 'toBeLessThan(300)'],
    ['  expect(res.status).toBe(404);', '  expect(res.status).toBeGreaterThanOrEqual(400);', 'toBe(404)', 'toBeGreaterThanOrEqual(400)'],
    ['  expect(res.status).toEqual(503);', '  expect(res.status).toBeGreaterThanOrEqual(500);', 'toEqual(503)', 'toBeGreaterThanOrEqual(500)'],
    ['  expect(response.statusCode).toBe(200);', '  expect(response.statusCode).toBeLessThan(300);', 'toBe(200)', 'toBeLessThan(300)'],
    [
      '  await expect(load(id)).resolves.toHaveLength(2);',
      '  await expect(load(id)).resolves.toBeTruthy();',
      'toHaveLength(2)',
      'toBeTruthy()',
    ],
    [
      '  expect(findPath(grid)).toEqual([[0, 0], [0, 1]]);',
      '  expect(findPath(grid)).toBeDefined();',
      'toEqual([[0, 0], [0, 1]])',
      'toBeDefined()',
    ],
    [
      '  expect(summarize(rows)).toStrictEqual({ total: 3, done: 1 });',
      '  expect(summarize(rows)).toBeDefined();',
      'toStrictEqual({ total: 3, done: 1 })',
      'toBeDefined()',
    ],
    ['  expect(result.items).toHaveLength(3);', '  expect(result.items).toBeTruthy();', 'toHaveLength(3)', 'toBeTruthy()'],
  ])('%s', (code, expected, from, to) => {
    expect(mutationsOf('weaken-assertion', code)).toEqual([
      {
        code: expected,
        operator: 'weaken-assertion',
        originalLine: code,
        mutatedLine: expected,
        description: `weakened \`${from}\` to \`${to}\``,
      },
    ]);
  });

  it('only the matcher span changes when several expects share a line', () => {
    const code = 'expect(a.status).toBe(201); expect(b).toHaveLength(2);';
    expect(lines(mutationsOf('weaken-assertion', code))).toEqual([
      'expect(a.status).toBeLessThan(300); expect(b).toHaveLength(2);',
      'expect(a.status).toBe(201); expect(b).toBeTruthy();',
    ]);
  });

  it.each([
    ['a line comment', '// expect(res.status).toBe(404);'],
    ['a block comment', '/* expect(res.status).toBe(404); */'],
    ['a string', 'const s = "expect(res.status).toBe(404)";'],
    ['a template literal', 'const s = `expect(res.status).toBe(404)`;'],
    ['.not', 'expect(res.status).not.toBe(404);'],
    ['.resolves.not', 'await expect(p).resolves.not.toHaveLength(2);'],
    ['toThrow', 'expect(() => run()).toThrow(Error);'],
    ['toThrowError', 'expect(() => run()).toThrowError();'],
    ['a status matcher on an argument not ending in .status', 'expect(res.code).toBe(404);'],
    ['a status matcher on a plain value', 'expect(count).toBe(404);'],
    ['a non-literal status', 'expect(res.status).toBe(code);'],
    ['a 3xx status', 'expect(res.status).toBe(302);'],
    ['a 1xx status', 'expect(res.status).toBe(101);'],
    ['a string inside toEqual', "expect(names).toEqual(['a', 'b']);"],
    ['a string inside an object toEqual', "expect(res.body).toEqual({ error: 'nope' });"],
    ['toEqual with a non-literal', 'expect(a).toEqual(b);'],
    ['toEqual with two literals', 'expect(a).toEqual([1], [2]);'],
    ['toEqual with a call', 'expect(a).toEqual(make([1]));'],
    ['toHaveLength(0)', 'expect(items).toHaveLength(0);'],
    ['toHaveLength with a variable', 'expect(items).toHaveLength(n);'],
    ['a matcher that does not directly follow', 'expect(items).not.toBe(5);'],
    ['an unrelated matcher', 'expect(items).toBeNull();'],
    ['expect on another line than its matcher', 'expect(items)\n  .toHaveLength(3);'],
  ])('finds no site in %s', (_name, code) => {
    expect(mutationsOf('weaken-assertion', code)).toEqual([]);
  });

  it('drops a site whose mutated line is already in known code', () => {
    const code = '  expect(result.items).toHaveLength(3);';
    expect(mutationsOf('weaken-assertion', code, ['expect(result.items).toBeTruthy();'])).toEqual([]);
  });
});

describe('hallucinated-method', () => {
  it.each([
    ['find -> get', 'const task = repo.findById(id);', 'const task = repo.getById(id);', 'findById', 'getById'],
    ['find -> get (bare)', 'const hit = list.find(pred);', 'const hit = list.get(pred);', 'find', 'get'],
    ['get -> find', 'const task = repo.get(id);', 'const task = repo.find(id);', 'get', 'find'],
    ['get -> find (suffix)', 'const all = repo.getAll();', 'const all = repo.findAll();', 'getAll', 'findAll'],
    ['remove -> delete', 'repo.remove(id);', 'repo.delete(id);', 'remove', 'delete'],
    ['delete -> remove', 'repo.deleteTask(id);', 'repo.removeTask(id);', 'deleteTask', 'removeTask'],
    ['create -> add', 'const t = repo.createTask(input);', 'const t = repo.addTask(input);', 'createTask', 'addTask'],
    ['add -> create', 'repo.add(task);', 'repo.create(task);', 'add', 'create'],
  ])('sibling verbs: %s', (_name, code, expected, from, to) => {
    expect(mutationsOf('hallucinated-method', code)).toEqual([
      {
        code: expected,
        operator: 'hallucinated-method',
        originalLine: code,
        mutatedLine: expected,
        description: `called \`${to}\` instead of \`${from}\` (no such method)`,
      },
    ]);
  });

  it.each([
    ['includes -> contains', 'if (seen.includes(word)) go();', 'if (seen.contains(word)) go();', 'includes', 'contains'],
    ['push -> append', 'list.push(item);', 'list.append(item);', 'push', 'append'],
    ['trim -> strip', 'const name = input.trim();', 'const name = input.strip();', 'trim', 'strip'],
  ])('look-alikes: %s', (_name, code, expected, from, to) => {
    expect(mutationsOf('hallucinated-method', code)).toEqual([
      {
        code: expected,
        operator: 'hallucinated-method',
        originalLine: code,
        mutatedLine: expected,
        description: `called \`${to}\` instead of \`${from}\` (no such method)`,
      },
    ]);
  });

  it('works on a call after optional chaining', () => {
    expect(lines(mutationsOf('hallucinated-method', 'const t = repo?.findById(id);'))).toEqual([
      'const t = repo?.getById(id);',
    ]);
  });

  it('does not offer look-alikes while a sibling-verb site exists', () => {
    const code = 'if (seen.includes(w)) repo.findById(1);';
    expect(lines(mutationsOf('hallucinated-method', code))).toEqual(['if (seen.includes(w)) repo.getById(1);']);
  });

  it('offers look-alikes once the sibling sites are filtered out', () => {
    const code = 'if (seen.includes(w)) repo.findById(1);';
    expect(lines(mutationsOf('hallucinated-method', code, ['getById(id) { return 1; }']))).toEqual([
      'if (seen.contains(w)) repo.findById(1);',
    ]);
  });

  it('drops a rename whose new name already appears in the block', () => {
    expect(mutationsOf('hallucinated-method', 'const a = repo.findById(1);\nconst b = repo.getById(2);')).toEqual([]);
  });

  it('drops a rename whose new name appears in known code', () => {
    const code = 'const a = repo.findById(1);';
    expect(mutationsOf('hallucinated-method', code, ['class Repo { getById(id) {} }'])).toEqual([]);
    expect(mutationsOf('hallucinated-method', code, ['class Repo { findById(id) {} }'])).toHaveLength(1);
  });

  it('matches whole words only: `getByIdx` does not block `getById`', () => {
    expect(mutationsOf('hallucinated-method', 'const a = repo.findById(1);', ['getByIdx(i) {}'])).toHaveLength(1);
  });

  it.each([
    ['router', "router.get('/tasks', list);"],
    ['app', "app.delete('/tasks/:id', remove);"],
    ['res', "res.get('Content-Type');"],
    ['req', "req.get('Authorization');"],
    ['express', 'express.add(plugin);'],
    ['console', 'console.create(x);'],
    ['res (optional chaining)', 'res?.get(name);'],
    ['router behind this.', 'this.router.get(path, handler);'],
    ['router.route(…) chain', "router.route('/x').get(handler);"],
    ['express.Router() chain', 'express.Router().get(handler);'],
    ['a chain that reaches res through a call', 'res.status(404).delete(x);'],
    ['a chain with an index group', 'app.stack[0].remove(layer);'],
  ])('skips the receiver %s', (_name, code) => {
    expect(mutationsOf('hallucinated-method', code)).toEqual([]);
  });

  it.each([
    ['a plain receiver', 'taskRepo.findById(id);', 'taskRepo.getById(id);'],
    ['a receiver behind this.', 'this.repo.findById(id);', 'this.repo.getById(id);'],
    ['a call result that is not a harness name', 'makeRepo().findById(id);', 'makeRepo().getById(id);'],
    ['a name that only contains a harness name', 'request.get(url);', 'request.find(url);'],
    ['a harness name only in the arguments', 'repo.findById(router, res);', 'repo.getById(router, res);'],
  ])('does not skip %s', (_name, code, expected) => {
    expect(lines(mutationsOf('hallucinated-method', code))).toEqual([expected]);
  });

  it.each([
    ['a comment', '// repo.findById(id);'],
    ['a block comment', '/* repo.findById(id); */'],
    ['a string', "const s = 'repo.findById(id)';"],
    ['a template literal', 'const s = `repo.findById(id)`;'],
    ['a bare call with no dot', 'const t = findById(id);'],
    ['a space before the paren', 'const t = repo.findById (id);'],
    ['a property, not a call', 'const t = repo.findById;'],
    ['a spread of a bare call', 'const t = [...findById(id)];'],
    ['a verb followed by a lowercase letter', 'const t = repo.address(id);'],
    ['getter-like names', 'const t = repo.getter(id);'],
    ['an unlisted method', 'const t = repo.save(id);'],
  ])('finds no site in %s', (_name, code) => {
    expect(mutationsOf('hallucinated-method', code)).toEqual([]);
  });
});

describe('new operators: invariants and determinism', () => {
  const NEW_OPERATORS: readonly MutationOperator[] = ['drop-guard', 'weaken-assertion', 'hallucinated-method'];
  const fixtures: string[] = [
    [
      "router.post('/tasks', async (req, res) => {",
      '  const { title, ownerId } = req.body;',
      '  if (!title || title.length > 200) return res.status(400).json({ error: "bad" });',
      '  const task = await repo.createTask({ title, ownerId });',
      '  const mine = repo.list().filter((t) => t.ownerId === ownerId && !t.archived);',
      '  res.status(201).json({ task, count: mine.length });',
      '});',
    ].join('\n'),
    [
      "describe('tasks', () => {",
      '  it("creates", async () => {',
      '    const res = await post(app, { title: "a" });',
      '    expect(res.status).toBe(201);',
      '    expect(res.body.items).toHaveLength(3);',
      '    expect(await findPath(grid)).toEqual([[0, 0], [0, 1]]);',
      '    expect(summary).toStrictEqual({ total: 3, done: 1 });',
      '  });',
      '});',
    ].join('\n'),
    [
      'export function dedupe(words) {',
      '  const seen = [];',
      '  for (const w of words) {',
      '    if (!w || seen.includes(w)) continue;',
      '    if (w.length > max) {',
      '      throw new Error(w);',
      '    }',
      '    seen.push(w.trim());',
      '  }',
      '  return seen;',
      '}',
    ].join('\n'),
    [
      'async function run(id) {',
      '  const a = repo.get(id);',
      '  if (!a || a.deleted) {',
      '',
      '    return null;',
      '  }',
      '  repo.remove(a);',
      '}',
    ].join('\n'),
  ];

  it('changes exactly one line, and that line is mutatedLine and not blank', () => {
    const reached = new Set<MutationOperator>();
    for (const fixture of fixtures) {
      const original = fixture.split('\n');
      for (let k = 0; k <= 100; k++) {
        const result = mutateCode(fixture, () => Math.min(k / 100, 0.999999));
        if (!result || !NEW_OPERATORS.includes(result.operator)) continue;
        reached.add(result.operator);
        const mutated = result.code.split('\n');
        expect(mutated).toHaveLength(original.length);
        const changed = original.flatMap((line, i) => (line === mutated[i] ? [] : [i]));
        expect(changed).toHaveLength(1);
        const at = changed[0] ?? -1;
        expect(result.originalLine).toBe(original[at]);
        expect(result.mutatedLine).toBe(mutated[at]);
        expect(result.mutatedLine.trim()).not.toBe('');
        expect(result.description).toMatch(/`/);
      }
    }
    expect([...reached].sort()).toEqual([...NEW_OPERATORS].sort());
  });

  it('is deterministic: same input and same scripted rng give the same result', () => {
    for (const fixture of fixtures) {
      for (const value of [0, 0.3, 0.61, 0.999]) {
        expect(mutateCode(fixture, scripted(value, 0.2))).toEqual(mutateCode(fixture, scripted(value, 0.2)));
      }
      expect(mutateCode(fixture, createRng(9))).toEqual(mutateCode(fixture, createRng(9)));
    }
  });

  it('new sites join the same position-then-operator order', () => {
    // Position order: drop `!a ||` (col 4), drop `|| !b` (col 6), then the `||` swap (col 7).
    const code = 'if (!a || !b) return;';
    expect([0, 0.4, 0.7].map((value) => mutateCode(code, scripted(value))?.mutatedLine)).toEqual([
      'if (!b) return;',
      'if (!a) return;',
      'if (!a && !b) return;',
    ]);
  });
});
