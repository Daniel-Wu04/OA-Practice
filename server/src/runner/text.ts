import { stripVTControlCharacters } from 'node:util';

export const MAX_FAILURE_MESSAGE_CHARS = 4_000;
export const MAX_OUTPUT_CHARS = 20_000;

export function stripAnsi(text: string): string {
  return stripVTControlCharacters(text);
}

/** The first `max` characters of `text`. */
export function head(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) : text;
}

/** The last `max` characters of `text`. */
export function tail(text: string, max: number): string {
  return text.length > max ? text.slice(text.length - max) : text;
}
