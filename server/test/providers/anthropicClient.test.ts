import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../src/config';
import { AnthropicApiProvider, createProvider } from '../../src/providers';

// Records the options every SDK client is constructed with; the real class still runs (no network in its constructor).
const { constructed, instances } = vi.hoisted(() => ({
  constructed: [] as unknown[],
  instances: [] as { authToken: string | null; baseURL: string }[],
}));

vi.mock('@anthropic-ai/sdk', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@anthropic-ai/sdk')>();
  class RecordingAnthropic extends actual.default {
    constructor(opts?: ConstructorParameters<typeof actual.default>[0]) {
      super(opts);
      constructed.push(opts);
      instances.push(this);
    }
  }
  return { ...actual, default: RecordingAnthropic };
});

const KEY = 'test-only-key-never-shown-0123456789';
const SHELL_KEY = 'test-only-shell-key-must-be-ignored';

afterEach(() => {
  constructed.length = 0;
  instances.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('createProvider with PRACTICE_PROVIDER=anthropic', () => {
  it('builds the real SDK client with the PRACTICE key only, and touches no network', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network is off in tests'));
    const config = { ...loadConfig({}), provider: 'anthropic' as const };
    const provider = createProvider(config, { PRACTICE_ANTHROPIC_API_KEY: `  ${KEY}\n`, ANTHROPIC_API_KEY: SHELL_KEY });

    expect(provider).toBeInstanceOf(AnthropicApiProvider);
    expect(provider.name).toBe('anthropic-api');
    expect(constructed).toEqual([
      { apiKey: KEY, authToken: null, baseURL: 'https://api.anthropic.com', maxRetries: 1, timeout: 180_000 },
    ]);
    expect(JSON.stringify(constructed)).not.toContain(SHELL_KEY);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('ignores ANTHROPIC_AUTH_TOKEN and ANTHROPIC_BASE_URL from the environment', () => {
    vi.stubEnv('ANTHROPIC_AUTH_TOKEN', 'test-only-shell-token');
    vi.stubEnv('ANTHROPIC_BASE_URL', 'https://example.invalid');
    const config = { ...loadConfig({}), provider: 'anthropic' as const };
    createProvider(config, { PRACTICE_ANTHROPIC_API_KEY: KEY });

    expect(instances).toHaveLength(1);
    expect(instances[0]?.authToken).toBeNull();
    expect(instances[0]?.baseURL).toBe('https://api.anthropic.com');
  });

  it('never constructs a client for the fake provider', () => {
    const provider = createProvider(loadConfig({}), { PRACTICE_ANTHROPIC_API_KEY: KEY });
    expect(provider.name).toBe('fake');
    expect(constructed).toEqual([]);
  });

  it('constructs no client when the key is missing', () => {
    const config = { ...loadConfig({}), provider: 'anthropic' as const };
    expect(() => createProvider(config, { ANTHROPIC_API_KEY: SHELL_KEY })).toThrow(
      'PRACTICE_PROVIDER=anthropic needs PRACTICE_ANTHROPIC_API_KEY in .env',
    );
    expect(constructed).toEqual([]);
  });
});
