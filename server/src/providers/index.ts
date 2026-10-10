import type { LLMProvider } from '@lp/shared';
import type { Config } from '../config';
import { devScript } from './devScript';
import { FakeProvider } from './fake';

export { FakeProvider } from './fake';
export type { FakeProviderOptions, FakeScript } from './fake';
export { devScript } from './devScript';

// M8 adds the Anthropic API provider here; until then every run uses the offline fake.
export function createProvider(_config: Config): LLMProvider {
  return new FakeProvider(devScript, { latencyMs: 400 });
}
