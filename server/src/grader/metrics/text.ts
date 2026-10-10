// Text helpers shared by the metrics (definitions: shared/src/metrics.ts).

/** Tokens(text): lowercase, split on anything not [a-z0-9_], keep length >= 3, as a set. */
export function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9_]+/)
      .filter((token) => token.length >= 3),
  );
}

/** Jaccard(a, b) over Tokens; 0 when both are empty. */
export function jaccard(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  let shared = 0;
  for (const token of ta) if (tb.has(token)) shared += 1;
  const union = ta.size + tb.size - shared;
  return union === 0 ? 0 : shared / union;
}

/** Lines(text): split on '\n', minus one trailing empty element if the text ends with '\n'. */
export function lines(text: string): string[] {
  const parts = text.split('\n');
  if (text.endsWith('\n')) parts.pop();
  return parts;
}

export function trimmedLineSet(text: string): Set<string> {
  return new Set(lines(text).map((line) => line.trim()));
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter((word) => word !== '').length;
}

/** Reserved words, strict-mode reserved words and contextual keywords (ES5+; the old ES3 "future" words are valid names). */
export const JS_KEYWORDS: ReadonlySet<string> = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default',
  'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function',
  'get', 'if', 'implements', 'import', 'in', 'instanceof', 'interface', 'let', 'new', 'null',
  'of', 'package', 'private', 'protected', 'public', 'return', 'set', 'static', 'super', 'switch',
  'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield',
]);

export interface RepoIdentifiers {
  /** Starter file paths; matched as substrings. */
  paths: string[];
  /** Declared names; matched case-sensitively as whole words. */
  names: string[];
}

const NAME = '([A-Za-z_$][\\w$]*)';
const DECLARATIONS: RegExp[] = [
  new RegExp(`\\bfunction\\s+${NAME}`, 'g'),
  new RegExp(`\\bclass\\s+${NAME}`, 'g'),
  new RegExp(`\\b(?:const|let|var)\\s+${NAME}\\s*=`, 'g'),
  // Object / class method `NAME(…) {` at the start of a line, with optional modifiers.
  new RegExp(`^[ \\t]*(?:(?:async|static|get|set)\\s+)*\\*?[ \\t]*${NAME}\\s*\\([^)]*\\)\\s*\\{`, 'gm'),
];

/** Repo identifiers = every starter path, plus names declared in starter `.js` files (length >= 4, not keywords). */
export function repoIdentifiers(starterFiles: Record<string, string>): RepoIdentifiers {
  const paths = Object.keys(starterFiles);
  const names = new Set<string>();
  for (const [path, content] of Object.entries(starterFiles)) {
    if (!path.endsWith('.js')) continue;
    for (const pattern of DECLARATIONS) {
      for (const match of content.matchAll(pattern)) {
        const name = match[1];
        if (name !== undefined && name.length >= 4 && !JS_KEYWORDS.has(name)) names.add(name);
      }
    }
  }
  return { paths, names: [...names] };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function mentionsIdentifier(text: string, ids: RepoIdentifiers): boolean {
  if (ids.paths.some((path) => text.includes(path))) return true;
  return ids.names.some((name) => new RegExp(`(?<![\\w$])${escapeRegExp(name)}(?![\\w$])`).test(text));
}
