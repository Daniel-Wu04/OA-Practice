import type { GraderReport, LLMProvider } from '@lp/shared';
import { deriveHardFlags, finalizeReport } from './finalize';
import { parseGraderReport } from './parse';
import { buildGraderRequest, type GraderInput } from './request';

/** One model call, no retries: a malformed reply throws GraderOutputError and the caller decides what next. */
export async function gradeSession(
  provider: LLMProvider,
  input: GraderInput,
  opts: { now?: () => Date; signal?: AbortSignal } = {},
): Promise<GraderReport> {
  const result = await provider.complete(buildGraderRequest(input), opts.signal);
  const parsed = parseGraderReport(result.text, { events: input.events });
  const derived = deriveHardFlags({
    flaws: input.flaws,
    flawOutcomes: input.flawOutcomes,
    metrics: input.metrics,
    events: input.events,
  });
  const report = finalizeReport(parsed, derived, {
    model: result.model,
    gradedAt: (opts.now ?? (() => new Date()))().toISOString(),
  });
  return { ...report, usage: result.usage };
}
