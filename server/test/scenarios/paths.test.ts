import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ScenarioManifest } from '@lp/shared';
import { isReadOnly, isTestPath, safeJoin } from '../../src/scenarios/index';

const manifest = {
  readOnlyPaths: ['README.md', 'tests/'],
  visibleTestPaths: ['tests/', 'spec/one.test.js'],
} as ScenarioManifest;

describe('safeJoin', () => {
  const root = path.resolve('/tmp/ws');

  it.each(['../x', '/etc/passwd', 'a/../../x', 'a\0b', '', '.'])('rejects %j', (rel) => {
    expect(() => safeJoin(root, rel)).toThrow();
  });

  it('accepts paths that stay inside the root', () => {
    expect(safeJoin(root, 'src/app.js')).toBe(path.join(root, 'src', 'app.js'));
    expect(safeJoin(root, 'a/../src/app.js')).toBe(path.join(root, 'src', 'app.js'));
  });

  it('rejects a sibling folder that shares the root as a name prefix', () => {
    expect(() => safeJoin(root, '../ws-evil/x')).toThrow();
  });
});

describe('isReadOnly / isTestPath', () => {
  it('matches exact entries and directory prefixes', () => {
    expect(isReadOnly('README.md', manifest)).toBe(true);
    expect(isReadOnly('tests/a/b.test.js', manifest)).toBe(true);
    expect(isReadOnly('src/app.js', manifest)).toBe(false);
    expect(isTestPath('tests/tasks.test.js', manifest)).toBe(true);
    expect(isTestPath('spec/one.test.js', manifest)).toBe(true);
    expect(isTestPath('src/app.js', manifest)).toBe(false);
  });

  it('does not treat a file entry as a prefix, nor a directory entry as a name prefix', () => {
    expect(isReadOnly('README.md.bak', manifest)).toBe(false);
    expect(isReadOnly('tests-extra/x.js', manifest)).toBe(false);
    expect(isTestPath('spec/one.test.js.map', manifest)).toBe(false);
  });
});
