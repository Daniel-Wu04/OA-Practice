import {
  RUBRIC_DIMENSIONS,
  type DimensionResult,
  type DimensionScore,
  type Evidence,
  type HardFlag,
  type HardFlagKind,
  type Moment,
  type RubricDimension,
  type SessionEvent,
} from '@lp/shared';

/** The grader's reply broke the contract in grader.md. The message says which field and why. */
export class GraderOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GraderOutputError';
  }
}

export interface ParsedGrade {
  /** Ordered as RUBRIC_DIMENSIONS. */
  dimensions: DimensionResult[];
  hardFlags: HardFlag[];
  moments: Moment[];
  summary: string;
}

const HARD_FLAG_KINDS: readonly HardFlagKind[] = [
  'weakened-test',
  'edited-readonly',
  'shipped-flaw',
  'special-cased-test',
  'unexplained-code',
];
const MOMENT_KINDS: readonly Moment['kind'][] = ['strength', 'improve'];

function fail(where: string, problem: string): never {
  throw new GraderOutputError(`Grader output invalid at ${where}: ${problem}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The bare object, one inside a code fence, or whatever lies between the first `{` and the last `}`. */
function extractObject(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  const candidates = [trimmed];
  const fenced = /```(?:json)?[ \t]*\r?\n([\s\S]*?)```/i.exec(trimmed)?.[1];
  if (fenced !== undefined) candidates.push(fenced);
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first !== -1 && last > first) candidates.push(trimmed.slice(first, last + 1));

  for (const candidate of candidates) {
    try {
      const value: unknown = JSON.parse(candidate);
      if (isRecord(value)) return value;
    } catch {
      // try the next candidate
    }
  }
  throw new GraderOutputError(`Grader output is not valid JSON: expected one JSON object, got ${JSON.stringify(trimmed.slice(0, 80))}`);
}

function nonEmptyString(value: unknown, where: string): string {
  if (typeof value !== 'string' || value.trim() === '') fail(where, `must be a non-empty string, got ${JSON.stringify(value)}`);
  return value;
}

function text(value: unknown, where: string): string {
  if (typeof value !== 'string') fail(where, `must be a string, got ${JSON.stringify(value)}`);
  return value;
}

function seqIn(value: unknown, where: string, seqs: ReadonlySet<number>): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) fail(where, `seq must be an integer, got ${JSON.stringify(value)}`);
  if (!seqs.has(value)) fail(where, `seq ${value} does not appear in the session log`);
  return value;
}

function arrayOf(value: unknown, where: string): unknown[] {
  if (!Array.isArray(value)) fail(where, `must be an array, got ${value === undefined ? 'nothing (field missing)' : JSON.stringify(value)}`);
  return value;
}

function parseEvidence(raw: unknown, where: string, seqs: ReadonlySet<number>): Evidence[] {
  const items = arrayOf(raw, where);
  if (items.length === 0) fail(where, 'must cite at least one event; a score without evidence is invalid');
  return items.map((item, i) => {
    const at = `${where}[${i}]`;
    if (!isRecord(item)) return fail(at, 'must be an object with seq and note');
    return { seq: seqIn(item.seq, at, seqs), note: text(item.note, `${at}.note`) };
  });
}

function parseDimensions(raw: unknown, seqs: ReadonlySet<number>): DimensionResult[] {
  const byName = new Map<RubricDimension, DimensionResult>();
  arrayOf(raw, 'dimensions').forEach((item, i) => {
    const at = `dimensions[${i}]`;
    if (!isRecord(item)) return fail(at, 'must be an object');
    const name = RUBRIC_DIMENSIONS.find((d) => d === item.dimension);
    if (name === undefined) {
      return fail(at, `unknown dimension ${JSON.stringify(item.dimension)}; expected one of ${RUBRIC_DIMENSIONS.join(', ')}`);
    }
    if (byName.has(name)) fail(at, `dimension "${name}" appears more than once`);
    const label = `dimensions[${i}] (${name})`;
    const score = item.score;
    if (typeof score !== 'number' || !Number.isInteger(score) || score < 1 || score > 4) {
      fail(`${label}.score`, `must be an integer from 1 to 4, got ${JSON.stringify(score)}`);
    }
    byName.set(name, {
      dimension: name,
      score: score as DimensionScore,
      evidence: parseEvidence(item.evidence, `${label}.evidence`, seqs),
      comment: nonEmptyString(item.comment, `${label}.comment`),
    });
  });

  const missing = RUBRIC_DIMENSIONS.filter((d) => !byName.has(d));
  if (missing.length > 0) fail('dimensions', `missing dimension(s): ${missing.join(', ')}`);
  return RUBRIC_DIMENSIONS.flatMap((d) => byName.get(d) ?? []);
}

function parseHardFlags(raw: unknown, seqs: ReadonlySet<number>): HardFlag[] {
  return arrayOf(raw, 'hardFlags').map((item, i) => {
    const at = `hardFlags[${i}]`;
    if (!isRecord(item)) return fail(at, 'must be an object');
    const kind = HARD_FLAG_KINDS.find((k) => k === item.kind);
    if (kind === undefined) return fail(at, `unknown kind ${JSON.stringify(item.kind)}; expected one of ${HARD_FLAG_KINDS.join(', ')}`);
    const detail = text(item.detail, `${at}.detail`);
    return item.seq === undefined ? { kind, detail } : { kind, seq: seqIn(item.seq, at, seqs), detail };
  });
}

function parseMoments(raw: unknown, seqs: ReadonlySet<number>): Moment[] {
  return arrayOf(raw, 'moments').map((item, i) => {
    const at = `moments[${i}]`;
    if (!isRecord(item)) return fail(at, 'must be an object');
    const seq = seqIn(item.seq, at, seqs);
    const kind = MOMENT_KINDS.find((k) => k === item.kind);
    if (kind === undefined) return fail(at, `kind must be "strength" or "improve", got ${JSON.stringify(item.kind)}`);
    return { seq, kind, text: text(item.text, `${at}.text`) };
  });
}

/** Strict parse of the grader's JSON (shape in prompts/grader.md). Every cited seq must exist in `ctx.events`. */
export function parseGraderReport(replyText: string, ctx: { events: SessionEvent[] }): ParsedGrade {
  const root = extractObject(replyText);
  const seqs: ReadonlySet<number> = new Set(ctx.events.map((event) => event.seq));
  return {
    dimensions: parseDimensions(root.dimensions, seqs),
    hardFlags: parseHardFlags(root.hardFlags, seqs),
    moments: parseMoments(root.moments, seqs),
    summary: nonEmptyString(root.summary, 'summary'),
  };
}
