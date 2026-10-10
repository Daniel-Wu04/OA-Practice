import { RUBRIC_DIMENSIONS } from '@lp/shared';
import { describe, expect, it } from 'vitest';
import { GraderOutputError, parseGraderReport } from '../../src/grader/judge';
import { loadFixtureGraderInput, validReply } from './helpers';

const { events } = loadFixtureGraderInput('strong'); // seqs 1-24
const ctx = { events };
const parse = (value: unknown) => parseGraderReport(JSON.stringify(value), ctx);

type Reply = ReturnType<typeof validReply>;
const withChange = (change: (reply: Reply) => void): Reply => {
  const reply = validReply();
  change(reply);
  return reply;
};

describe('parseGraderReport: accepted shapes', () => {
  it('accepts a bare JSON object', () => {
    const parsed = parse(validReply());
    expect(parsed.dimensions.map((d) => d.dimension)).toEqual([...RUBRIC_DIMENSIONS]);
    expect(parsed.dimensions[0]).toEqual({
      dimension: 'approach',
      score: 4,
      evidence: [{ seq: 7, note: 'note for approach' }],
      comment: 'comment for approach',
    });
    expect(parsed.hardFlags).toEqual([]);
    expect(parsed.moments).toHaveLength(2);
    expect(parsed.summary).toContain('Solid session');
  });

  it('accepts an object wrapped in a ```json fence, with prose around it', () => {
    const text = `Here is the report:\n\`\`\`json\n${JSON.stringify(validReply(), null, 2)}\n\`\`\`\nHope that helps.`;
    expect(parseGraderReport(text, ctx).dimensions).toHaveLength(5);
    const bareFence = `\`\`\`\n${JSON.stringify(validReply())}\n\`\`\``;
    expect(parseGraderReport(bareFence, ctx).dimensions).toHaveLength(5);
  });

  it('extracts from the first { to the last } when there is no fence', () => {
    const text = `Sure. ${JSON.stringify(validReply())} Done.`;
    expect(parseGraderReport(text, ctx).summary).toContain('Solid session');
  });

  it('re-orders dimensions to RUBRIC_DIMENSIONS', () => {
    const reply = withChange((r) => r.dimensions.reverse());
    expect(parse(reply).dimensions.map((d) => d.dimension)).toEqual([...RUBRIC_DIMENSIONS]);
  });

  it('accepts hard flags with and without a seq, and drops unknown extra fields', () => {
    const reply = withChange((r) => {
      r.hardFlags = [
        { kind: 'unexplained-code', seq: 24, detail: 'Could not explain the guard.' },
        { kind: 'special-cased-test', detail: 'Returned a constant for one test.' },
      ];
      (r.dimensions[0] as unknown as Record<string, unknown>).extra = 'ignored';
    });
    const parsed = parse(reply);
    expect(parsed.hardFlags).toEqual(reply.hardFlags);
    expect(parsed.dimensions[0]).not.toHaveProperty('extra');
  });
});

