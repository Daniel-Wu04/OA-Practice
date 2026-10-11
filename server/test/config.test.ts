import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANTHROPIC_API_KEY_WARNING, loadConfig, logStartup, readApiKey } from '../src/config';
import { createProvider } from '../src/providers';

// Stand-in keys: never real ones.
const KEY = 'test-only-key-never-shown-0123456789';
const SHELL_KEY = 'test-only-shell-key-must-be-ignored';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('loadConfig: provider and models', () => {
  it('defaults to the fake provider and Sonnet for the junior, the grader and the coach', () => {
    const config = loadConfig({});
    expect(config.provider).toBe('fake');
    expect(config.juniorModel).toBe('claude-sonnet-5-5');
    expect(config.graderModel).toBe('claude-sonnet-5-5');
    expect(config.coachModel).toBe('claude-sonnet-5-5');
  });

  it('reads PRACTICE_PROVIDER and the model overrides', () => {
    const config = loadConfig({
      PRACTICE_PROVIDER: 'anthropic',
      PRACTICE_JUNIOR_MODEL: 'claude-haiku-5-5',
      PRACTICE_GRADER_MODEL: ' claude-opus-5-5 ',
      PRACTICE_COACH_MODEL: ' claude-opus-5-5 ',
    });
    expect(config).toMatchObject({
      provider: 'anthropic',
      juniorModel: 'claude-haiku-5-5',
      graderModel: 'claude-opus-5-5',
      coachModel: 'claude-opus-5-5',
    });
  });

  it.each(['openai', 'Anthropic', 'api', ''])('rejects PRACTICE_PROVIDER=%j', (value) => {
    expect(() => loadConfig({ PRACTICE_PROVIDER: value })).toThrow('Invalid PRACTICE_PROVIDER');
  });

  it.each(['PRACTICE_JUNIOR_MODEL', 'PRACTICE_GRADER_MODEL', 'PRACTICE_COACH_MODEL'])('rejects an empty or over-long %s', (name) => {
    expect(() => loadConfig({ [name]: '' })).toThrow(`Invalid ${name}`);
    expect(() => loadConfig({ [name]: '   ' })).toThrow(`Invalid ${name}`);
    expect(() => loadConfig({ [name]: 'm'.repeat(101) })).toThrow(`Invalid ${name}`);
    expect(() => loadConfig({ [name]: 'm'.repeat(100) })).not.toThrow();
  });

  it('never holds the API key', () => {
    const config = loadConfig({ PRACTICE_PROVIDER: 'anthropic', PRACTICE_ANTHROPIC_API_KEY: KEY, ANTHROPIC_API_KEY: SHELL_KEY });
    expect(JSON.stringify(config)).not.toContain(KEY);
    expect(JSON.stringify(config)).not.toContain(SHELL_KEY);
  });
});

describe('loadConfig: native app settings', () => {
  it('has no webDir when PRACTICE_WEB_DIR is unset or empty', () => {
    expect(loadConfig({}).webDir).toBeUndefined();
    expect(loadConfig({ PRACTICE_WEB_DIR: '' }).webDir).toBeUndefined();
  });

  it('expands ~ in PRACTICE_WEB_DIR', () => {
    expect(loadConfig({ PRACTICE_WEB_DIR: '~/x' }).webDir).toBe(path.join(os.homedir(), 'x'));
  });

  it('resolves a relative PRACTICE_WEB_DIR to an absolute path', () => {
    const webDir = loadConfig({ PRACTICE_WEB_DIR: 'web/dist' }).webDir;
    expect(webDir).toBe(path.resolve('web/dist'));
    expect(path.isAbsolute(webDir ?? '')).toBe(true);
  });

  it('has no parentPid when PRACTICE_PARENT_PID is unset', () => {
    expect(loadConfig({}).parentPid).toBeUndefined();
  });

  it('reads a valid PRACTICE_PARENT_PID', () => {
    expect(loadConfig({ PRACTICE_PARENT_PID: '4242' }).parentPid).toBe(4242);
    expect(loadConfig({ PRACTICE_PARENT_PID: '2' }).parentPid).toBe(2);
  });

  it.each(['abc', '0', '1', '-5'])('rejects PRACTICE_PARENT_PID=%j', (value) => {
    expect(() => loadConfig({ PRACTICE_PARENT_PID: value })).toThrow(`Invalid PRACTICE_PARENT_PID: ${value}`);
  });
});

