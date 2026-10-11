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
  messages: ChatMessage[];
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
