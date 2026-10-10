import fs from 'node:fs/promises';
import path from 'node:path';
import type { FileEntry, ScenarioManifest } from '@lp/shared';
import { isReadOnly, isTestPath } from './paths';

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Every regular file under `root` as sorted, forward-slash relative paths. Skips dotfiles (so
 * `.git/` too), `node_modules` and `package-lock.json`, and never follows symlinks.
 */
export async function walkFiles(root: string): Promise<string[]> {
  const found: string[] = [];
  async function visit(abs: string, rel: string): Promise<void> {
    for (const entry of await fs.readdir(abs, { withFileTypes: true })) {
      const name = entry.name;
      if (name.startsWith('.') || name === 'node_modules' || name === 'package-lock.json') continue;
      const childRel = rel === '' ? name : `${rel}/${name}`;
      if (entry.isDirectory()) await visit(path.join(abs, name), childRel);
      else if (entry.isFile()) found.push(childRel);
    }
  }
  await visit(root, '');
  return found.sort(compare);
}

export async function listFiles(dir: string, manifest: ScenarioManifest): Promise<FileEntry[]> {
  const paths = await walkFiles(dir);
  return paths.map((p) => ({ path: p, readOnly: isReadOnly(p, manifest), isTest: isTestPath(p, manifest) }));
}

export async function readFiles(dir: string): Promise<Record<string, string>> {
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  const out: Record<string, string> = {};
  for (const p of await walkFiles(dir)) {
    const bytes = await fs.readFile(path.join(dir, p));
    if (bytes.includes(0)) continue;
    try {
      out[p] = decoder.decode(bytes);
    } catch {
      // Not valid UTF-8, so not a text file.
    }
  }
  return out;
}
