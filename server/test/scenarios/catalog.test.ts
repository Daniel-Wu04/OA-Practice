import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { listScenarios, loadScenario } from '../../src/scenarios/index';
import { makeTmp, makeToyRoot, removeTmpDirs } from './helpers';

afterEach(removeTmpDirs);

describe('listScenarios', () => {
  it('returns [] when the directory does not exist', async () => {
    const tmp = await makeTmp();
    expect(await listScenarios(path.join(tmp, 'nope'))).toEqual([]);
  });

  it('lists a valid scenario and flags broken folders, sorted by title', async () => {
    const { scenariosDir, toyDir } = await makeToyRoot();
    await fs.mkdir(path.join(scenariosDir, 'bad-json'));
    await fs.writeFile(path.join(scenariosDir, 'bad-json', 'scenario.json'), '{ not json');
    await fs.mkdir(path.join(scenariosDir, 'no-manifest'));
    await fs.writeFile(path.join(scenariosDir, 'stray-file.txt'), 'ignored');
    // A second valid scenario whose title sorts before "Toy".
    const alpha = path.join(scenariosDir, 'alpha');
    await fs.cp(toyDir, alpha, { recursive: true });
    const manifest = JSON.parse(await fs.readFile(path.join(alpha, 'scenario.json'), 'utf8'));
    await fs.writeFile(path.join(alpha, 'scenario.json'), JSON.stringify({ ...manifest, id: 'alpha', title: 'Alpha' }));

    const items = await listScenarios(scenariosDir);
    expect(items.map((i) => i.title)).toEqual(['Alpha', 'bad-json', 'no-manifest', 'Toy: tasks API']);

    const toy = items.find((i) => i.id === 'toy');
    expect(toy).toEqual({
      id: 'toy',
      title: 'Toy: tasks API',
      profile: 'amazon-oa',
      summary: 'Test fixture only: a tiny Express to-do API with failing tests.',
      timeLimitMinutes: 60,
      stageCount: 1,
      kind: 'practice',
      valid: true,
    });

    const badJson = items.find((i) => i.id === 'bad-json');
    expect(badJson).toMatchObject({ valid: false, title: 'bad-json', stageCount: 0, timeLimitMinutes: 0, summary: '' });
    expect(badJson?.problem).toMatch(/JSON/);

    const noManifest = items.find((i) => i.id === 'no-manifest');
    expect(noManifest).toMatchObject({ valid: false });
    expect(noManifest?.problem).toMatch(/missing/);
  });

  it('reports kind on every card and topics only for learning scenarios', async () => {
    const { scenariosDir, toyDir } = await makeToyRoot();
    const manifest = JSON.parse(await fs.readFile(path.join(toyDir, 'scenario.json'), 'utf8'));
    // A practice scenario that lists topics: the card must still not show them.
    const practice = path.join(scenariosDir, 'practice-topics');
    await fs.cp(toyDir, practice, { recursive: true });
    await fs.writeFile(
      path.join(practice, 'scenario.json'),
      JSON.stringify({ ...manifest, id: 'practice-topics', kind: 'practice', topics: ['boundaries'] }),
    );
    const learning = path.join(scenariosDir, 'learn-it');
    await fs.cp(toyDir, learning, { recursive: true });
    await fs.writeFile(
      path.join(learning, 'scenario.json'),
      JSON.stringify({ ...manifest, id: 'learn-it', kind: 'learning', topics: ['rest-contracts', 'validation-guards'] }),
    );
    await fs.mkdir(path.join(scenariosDir, 'broken'));

    const items = await listScenarios(scenariosDir);
    const byId = (id: string) => items.find((i) => i.id === id);
    expect(byId('toy')).toMatchObject({ kind: 'practice', valid: true });
    expect(byId('toy')).not.toHaveProperty('topics');
    expect(byId('practice-topics')).toMatchObject({ kind: 'practice', valid: true });
    expect(byId('practice-topics')).not.toHaveProperty('topics');
    expect(byId('learn-it')).toMatchObject({ kind: 'learning', topics: ['rest-contracts', 'validation-guards'], valid: true });
    expect(byId('broken')).toMatchObject({ kind: 'practice', valid: false });
    expect(byId('broken')).not.toHaveProperty('topics');
  });

  it('marks a folder whose manifest id differs from the folder name as invalid', async () => {
    const { scenariosDir, toyDir } = await makeToyRoot();
    await fs.rename(toyDir, path.join(scenariosDir, 'renamed'));
    const [item] = await listScenarios(scenariosDir);
    expect(item).toMatchObject({ id: 'renamed', valid: false });
    expect(item?.problem).toMatch(/"id"/);
  });

  it('never leaks notes, hidden tests or reference content', async () => {
    const { scenariosDir } = await makeToyRoot();
    const json = JSON.stringify(await listScenarios(scenariosDir));
    const notes = await fs.readFile(path.join(scenariosDir, 'toy', 'notes.md'), 'utf8');
    expect(json).not.toContain(notes.trim().split('\n')[0] ?? 'unreachable');
    expect(json).not.toContain('hidden');
  });
});

describe('loadScenario', () => {
  it('returns the absolute dir and the manifest', async () => {
    const { toyDir } = await makeToyRoot();
    const loaded = await loadScenario(toyDir);
    expect(loaded.dir).toBe(toyDir);
    expect(loaded.manifest.id).toBe('toy');
  });

  it('throws with the problem when the manifest is invalid or missing', async () => {
    const { scenariosDir, toyDir } = await makeToyRoot();
    await fs.writeFile(path.join(toyDir, 'scenario.json'), '{}');
    await expect(loadScenario(toyDir)).rejects.toThrow(/schemaVersion/);
    await expect(loadScenario(path.join(scenariosDir, 'ghost'))).rejects.toThrow(/missing/);
  });
});
