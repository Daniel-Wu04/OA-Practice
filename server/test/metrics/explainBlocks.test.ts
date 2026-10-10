import { describe, expect, it } from 'vitest';
import { selectExplainBlocks } from '../../src/grader/metrics';
import { apply, codeLines, end, events, input, paste, start } from './builders';

const join = (rows: string[]) => rows.join('\n');

describe('selectExplainBlocks', () => {
  it('caps endLine at 20 lines', () => {
    const rows = codeLines(30);
    const [block] = selectExplainBlocks(input({ events: events(start(), apply(10, 'a1', 0, 'src/big.js', join(rows)), end(60)), finalFiles: { 'src/big.js': join(rows) + '\n' } }));
    expect(block).toMatchObject({ blockId: 'a1:0', responseId: 'a1', blockIndex: 0, path: 'src/big.js', startLine: 1, endLine: 20 });
    expect(block?.code).toBe(join(rows.slice(0, 20)));
  });

  it('caps endLine at the end of the final file', () => {
    const [one, two, three] = codeLines(3);
    const insert = join([one!, two!, three!, '  x();', '  y();', '  z();']);
    const [block] = selectExplainBlocks(input({ events: events(start(), apply(10, 'a1', 0, 'src/a.js', insert), end(60)), finalFiles: { 'src/a.js': join(['// header', one!, two!, three!]) } }));
    expect(block).toMatchObject({ startLine: 2, endLine: 4 });
    expect(block?.code).toBe(join([one!, two!, three!]));
  });

  it('ends at startLine + insert length - 1 when that is the smallest', () => {
    const rows = codeLines(10);
    const [block] = selectExplainBlocks(input({ events: events(start(), apply(10, 'a1', 0, 'src/a.js', join(rows.slice(0, 4))), end(60)), finalFiles: { 'src/a.js': join(rows) } }));
    expect(block).toMatchObject({ startLine: 1, endLine: 4 });
  });

  it('needs at least 3 surviving lines, and blank lines do not count', () => {
    const rows = codeLines(5);
    const finalFiles = { 'src/a.js': join([rows[0]!, '', rows[1]!, '', 'unrelated()']) };
    const insert = join([rows[0]!, '', '', rows[1]!, rows[2]!, rows[3]!]); // two survive
    expect(selectExplainBlocks(input({ events: events(start(), apply(10, 'a1', 0, 'src/a.js', insert), end(60)), finalFiles }))).toEqual([]);
    // Three survive.
    const withThird = { 'src/a.js': finalFiles['src/a.js'] + '\n' + rows[2]! };
    expect(selectExplainBlocks(input({ events: events(start(), apply(10, 'a1', 0, 'src/a.js', insert), end(60)), finalFiles: withThird }))).toHaveLength(1);
  });

  it('skips inserts whose file is missing from the final code', () => {
    const rows = join(codeLines(5));
    expect(selectExplainBlocks(input({ events: events(start(), apply(10, 'a1', 0, 'src/gone.js', rows), end(60)), finalFiles: {} }))).toEqual([]);
  });

  it('anchors startLine on the first surviving line with >= 8 non-whitespace characters, at its first match in the file', () => {
    const insert = join(['});', 'x();', '  const result = compute(a, b);', 'y();']);
    const finalFiles = { 'src/a.js': join(['// header', '});', 'x();', 'const result = compute(a, b);', 'y();', 'const result = compute(a, b);']) };
    const [block] = selectExplainBlocks(input({ events: events(start(), apply(10, 'a1', 0, 'src/a.js', insert), end(60)), finalFiles }));
    // Not line 2 (`});` is too short to anchor) and not line 6 (a later duplicate); endLine = min(4 + 4 - 1, 23, 6).
    expect(block).toMatchObject({ startLine: 4, endLine: 6 });
  });

  it('drops a candidate whose surviving lines are all too short to anchor on', () => {
    const insert = join(['a();', 'b();', 'c();', '});']);
    const finalFiles = { 'src/a.js': insert };
    expect(selectExplainBlocks(input({ events: events(start(), apply(10, 'a1', 0, 'src/a.js', insert), end(60)), finalFiles }))).toEqual([]);
  });

  it('only the first insert of each (responseId, blockIndex) is a candidate', () => {
    const rowsA = join(codeLines(3, 'alpha'));
    const rowsB = join(codeLines(3, 'bravo'));
    const evs = events(
      start(),
      apply(10, 'a1', 0, 'src/a.js', rowsA), // seq 2
      apply(20, 'a2', 0, 'src/a.js', rowsB), // seq 3
      apply(30, 'a1', 0, 'src/a.js', rowsA), // seq 4, applied again: still ranks by seq 2
      end(60),
    );
    const blocks = selectExplainBlocks(input({ events: evs, finalFiles: { 'src/a.js': `${rowsA}\n${rowsB}\n` } }));
    expect(blocks.map((b) => b.blockId)).toEqual(['a2:0', 'a1:0']);
  });

  it('ranks by surviving-line count, then breaks ties by later seq', () => {
    const big = codeLines(5, 'big');
    const t1 = codeLines(3, 'tie1');
    const t2 = codeLines(3, 'tie2');
    const t3 = codeLines(3, 'tie3');
    const evs = events(
      start(),
      apply(10, 'a1', 0, 'src/a.js', join(t1)), // seq 2
      apply(20, 'a2', 0, 'src/a.js', join(t2)), // seq 3
      apply(30, 'a3', 0, 'src/a.js', join(big)), // seq 4: most surviving lines, but seq between
      apply(40, 'a4', 0, 'src/a.js', join(t3)), // seq 5
      end(60),
    );
    const finalFiles = { 'src/a.js': join([...t1, ...t2, ...big, ...t3]) };
    const all = selectExplainBlocks(input({ events: evs, finalFiles }), 10);
    expect(all.map((b) => b.blockId)).toEqual(['a3:0', 'a4:0', 'a2:0', 'a1:0']);
    expect(selectExplainBlocks(input({ events: evs, finalFiles })).map((b) => b.blockId)).toEqual(['a3:0', 'a4:0']);
  });

  it('honours max', () => {
    const rows = join(codeLines(3));
    const evs = events(start(), apply(10, 'a1', 0, 'src/a.js', rows), end(60));
    const finalFiles = { 'src/a.js': rows };
    expect(selectExplainBlocks(input({ events: evs, finalFiles }), 0)).toEqual([]);
    expect(selectExplainBlocks(input({ events: evs, finalFiles }), 1)).toHaveLength(1);
  });

  it('treats a matched paste as an AI insert, using the paste path and matched block', () => {
    const rows = join(codeLines(4));
    const evs = events(start(), paste(10, 'src/p.js', rows, { responseId: 'a7', blockIndex: 2 }), paste(20, 'src/q.js', rows), end(60));
    const blocks = selectExplainBlocks(input({ events: evs, finalFiles: { 'src/p.js': rows, 'src/q.js': rows } }));
    expect(blocks).toMatchObject([{ blockId: 'a7:2', responseId: 'a7', blockIndex: 2, path: 'src/p.js', startLine: 1, endLine: 4 }]);
  });
});
