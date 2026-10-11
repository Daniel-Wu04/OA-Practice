import path from 'node:path';
import type { ProfileId } from '@lp/shared';
import { describe, expect, it } from 'vitest';
import { loadCoachSystemPrompt } from '../../src/coach/prompts';
import { loadGraderSystemPrompt } from '../../src/grader/judge';
import { loadJuniorSystemPrompt } from '../../src/junior/prompts';

describe('loadJuniorSystemPrompt', () => {
  it('loads the amazon-oa prompt, trimmed', () => {
    const prompt = loadJuniorSystemPrompt('amazon-oa');
    expect(prompt).toContain('timed coding assessment');
    expect(prompt).toBe(prompt.trim());
  });

  it('returns the same text on repeat calls', () => {
    expect(loadJuniorSystemPrompt('amazon-oa')).toBe(loadJuniorSystemPrompt('amazon-oa'));
  });

  it('loads the meta prompt', () => {
    expect(loadJuniorSystemPrompt('meta')).toContain('live, 60-minute coding interview');
  });

  it('throws a descriptive error for a profile without a prompt file', () => {
    const missing = 'no-such-profile' as ProfileId;
    expect(() => loadJuniorSystemPrompt(missing)).toThrow(
      /No junior system prompt for profile "no-such-profile" \(expected .*no-such-profile\.md\)/,
    );
    try {
      loadJuniorSystemPrompt(missing);
    } catch (err) {
      const expected = path.join('junior', 'prompts', 'no-such-profile.md');
      expect((err as Error).message).toContain(expected);
    }
  });
});

describe('test-running wording in the four prompts', () => {
  const RUN_TESTS_RULE_START = '- The candidate runs tests only with the app\'s **Run tests** button; they have no terminal.';
  const FINAL_RUN_RULE =
    "A `final` test run is made automatically when the session ends. Never count it as the candidate running tests, and don't say they saw its results during the session.";
  const BUTTON_RULE =
    'In this app the candidate runs tests only with the **Run tests** button (no terminal). Say "run the tests", never `npm test`.';

  const prompts = {
    'amazon-oa': loadJuniorSystemPrompt('amazon-oa'),
    meta: loadJuniorSystemPrompt('meta'),
    grader: loadGraderSystemPrompt(),
    coach: loadCoachSystemPrompt(),
  };

  it.each(['amazon-oa', 'meta'] as const)('the %s junior prompt has the Run tests bullet', (profile) => {
    expect(prompts[profile]).toContain(
      `${RUN_TESTS_RULE_START} Never tell them to run \`npm test\` or any other command — say "run the tests".`,
    );
  });

  it.each(['grader', 'coach'] as const)('the %s prompt has the final-run and Run tests rules', (name) => {
    expect(prompts[name]).toContain(FINAL_RUN_RULE);
    expect(prompts[name]).toContain(BUTTON_RULE);
  });

  it.each(Object.keys(prompts) as (keyof typeof prompts)[])(
    'the %s prompt mentions npm test only to forbid it',
    (name) => {
      const hits = prompts[name].split('\n').filter((line) => line.includes('npm test'));
      expect(hits).toHaveLength(1);
      expect(hits[0]).toMatch(/\*\*Run tests\*\* button/);
      expect(hits[0]).toMatch(/never/i);
    },
  );

  it('the amazon-oa prompt says the task is in context and the files come with each message', () => {
    const prompt = prompts['amazon-oa'];
    expect(prompt).toContain('the task statement (it is in your context) and only the files the candidate attaches to each message');
    expect(prompt).not.toContain('attached to this message');
  });
});
