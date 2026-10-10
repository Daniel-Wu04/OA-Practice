import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { CompletionRequest } from '@lp/shared';
import { describe, expect, it } from 'vitest';
import { main } from '../../scripts/dump-grader-request';

const contentOf = (json: string): string => (JSON.parse(json) as CompletionRequest).messages[0]?.content ?? '';

describe('dump-grader-request main()', () => {
  it('prints the weak fixture request with the log in it', async () => {
    const request = JSON.parse(await main(['--fixture', 'weak'])) as CompletionRequest;
    const content = request.messages[0]?.content ?? '';
    expect(request.purpose).toBe('grader');
    expect(request.model).toBe('stand-in');
    expect(request.messages).toHaveLength(1);
    expect(content).toContain('<log>');
    expect(content).toContain('#16 15:13 apply a4 block 0 → src/app.js:1');
    expect(content).toContain('→ shipped');
    expect(content).toContain('not submitted');
  });

  it('honours --model, --answers and --out', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'lp-grader-'));
    try {
      const answers = path.join(dir, 'answers.json');
      const out = path.join(dir, 'request.json');
      await writeFile(answers, JSON.stringify({ 'a1:0': 'It fetches the task and sends 404 when it is missing.' }));
      const json = await main(['--fixture', 'strong', '--model', 'haiku-x', '--answers', answers, '--out', out]);
      expect(JSON.parse(json)).toMatchObject({ purpose: 'grader', model: 'haiku-x' });
      expect(contentOf(json)).toContain('Answer: It fetches the task and sends 404 when it is missing.');
      expect(contentOf(json)).not.toContain('not submitted');
      expect(await readFile(out, 'utf8')).toBe(`${json}\n`);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects a missing or unknown --fixture, a bad flag, and answers for unknown blocks', async () => {
    await expect(main([])).rejects.toThrow(/--fixture must be "strong" or "weak"/);
    await expect(main(['--fixture', 'medium'])).rejects.toThrow(/--fixture must be/);
    await expect(main(['--fixture', 'weak', '--nope'])).rejects.toThrow(/Usage:/);

    const dir = await mkdtemp(path.join(os.tmpdir(), 'lp-grader-'));
    try {
      const answers = path.join(dir, 'answers.json');
      await writeFile(answers, JSON.stringify({ 'zz:9': 'x' }));
      await expect(main(['--fixture', 'strong', '--answers', answers])).rejects.toThrow(/Unknown block id\(s\) in answers: zz:9/);
      await writeFile(answers, JSON.stringify(['not', 'an', 'object']));
      await expect(main(['--fixture', 'strong', '--answers', answers])).rejects.toThrow(/must be a JSON object/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
