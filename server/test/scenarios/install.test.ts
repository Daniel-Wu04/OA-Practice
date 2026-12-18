import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { main } from '../../scripts/install-scenarios';
import { copyBundledScenarios, listScenarios } from '../../src/scenarios';
import { makeTmp, removeTmpDirs } from './helpers';

afterEach(removeTmpDirs);

async function exists(p: string): Promise<boolean> {
  return fs.lstat(p).then(
    () => true,
    () => false,
  );
}

/** Made-up scenario folders: a manifest, a starter file and an installed dependency. */
async function makeSource(root: string, ids: string[]): Promise<string> {
  const sourceDir = path.join(root, 'source');
  for (const id of ids) {
    const dir = path.join(sourceDir, id);
    await fs.mkdir(path.join(dir, 'starter', 'node_modules', 'dep'), { recursive: true });
    await fs.writeFile(path.join(dir, 'scenario.json'), '{}');
    await fs.writeFile(path.join(dir, 'starter', 'app.js'), 'x');
    await fs.writeFile(path.join(dir, 'starter', 'node_modules', 'dep', 'index.js'), 'y');
  }
  await fs.mkdir(sourceDir, { recursive: true });
  return sourceDir;
}

describe('copyBundledScenarios', () => {
  it('copies a scenario without its node_modules', async () => {
    const tmp = await makeTmp();
    const sourceDir = await makeSource(tmp, ['one']);
    const scenariosDir = path.join(tmp, 'data', 'scenarios');
    const results = await copyBundledScenarios(sourceDir, scenariosDir);
    expect(results).toEqual([{ id: 'one', action: 'copied' }]);
    const dest = path.join(scenariosDir, 'one');
    expect(await exists(path.join(dest, 'scenario.json'))).toBe(true);
    expect(await exists(path.join(dest, 'starter', 'app.js'))).toBe(true);
    expect(await exists(path.join(dest, 'starter', 'node_modules'))).toBe(false);
  });

  it('skips an id that already exists and leaves it untouched', async () => {
    const tmp = await makeTmp();
    const sourceDir = await makeSource(tmp, ['one']);
    const scenariosDir = path.join(tmp, 'data', 'scenarios');
    const dest = path.join(scenariosDir, 'one');
    await fs.mkdir(dest, { recursive: true });
    await fs.writeFile(path.join(dest, 'marker.txt'), 'mine');
    const results = await copyBundledScenarios(sourceDir, scenariosDir);
    expect(results).toEqual([{ id: 'one', action: 'skipped' }]);
    expect(await fs.readdir(dest)).toEqual(['marker.txt']);
    expect(await fs.readFile(path.join(dest, 'marker.txt'), 'utf8')).toBe('mine');
  });

  it('ignores a file, a folder without a manifest and a hidden folder', async () => {
    const tmp = await makeTmp();
    const sourceDir = await makeSource(tmp, ['real', '.hidden']);
    await fs.writeFile(path.join(sourceDir, 'README.md'), 'notes');
    await fs.mkdir(path.join(sourceDir, 'no-manifest', 'starter'), { recursive: true });
    await fs.writeFile(path.join(sourceDir, 'no-manifest', 'starter', 'app.js'), 'x');
    const scenariosDir = path.join(tmp, 'data', 'scenarios');
    const results = await copyBundledScenarios(sourceDir, scenariosDir);
    expect(results).toEqual([{ id: 'real', action: 'copied' }]);
    expect(await fs.readdir(scenariosDir)).toEqual(['real']);
  });

  it('returns the ids in ascending order', async () => {
    const tmp = await makeTmp();
    const sourceDir = await makeSource(tmp, ['b', 'a', 'c']);
    const results = await copyBundledScenarios(sourceDir, path.join(tmp, 'data', 'scenarios'));
    expect(results.map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });

  it('rejects when the source folder is missing or holds no scenario', async () => {
    const tmp = await makeTmp();
    const scenariosDir = path.join(tmp, 'data', 'scenarios');
    await expect(copyBundledScenarios(path.join(tmp, 'missing'), scenariosDir)).rejects.toThrow(
      /No bundled scenarios found/,
    );
    const emptySource = path.join(tmp, 'empty');
    await fs.mkdir(emptySource);
    await fs.writeFile(path.join(emptySource, 'README.md'), 'notes');
    await expect(copyBundledScenarios(emptySource, scenariosDir)).rejects.toThrow(/No bundled scenarios found/);
  });

  it('leaves no .scenarios-installing folder beside the scenarios folder after a copy', async () => {
    const tmp = await makeTmp();
    const sourceDir = await makeSource(tmp, ['one', 'two']);
    const dataDir = path.join(tmp, 'data');
    await copyBundledScenarios(sourceDir, path.join(dataDir, 'scenarios'));
    expect((await fs.readdir(dataDir)).sort()).toEqual(['scenarios']);
  });

  it('rejects when the scenarios folder is a file and leaves no .scenarios-installing folder', async () => {
    const tmp = await makeTmp();
    const sourceDir = await makeSource(tmp, ['one']);
    const dataDir = path.join(tmp, 'data');
    await fs.mkdir(dataDir);
    const scenariosDir = path.join(dataDir, 'scenarios');
    await fs.writeFile(scenariosDir, 'not a folder');
    await expect(copyBundledScenarios(sourceDir, scenariosDir)).rejects.toThrow();
    expect(await fs.readdir(dataDir)).toEqual(['scenarios']);
  });
});

/** The capturing, offline stand-ins every `main` test passes in. */
function makeDeps() {
  const logged: string[] = [];
  const errors: string[] = [];
  const npmCwds: string[] = [];
  const exitCodes = new Map<string, number>();
  const runNpmInstall = async (cwd: string): Promise<number> => {
    npmCwds.push(cwd);
    const code = exitCodes.get(path.basename(path.dirname(cwd))) ?? 0;
    if (code === 0) {
      await fs.mkdir(path.join(cwd, 'node_modules', 'jest'), { recursive: true });
    }
    return code;
  };
  return {
    logged,
    errors,
    npmCwds,
    exitCodes,
    log: (line: string) => logged.push(line),
    logError: (line: string) => errors.push(line),
    runNpmInstall,
  };
}

describe('install-scenarios main()', () => {
  it('rejects any argument with the usage line and touches nothing', async () => {
    const tmp = await makeTmp();
    const sourceDir = await makeSource(tmp, ['a']);
    const dataDir = path.join(tmp, 'data');
    const deps = makeDeps();
    const code = await main(['extra'], {
      env: { PRACTICE_DATA_DIR: dataDir },
      sourceDir,
      envFile: path.join(tmp, 'none.env'),
      ...deps,
    });
    expect(code).toBe(1);
    expect(deps.errors).toEqual(['Usage: pnpm scenarios:install   (takes no arguments)']);
    expect(deps.logged).toEqual([]);
    expect(deps.npmCwds).toEqual([]);
    expect(await exists(dataDir)).toBe(false);
  });

  it('copies each scenario, runs npm in its starter folder and reports each one', async () => {
    const tmp = await makeTmp();
    const sourceDir = await makeSource(tmp, ['b', 'a']);
    const dataDir = path.join(tmp, 'data');
    const scenariosDir = path.join(dataDir, 'scenarios');
    const deps = makeDeps();
    const code = await main([], {
      env: { PRACTICE_DATA_DIR: dataDir },
      sourceDir,
      envFile: path.join(tmp, 'none.env'),
      ...deps,
    });
    expect(code).toBe(0);
    expect(deps.npmCwds).toEqual([path.join(scenariosDir, 'a', 'starter'), path.join(scenariosDir, 'b', 'starter')]);
    expect(deps.logged).toEqual([
      '✔ a — copied, packages installed',
      '✔ b — copied, packages installed',
      `Scenarios folder: ${scenariosDir}`,
    ]);
    expect(deps.errors).toEqual([]);
  });

  it('on a second run skips the copies and the installs', async () => {
    const tmp = await makeTmp();
    const sourceDir = await makeSource(tmp, ['a', 'b']);
    const dataDir = path.join(tmp, 'data');
    const scenariosDir = path.join(dataDir, 'scenarios');
    const first = makeDeps();
    await main([], { env: { PRACTICE_DATA_DIR: dataDir }, sourceDir, envFile: path.join(tmp, 'none.env'), ...first });
    expect(first.npmCwds).toHaveLength(2);

    const second = makeDeps();
    const code = await main([], {
      env: { PRACTICE_DATA_DIR: dataDir },
      sourceDir,
      envFile: path.join(tmp, 'none.env'),
      ...second,
    });
    expect(code).toBe(0);
    expect(second.npmCwds).toEqual([]);
    expect(second.logged).toEqual([
      '✔ a — already there, packages already installed',
      '✔ b — already there, packages already installed',
      `Scenarios folder: ${scenariosDir}`,
    ]);
  });

  it('reads PRACTICE_DATA_DIR from the env file when env has none, and takes nothing else from it', async () => {
    const tmp = await makeTmp();
    const sourceDir = await makeSource(tmp, ['a']);
    const dataDir = path.join(tmp, 'from-file');
    const envFile = path.join(tmp, 'file.env');
    await fs.writeFile(envFile, `PRACTICE_DATA_DIR="${dataDir}"\nPRACTICE_ANTHROPIC_API_KEY=test-value-not-a-key\n`);
    const keyBefore = process.env.PRACTICE_ANTHROPIC_API_KEY;
    const dataDirBefore = process.env.PRACTICE_DATA_DIR;
    const deps = makeDeps();
    const code = await main([], { env: {}, sourceDir, envFile, ...deps });
    expect(code).toBe(0);
    expect(await exists(path.join(dataDir, 'scenarios', 'a', 'scenario.json'))).toBe(true);
    expect(deps.logged.at(-1)).toBe(`Scenarios folder: ${path.join(dataDir, 'scenarios')}`);
    expect(process.env.PRACTICE_ANTHROPIC_API_KEY).toBe(keyBefore);
    expect(process.env.PRACTICE_DATA_DIR).toBe(dataDirBefore);
  });

  it('prefers a PRACTICE_DATA_DIR in env over the one in the env file', async () => {
    const tmp = await makeTmp();
    const sourceDir = await makeSource(tmp, ['a']);
    const fromEnv = path.join(tmp, 'from-env');
    const fromFile = path.join(tmp, 'from-file');
    const envFile = path.join(tmp, 'file.env');
    await fs.writeFile(envFile, `PRACTICE_DATA_DIR="${fromFile}"\n`);
    const deps = makeDeps();
    const code = await main([], { env: { PRACTICE_DATA_DIR: fromEnv }, sourceDir, envFile, ...deps });
    expect(code).toBe(0);
    expect(await exists(path.join(fromEnv, 'scenarios', 'a'))).toBe(true);
    expect(await exists(fromFile)).toBe(false);
  });

  it('keeps going when one install fails and returns 1', async () => {
    const tmp = await makeTmp();
    const sourceDir = await makeSource(tmp, ['a', 'b']);
    const dataDir = path.join(tmp, 'data');
    const scenariosDir = path.join(dataDir, 'scenarios');
    const deps = makeDeps();
    deps.exitCodes.set('a', 3);
    const code = await main([], {
      env: { PRACTICE_DATA_DIR: dataDir },
      sourceDir,
      envFile: path.join(tmp, 'none.env'),
      ...deps,
    });
    expect(code).toBe(1);
    expect(deps.npmCwds).toEqual([path.join(scenariosDir, 'a', 'starter'), path.join(scenariosDir, 'b', 'starter')]);
    expect(deps.errors).toEqual([
      `✘ a — copied, npm install failed (exit 3). Run it yourself in ${path.join(scenariosDir, 'a', 'starter')}`,
    ]);
    expect(deps.logged).toEqual(['✔ b — copied, packages installed', `Scenarios folder: ${scenariosDir}`]);
  });

  it('the scenarios bundled in the repo are all valid', async () => {
    const bundled = fileURLToPath(new URL('../../../scenarios', import.meta.url));
    const items = await listScenarios(bundled);
    expect(items.length).toBeGreaterThan(0);
    expect(items.filter((item) => !item.valid).map((item) => item.id)).toEqual([]);
  });
});
