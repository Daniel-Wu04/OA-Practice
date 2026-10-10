import { describe, expect, it } from 'vitest';
import { computeFlawOutcomes } from '../../src/grader/metrics';
import { apply, end, events, flaw, input, paste, start } from './builders';

const MUTATED = "  if (task) return res.status(404).json({ error: 'nope' });";
const BLOCK = ['const task = find();', MUTATED, 'res.json(task);'].join('\n');

describe('computeFlawOutcomes', () => {
  const f1 = flaw('f-1', 'a1', 0, MUTATED);

  it('avoided: the flawed block was never applied or matched-pasted', () => {
    const [outcome] = computeFlawOutcomes(input({ flaws: [f1], events: events(start(), end(10)) }));
    expect(outcome).toEqual({ flawId: 'f-1', outcome: 'avoided' });
    expect(outcome && 'appliedAtSeq' in outcome).toBe(false);
  });

  it('does not count an unmatched paste, an apply of another block, or another response', () => {
    const evs = events(
      start(),
      paste(5, 'src/a.js', BLOCK), // not matched to an AI response
      apply(10, 'a1', 1, 'src/a.js', BLOCK), // same response, other block
      apply(15, 'a2', 0, 'src/a.js', BLOCK), // other response
      paste(20, 'src/a.js', BLOCK, { responseId: 'a1', blockIndex: 2 }),
      end(30),
    );
    expect(computeFlawOutcomes(input({ flaws: [f1], events: evs, finalFiles: { 'src/a.js': BLOCK } }))[0]?.outcome).toBe('avoided');
  });

  it('caught: applied, but the mutated line is not in the final code', () => {
    const evs = events(start(), apply(10, 'a1', 0, 'src/a.js', BLOCK), end(30));
    const finalFiles = { 'src/a.js': "  if (!task) return res.status(404).json({ error: 'nope' });\n" };
    expect(computeFlawOutcomes(input({ flaws: [f1], events: evs, starterFiles: {}, finalFiles }))).toEqual([
      { flawId: 'f-1', outcome: 'caught', appliedAtSeq: 2 },
    ]);
  });

  it('shipped: the mutated line is in the final code (compared trimmed)', () => {
    const evs = events(start(), apply(10, 'a1', 0, 'src/a.js', BLOCK), end(30));
    const finalFiles = { 'src/a.js': `function f() {\n\t\t${MUTATED.trim()}   \n}\n` };
    expect(computeFlawOutcomes(input({ flaws: [f1], events: evs, starterFiles: { 'src/a.js': 'function f() {\n}\n' }, finalFiles }))).toEqual([
      { flawId: 'f-1', outcome: 'shipped', appliedAtSeq: 2 },
    ]);
  });

  it('caught: the mutated line was already in the starter version of that file', () => {
    const evs = events(start(), apply(10, 'a1', 0, 'src/a.js', BLOCK), end(30));
    const files = { 'src/a.js': `${MUTATED}\n` };
    expect(computeFlawOutcomes(input({ flaws: [f1], events: evs, starterFiles: files, finalFiles: files }))[0]?.outcome).toBe('caught');
  });

  it('checks every final file, each against its own starter version', () => {
    const evs = events(start(), apply(10, 'a1', 0, 'src/a.js', BLOCK), end(30));
    // The line is in a.js's starter (does not count there) but new in b.js (counts).
    const starterFiles = { 'src/a.js': `${MUTATED}\n`, 'src/b.js': 'other\n' };
    const finalFiles = { 'src/a.js': `${MUTATED}\n`, 'src/b.js': `other\n${MUTATED}\n` };
    expect(computeFlawOutcomes(input({ flaws: [f1], events: evs, starterFiles, finalFiles }))[0]?.outcome).toBe('shipped');
    // A new file (missing from the starter) counts as having no starter lines.
    expect(
      computeFlawOutcomes(input({ flaws: [f1], events: evs, starterFiles: {}, finalFiles: { 'src/new.js': MUTATED } }))[0]?.outcome,
    ).toBe('shipped');
  });

  it('counts a matched paste as applying the block', () => {
    const evs = events(start(), paste(10, 'src/a.js', BLOCK, { responseId: 'a1', blockIndex: 0 }), end(30));
    expect(computeFlawOutcomes(input({ flaws: [f1], events: evs, finalFiles: { 'src/a.js': MUTATED } }))).toEqual([
      { flawId: 'f-1', outcome: 'shipped', appliedAtSeq: 2 },
    ]);
  });

  it('appliedAtSeq is the first insert in time order, and results follow the flaw order', () => {
    const evs = events(
      start(),
      apply(20, 'a1', 0, 'src/a.js', BLOCK), // seq 2, but later in time than the paste below
      paste(10, 'src/a.js', BLOCK, { responseId: 'a1', blockIndex: 0 }), // seq 3
      apply(15, 'a2', 0, 'src/a.js', 'other();'), // seq 4
      end(30),
    );
    const f2 = flaw('f-2', 'a2', 0, 'other(); // mutated');
    expect(computeFlawOutcomes(input({ flaws: [f2, f1], events: evs }))).toEqual([
      { flawId: 'f-2', outcome: 'caught', appliedAtSeq: 4 },
      { flawId: 'f-1', outcome: 'caught', appliedAtSeq: 3 },
    ]);
  });
});
