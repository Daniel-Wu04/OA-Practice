/**
 * "Unreliable junior" flaws (PLAN.md D10). Each operator changes exactly one line
 * of one code block, so the original and mutated lines can be found in files later.
 */
export type MutationOperator =
  /** `<` ↔ `<=`, `>` ↔ `>=`, `===` ↔ `!==`, `==` ↔ `!=` */
  | 'flip-comparison'
  /** A numeric literal n → n ± 1, or `+ 1` / `- 1` added to an index or id expression. */
  | 'off-by-one'
  /** An HTTP status literal swapped for a plausible wrong one, e.g. 404 → 400, 201 → 200. */
  | 'swap-status-code'
  /** One `await` removed. */
  | 'drop-await'
  /** `if (x)` → `if (!x)` or `if (!x)` → `if (x)`. */
  | 'invert-condition'
  /** `&&` ↔ `||` */
  | 'swap-logical'
  /** One operand removed from an early-exit `||` guard or an `&&` filter predicate. */
  | 'drop-guard'
  /** A test matcher swapped for a weaker one the wrong value still satisfies. */
  | 'weaken-assertion'
  /** A member call renamed to a plausible method that does not exist in the code the junior saw. */
  | 'hallucinated-method';

export const MUTATION_OPERATORS: readonly MutationOperator[] = [
  'flip-comparison',
  'off-by-one',
  'swap-status-code',
  'drop-await',
  'invert-condition',
  'swap-logical',
  'drop-guard',
  'weaken-assertion',
  'hallucinated-method',
];

/** Stored only in `<session>/flaws.json` — never in events.jsonl and never sent to the UI before the session ends. */
export interface InjectedFlaw {
  /** `f-<n>` within the session. */
  id: string;
  responseMessageId: string;
  blockIndex: number;
  operator: MutationOperator;
  /** The whole line before mutation, indentation included. */
  originalLine: string;
  /** The whole line after mutation, indentation included. */
  mutatedLine: string;
  /** One line for the grader, e.g. "inverted the 404 guard: `if (!task)` → `if (task)`". */
  description: string;
}

/**
 * - `avoided`: the flawed block was never applied or pasted.
 * - `caught`: it was applied or pasted, and the mutated line is not in the final code.
 * - `shipped`: the mutated line is in the final code.
 */
export type FlawOutcome = 'avoided' | 'caught' | 'shipped';

export interface FlawOutcomeRecord {
  flawId: string;
  outcome: FlawOutcome;
  /** seq of the first apply/paste of the flawed block, if any. */
  appliedAtSeq?: number;
}
