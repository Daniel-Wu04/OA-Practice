import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { listFiles, loadScenario, readFiles } from '../../src/scenarios/index';
import { makeToyRoot, removeTmpDirs } from './helpers';

afterEach(removeTmpDirs);

describe('listFiles', () => {
  it('lists the toy starter sorted, without node_modules or package-lock.json', async () => {
    const { toyDir } = await makeToyRoot();
    const { manifest } = await loadScenario(toyDir);
    const entries = await listFiles(path.join(toyDir, 'starter'), manifest);
    expect(entries.map((e) => e.path)).toEqual([
      'README.md',
      'package.json',
      'src/app.js',
      'src/tasksRepository.js',
      'tests/tasks.test.js',
    ]);
    const byPath = Object.fromEntries(entries.map((e) => [e.path, e]));
    expect(byPath['README.md']).toEqual({ path: 'README.md', readOnly: true, isTest: false });
    expect(byPath['tests/tasks.test.js']).toEqual({ path: 'tests/tasks.test.js', readOnly: true, isTest: true });
    expect(byPath['src/app.js']).toEqual({ path: 'src/app.js', readOnly: false, isTest: false });
  });

  it('skips dotfiles and .git, and does not follow symlinks', async () => {
    const { toyDir } = await makeToyRoot();
    const { manifest } = await loadScenario(toyDir);
    const starter = path.join(toyDir, 'starter');
    await fs.mkdir(path.join(starter, '.git'));
    await fs.writeFile(path.join(starter, '.git', 'HEAD'), 'ref');
    await fs.writeFile(path.join(starter, '.eslintrc'), '{}');
    await fs.symlink(path.join(starter, 'src'), path.join(starter, 'linked'), 'dir');
    const paths = (await listFiles(starter, manifest)).map((e) => e.path);
    expect(paths.some((p) => p.startsWith('.') || p.startsWith('linked'))).toBe(false);
  });
});

describe('readFiles', () => {
  it('returns UTF-8 text keyed by path and skips binary files and excluded entries', async () => {
    const { toyDir } = await makeToyRoot();
    const starter = path.join(toyDir, 'starter');
    await fs.writeFile(path.join(starter, 'blob.bin'), Buffer.from([1, 2, 0, 3]));
    await fs.writeFile(path.join(starter, 'latin1.txt'), Buffer.from([0xff, 0xfe, 0x41]));
    const files = await readFiles(starter);
    expect(Object.keys(files).sort()).toEqual([
      'README.md',
      'package.json',
      'src/app.js',
      'src/tasksRepository.js',
      'tests/tasks.test.js',
    ]);
    expect(files['src/app.js']).toBe(await fs.readFile(path.join(starter, 'src', 'app.js'), 'utf8'));
  });
});
