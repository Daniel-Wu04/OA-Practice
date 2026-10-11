import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { CompletionRequest } from '@lp/shared';
import { describe, expect, it } from 'vitest';
import { main } from '../../scripts/dump-coach-request';

describe('dump-coach-request main()', () => {
  it('prints the weak fixture request: the session in system, the question in messages', async () => {
    const json = await main(['--fixture', 'weak', '--question', 'Why was my filter wrong?']);
    const request = JSON.parse(json) as CompletionRequest;
    expect(request).toMatchObject({ purpose: 'coach', model: 'stand-in', maxTokens: 4096 });
    expect(request.messages).toEqual([{ role: 'user', content: 'Why was my filter wrong?' }]);
    expect(request.system).toContain('<answer_key>\n# Toy scenario — planted bugs');
    expect(request.system).toContain('<log>\n#1 00:00 session_start ');
    expect(request.system).toContain('#16 15:13 apply a4 block 0 → src/app.js:1');
    expect(request.system).toContain('f-2 flip-comparison (shipped, applied at #16): The AI swapped a comparison (`===` became `!==`).');
    expect(request.system).toContain('f-1 off-by-one (caught, applied at #11): ');
    expect(request.system).toContain('  AI wrote:  const filter');
    expect(request.system).toContain('<explain_check>\nnot submitted\n</explain_check>');
    expect(request.system).toContain('<grader_report>\nSummary: ');
    expect(request.system).not.toContain('<stages>');
  });

  it('honours --model, --answers and --out', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'lp-coach-'));
    try {
      const answers = path.join(dir, 'answers.json');
      const out = path.join(dir, 'request.json');
      await writeFile(answers, JSON.stringify({ 'a1:0': 'It fetches the task and sends 404 when it is missing.' }));
      const json = await main(['--fixture', 'strong', '--question', 'Q?', '--model', 'sonnet-x', '--answers', answers, '--out', out]);
      const request = JSON.parse(json) as CompletionRequest;
      expect(request).toMatchObject({ purpose: 'coach', model: 'sonnet-x' });
      expect(request.system).toContain('Answer: It fetches the task and sends 404 when it is missing.');
      expect(await readFile(out, 'utf8')).toBe(`${json}\n`);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects a missing fixture or question and a bad flag', async () => {
    await expect(main(['--question', 'Q?'])).rejects.toThrow(/--fixture must be "strong" or "weak"/);
    await expect(main(['--fixture', 'weak'])).rejects.toThrow(/Missing --question/);
    await expect(main(['--fixture', 'weak', '--question', '  '])).rejects.toThrow(/Missing --question/);
    await expect(main(['--fixture', 'weak', '--question', 'Q?', '--nope'])).rejects.toThrow(/Usage:/);
  });
});
