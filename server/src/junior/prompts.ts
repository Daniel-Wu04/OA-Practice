import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ProfileId } from '@lp/shared';

const cache = new Map<ProfileId, string>();

/** Reads `server/src/junior/prompts/<profile>.md` (trimmed, cached per profile). */
export function loadJuniorSystemPrompt(profile: ProfileId): string {
  const cached = cache.get(profile);
  if (cached !== undefined) return cached;

  const file = fileURLToPath(new URL(`./prompts/${profile}.md`, import.meta.url));
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`No junior system prompt for profile "${profile}" (expected ${file})`);
    }
    throw err;
  }
  const prompt = text.trim();
  cache.set(profile, prompt);
  return prompt;
}