describe('readApiKey', () => {
  it('reads PRACTICE_ANTHROPIC_API_KEY, trimmed', () => {
    expect(readApiKey({ PRACTICE_ANTHROPIC_API_KEY: `  ${KEY}\n` })).toBe(KEY);
  });

  it('treats an empty or blank key as missing', () => {
    expect(readApiKey({})).toBeUndefined();
    expect(readApiKey({ PRACTICE_ANTHROPIC_API_KEY: '' })).toBeUndefined();
    expect(readApiKey({ PRACTICE_ANTHROPIC_API_KEY: '   ' })).toBeUndefined();
  });

  it('ignores ANTHROPIC_API_KEY', () => {
    expect(readApiKey({ ANTHROPIC_API_KEY: SHELL_KEY })).toBeUndefined();
    expect(readApiKey({ ANTHROPIC_API_KEY: SHELL_KEY, PRACTICE_ANTHROPIC_API_KEY: KEY })).toBe(KEY);
  });
});

describe('createProvider', () => {
  it('returns the fake provider by default, even when keys are present', () => {
    expect(createProvider(loadConfig({}), { PRACTICE_ANTHROPIC_API_KEY: KEY, ANTHROPIC_API_KEY: SHELL_KEY }).name).toBe('fake');
  });

  it('throws a descriptive error for PRACTICE_PROVIDER=anthropic without a key', () => {
    const config = loadConfig({ PRACTICE_PROVIDER: 'anthropic' });
    const expected = 'PRACTICE_PROVIDER=anthropic needs PRACTICE_ANTHROPIC_API_KEY in .env';
    expect(() => createProvider(config, {})).toThrow(expected);
    expect(() => createProvider(config, { PRACTICE_ANTHROPIC_API_KEY: '  ' })).toThrow(expected);
    expect(() => createProvider(config, { ANTHROPIC_API_KEY: SHELL_KEY })).toThrow(expected);
  });
});

describe('logStartup', () => {
  function capture(): { output: () => string; log: ReturnType<typeof vi.spyOn>; warn: ReturnType<typeof vi.spyOn> } {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const output = () => JSON.stringify([...log.mock.calls, ...warn.mock.calls]);
    return { output, log, warn };
  }

  it('logs "Provider: fake" and no warning by default', () => {
    const { log, warn } = capture();
    logStartup(loadConfig({}), {});
    expect(log.mock.calls).toEqual([['Provider: fake']]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('names the models for the anthropic provider and never prints a key', () => {
    const { log, warn, output } = capture();
    const env = { PRACTICE_PROVIDER: 'anthropic', PRACTICE_ANTHROPIC_API_KEY: KEY };
    logStartup(loadConfig(env), env);
    expect(log.mock.calls).toEqual([['Provider: anthropic (junior: claude-sonnet-5-5, grader: claude-sonnet-5-5, coach: claude-sonnet-5-5)']]);
    expect(warn).not.toHaveBeenCalled();
    expect(output()).not.toContain(KEY);
  });

  it('warns when ANTHROPIC_API_KEY is set, without printing its value', () => {
    const { warn, output } = capture();
    const env = { PRACTICE_PROVIDER: 'anthropic', PRACTICE_ANTHROPIC_API_KEY: KEY, ANTHROPIC_API_KEY: SHELL_KEY };
    logStartup(loadConfig(env), env);
    expect(warn.mock.calls).toEqual([[ANTHROPIC_API_KEY_WARNING]]);
    expect(ANTHROPIC_API_KEY_WARNING).toBe(
      'ANTHROPIC_API_KEY is set in this environment. Claude Code launched from this shell would bill the API instead of your subscription. This app uses PRACTICE_ANTHROPIC_API_KEY.',
    );
    expect(output()).not.toContain(KEY);
    expect(output()).not.toContain(SHELL_KEY);
  });

  it('warns on the fake provider too', () => {
    const { warn } = capture();
    logStartup(loadConfig({}), { ANTHROPIC_API_KEY: SHELL_KEY });
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('documented model defaults', () => {
  const repoFile = (name: string) => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8');

  it('.env.example shows the Sonnet defaults for the junior, the grader and the coach', () => {
    const lines = repoFile('.env.example').split('\n');
    expect(lines).toContain('# PRACTICE_JUNIOR_MODEL=claude-sonnet-5-5');
    expect(lines).toContain('# PRACTICE_GRADER_MODEL=claude-sonnet-5-5');
    expect(lines).toContain('# PRACTICE_COACH_MODEL=claude-sonnet-5-5');
    expect(lines.join('\n')).not.toContain('PRACTICE_JUNIOR_MODEL=claude-haiku-5-5');
  });

  it("README's .env block sets Sonnet for the junior and names the coach model", () => {
    const readme = repoFile('README.md');
    const block = readme.slice(readme.indexOf('PRACTICE_PROVIDER=anthropic\n'), readme.indexOf('```', readme.indexOf('PRACTICE_PROVIDER=anthropic\n')));
    expect(block).toMatch(/^PRACTICE_JUNIOR_MODEL=claude-sonnet-5-5\b/m);
    expect(block).toMatch(/^PRACTICE_COACH_MODEL=claude-sonnet-5-5$/m);
  });
});
