export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type CompletionPurpose = 'junior' | 'grader' | 'coach';

/** Provider-neutral request. AnthropicApiProvider (M8) maps it to the Messages API. */
export interface CompletionRequest {
  purpose: CompletionPurpose;
  model: string;
  system: string;
  /**
   * Stable text sent as a second system block after `system`. Put session material here (not in `messages`)
   * when it must stay byte-identical across calls so a `system` cache can reuse it.
   */
  systemContext?: string;
  messages: ChatMessage[];
  /**
   * Where the provider asks for prompt caching; required so every request states it on purpose.
   * - `none`: no caching, for a request sent once (the grader).
   * - `system`: cache `system` + `systemContext`, for a request whose `messages` change on every call (junior).
   * - `conversation`: cache everything up to the last message, for an append-only conversation (coach).
   */
  cache: 'none' | 'system' | 'conversation';
  maxTokens: number;
  temperature?: number;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
}

export interface CompletionResult {
  text: string;
  model: string;
  usage: TokenUsage;
  stopReason: string;
  latencyMs: number;
}

/**
 * Every model call in the app goes through this interface.
 * Tests and development use FakeProvider only; no builder makes live calls (PLAN.md D8).
 */
export interface LLMProvider {
  readonly name: 'fake' | 'anthropic-api';
  complete(request: CompletionRequest, signal?: AbortSignal): Promise<CompletionResult>;
}
