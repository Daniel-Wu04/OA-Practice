import Anthropic from '@anthropic-ai/sdk';
import type {
  BetaMessage,
  MessageCreateParamsNonStreaming as BetaMessageCreateParamsNonStreaming,
} from '@anthropic-ai/sdk/resources/beta/messages';
import type { Message, MessageCreateParamsNonStreaming } from '@anthropic-ai/sdk/resources/messages';
import type { CompletionPurpose, CompletionRequest, CompletionResult, LLMProvider, TokenUsage } from '@lp/shared';
import { fromAnthropicError, PROVIDER_MESSAGES, ProviderError } from './errors';

export type Effort = 'low' | 'medium' | 'high';

interface CallOptions {
  signal?: AbortSignal;
}

/** The slice of the SDK client this provider calls, so tests can inject a fake. */
export interface AnthropicLike {
  messages: {
    create(params: MessageCreateParamsNonStreaming, options?: CallOptions): Promise<Message>;
  };
  beta: {
    messages: {
      create(params: BetaMessageCreateParamsNonStreaming, options?: CallOptions): Promise<BetaMessage>;
    };
  };
}

export interface AnthropicApiProviderOptions {
  apiKey: string;
  client?: AnthropicLike;
  effort?: Partial<Record<CompletionPurpose, Effort>>;
}

const DEFAULT_EFFORT: Record<CompletionPurpose, Effort> = { junior: 'low', grader: 'medium', coach: 'medium' };

/** Models that take the server-side refusal fallback (beta). Haiku has none. */
const FALLBACK_MODELS: ReadonlySet<string> = new Set(['claude-sonnet-5-5', 'claude-opus-5-5']);
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

const EPHEMERAL = { type: 'ephemeral' as const };

interface SystemBlock {
  type: 'text';
  text: string;
  cache_control?: typeof EPHEMERAL;
}

/**
 * The `system` param and top-level `cache_control` for a request's `cache` mode (see CompletionRequest.cache).
 * `conversation` caches up to the last message via the top-level field; `system` marks the last system block
 * instead (the system prefix is what stays identical between calls); `none` marks nothing.
 */
function cachingFor(request: CompletionRequest): { system: string | SystemBlock[]; cache_control?: typeof EPHEMERAL } {
  const { system, systemContext } = request;
  switch (request.cache) {
    case 'conversation':
      return {
        system: systemContext === undefined ? system : [{ type: 'text', text: system }, { type: 'text', text: systemContext }],
        cache_control: EPHEMERAL,
      };
    case 'system':
      return {
        system:
          systemContext === undefined
            ? [{ type: 'text', text: system, cache_control: EPHEMERAL }]
            : [{ type: 'text', text: system }, { type: 'text', text: systemContext, cache_control: EPHEMERAL }],
      };
    case 'none':
      return {
        system: systemContext === undefined ? system : [{ type: 'text', text: system }, { type: 'text', text: systemContext }],
      };
  }
}

function usageOf(usage: Message['usage'] | BetaMessage['usage']): TokenUsage {
  const result: TokenUsage = { inputTokens: usage.input_tokens, outputTokens: usage.output_tokens };
  if (usage.cache_read_input_tokens != null) result.cacheReadTokens = usage.cache_read_input_tokens;
  if (usage.cache_creation_input_tokens != null) result.cacheWriteTokens = usage.cache_creation_input_tokens;
  return result;
}

function toResult(response: Message | BetaMessage, latencyMs: number): CompletionResult {
  if (response.stop_reason === 'refusal') throw new ProviderError(502, PROVIDER_MESSAGES.refusal);
  const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
  if (text === '' && response.stop_reason === 'max_tokens') throw new ProviderError(502, PROVIDER_MESSAGES.truncated);
  return {
    text,
    model: response.model,
    usage: usageOf(response.usage),
    stopReason: response.stop_reason ?? 'unknown',
    latencyMs,
  };
}

/**
 * The Anthropic Messages API (PLAN.md D7). One call per completion: no streaming, no thinking or
 * temperature parameters (adaptive thinking is the default on these models), prompt caching per `request.cache`.
 */
export class AnthropicApiProvider implements LLMProvider {
  readonly name = 'anthropic-api';
  private readonly client: AnthropicLike;
  private readonly effort: Record<CompletionPurpose, Effort>;

  constructor(opts: AnthropicApiProviderOptions) {
    if (opts.apiKey.trim() === '') throw new Error('AnthropicApiProvider needs an API key');
    // Always an explicit key: without one the SDK would fall back to ANTHROPIC_API_KEY or a login profile.
    // authToken and baseURL are pinned so ANTHROPIC_AUTH_TOKEN / ANTHROPIC_BASE_URL in the
    // environment can never add a second credential or redirect the key to another host.
    this.client =
      opts.client ??
      new Anthropic({
        apiKey: opts.apiKey,
        authToken: null,
        baseURL: 'https://api.anthropic.com',
        maxRetries: 1,
        timeout: 180_000,
      });
    this.effort = {
      junior: opts.effort?.junior ?? DEFAULT_EFFORT.junior,
      grader: opts.effort?.grader ?? DEFAULT_EFFORT.grader,
      coach: opts.effort?.coach ?? DEFAULT_EFFORT.coach,
    };
  }

  async complete(request: CompletionRequest, signal?: AbortSignal): Promise<CompletionResult> {
    const params = {
      model: request.model,
      max_tokens: request.maxTokens,
      ...cachingFor(request),
      messages: request.messages,
      output_config: { effort: this.effort[request.purpose] },
    };
    const startedAt = performance.now();
    let response: Message | BetaMessage;
    try {
      response = FALLBACK_MODELS.has(request.model)
        ? await this.client.beta.messages.create(
            { ...params, betas: [FALLBACK_BETA], fallbacks: 'default' },
            { signal },
          )
        : await this.client.messages.create(params, { signal });
    } catch (err) {
      throw fromAnthropicError(err);
    }
    return toResult(response, Math.round(performance.now() - startedAt));
  }
}
