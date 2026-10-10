import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createWorkspace, loadScenario, prepareFinalRun } from '../../src/scenarios/index';
import { makeToyRoot, removeTmpDirs } from './helpers';

afterEach(removeTmpDirs);

describe('createWorkspace', () => {
  it('copies starter files and symlinks node_modules to the starter', async () => {
    const { tmp, toyDir } = await makeToyRoot();
    const scenario = await loadScenario(toyDir);
    const dest = path.join(tmp, 'ws');
    await createWorkspace(scenario, dest);

    const original = await fs.readFile(path.join(toyDir, 'starter', 'src', 'app.js'), 'utf8');
    expect(await fs.readFile(path.join(dest, 'src', 'app.js'), 'utf8')).toBe(original);
    expect(await fs.readFile(path.join(dest, 'package-lock.json'), 'utf8')).toBe(
      await fs.readFile(path.join(toyDir, 'starter', 'package-lock.json'), 'utf8'),
    );

    const link = path.join(dest, 'node_modules');
    expect((await fs.lstat(link)).isSymbolicLink()).toBe(true);
    expect(await fs.readlink(link)).toBe(path.join(toyDir, 'starter', 'node_modules'));
    expect((await fs.stat(path.join(link, 'jest', 'bin', 'jest.js'))).isFile()).toBe(true);
  });

  it('leaves the starter untouched when the copy is edited', async () => {
    const { tmp, toyDir } = await makeToyRoot();
    const scenario = await loadScenario(toyDir);
    const dest = path.join(tmp, 'ws');
    await createWorkspace(scenario, dest);
    const before = await fs.readFile(path.join(toyDir, 'starter', 'src', 'app.js'), 'utf8');
    await fs.writeFile(path.join(dest, 'src', 'app.js'), 'edited');
    expect(await fs.readFile(path.join(toyDir, 'starter', 'src', 'app.js'), 'utf8')).toBe(before);
  });

  it('accepts an existing empty directory and rejects a non-empty one', async () => {
    const { tmp, toyDir } = await makeToyRoot();
    const scenario = await loadScenario(toyDir);
    const empty = path.join(tmp, 'empty');
    await fs.mkdir(empty);
    await createWorkspace(scenario, empty);
    expect((await fs.stat(path.join(empty, 'src', 'app.js'))).isFile()).toBe(true);

    await expect(createWorkspace(scenario, empty)).rejects.toThrow(/not empty/);
    const file = path.join(tmp, 'a-file');
    await fs.writeFile(file, 'x');
    await expect(createWorkspace(scenario, file)).rejects.toThrow();
  });
});

describe('prepareFinalRun', () => {
  it('keeps workspace edits, overlays hidden tests and links node_modules', async () => {
    const { tmp, toyDir } = await makeToyRoot();
    const scenario = await loadScenario(toyDir);
    const workspace = path.join(tmp, 'ws');
    await createWorkspace(scenario, workspace);
    await fs.writeFile(path.join(workspace, 'src', 'app.js'), '// candidate edit\n');
    await fs.writeFile(path.join(workspace, 'src', 'extra.js'), '// new file\n');

    const finalDir = path.join(tmp, 'final');
    await prepareFinalRun(workspace, scenario, finalDir);

    expect(await fs.readFile(path.join(finalDir, 'src', 'app.js'), 'utf8')).toBe('// candidate edit\n');
    expect(await fs.readFile(path.join(finalDir, 'src', 'extra.js'), 'utf8')).toBe('// new file\n');
    const hidden = await fs.readFile(path.join(toyDir, 'hidden-tests', 'tests', 'tasks.hidden.test.js'), 'utf8');
    expect(await fs.readFile(path.join(finalDir, 'tests', 'tasks.hidden.test.js'), 'utf8')).toBe(hidden);
    expect(await fs.readFile(path.join(finalDir, 'tests', 'tasks.test.js'), 'utf8')).toBe(
      await fs.readFile(path.join(workspace, 'tests', 'tasks.test.js'), 'utf8'),
    );
    const link = path.join(finalDir, 'node_modules');
    expect((await fs.lstat(link)).isSymbolicLink()).toBe(true);
    expect(await fs.readlink(link)).toBe(path.join(toyDir, 'starter', 'node_modules'));
    // The workspace itself was not given the hidden tests.
    await expect(fs.stat(path.join(workspace, 'tests', 'tasks.hidden.test.js'))).rejects.toThrow();
  });

  it('throws when the destination is not empty', async () => {
    const { tmp, toyDir } = await makeToyRoot();
    const scenario = await loadScenario(toyDir);
    const workspace = path.join(tmp, 'ws');
    await createWorkspace(scenario, workspace);
    await expect(prepareFinalRun(workspace, scenario, workspace)).rejects.toThrow(/not empty/);
  });
});