describe('parseGraderReport: rejected shapes', () => {
  const cases: [string, Reply | string, RegExp][] = [
    ['not JSON', 'I think the candidate did well.', /not valid JSON/],
    ['a JSON array', '[1, 2]', /not valid JSON/],
    ['truncated JSON', '{"dimensions": [', /not valid JSON/],
    ['dimensions missing', withChange((r) => Reflect.deleteProperty(r, 'dimensions')), /dimensions.*must be an array.*missing/],
    ['dimensions not an array', withChange((r) => Reflect.set(r, 'dimensions', {})), /dimensions.*must be an array/],
    ['a dimension missing', withChange((r) => r.dimensions.pop()), /missing dimension\(s\): code-quality/],
    ['a dimension duplicated', withChange((r) => Reflect.set(r.dimensions[4] ?? {}, 'dimension', 'approach')), /"approach" appears more than once/],
    ['an unknown dimension', withChange((r) => Reflect.set(r.dimensions[1] ?? {}, 'dimension', 'speed')), /unknown dimension "speed"/],
    ['score 0', withChange((r) => Reflect.set(r.dimensions[0] ?? {}, 'score', 0)), /approach\)\.score: must be an integer from 1 to 4, got 0/],
    ['score 5', withChange((r) => Reflect.set(r.dimensions[0] ?? {}, 'score', 5)), /integer from 1 to 4, got 5/],
    ['score 2.5', withChange((r) => Reflect.set(r.dimensions[0] ?? {}, 'score', 2.5)), /integer from 1 to 4, got 2.5/],
    ['score a string', withChange((r) => Reflect.set(r.dimensions[0] ?? {}, 'score', '3')), /integer from 1 to 4, got "3"/],
    ['evidence empty', withChange((r) => Reflect.set(r.dimensions[2] ?? {}, 'evidence', [])), /verification\)\.evidence: must cite at least one event/],
    ['evidence missing', withChange((r) => Reflect.deleteProperty(r.dimensions[2] ?? {}, 'evidence')), /evidence: must be an array/],
    [
      'evidence seq not in the log',
      withChange((r) => Reflect.set(r.dimensions[3] ?? {}, 'evidence', [{ seq: 99, note: 'x' }])),
      /communication\)\.evidence\[0\]: seq 99 does not appear in the session log/,
    ],
    [
      'evidence seq not an integer',
      withChange((r) => Reflect.set(r.dimensions[3] ?? {}, 'evidence', [{ seq: '12', note: 'x' }])),
      /seq must be an integer, got "12"/,
    ],
    ['comment empty', withChange((r) => Reflect.set(r.dimensions[0] ?? {}, 'comment', '  ')), /approach\)\.comment: must be a non-empty string/],
    ['comment not a string', withChange((r) => Reflect.set(r.dimensions[0] ?? {}, 'comment', 7)), /comment: must be a non-empty string, got 7/],
    ['hardFlags missing', withChange((r) => Reflect.deleteProperty(r, 'hardFlags')), /hardFlags: must be an array/],
    ['hardFlags not an array', withChange((r) => Reflect.set(r, 'hardFlags', 'none')), /hardFlags: must be an array/],
    [
      'hardFlags unknown kind',
      withChange((r) => (r.hardFlags = [{ kind: 'cheated', detail: 'x' }])),
      /hardFlags\[0\]: unknown kind "cheated"/,
    ],
    [
      'hardFlags seq not in the log',
      withChange((r) => (r.hardFlags = [{ kind: 'shipped-flaw', seq: 500, detail: 'x' }])),
      /hardFlags\[0\]: seq 500 does not appear/,
    ],
    ['moments missing', withChange((r) => Reflect.deleteProperty(r, 'moments')), /moments: must be an array/],
    ['moments not an array', withChange((r) => Reflect.set(r, 'moments', {})), /moments: must be an array/],
    [
      'moments seq not in the log',
      withChange((r) => (r.moments = [{ seq: 25, kind: 'strength', text: 'x' }])),
      /moments\[0\]: seq 25 does not appear/,
    ],
    [
      'moments kind invalid',
      withChange((r) => (r.moments = [{ seq: 5, kind: 'praise', text: 'x' }])),
      /moments\[0\]: kind must be "strength" or "improve", got "praise"/,
    ],
    ['summary empty', withChange((r) => (r.summary = '')), /summary: must be a non-empty string/],
    ['summary missing', withChange((r) => Reflect.deleteProperty(r, 'summary')), /summary: must be a non-empty string/],
  ];

  it.each(cases)('throws GraderOutputError: %s', (_name, reply, message) => {
    const text = typeof reply === 'string' ? reply : JSON.stringify(reply);
    expect(() => parseGraderReport(text, ctx)).toThrow(GraderOutputError);
    expect(() => parseGraderReport(text, ctx)).toThrow(message);
  });

  it('names the error class', () => {
    expect(new GraderOutputError('x').name).toBe('GraderOutputError');
    expect(new GraderOutputError('x')).toBeInstanceOf(Error);
  });
});
