import { describe, expect, it } from 'vitest';
import { makeUnifiedDiff } from '../../src/grader/judge';

describe('makeUnifiedDiff', () => {
  it('is empty when nothing differs', () => {
    expect(makeUnifiedDiff({}, {})).toBe('');
    expect(makeUnifiedDiff({ 'a.js': 'x\n', 'b.js': 'y\n' }, { 'a.js': 'x\n', 'b.js': 'y\n' })).toBe('');
  });

  it('shows changed, added and deleted files, sorted by path, and skips unchanged ones', () => {
    const before = { 'src/b.js': 'one\ntwo\nthree\n', 'src/gone.js': 'bye\n', 'src/same.js': 'same\n' };
    const after = { 'src/b.js': 'one\n2\nthree\n', 'src/a-new.js': 'hello\n', 'src/same.js': 'same\n' };
    const diff = makeUnifiedDiff(before, after);

    expect(diff).toContain('--- src/b.js');
    expect(diff).toContain('-two\n+2\n');
    expect(diff).toContain('--- src/a-new.js');
    expect(diff).toContain('+hello\n');
    expect(diff).toContain('--- src/gone.js');
    expect(diff).toContain('-bye\n');
    expect(diff).not.toContain('same.js');

    const order = ['src/a-new.js', 'src/b.js', 'src/gone.js'].map((p) => diff.indexOf(`--- ${p}`));
    expect(order).toEqual([...order].sort((x, y) => x - y));
  });

  it('keeps two lines of context', () => {
    const before = { 'f.js': ['1', '2', '3', '4', '5', '6', '7', '8', '9'].join('\n') + '\n' };
    const after = { 'f.js': ['1', '2', '3', '4', 'five', '6', '7', '8', '9'].join('\n') + '\n' };
    const diff = makeUnifiedDiff(before, after);
    expect(diff).toContain(' 3\n 4\n-5\n+five\n 6\n 7\n');
    expect(diff).not.toContain(' 2\n');
    expect(diff).not.toContain(' 8\n');
  });
});
