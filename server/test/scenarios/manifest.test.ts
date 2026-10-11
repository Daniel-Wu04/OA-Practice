import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseManifest } from '../../src/scenarios/index';
import { TOY_DIR } from './helpers';

async function toyJson(): Promise<Record<string, any>> {
  return JSON.parse(await fs.readFile(path.join(TOY_DIR, 'scenario.json'), 'utf8'));
}

describe('parseManifest', () => {
  it('accepts the toy manifest unchanged', async () => {
    const json = await toyJson();
    const res = parseManifest(json, 'toy');
    expect(res).toEqual({ ok: true, manifest: { ...json, kind: 'practice', topics: [] } });
  });

  it('accepts a meta scenario with several stages and gateTests', async () => {
    const json = await toyJson();
    json.profile = 'meta';
    json.stages = [
      { id: 'one', title: 'One', description: 'd', aiAllowed: false, gateTests: ['a > b'] },
      { id: 'two', title: 'Two', description: 'd', aiAllowed: true },
    ];
    const res = parseManifest(json, 'toy');
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.manifest.stages[0]?.gateTests).toEqual(['a > b']);
  });

  it('drops unknown fields from the result', async () => {
    const json = await toyJson();
    json.secret = 'nope';
    const res = parseManifest(json, 'toy');
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.manifest).not.toHaveProperty('secret');
  });

  const broken: [string, (m: Record<string, any>) => void, RegExp][] = [
    ['wrong schemaVersion', (m) => (m.schemaVersion = 2), /schemaVersion/],
    ['id differs from the folder', (m) => (m.id = 'other'), /"id".*toy/],
    ['missing title', (m) => delete m.title, /"title"/],
    ['unknown profile', (m) => (m.profile = 'google'), /"profile"/],
    ['summary not a string', (m) => (m.summary = 5), /"summary"/],
    ['timeLimitMinutes zero', (m) => (m.timeLimitMinutes = 0), /"timeLimitMinutes"/],
    ['timeLimitMinutes fractional', (m) => (m.timeLimitMinutes = 1.5), /"timeLimitMinutes"/],
    ['timeLimitMinutes a string', (m) => (m.timeLimitMinutes = '60'), /"timeLimitMinutes"/],
    ['language python', (m) => (m.language = 'python'), /"language"/],
    ['testRunner mocha', (m) => (m.testRunner = 'mocha'), /"testRunner"/],
    ['missing taskFile', (m) => delete m.taskFile, /"taskFile"/],
    ['readOnlyPaths with a number', (m) => (m.readOnlyPaths = ['a', 1]), /"readOnlyPaths"/],
    ['visibleTestPaths missing', (m) => delete m.visibleTestPaths, /"visibleTestPaths"/],
    ['amazon-oa with two stages', (m) => m.stages.push({ ...m.stages[0], id: 'two' }), /"stages".*exactly one/],
    ['no stages', (m) => (m.stages = []), /"stages"/],
    ['stage aiAllowed a string', (m) => (m.stages[0].aiAllowed = 'yes'), /stages\[0\]\.aiAllowed/],
    ['stage missing id', (m) => delete m.stages[0].id, /stages\[0\]\.id/],
    ['stage gateTests not strings', (m) => (m.stages[0].gateTests = [1]), /stages\[0\]\.gateTests/],
    ['missing author', (m) => delete m.author, /"author"/],
  ];

  it.each(broken)('rejects %s and names the field', async (_label, mutate, pattern) => {
    const json = await toyJson();
    mutate(json);
    const res = parseManifest(json, 'toy');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.problem).toMatch(pattern);
  });

  it('rejects non-objects', () => {
    for (const value of [null, 'text', 42, [], undefined]) {
      expect(parseManifest(value, 'toy').ok).toBe(false);
    }
  });

  it('rejects an id that is not kebab-case even when it matches the folder', async () => {
    const json = await toyJson();
    json.id = 'Toy_Scenario';
    const res = parseManifest(json, 'Toy_Scenario');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.problem).toMatch(/"id".*kebab/);
  });

  it('reports the first failing field in manifest order', async () => {
    const json = await toyJson();
    json.language = 'python';
    json.profile = 'google';
    const res = parseManifest(json, 'toy');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.problem).toMatch(/"profile"/);
  });
});

describe('parseManifest kind and topics', () => {
  it('defaults to a practice scenario with no topics when both are omitted', async () => {
    const res = parseManifest(await toyJson(), 'toy');
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.manifest).toMatchObject({ kind: 'practice', topics: [] });
  });

  it('accepts kind practice with topics', async () => {
    const json = await toyJson();
    json.kind = 'practice';
    json.topics = ['rest-contracts', 'workflow'];
    const res = parseManifest(json, 'toy');
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.manifest).toMatchObject({ kind: 'practice', topics: ['rest-contracts', 'workflow'] });
  });

  it('accepts a learning scenario with at least one topic', async () => {
    const json = await toyJson();
    json.kind = 'learning';
    json.topics = ['validation-guards'];
    const res = parseManifest(json, 'toy');
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.manifest).toMatchObject({ kind: 'learning', topics: ['validation-guards'] });
  });

  const broken: [string, (m: Record<string, any>) => void, RegExp][] = [
    ['an unknown kind', (m) => (m.kind = 'test'), /Field "kind" must be "learning" or "practice"\./],
    ['a kind that is not a string', (m) => (m.kind = 1), /Field "kind" must be "learning" or "practice"\./],
    ['topics that are not an array', (m) => (m.topics = 'boundaries'), /Field "topics"/],
    ['topics holding a non-string', (m) => (m.topics = ['boundaries', 3]), /Field "topics"/],
    ['an unknown topic', (m) => (m.topics = ['boundaries', 'foo']), /Field "topics" has an unknown topic "foo"\./],
    ['a duplicate topic', (m) => (m.topics = ['boundaries', 'async', 'boundaries']), /Field "topics" has a duplicate topic "boundaries"\./],
    ['a learning scenario with no topics field', (m) => (m.kind = 'learning'), /A learning scenario must list at least one topic\./],
    ['a learning scenario with an empty topics list', (m) => ((m.kind = 'learning'), (m.topics = [])), /A learning scenario must list at least one topic\./],
  ];

  it.each(broken)('rejects %s', async (_label, mutate, pattern) => {
    const json = await toyJson();
    mutate(json);
    const res = parseManifest(json, 'toy');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.problem).toMatch(pattern);
  });
});
