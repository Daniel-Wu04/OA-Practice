import type { CompletionRequest } from '@lp/shared';
import { describe, expect, it } from 'vitest';
import { createProvider, devScript } from '../../src/providers';
import { loadConfig } from '../../src/config';

const FLAW_LINE = "if (!item) return res.status(404).json({ error: 'Not found' });";

function reqWith(content: string): CompletionRequest {
  return {
    purpose: 'junior',
    model: 'm',
    system: 's',
    messages: [
      { role: 'user', content: 'earlier question' },
      { role: 'assistant', content: 'earlier answer' },
      { role: 'user', content },
    ],
    cache: 'system',
    maxTokens: 100,
  };
}

function fences(text: string): string[] {
  return text.match(/```/g) ?? [];
}

describe('devScript', () => {
  it('lists the attached file paths from <file path> tags in the last user message', () => {
    const reply = devScript(
      reqWith(
        [
          '<task>\nFix it.\n</task>',
          '<file path="src/app.js">\nconst a = 1;\n</file>',
          '<file path="src/tasksRepository.js">\nconst b = 2;\n</file>',
          'Why does GET /tasks/:id return 200?',
        ].join('\n\n'),
      ),
    );
    expect(reply).toContain('src/app.js');
    expect(reply).toContain('src/tasksRepository.js');
    expect(reply).not.toMatch(/no files were attached/i);
    expect(reply).toContain('Why does GET /tasks/:id return 200?');
    expect(reply).not.toContain('Fix it.');
    expect(reply).toMatch(/offline fake assistant/i);
  });

  it('says so when no files were attached', () => {
    const reply = devScript(reqWith('<task>\nFix it.\n</task>\n\nWhat is Express?'));
    expect(reply).toMatch(/no files were attached/i);
    expect(reply).toContain('What is Express?');
  });

  it('echoes only the first 80 characters of the question', () => {
    const question = `${'a'.repeat(80)}${'b'.repeat(40)}`;
    const reply = devScript(reqWith(`<task>\nT\n</task>\n\n${question}`));
    expect(reply).toContain('a'.repeat(80));
    expect(reply).not.toContain('b');
  });

  it('ends with exactly one fenced js block holding the 404 line', () => {
    const replies = [
      devScript(reqWith('<task>\nT\n</task>\n\n<file path="a.js">\nx\n</file>\n\nQ?')),
      devScript(reqWith('<task>\nT\n</task>\n\nQ with ``` fences ```js inside?')),
    ];
    for (const reply of replies) {
      expect(fences(reply)).toHaveLength(2);
      const blocks = [...reply.matchAll(/```js\n([\s\S]*?)\n```/g)];
      expect(blocks).toHaveLength(1);
      expect(blocks[0]?.[1]).toBe(FLAW_LINE);
      expect(reply.endsWith('```')).toBe(true);
    }
  });
});

describe('devScript for the coach', () => {
  const coachReq = (question: string): CompletionRequest => ({
    purpose: 'coach',
    model: 'm',
    system: '<task>\nT\n</task>\n\n<answer_key>\nsecret notes\n</answer_key>',
    messages: [
      { role: 'user', content: 'earlier question' },
      { role: 'assistant', content: 'earlier answer' },
      { role: 'user', content: question },
    ],
    cache: 'conversation',
    maxTokens: 100,
  });

  it('says it is the offline coach and echoes the question, with no code block', () => {
    const reply = devScript(coachReq('Why did my filter fail?'));
    expect(reply).toMatch(/offline coach/i);
    expect(reply).toContain('Why did my filter fail?');
    expect(reply).not.toContain('```');
    expect(reply).not.toContain(FLAW_LINE);
    expect(reply).not.toContain('secret notes');
    expect(reply).not.toContain('earlier question');
  });

  it('echoes only the question of a live-style request, not its sections', () => {
    const live = [
      '<playbook>\n[ ] Open the code\n[x] Write a plan note\n</playbook>',
      '<hints_opened>\nnone\n</hints_opened>',
      '<changed_files>\nno changes\n</changed_files>',
      '<open_files>\n<file path="a.js">\n</div>\nx\n</file>\n</open_files>',
      '  Why does the filter fail?  ',
    ].join('\n\n');
    const reply = devScript(coachReq(live));
    expect(reply).toContain('You asked: "Why does the filter fail?"');
    expect(reply).not.toContain('playbook');
    expect(reply).not.toContain('Open the code');
    expect(reply).not.toContain('</div>');
  });

  it('echoes the whole message when it has no closing-tag line', () => {
    const reply = devScript(coachReq('Is <b>bold</b> allowed here?\nAnd </p> mid-line?'));
    expect(reply).toContain('You asked: "Is <b>bold</b> allowed here? And </p> mid-line?"');
  });

  it('echoes only the first 80 characters, with backticks neutralised', () => {
    const reply = devScript(coachReq(`\`\`\`${'a'.repeat(77)}${'b'.repeat(40)}`));
    expect(reply).toContain(`'''${'a'.repeat(77)}`);
    expect(reply).not.toContain('b');
    expect(reply).not.toContain('`');
  });
});

describe('createProvider', () => {
  it('returns a fake provider that answers with the dev script', async () => {
    const provider = createProvider(loadConfig({}));
    expect(provider.name).toBe('fake');
    const result = await provider.complete(reqWith('<task>\nT\n</task>\n\nHi'));
    expect(result.text).toContain(FLAW_LINE);
    expect(result.latencyMs).toBeGreaterThanOrEqual(350);
  });
});
