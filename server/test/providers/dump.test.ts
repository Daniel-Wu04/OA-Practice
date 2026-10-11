import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CompletionRequest } from '@lp/shared';
import { describe, expect, it } from 'vitest';
import { main } from '../../scripts/dump-junior-request';

// server/test/providers -> repo root is three levels up.
const toy = fileURLToPath(new URL('../../../fixtures/scenarios/toy', import.meta.url));
const starter = (rel: string) => readFile(path.join(toy, 'starter', rel), 'utf8');

describe('dump-junior-request main()', () => {
  it('prints the request with the task and the attached file only', async () => {
    const out = await main([
      '--scenario',
      toy,
      '--question',
      'What does findById compare?',
      '--files',
      'src/app.js',
    ]);
    const req = JSON.parse(out) as CompletionRequest;
    const content = req.messages.at(-1)?.content ?? '';

    expect(req.purpose).toBe('junior');
    expect(req.model).toBe('stand-in');
    expect(req.messages).toHaveLength(1);
    expect(req.systemContext).toContain(await starter('README.md'));
    expect(content).not.toContain('<task>');
    expect(content).toContain('<file path="src/app.js">');
    expect(content).toContain(await starter('src/app.js'));
    expect(content).toContain('What does findById compare?');
    expect(content).not.toContain('tests/tasks.test.js');
    expect(content).not.toContain(await starter('tests/tasks.test.js'));
    expect(content).not.toContain(await starter('src/tasksRepository.js'));
  });

  it('works with no --files and honours --model', async () => {
    const out = await main(['--scenario', toy, '--question', 'Hi', '--model', 'haiku-x']);
    const req = JSON.parse(out) as CompletionRequest;
    expect(req.model).toBe('haiku-x');
    expect(req.messages[0]?.content).not.toContain('<file');
  });

  it('writes the same JSON to --out', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'dump-junior-'));
    try {
      const outFile = path.join(dir, 'request.json');
      const out = await main(['--scenario', toy, '--question', 'Hi', '--out', outFile]);
      expect(JSON.parse(await readFile(outFile, 'utf8'))).toEqual(JSON.parse(out));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects file paths that escape starter/ or are absolute', async () => {
    await expect(
      main(['--scenario', toy, '--question', 'Hi', '--files', '../x']),
    ).rejects.toThrow(/\.\./);
    await expect(
      main(['--scenario', toy, '--question', 'Hi', '--files', 'src/app.js,a/../../x']),
    ).rejects.toThrow(/\.\./);
    await expect(
      main(['--scenario', toy, '--question', 'Hi', '--files', '/etc/passwd']),
    ).rejects.toThrow(/relative/);
  });

  it('prints usage when --question or --scenario is missing', async () => {
    await expect(main(['--scenario', toy])).rejects.toThrow(/Missing --question[\s\S]*Usage:/);
    await expect(main(['--question', 'Hi'])).rejects.toThrow(/Missing --scenario[\s\S]*Usage:/);
    await expect(main([])).rejects.toThrow(/Usage:/);
  });

  it('--stage with the toy single stage adds no stage block', async () => {
    const withStage = JSON.parse(await main(['--scenario', toy, '--question', 'Hi', '--stage', 'main'])) as CompletionRequest;
    const without = JSON.parse(await main(['--scenario', toy, '--question', 'Hi'])) as CompletionRequest;
    expect(withStage.messages[0]?.content).not.toContain('<stage');
    expect(withStage).toEqual(without);
  });

  it('--stage with an unknown stage id is a usage error', async () => {
    await expect(
      main(['--scenario', toy, '--question', 'Hi', '--stage', 'nope']),
    ).rejects.toThrow(/Unknown stage "nope"[\s\S]*Usage:/);
  });
});
