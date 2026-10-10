import fs from 'node:fs/promises';
import path from 'node:path';
import { safeJoin } from '../scenarios';
import { badRequest, PracticeError } from './errors';

export interface ResolvedFile {
  /** Workspace-relative, forward slashes, as stored on disk (realpath), so case variants map to one path. */
  rel: string;
  /** Absolute realpath of the file. */
  abs: string;
}

function checkSegments(rel: string): void {
  const segments = rel.split(/[\\/]/);
  if (segments.some((s) => s === 'node_modules' || s.startsWith('.'))) {
    throw badRequest(`Path not allowed: ${rel}`);
  }
}

/**
 * Resolves a client-supplied path to an existing regular file inside `root`.
 * 400 for unsafe paths, including any symlink that leaves `root` (such as node_modules); 404 if missing.
 */
export async function resolveFile(root: string, relPath: unknown): Promise<ResolvedFile> {
  if (typeof relPath !== 'string' || relPath === '') throw badRequest('path must be a non-empty string');
  checkSegments(relPath);
  let joined: string;
  try {
    joined = safeJoin(root, relPath);
  } catch (err) {
    throw badRequest((err as Error).message);
  }

  const stat = await fs.stat(joined).catch(() => null);
  if (!stat?.isFile()) throw new PracticeError(404, `File not found: ${relPath}`);

  const [realRoot, realFile] = await Promise.all([fs.realpath(root), fs.realpath(joined)]);
  const rel = path.relative(realRoot, realFile);
  if (rel === '' || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    throw badRequest(`Path escapes the workspace: ${relPath}`);
  }
  const canonical = rel.split(path.sep).join('/');
  checkSegments(canonical);
  return { rel: canonical, abs: realFile };
}
