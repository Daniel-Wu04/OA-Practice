import { describe, expect, it } from 'vitest';
import { GraderOutputError, gradeSession } from '../../src/grader/judge';
import { FakeProvider } from '../../src/providers';
import { loadFixtureGraderInput, validReply } from './helpers';

const NOW = new Date('2026-10-10T12:34:56.000Z');

describe('gradeSession', () => {
  it('builds the request, parses the reply and finalizes the report in one call', async () => {
    const input = loadFixtureGraderInput('strong', { model: 'grader-model' });
    const provider = new FakeProvider([JSON.stringify(validReply())]);
    const report = await gradeSession(provider, input, { now: () => NOW });

    expect(provider.calls).toHaveLength(1);
    expect(provider.calls[0]?.purpose).toBe('grader');
    expect(provider.calls[0]?.model).toBe('grader-model');
    expect(report.gradedAt).toBe('2026-10-10T12:34:56.000Z');
    expect(report.model).toBe('grader-model');
    expect(report.dimensions).toHaveLength(5);
    expect(report.dimensions.map((d) => d.score)).toEqual([4, 3, 3, 3, 4]);
    expect(report.hardFlags).toEqual([]);
    expect(report.moments).toHaveLength(2);
    expect(report.summary).not.toBe('');
  });

  it('uses the model the provider reports, not the one requested', async () => {
    const input = loadFixtureGraderInput('strong', { model: 'asked-for' });
    const provider = {
      name: 'fake' as const,
      async complete() {
        return {
          text: JSON.stringify(validReply()),
          model: 'answered-with',
          usage: { inputTokens: 1, outputTokens: 1 },
          stopReason: 'end_turn',
          latencyMs: 1,
        };
      },
    };
    expect((await gradeSession(provider, input)).model).toBe('answered-with');
  });

  it('defaults gradedAt to the current time', async () => {
    const input = loadFixtureGraderInput('strong');
    const before = Date.now();
    const report = await gradeSession(new FakeProvider([JSON.stringify(validReply())]), input);
    expect(Date.parse(report.gradedAt)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(report.gradedAt)).toBeLessThanOrEqual(Date.now());
  });

  it('adds derived flags and caps verification for a shipped flaw (weak fixture)', async () => {
    const input = loadFixtureGraderInput('weak');
    const provider = new FakeProvider([JSON.stringify(validReply())]); // verification 3, no flags
    const report = await gradeSession(provider, input, { now: () => NOW });
    expect(report.hardFlags.map((f) => [f.kind, f.seq])).toEqual([['shipped-flaw', 16]]);
    expect(report.dimensions.find((d) => d.dimension === 'verification')?.score).toBe(1);
  });

  it('throws GraderOutputError on junk, after exactly one provider call', async () => {
    const provider = new FakeProvider(['Sorry, I cannot grade this.']);
    await expect(gradeSession(provider, loadFixtureGraderInput('strong'))).rejects.toThrow(GraderOutputError);
    expect(provider.calls).toHaveLength(1);
  });

  it('forwards the abort signal and does not retry', async () => {
    const provider = new FakeProvider([JSON.stringify(validReply())]);
    const controller = new AbortController();
    controller.abort();
    await expect(gradeSession(provider, loadFixtureGraderInput('strong'), { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(provider.calls).toHaveLength(1);
  });
});
