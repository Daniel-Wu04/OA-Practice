import Anthropic from '@anthropic-ai/sdk';

/**
 * A model-call failure with the HTTP status our route should answer and a user-safe message.
 * Messages never include the API key or request bodies.
 */
export class ProviderError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
  }
}

export const PROVIDER_MESSAGES = {
  auth: 'The API key was rejected — check PRACTICE_ANTHROPIC_API_KEY',
  rateLimit: 'Rate limited by the API — try again shortly',
  refusal: 'The assistant declined this request',
  unreachable: 'Could not reach the API',
  truncated: 'The response was cut off (max tokens)',
} as const;

/**
 * Maps an SDK error to a ProviderError, most specific class first. Anything that is not an SDK API
 * error is returned unchanged. The SDK's own message is never copied: it may quote the request.
 */
export function fromAnthropicError(err: unknown): unknown {
  if (err instanceof Anthropic.AuthenticationError) return new ProviderError(502, PROVIDER_MESSAGES.auth);
  if (err instanceof Anthropic.RateLimitError) return new ProviderError(503, PROVIDER_MESSAGES.rateLimit);
  // A caller-side abort is our own timeout signal firing (AbortSignal.timeout), so it counts as a timeout.
  if (err instanceof Anthropic.APIConnectionError || err instanceof Anthropic.APIUserAbortError) {
    return new ProviderError(502, PROVIDER_MESSAGES.unreachable);
  }
  if (err instanceof Anthropic.APIError) return new ProviderError(502, `API error ${err.status ?? 'unknown'}`);
  return err;
}
