import type { ChatMessage } from '@lp/shared';
import { describe, expect, it } from 'vitest';
import { loadJuniorSystemPrompt } from '../../src/junior/prompts';
import { buildJuniorRequest } from '../../src/junior/request';

const base = {
  profile: 'amazon-oa' as const,
  model: 'test-model',
  taskText: 'Fix the bugs.',
  contextFiles: [],
  history: [] as ChatMessage[],
  userText: 'What does findById compare?',
};

describe('buildJuniorRequest', () => {
  it('builds the exact user content for two files', () => {
    const req = buildJuniorRequest({
      ...base,
      contextFiles: [
        { path: 'src/app.js', content: 'const a = 1;' },
        { path: 'src/repo.js', content: 'const b = 2;\nconst c = 3;' },
      ],
    });
    expect(req.messages).toHaveLength(1);
    expect(req.messages[0]).toEqual({
      role: 'user',
      content: [
        '<task>',
        'Fix the bugs.',
        '</task>',
        '',
        '<file path="src/app.js">',
        'const a = 1;',
        '</file>',
        '',
        '<file path="src/repo.js">',
        'const b = 2;',
        'const c = 3;',
        '</file>',
        '',
        'What does findById compare?',
      ].join('\n'),
    });
  });

  it('omits the file section when there are no context files', () => {
    const req = buildJuniorRequest(base);
    expect(req.messages[0]?.content).toBe(
      '<task>\nFix the bugs.\n</task>\n\nWhat does findById compare?',
    );
    expect(req.messages[0]?.content).not.toContain('<file');
  });

  it('keeps history in order with the new user message last', () => {
    const history: ChatMessage[] = [
      { role: 'user', content: 'first question' },
      { role: 'assistant', content: 'first answer' },
    ];
    const req = buildJuniorRequest({ ...base, history });
    expect(req.messages).toHaveLength(3);
    expect(req.messages[0]).toEqual(history[0]);
    expect(req.messages[1]).toEqual(history[1]);
    expect(req.messages[2]?.role).toBe('user');
    expect(req.messages[2]?.content).toContain('What does findById compare?');
    expect(history).toHaveLength(2); // input not mutated
  });

  it('includes a duplicated path once, first content wins', () => {
    const req = buildJuniorRequest({
      ...base,
      contextFiles: [
        { path: 'src/app.js', content: 'first' },
        { path: 'src/other.js', content: 'other' },
        { path: 'src/app.js', content: 'second' },
      ],
    });
    const content = req.messages[0]?.content ?? '';
    expect(content.match(/<file path="src\/app\.js">/g)).toHaveLength(1);
    expect(content).toContain('first');
    expect(content).not.toContain('second');
    expect(content.indexOf('src/app.js')).toBeLessThan(content.indexOf('src/other.js'));
  });

  it('applies the defaults', () => {
    const req = buildJuniorRequest(base);
    expect(req.purpose).toBe('junior');
    expect(req.model).toBe('test-model');
    expect(req.system).toBe(loadJuniorSystemPrompt('amazon-oa'));
    expect(req.maxTokens).toBe(4096);
    expect('temperature' in req).toBe(false);
  });

  it('honours an explicit maxTokens', () => {
    expect(buildJuniorRequest({ ...base, maxTokens: 256 }).maxTokens).toBe(256);
  });

  describe('the stage block', () => {
    const stage = { index: 1, total: 3, title: 'Read', description: 'Make GET by id work.' };

    it('goes right after the task, before the files and the question, for a 3-stage input', () => {
      const req = buildJuniorRequest({
        ...base,
        stage,
        contextFiles: [
          { path: 'src/app.js', content: 'const a = 1;' },
          { path: 'src/repo.js', content: 'const b = 2;' },
        ],
      });
      expect(req.messages[0]).toEqual({
        role: 'user',
        content: [
          '<task>',
          'Fix the bugs.',
          '</task>',
          '',
          '<stage number="2" of="3" title="Read">',
          'Make GET by id work.',
          '</stage>',
          '',
          '<file path="src/app.js">',
          'const a = 1;',
          '</file>',
          '',
          '<file path="src/repo.js">',
          'const b = 2;',
          '</file>',
          '',
          'What does findById compare?',
        ].join('\n'),
      });
    });

    it('is the same request as without a stage when there is only one stage', () => {
      const single = buildJuniorRequest({ ...base, stage: { index: 0, total: 1, title: 'Main', description: 'Fix it.' } });
      expect(single.messages[0]?.content).toBe('<task>\nFix the bugs.\n</task>\n\nWhat does findById compare?');
      expect(single).toEqual(buildJuniorRequest(base));
    });

    it('is absent when no stage is given', () => {
      expect(buildJuniorRequest(base).messages[0]?.content).not.toContain('<stage');
    });
  });
});
