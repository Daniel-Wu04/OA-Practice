import path from 'node:path';
import type { ScenarioManifest } from '@lp/shared';

/** A manifest entry matches a path if equal, or if it ends with `/` and the path starts with it. */
function matches(p: string, entries: string[]): boolean {
  return entries.some((entry) => p === entry || (entry.endsWith('/') && p.startsWith(entry)));
}

export function isReadOnly(p: string, manifest: ScenarioManifest): boolean {
  return matches(p, manifest.readOnlyPaths);
}

export function isTestPath(p: string, manifest: ScenarioManifest): boolean {
  return matches(p, manifest.visibleTestPaths);
}

/**
 * Joins a client-supplied relative path onto `root`, throwing if it is empty, absolute, holds a
 * NUL byte or resolves outside `root`. Lexical only: it does not follow symlinks.
 */
export function safeJoin(root: string, relPath: string): string {
  if (relPath === '') throw new Error('Path must not be empty.');
  if (relPath.includes('\0')) throw new Error('Path must not contain a NUL byte.');
  if (path.isAbsolute(relPath)) throw new Error(`Path must be relative: ${relPath}`);
  const base = path.resolve(root);
  const joined = path.resolve(base, relPath);
  const prefix = base.endsWith(path.sep) ? base : base + path.sep;
  if (!joined.startsWith(prefix)) throw new Error(`Path escapes the workspace: ${relPath}`);
  return joined;
}
