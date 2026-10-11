import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

let cached: string | undefined;

/** Reads `server/src/coach/prompts/coach.md` (trimmed, cached). */
export function loadCoachSystemPrompt(): string {
  if (cached !== undefined) return cached;
  const file = fileURLToPath(new URL('./prompts/coach.md', import.meta.url));
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(`No coach system prompt (expected ${file})`);
    throw err;
  }
  cached = text.trim();
  return cached;
}
