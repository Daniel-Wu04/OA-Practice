import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages';
import type { Message, StopReason } from '@anthropic-ai/sdk/resources/messages';
import type { CompletionRequest } from '@lp/shared';
import { describe, expect, it, vi } from 'vitest';
import { AnthropicApiProvider, ProviderError, type AnthropicLike } from '../../src/providers';

// A stand-in key: never a real one. Every assertion below checks it never reaches an error message.
const KEY = 'test-only-key-never-shown-0123456789';

type Block = { type: 'text'; text: string } | { type: 'thinking'; thinking: string };

interface ReplySpec {
  blocks?: Block[];
  model?: string;
  stopReason?: StopReason;
  cacheRead?: number | null;
  cacheWrite?: number | null;
}

function message(spec: ReplySpec = {}): Message {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    container: null,
    diagnostics: null,
    content: (spec.blocks ?? [{ type: 'text', text: 'Hello.' }]).map((b) =>
      b.type === 'text'
        ? { type: 'text', text: b.text, citations: null }
        : { type: 'thinking', thinking: b.thinking, signature: 'sig' },
    ),
    model: spec.model ?? 'claude-haiku-5-5',
    stop_reason: spec.stopReason ?? 'end_turn',
    stop_details: spec.stopReason === 'refusal' ? { type: 'refusal', category: null, explanation: 'declined' } : null,
    stop_sequence: null,
    usage: {
      input_tokens: 120,
      output_tokens: 30,
      cache_read_input_tokens: spec.cacheRead ?? null,
      cache_creation_input_tokens: spec.cacheWrite ?? null,
      cache_creation: null,
      inference_geo: null,
      output_tokens_details: null,
      server_tool_use: null,
      service_tier: 'standard',
    },
  };
}

function betaMessage(spec: ReplySpec = {}): BetaMessage {
  return {
    id: 'msg_test_beta',
    type: 'message',
    role: 'assistant',
    container: null,
    context_management: null,
    diagnostics: null,
    content: (spec.blocks ?? [{ type: 'text', text: 'Hello.' }]).map((b) =>
      b.type === 'text'
        ? { type: 'text', text: b.text, citations: null }
        : { type: 'thinking', thinking: b.thinking, signature: 'sig' },
    ),
    model: spec.model ?? 'claude-sonnet-5-5',
    stop_reason: spec.stopReason ?? 'end_turn',
    stop_details:
      spec.stopReason === 'refusal'
        ? {
            type: 'refusal',
            category: null,
            explanation: 'declined',
            fallback_credit_token: null,
            fallback_has_prefill_claim: null,
            recommended_model: null,
          }
        : null,
    stop_sequence: null,
    usage: {
      input_tokens: 500,
      output_tokens: 90,
      cache_read_input_tokens: spec.cacheRead ?? null,
      cache_creation_input_tokens: spec.cacheWrite ?? null,
      cache_creation: null,
      fallback_credit: null,
      inference_geo: null,
      iterations: null,
      output_tokens_details: null,
      server_tool_use: null,
      service_tier: 'standard',
      speed: null,
    },
  };
}

function fakeClient(replies: { plain?: Message; beta?: BetaMessage; error?: unknown } = {}) {
  const plain = vi.fn<AnthropicLike['messages']['create']>(async () => {
    if (replies.error !== undefined) throw replies.error;
    return replies.plain ?? message();
  });
  const beta = vi.fn<AnthropicLike['beta']['messages']['create']>(async () => {
    if (replies.error !== undefined) throw replies.error;
    return replies.beta ?? betaMessage();
  });
  const client: AnthropicLike = { messages: { create: plain }, beta: { messages: { create: beta } } };
  return { client, plain, beta };
}

function req(overrides: Partial<CompletionRequest> = {}): CompletionRequest {
  return {
    purpose: 'junior',
    model: 'claude-haiku-5-5',
    system: 'SYSTEM PROMPT',
    messages: [
      { role: 'user', content: 'first question' },
      { role: 'assistant', content: 'first answer' },
      { role: 'user', content: 'second question' },
    ],
    cache: 'conversation',
    maxTokens: 4096,
    // Set on purpose: the provider must not forward it (non-default sampling values 400 on these models).
    temperature: 0.3,
    ...overrides,
  };
}

