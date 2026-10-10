import path from 'node:path';
import { describe, expect, it } from 'vitest';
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

  it('throws a descriptive error for a profile without a prompt file', () => {
    expect(() => loadJuniorSystemPrompt('meta')).toThrow(
      /No junior system prompt for profile "meta" \(expected .*meta\.md\)/,
    );
    try {
      loadJuniorSystemPrompt('meta');
    } catch (err) {
      const expected = path.join('junior', 'prompts', 'meta.md');
      expect((err as Error).message).toContain(expected);
    }
  });
});
