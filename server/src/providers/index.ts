import type { LLMProvider } from '@lp/shared';
import { readApiKey, type Config } from '../config';
import { AnthropicApiProvider } from './anthropic';
import { devScript } from './devScript';
import { FakeProvider } from './fake';

export { FakeProvider } from './fake';
export type { FakeProviderOptions, FakeScript } from './fake';
export { devScript } from './devScript';
export { AnthropicApiProvider } from './anthropic';
export type { AnthropicApiProviderOptions, AnthropicLike, Effort } from './anthropic';
export { ProviderError, PROVIDER_MESSAGES, fromAnthropicError } from './errors';

/** `fake` → the offline dev script; `anthropic` → the Messages API with PRACTICE_ANTHROPIC_API_KEY. */
export function createProvider(config: Config, env: NodeJS.ProcessEnv = process.env): LLMProvider {
  if (config.provider === 'fake') return new FakeProvider(devScript, { latencyMs: 400 });
  const apiKey = readApiKey(env);
  if (apiKey === undefined) {
    throw new Error('PRACTICE_PROVIDER=anthropic needs PRACTICE_ANTHROPIC_API_KEY in .env');
  }
  return new AnthropicApiProvider({ apiKey });
}
