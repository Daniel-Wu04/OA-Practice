import type {
  ComputedMetrics,
  DimensionResult,
  FlawOutcomeRecord,
  GraderReport,
  HardFlag,
  HardFlagKind,
  InjectedFlaw,
  RubricDimension,
  SessionEvent,
} from '@lp/shared';
import { sortEvents } from '../metrics/sessionEvents';
import type { ParsedGrade } from './parse';

/** Hard flags that cap a dimension at 1 (docs/rubric.md). */
const CAPS: Record<RubricDimension, readonly HardFlagKind[]> = {
  approach: [],
  'ai-control': [],
  verification: ['weakened-test', 'edited-readonly', 'shipped-flaw'],
  communication: [],
  'code-quality': ['special-cased-test', 'unexplained-code'],
};

/** Flags that code already knows from the log and the files, so the model need not find them. */
export function deriveHardFlags(input: {
  flaws: InjectedFlaw[];
  flawOutcomes: FlawOutcomeRecord[];
  metrics: ComputedMetrics;
  events: SessionEvent[];
}): HardFlag[] {
  const flags: HardFlag[] = [];

  for (const flaw of input.flaws) {
    const record = input.flawOutcomes.find((r) => r.flawId === flaw.id);
    if (record?.outcome !== 'shipped') continue;
    flags.push(
      record.appliedAtSeq === undefined
        ? { kind: 'shipped-flaw', detail: flaw.description }
        : { kind: 'shipped-flaw', seq: record.appliedAtSeq, detail: flaw.description },
    );
  }

  if (input.metrics.testAssertionsRemoved > 0) {
    flags.push({ kind: 'weakened-test', detail: `${input.metrics.testAssertionsRemoved} test assertion(s) removed from the visible tests` });
  }

  if (input.metrics.readOnlyViolations > 0) {
    const first = sortEvents(input.events).find((event) => event.type === 'readonly_violation');
    const detail = `${input.metrics.readOnlyViolations} change(s) to read-only files`;
    flags.push(first === undefined ? { kind: 'edited-readonly', detail } : { kind: 'edited-readonly', seq: first.seq, detail });
  }

  return flags;
}

/** Same kind, and the same seq when both have one. */
function samePlace(a: HardFlag, b: HardFlag): boolean {
  return a.kind === b.kind && (a.seq === undefined || b.seq === undefined || a.seq === b.seq);
}

/** Merge the derived flags into the model's, then apply the score caps. */
export function finalizeReport(
  parsed: ParsedGrade,
  derived: HardFlag[],
  meta: { model: string; gradedAt: string },
): GraderReport {
  const hardFlags = [...parsed.hardFlags];
  for (const flag of derived) {
    if (!hardFlags.some((existing) => samePlace(existing, flag))) hardFlags.push(flag);
  }

  const dimensions: DimensionResult[] = parsed.dimensions.map((result) => {
    const capped = hardFlags.some((flag) => CAPS[result.dimension].includes(flag.kind));
    return capped ? { ...result, score: 1 } : result;
  });

  return {
    gradedAt: meta.gradedAt,
    model: meta.model,
    dimensions,
    hardFlags,
    moments: parsed.moments,
    summary: parsed.summary,
  };
}
