import type { FlawOutcome, FlawOutcomeRecord, InjectedFlaw, MutationOperator, RevealedFlaw } from '@lp/shared';

const COMPARISON_OPERATORS: ReadonlySet<string> = new Set(['<', '<=', '>', '>=', '==', '!=', '===', '!==']);
const OPERATOR_CHAR = /[<>=!]/;

const GENERIC_COMPARISON = 'The AI swapped a comparison.';
const COMPARISON_EFFECT = 'That changes which values pass the check, often exactly at the boundary.';

const WHAT_CHANGED: Record<Exclude<MutationOperator, 'flip-comparison'>, string> = {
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

/**
 * The comparison operator that differs between two lines, e.g. `===` → `!==`: the changed span between the
 * common prefix and suffix, widened over neighbouring operator characters. Null unless both sides are
 * comparison operators and they differ.
 */
export function comparisonSwap(originalLine: string, mutatedLine: string): { from: string; to: string } | null {
  const a = originalLine;
  const b = mutatedLine;
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix += 1;
  let suffix = 0;
  const maxSuffix = Math.min(a.length, b.length) - prefix;
  while (suffix < maxSuffix && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) suffix += 1;

  let start = prefix;
  while (start > 0 && OPERATOR_CHAR.test(a[start - 1] ?? '')) start -= 1;
  let endA = a.length - suffix;
  let endB = b.length - suffix;
  // The suffix is shared, so both sides widen over the same characters.
  while (endA < a.length && OPERATOR_CHAR.test(a[endA] ?? '')) {
    endA += 1;
    endB += 1;
  }

  const from = a.slice(start, endA);
  const to = b.slice(start, endB);
  if (from === to || !COMPARISON_OPERATORS.has(from) || !COMPARISON_OPERATORS.has(to)) return null;
  return { from, to };
}

/** The "what changed" part of `explainFlaw`, without the outcome sentence (also Learn's planted-bug hint 1). */
export function whatChanged(flaw: InjectedFlaw): string {
  if (flaw.operator !== 'flip-comparison') return WHAT_CHANGED[flaw.operator];
  const swap = comparisonSwap(flaw.originalLine, flaw.mutatedLine);
  const first = swap === null ? GENERIC_COMPARISON : `The AI swapped a comparison (\`${swap.from}\` became \`${swap.to}\`).`;
  return `${first} ${COMPARISON_EFFECT}`;
}

/** Deterministic plain-language explanation of a planted flaw: what changed, then what the outcome means. */
export function explainFlaw(flaw: InjectedFlaw, outcome: FlawOutcome): string {
  return `${whatChanged(flaw)} ${WHAT_IT_MEANT[outcome]}`;
}

/**
 * One RevealedFlaw per flaw, in flaws.json order. `outcomes` should hold a record for every flaw;
 * a flaw without one is reported as avoided.
 */
export function revealFlaws(flaws: readonly InjectedFlaw[], outcomes: readonly FlawOutcomeRecord[]): RevealedFlaw[] {
  return flaws.map((flaw) => {
    const record = outcomes.find((r) => r.flawId === flaw.id);
    const outcome = record?.outcome ?? 'avoided';
    const revealed: RevealedFlaw = {
      flawId: flaw.id,
      operator: flaw.operator,
      originalLine: flaw.originalLine,
      mutatedLine: flaw.mutatedLine,
      outcome,
      explanation: explainFlaw(flaw, outcome),
    };
    if (record?.appliedAtSeq !== undefined) revealed.appliedAtSeq = record.appliedAtSeq;
    return revealed;
  });
}
