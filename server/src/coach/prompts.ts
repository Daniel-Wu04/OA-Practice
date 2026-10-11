import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cache = new Map<string, string>();

/** Reads `server/src/coach/prompts/<name>` (trimmed, cached). */
function loadPrompt(name: string, what: string): string {
  const cached = cache.get(name);
  if (cached !== undefined) return cached;
  const file = fileURLToPath(new URL(`./prompts/${name}`, import.meta.url));
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(`No ${what} (expected ${file})`);
    throw err;
  }
  const trimmed = text.trim();
  cache.set(name, trimmed);
  return trimmed;
}

/** Reads `server/src/coach/prompts/coach.md` (trimmed, cached): the post-session coach. */
export function loadCoachSystemPrompt(): string {
  return loadPrompt('coach.md', 'coach system prompt');
}

/** Reads `server/src/coach/prompts/coach-live.md` (trimmed, cached): the in-session coach (Learn and Practice modes, D35, D43). */
export function loadCoachLiveSystemPrompt(): string {
  return loadPrompt('coach-live.md', 'live coach system prompt');
}