const BASE_PARAMS = {
  model: 'claude-haiku-5-5',
  max_tokens: 4096,
  system: 'SYSTEM PROMPT',
  messages: [
    { role: 'user', content: 'first question' },
    { role: 'assistant', content: 'first answer' },
    { role: 'user', content: 'second question' },
  ],
  cache_control: { type: 'ephemeral' },
  output_config: { effort: 'low' },
};

async function failure(promise: Promise<unknown>): Promise<ProviderError> {
  const err = await promise.then(
    () => {
      throw new Error('expected the call to fail');
    },
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(ProviderError);
  return err as ProviderError;
}

describe('AnthropicApiProvider request', () => {
  it('is named anthropic-api and refuses an empty key', () => {
    expect(new AnthropicApiProvider({ apiKey: KEY, client: fakeClient().client }).name).toBe('anthropic-api');
    expect(() => new AnthropicApiProvider({ apiKey: '  ', client: fakeClient().client })).toThrow();
  });

  it('sends Haiku through the plain Messages API with exactly the documented params', async () => {
    const { client, plain, beta } = fakeClient();
    const signal = new AbortController().signal;
    await new AnthropicApiProvider({ apiKey: KEY, client }).complete(req(), signal);

    expect(beta).not.toHaveBeenCalled();
    expect(plain).toHaveBeenCalledTimes(1);
    const [params, options] = plain.mock.calls[0] ?? [];
    expect(params).toStrictEqual(BASE_PARAMS);
    for (const absent of ['thinking', 'temperature', 'betas', 'fallbacks']) expect(params).not.toHaveProperty(absent);
    expect(options?.signal).toBe(signal);
  });

  it('uses effort medium for grader requests and max_tokens from the request', async () => {
    const { client, plain } = fakeClient();
    await new AnthropicApiProvider({ apiKey: KEY, client }).complete(req({ purpose: 'grader', maxTokens: 16000 }));
    expect(plain.mock.calls[0]?.[0]).toStrictEqual({ ...BASE_PARAMS, max_tokens: 16000, output_config: { effort: 'medium' } });
  });

  it.each(['claude-sonnet-5-5', 'claude-opus-5-5'])('sends %s through the beta API with the refusal fallback', async (model) => {
    const { client, plain, beta } = fakeClient();
    const signal = new AbortController().signal;
    await new AnthropicApiProvider({ apiKey: KEY, client }).complete(req({ model }), signal);

    expect(plain).not.toHaveBeenCalled();
    expect(beta).toHaveBeenCalledTimes(1);
    const [params, options] = beta.mock.calls[0] ?? [];
    expect(params).toStrictEqual({
      ...BASE_PARAMS,
      model,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
    expect(params).not.toHaveProperty('thinking');
    expect(params).not.toHaveProperty('temperature');
    expect(options?.signal).toBe(signal);
  });

  it('honours an effort override per purpose', async () => {
    const { client, plain } = fakeClient();
    const provider = new AnthropicApiProvider({ apiKey: KEY, client, effort: { junior: 'high' } });
    await provider.complete(req());
    await provider.complete(req({ purpose: 'grader' }));
    expect(plain.mock.calls.map((call) => call[0].output_config)).toEqual([{ effort: 'high' }, { effort: 'medium' }]);
  });
});

describe('AnthropicApiProvider caching (request.cache)', () => {
  const EPHEMERAL = { type: 'ephemeral' };
  const { system: _system, cache_control: _cacheControl, ...REST } = BASE_PARAMS;

  /** What the SDK mock received for one call, through the plain path (Haiku) and the beta path (Sonnet). */
  async function sent(overrides: Partial<CompletionRequest>) {
    const plainClient = fakeClient();
    await new AnthropicApiProvider({ apiKey: KEY, client: plainClient.client }).complete(req(overrides));
    const betaClient = fakeClient();
    await new AnthropicApiProvider({ apiKey: KEY, client: betaClient.client }).complete(req({ ...overrides, model: 'claude-sonnet-5-5' }));
    return { plain: plainClient.plain.mock.calls[0]?.[0], beta: betaClient.beta.mock.calls[0]?.[0] };
  }

  describe("'conversation'", () => {
    it('without systemContext: top-level cache_control and a plain string system, as before', async () => {
      const { plain, beta } = await sent({ cache: 'conversation' });
      expect(plain).toStrictEqual(BASE_PARAMS);
      expect(beta).toStrictEqual({ ...BASE_PARAMS, model: 'claude-sonnet-5-5', betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
    });

    it('with systemContext: top-level cache_control, systemContext a second system block without cache_control', async () => {
      const { plain, beta } = await sent({ cache: 'conversation', systemContext: 'STABLE CONTEXT' });
      const system = [
        { type: 'text', text: 'SYSTEM PROMPT' },
        { type: 'text', text: 'STABLE CONTEXT' },
      ];
      expect(plain).toStrictEqual({ ...BASE_PARAMS, system });
      expect(beta).toMatchObject({ system, cache_control: EPHEMERAL });
    });
  });

  describe("'system'", () => {
    it('puts cache_control on the systemContext block and none at the top level', async () => {
      const { plain, beta } = await sent({ cache: 'system', systemContext: 'STABLE CONTEXT' });
      const system = [
        { type: 'text', text: 'SYSTEM PROMPT' },
        { type: 'text', text: 'STABLE CONTEXT', cache_control: EPHEMERAL },
      ];
      expect(plain).toStrictEqual({ ...REST, system });
      expect(plain).not.toHaveProperty('cache_control');
      expect(beta).toStrictEqual({ ...REST, model: 'claude-sonnet-5-5', system, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
      expect(beta).not.toHaveProperty('cache_control');
    });

    it('without systemContext: cache_control on the single system block', async () => {
      const { plain, beta } = await sent({ cache: 'system' });
      const system = [{ type: 'text', text: 'SYSTEM PROMPT', cache_control: EPHEMERAL }];
      expect(plain).toStrictEqual({ ...REST, system });
      expect(beta).toMatchObject({ system });
      expect(beta).not.toHaveProperty('cache_control');
    });
  });

  describe("'none'", () => {
    it('without systemContext: a plain string system and no cache_control anywhere', async () => {
      const { plain, beta } = await sent({ cache: 'none' });
      expect(plain).toStrictEqual({ ...REST, system: 'SYSTEM PROMPT' });
      expect(beta).toMatchObject({ system: 'SYSTEM PROMPT' });
      for (const params of [plain, beta]) expect(JSON.stringify(params)).not.toContain('cache_control');
    });

    it('with systemContext: a second plain system block and no cache_control anywhere', async () => {
      const { plain, beta } = await sent({ cache: 'none', systemContext: 'STABLE CONTEXT' });
      const system = [
        { type: 'text', text: 'SYSTEM PROMPT' },
        { type: 'text', text: 'STABLE CONTEXT' },
      ];
      expect(plain).toStrictEqual({ ...REST, system });
      expect(beta).toMatchObject({ system });
      for (const params of [plain, beta]) expect(JSON.stringify(params)).not.toContain('cache_control');
    });
  });
});

describe('AnthropicApiProvider response mapping', () => {
  it('concatenates the text blocks and ignores thinking blocks', async () => {
    const blocks: Block[] = [
      { type: 'thinking', thinking: 'private reasoning' },
      { type: 'text', text: 'Part one. ' },
      { type: 'thinking', thinking: 'more reasoning' },
      { type: 'text', text: 'Part two.' },
    ];
    const { client } = fakeClient({ plain: message({ blocks }) });
    const result = await new AnthropicApiProvider({ apiKey: KEY, client }).complete(req());
    expect(result.text).toBe('Part one. Part two.');
    expect(result.text).not.toContain('reasoning');
  });

  it('maps model, usage with cache fields, stop reason and latency', async () => {
    // A Sonnet request answered by the server-side fallback model reports that model.
    const { client } = fakeClient({ beta: betaMessage({ model: 'claude-opus-5-5', cacheRead: 400, cacheWrite: 60 }) });
    const result = await new AnthropicApiProvider({ apiKey: KEY, client }).complete(req({ model: 'claude-sonnet-5-5' }));
    expect(result.model).toBe('claude-opus-5-5');
    expect(result.usage).toStrictEqual({ inputTokens: 500, outputTokens: 90, cacheReadTokens: 400, cacheWriteTokens: 60 });
    expect(result.stopReason).toBe('end_turn');
    expect(Number.isInteger(result.latencyMs)).toBe(true);
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('leaves the cache fields out when the API sends none', async () => {
    const { client } = fakeClient({ plain: message() });
    const result = await new AnthropicApiProvider({ apiKey: KEY, client }).complete(req());
    expect(result.usage).toStrictEqual({ inputTokens: 120, outputTokens: 30 });
  });

  it('keeps cache fields that are zero', async () => {
    const { client } = fakeClient({ plain: message({ cacheRead: 0, cacheWrite: 0 }) });
    const result = await new AnthropicApiProvider({ apiKey: KEY, client }).complete(req());
    expect(result.usage).toStrictEqual({ inputTokens: 120, outputTokens: 30, cacheReadTokens: 0, cacheWriteTokens: 0 });
  });

  it.each([
    ['claude-haiku-5-5', { plain: message({ stopReason: 'refusal', blocks: [{ type: 'text', text: 'partial' }] }) }],
    ['claude-sonnet-5-5', { beta: betaMessage({ stopReason: 'refusal', blocks: [] }) }],
  ] as const)('turns a refusal from %s into ProviderError 502', async (model, replies) => {
    const { client } = fakeClient(replies);
    const err = await failure(new AnthropicApiProvider({ apiKey: KEY, client }).complete(req({ model })));
    expect(err.status).toBe(502);
    expect(err.message).toBe('The assistant declined this request');
  });

  it('turns an empty response cut off at max_tokens into ProviderError 502', async () => {
    const blocks: Block[] = [{ type: 'thinking', thinking: 'used the whole budget' }];
    const { client } = fakeClient({ plain: message({ stopReason: 'max_tokens', blocks }) });
    const err = await failure(new AnthropicApiProvider({ apiKey: KEY, client }).complete(req()));
    expect(err.status).toBe(502);
    expect(err.message).toBe('The response was cut off (max tokens)');
  });

  it('returns a non-empty response that hit max_tokens as it is', async () => {
    const { client } = fakeClient({ plain: message({ stopReason: 'max_tokens', blocks: [{ type: 'text', text: 'Half an' }] }) });
    const result = await new AnthropicApiProvider({ apiKey: KEY, client }).complete(req());
    expect(result).toMatchObject({ text: 'Half an', stopReason: 'max_tokens' });
  });
});

describe('AnthropicApiProvider error mapping', () => {
  // Error bodies quote the key, as a worst case: the mapped message must still not contain it.
  const body = (type: string) => ({ type: 'error', error: { type, message: `rejected ${KEY}` } });
  const headers = () => new Headers({ 'request-id': 'req_test' });

  it.each([
    ['AuthenticationError', () => new Anthropic.AuthenticationError(401, body('authentication_error'), undefined, headers()), 502, 'The API key was rejected — check PRACTICE_ANTHROPIC_API_KEY'],
    ['RateLimitError', () => new Anthropic.RateLimitError(429, body('rate_limit_error'), undefined, headers()), 503, 'Rate limited by the API — try again shortly'],
    ['APIConnectionError', () => new Anthropic.APIConnectionError({ message: `fetch failed ${KEY}` }), 502, 'Could not reach the API'],
    ['APIConnectionTimeoutError', () => new Anthropic.APIConnectionTimeoutError(), 502, 'Could not reach the API'],
    ['APIUserAbortError (our timeout signal)', () => new Anthropic.APIUserAbortError(), 502, 'Could not reach the API'],
    ['BadRequestError', () => new Anthropic.BadRequestError(400, body('invalid_request_error'), undefined, headers()), 502, 'API error 400'],
    ['InternalServerError', () => new Anthropic.InternalServerError(500, body('api_error'), undefined, headers()), 502, 'API error 500'],
    ['overloaded (529, generic APIError)', () => Anthropic.APIError.generate(529, body('overloaded_error'), undefined, headers()), 502, 'API error 529'],
  ] as const)('maps %s', async (_name, make, status, text) => {
    for (const model of ['claude-haiku-5-5', 'claude-sonnet-5-5']) {
      const { client } = fakeClient({ error: make() });
      const err = await failure(new AnthropicApiProvider({ apiKey: KEY, client }).complete(req({ model })));
      expect(err.status).toBe(status);
      expect(err.message).toBe(text);
      expect(err.message).not.toContain(KEY);
      expect(JSON.stringify(err)).not.toContain(KEY);
    }
  });

  it('rethrows an error that is not from the SDK unchanged', async () => {
    const boom = new TypeError('not an API error');
    const { client } = fakeClient({ error: boom });
    await expect(new AnthropicApiProvider({ apiKey: KEY, client }).complete(req())).rejects.toBe(boom);
  });
});
