import { readFileSync } from 'node:fs';

let systemPrompt: string | undefined;
let rubric: string | undefined;

/** `server/src/grader/prompts/grader.md`, read once. */
export function loadGraderSystemPrompt(): string {
  systemPrompt ??= readFileSync(new URL('../prompts/grader.md', import.meta.url), 'utf8');
  return systemPrompt;
}

/** `docs/rubric.md`, read once. */
export function loadRubric(): string {
  rubric ??= readFileSync(new URL('../../../../docs/rubric.md', import.meta.url), 'utf8');
  return rubric;
}
