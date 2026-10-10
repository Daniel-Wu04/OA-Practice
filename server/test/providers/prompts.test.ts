import path from 'node:path';
import type { ProfileId } from '@lp/shared';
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
