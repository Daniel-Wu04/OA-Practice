import { createPatch } from 'diff';
import type { ClientEvent } from '@lp/shared';

/** Typing is flushed (file_edit + save) after this much idle time. */
export const EDIT_IDLE_MS = 1500;
/** At most one readonly_violation per file in this window. */
export const READONLY_THROTTLE_MS = 10_000;

export interface EditTrackerOptions {
  emit: (event: ClientEvent) => void;
  save: (path: string, content: string) => Promise<void>;
  /** Called when a background save (idle timer, file switch) fails; the file stays dirty and is retried by flush(). */
  onSaveError?: (path: string, error: unknown) => void;
  now?: () => string;
}

interface FileState {
  path: string;
  /** Content at the last file_edit / apply / paste / revert (or load). file_edit is the diff from here. */
  snapshot: string;
  current: string;
  /** Content before the most recent edit() call — a paste reports its change first, then the paste. */
  beforeLastEdit: string;
  /** True only inside the tick of the most recent edit() call. */
  freshEdit: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  /** current differs from what was last handed to save(). */
  dirty: boolean;
  /** Tail of this file's save chain, so saves of one file never overlap. */
  saving: Promise<void>;
}

/** Added / removed lines of a unified patch: the +/- lines after the first hunk header (so `+++ file` headers don't count). */
function countChangedLines(patch: string): { added: number; removed: number } {
  const lines = patch.split('\n');
  const firstHunk = lines.findIndex((line) => line.startsWith('@@'));
  let added = 0;
  let removed = 0;
  if (firstHunk === -1) return { added, removed };
  for (const line of lines.slice(firstHunk)) {
    if (line.startsWith('+')) added++;
    else if (line.startsWith('-')) removed++;
  }
  return { added, removed };
}

/**
 * Per-file typing and save bookkeeping for the Workspace (no React, no editor).
 * Emits `file_edit` for typing only; apply / paste / revert move the snapshot without one.
 */
export class EditTracker {
  private readonly files = new Map<string, FileState>();
  private readonly now: () => string;

  constructor(private readonly options: EditTrackerOptions) {
    this.now = options.now ?? (() => new Date().toISOString());
  }

  /** Registers a freshly loaded file. A file already registered is left alone. */
  open(path: string, content: string): void {
    if (this.files.has(path)) return;
    this.files.set(path, {
      path,
      snapshot: content,
      current: content,
      beforeLastEdit: content,
      freshEdit: false,
      timer: null,
      dirty: false,
      saving: Promise.resolve(),
    });
  }

  content(path: string): string | undefined {
    return this.files.get(path)?.current;
  }

  /** The user typed: `content` is the whole file now. */
  edit(path: string, content: string): void {
    const s = this.file(path);
    if (content === s.current) return;
    s.beforeLastEdit = s.current;
    s.current = content;
    s.dirty = true;
    s.freshEdit = true;
    queueMicrotask(() => {
      s.freshEdit = false;
    });
    this.schedule(s);
  }

  /** Emit pending typing as file_edit; call right before an apply or revert changes the file. */
  flushTyping(path: string): void {
    const s = this.file(path);
    this.emitEdit(s, s.current);
  }

  /** An apply or revert changed the file to `content`: new snapshot, no file_edit, save on the idle schedule. */
  commit(path: string, content: string): void {
    const s = this.file(path);
    s.current = content;
    s.snapshot = content;
    s.beforeLastEdit = content;
    s.dirty = true;
    this.schedule(s);
  }

  /**
   * A paste landed and `content` is the whole file after it. The editor reports the paste's content change
   * (edit()) right before the paste itself, so typing ends at the content before that change.
   */
  paste(path: string, content: string): void {
    const s = this.file(path);
    this.edit(path, content);
    this.emitEdit(s, s.freshEdit ? s.beforeLastEdit : s.current);
    this.commit(path, content);
  }

  /** File switch / close: emit pending typing and start a save (not awaited). */
  flushFile(path: string): void {
    const s = this.files.get(path);
    if (!s) return;
    this.flushNow(s);
    this.save(s).catch((error) => this.options.onSaveError?.(path, error));
  }

  /** Emit every pending file_edit, then resolve once all saves have finished. Rejects if a save failed. */
  async flush(): Promise<void> {
    const states = [...this.files.values()];
    for (const s of states) this.flushNow(s);
    const results = await Promise.allSettled(states.map((s) => this.save(s)));
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
    }
  }

  private file(path: string): FileState {
    const s = this.files.get(path);
    if (!s) throw new Error(`EditTracker: ${path} was never opened`);
    return s;
  }

  private flushNow(s: FileState): void {
    this.clearTimer(s);
    this.emitEdit(s, s.current);
  }

  private schedule(s: FileState): void {
    this.clearTimer(s);
    s.timer = setTimeout(() => {
      s.timer = null;
      this.flushFile(s.path);
    }, EDIT_IDLE_MS);
  }

  private clearTimer(s: FileState): void {
    if (s.timer !== null) clearTimeout(s.timer);
    s.timer = null;
  }

  /** Emit file_edit for snapshot → `after` (if they differ) and make `after` the snapshot. */
  private emitEdit(s: FileState, after: string): void {
    if (after !== s.snapshot) {
      const patch = createPatch(s.path, s.snapshot, after, '', '', { context: 1 });
      const { added, removed } = countChangedLines(patch);
      this.options.emit({ type: 'file_edit', path: s.path, patch, added, removed, at: this.now() });
    }
    s.snapshot = after;
    s.beforeLastEdit = s.current;
  }

  private save(s: FileState): Promise<void> {
    const run = s.saving
      .catch(() => {})
      .then(async () => {
        if (!s.dirty) return;
        s.dirty = false;
        try {
          await this.options.save(s.path, s.current);
        } catch (error) {
          s.dirty = true;
          throw error;
        }
      });
    s.saving = run;
    return run;
  }
}
