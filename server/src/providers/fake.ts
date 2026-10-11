import type { CompletionRequest, CompletionResult, LLMProvider } from '@lp/shared';

export type FakeScript = string[] | ((req: CompletionRequest, callIndex: number) => string);

export interface FakeProviderOptions {
  /** Delay before each reply, in ms. Default 0. */
  latencyMs?: number;
}

function abortError(): Error {
  const err = new Error('The operation was aborted');
  err.name = 'AbortError';
  return err;
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Scripted stand-in for a real model. Used by every test and by the dev server until M8. */
export class FakeProvider implements LLMProvider {
  readonly name = 'fake';
  readonly calls: CompletionRequest[] = [];
  private readonly script: FakeScript;
  private readonly latencyMs: number;

  constructor(script: FakeScript, opts: FakeProviderOptions = {}) {
    if (Array.isArray(script) && script.length === 0) {
      throw new Error('FakeProvider script must not be empty');
    }
    this.script = script;
    this.latencyMs = opts.latencyMs ?? 0;
  }

  async complete(request: CompletionRequest, signal?: AbortSignal): Promise<CompletionResult> {
    const startedAt = performance.now();
    this.calls.push(request);
    const callIndex = this.calls.length - 1;

    if (signal?.aborted) throw abortError();
    if (this.latencyMs > 0) await delay(this.latencyMs, signal);

    const text = this.reply(request, callIndex);
    const inputChars =
      request.system.length +
      (request.systemContext?.length ?? 0) +
      request.messages.reduce((sum, m) => sum + m.content.length, 0);
    return {
      text,
      model: request.model,
      usage: {
        inputTokens: Math.ceil(inputChars / 4),
        outputTokens: Math.ceil(text.length / 4),
      },
      stopReason: 'end_turn',
      latencyMs: Math.round(performance.now() - startedAt),
    };
  }

  private reply(request: CompletionRequest, callIndex: number): string {
    if (typeof this.script === 'function') return this.script(request, callIndex);
    // The constructor rejected empty arrays, so the clamped index is always in range.
    return this.script[Math.min(callIndex, this.script.length - 1)] as string;
  }
}
