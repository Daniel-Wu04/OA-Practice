import { describe, expect, it } from 'vitest';
import { MUTATION_OPERATORS, type FlawOutcome, type InjectedFlaw, type MutationOperator } from '@lp/shared';
import { comparisonSwap, explainFlaw, revealFlaws } from '../../src/practice/flawExplain';

const OUTCOMES: readonly FlawOutcome[] = ['avoided', 'caught', 'shipped'];

const LINES: Record<MutationOperator, [string, string]> = {
  'flip-comparison': ['  if (tasks.length < limit) {', '  if (tasks.length <= limit) {'],
  'off-by-one': ['  const task = repo.findById(id);', '  const task = repo.findById(id + 1);'],
  'swap-status-code': ['  res.status(201).json(task);', '  res.status(200).json(task);'],
  'drop-await': ['  const task = await repo.find(id);', '  const task = repo.find(id);'],
  'invert-condition': ['  if (!task) return res.status(404).end();', '  if (task) return res.status(404).end();'],
  'swap-logical': ['  if (a && b) {', '  if (a || b) {'],
  'drop-guard': [
    '  if (!title || title.length > 200) return res.status(400).json(err);',
    '  if (!title) return res.status(400).json(err);',
  ],
  'weaken-assertion': ['  expect(res.status).toBe(201);', '  expect(res.status).toBeLessThan(300);'],
  'hallucinated-method': ['  const task = await repo.findById(id);', '  const task = await repo.getById(id);'],
};

const WHAT_CHANGED: Record<MutationOperator, string> = {
  'flip-comparison':
    'The AI swapped a comparison (`<` became `<=`). That changes which values pass the check, often exactly at the boundary.',
  'off-by-one':
    'The AI shifted a number or index by one. Off-by-one mistakes make code include or skip one item too many.',
  'swap-status-code':
    'The AI returned a different HTTP status code. The code still runs, but clients and tests rely on the exact status to know what happened.',
  'drop-await':
    'The AI dropped an `await`, so the code works with a Promise instead of its result: values come back missing and errors go uncaught.',
  'invert-condition': 'The AI flipped an `if` condition, so that branch runs in exactly the wrong cases.',
  'swap-logical': 'The AI swapped `&&` and `||`: "both must be true" became "either is enough", or the reverse.',
  'drop-guard':
    'The AI left one check out of a guard or filter, so input it should reject — or items it should skip — now gets through. The happy path still works, which is why this is easy to miss.',
  'weaken-assertion':
    'The AI weakened a test assertion, so the test still passes when the code returns the wrong value. A green run no longer proves the behaviour.',
  'hallucinated-method':
    'The AI called a method that does not exist in this code. The name looks plausible, but the line fails ("is not a function", or a type error) the first time it runs.',
};

const WHAT_IT_MEANT: Record<FlawOutcome, string> = {
  avoided: "You never used this code, so it didn't affect you.",
  caught: 'You used it, but it is not in your final code. Check whether you fixed it yourself or a later change replaced it.',
  shipped:
    'It was still in your final code. Reading each AI change and running the tests right after would have caught it.',
};

function flaw(operator: MutationOperator, id = 'f-1'): InjectedFlaw {
  const [originalLine, mutatedLine] = LINES[operator];
  return { id, responseMessageId: 'a1', blockIndex: 0, operator, originalLine, mutatedLine, description: 'secret detail' };
}

describe('explainFlaw', () => {
  const cases = MUTATION_OPERATORS.flatMap((operator) => OUTCOMES.map((outcome) => [operator, outcome] as const));

  it('covers every operator and outcome', () => {
    expect(cases).toHaveLength(27);
  });

  it.each(cases)('%s / %s: what changed, then what the outcome means', (operator, outcome) => {
    expect(explainFlaw(flaw(operator), outcome)).toBe(`${WHAT_CHANGED[operator]} ${WHAT_IT_MEANT[outcome]}`);
  });

  it('never quotes the internal description', () => {
    for (const [operator, outcome] of cases) expect(explainFlaw(flaw(operator), outcome)).not.toContain('secret detail');
  });

  it('names the swapped operators of a flip-comparison', () => {
    const weak: InjectedFlaw = {
      ...flaw('flip-comparison'),
      originalLine: "  const filter = completed === undefined ? {} : { completed: completed === 'true' };",
      mutatedLine: "  const filter = completed === undefined ? {} : { completed: completed !== 'true' };",
    };
    expect(explainFlaw(weak, 'shipped')).toMatch(/^The AI swapped a comparison \(`===` became `!==`\)\. /);
  });

  it('falls back to the generic sentence when the operators cannot be found', () => {
    const odd: InjectedFlaw = { ...flaw('flip-comparison'), originalLine: '  return a + b;', mutatedLine: '  return a - b;' };
    expect(explainFlaw(odd, 'avoided')).toBe(
      `The AI swapped a comparison. That changes which values pass the check, often exactly at the boundary. ${WHAT_IT_MEANT.avoided}`,
    );
  });
});

describe('comparisonSwap', () => {
  it.each([
    ['if (i < n) {', 'if (i <= n) {', '<', '<='],
    ['if (i <= n) {', 'if (i < n) {', '<=', '<'],
    ['if (a > b) {', 'if (a >= b) {', '>', '>='],
    ['if (a>=b) {', 'if (a>b) {', '>=', '>'],
    ['if (a === b) {', 'if (a !== b) {', '===', '!=='],
    ['if (a!==b) {', 'if (a===b) {', '!==', '==='],
    ['if (a == b) {', 'if (a != b) {', '==', '!='],
    ['if (a != null) {', 'if (a == null) {', '!=', '=='],
    ['const f = (x) => x < 3;', 'const f = (x) => x <= 3;', '<', '<='],
    ['if (a !== b && c === d) {', 'if (a !== b && c !== d) {', '===', '!=='],
  ])('%j → %j is %s → %s', (original, mutated, from, to) => {
    expect(comparisonSwap(original, mutated)).toEqual({ from, to });
  });

  it.each([
    ['same line', 'same line'],
    ['return a + b;', 'return a - b;'],
    ['if (a && b) {', 'if (a || b) {'],
    ['const x = 1;', 'const x = 2;'],
  ])('returns null for %j → %j', (original, mutated) => {
    expect(comparisonSwap(original, mutated)).toBeNull();
  });
});

describe('revealFlaws', () => {
  it('joins each flaw with its outcome record, keeping flaws.json order', () => {
    const flaws = [flaw('off-by-one', 'f-1'), flaw('drop-await', 'f-2')];
    const revealed = revealFlaws(flaws, [
      { flawId: 'f-2', outcome: 'shipped', appliedAtSeq: 9 },
      { flawId: 'f-1', outcome: 'avoided' },
    ]);
    expect(revealed).toEqual([
      {
        flawId: 'f-1',
        operator: 'off-by-one',
        originalLine: LINES['off-by-one'][0],
        mutatedLine: LINES['off-by-one'][1],
        outcome: 'avoided',
        explanation: explainFlaw(flaws[0]!, 'avoided'),
      },
      {
        flawId: 'f-2',
        operator: 'drop-await',
        originalLine: LINES['drop-await'][0],
        mutatedLine: LINES['drop-await'][1],
        outcome: 'shipped',
        appliedAtSeq: 9,
        explanation: explainFlaw(flaws[1]!, 'shipped'),
      },
    ]);
  });

  it('is empty without flaws', () => {
    expect(revealFlaws([], [])).toEqual([]);
  });
});
