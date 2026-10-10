import type { ChatMessage, CompletionRequest, ProfileId } from '@lp/shared';
import { loadJuniorSystemPrompt } from './prompts';

export interface JuniorRequestInput {
  profile: ProfileId;
  model: string;
  taskText: string;
  contextFiles: { path: string; content: string }[];
  /** The current stage; index is 0-based. Sent only when the scenario has more than one stage. */
  stage?: { index: number; total: number; title: string; description: string };
  /** Earlier raw questions and the assistant's answers, without files. Passed through unchanged. */
  history: ChatMessage[];
  userText: string;
  maxTokens?: number;
}

// Adaptive thinking draws from the same budget as the visible answer.
const DEFAULT_MAX_TOKENS = 4096;

/** The one place the junior model's payload is built: the task, the stage (multi-stage scenarios), the attached files, then the question. */
export function buildJuniorRequest(input: JuniorRequestInput): CompletionRequest {
  const seen = new Set<string>();
  const fileBlocks: string[] = [];
  for (const file of input.contextFiles) {
    if (seen.has(file.path)) continue; // first wins
    seen.add(file.path);
    fileBlocks.push(`<file path="${file.path}">\n${file.content}\n</file>`);
  }

  const { stage } = input;
  const stageBlocks =
    stage !== undefined && stage.total > 1
      ? [`<stage number="${stage.index + 1}" of="${stage.total}" title="${stage.title}">\n${stage.description}\n</stage>`]
      : [];

  const content = [`<task>\n${input.taskText}\n</task>`, ...stageBlocks, ...fileBlocks, input.userText].join('\n\n');

  return {
    purpose: 'junior',
    model: input.model,
    system: loadJuniorSystemPrompt(input.profile),
    messages: [...input.history, { role: 'user', content }],
    maxTokens: input.maxTokens ?? DEFAULT_MAX_TOKENS,
  };
}
