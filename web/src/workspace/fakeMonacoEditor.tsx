import { useEffect, useReducer } from 'react';
import type { CodeEditorProps, EditorAdapter, EditorPosition, PasteInfo } from './editorAdapter';

/**
 * Test double for MonacoEditor (Monaco cannot run in jsdom): a textarea plus handles for what a
 * user does in the real editor. Like Monaco it keeps one document per path while mounted, fires the
 * change listener for programmatic edits too, and reports a paste's content change before the paste.
 */

function positionAt(text: string, offset: number): EditorPosition {
  const lines = text.slice(0, offset).split('\n');
  return { line: lines.length, column: (lines[lines.length - 1]?.length ?? 0) + 1 };
}

export const fakeEditor = {
  models: new Map<string, string>(),
  path: null as string | null,
  readOnly: false,
  /** Selection as offsets into the active document. */
  selection: { start: 0, end: 0 },
  mounts: 0,
  rerender: null as (() => void) | null,
  changeListeners: new Set<(value: string) => void>(),
  pasteListeners: new Set<(paste: PasteInfo) => void>(),
  readOnlyListeners: new Set<() => void>(),

  reset() {
    this.models.clear();
    this.path = null;
    this.readOnly = false;
    this.selection = { start: 0, end: 0 };
    this.mounts = 0;
    this.rerender = null;
    this.changeListeners.clear();
    this.pasteListeners.clear();
    this.readOnlyListeners.clear();
  },

  value(): string {
    return (this.path && this.models.get(this.path)) || '';
  },

  setSelection(start: number, end = start) {
    this.selection = { start, end };
  },

  /** Typing: the document becomes `value`. Blocked (and reported) when read-only. */
  type(value: string) {
    if (!this.path) throw new Error('no file open in the fake editor');
    if (this.readOnly) {
      for (const listener of [...this.readOnlyListeners]) listener();
      return;
    }
    this.models.set(this.path, value);
    this.selection = { start: value.length, end: value.length };
    this.rerender?.();
    for (const listener of [...this.changeListeners]) listener(value);
  },

  /** Pasting `text` at the selection. */
  paste(text: string) {
    if (!this.path) throw new Error('no file open in the fake editor');
    if (this.readOnly) {
      for (const listener of [...this.readOnlyListeners]) listener();
      return;
    }
    const before = this.value();
    const { start, end } = this.selection;
    const after = before.slice(0, start) + text + before.slice(end);
    const position = positionAt(before, start);
    this.models.set(this.path, after);
    this.selection = { start: start + text.length, end: start + text.length };
    this.rerender?.();
    for (const listener of [...this.changeListeners]) listener(after);
    for (const listener of [...this.pasteListeners]) listener({ text, ...position });
  },
};

const adapter: EditorAdapter = {
  getValue: () => fakeEditor.value(),
  setValue(value) {
    if (!fakeEditor.path) return;
    fakeEditor.models.set(fakeEditor.path, value);
    fakeEditor.selection = { start: 0, end: 0 };
    fakeEditor.rerender?.();
    for (const listener of [...fakeEditor.changeListeners]) listener(value);
  },
  onChange(listener) {
    fakeEditor.changeListeners.add(listener);
    return () => fakeEditor.changeListeners.delete(listener);
  },
  onPaste(listener) {
    fakeEditor.pasteListeners.add(listener);
    return () => fakeEditor.pasteListeners.delete(listener);
  },
  onReadOnlyEditAttempt(listener) {
    fakeEditor.readOnlyListeners.add(listener);
    return () => fakeEditor.readOnlyListeners.delete(listener);
  },
  getCursor: () => positionAt(fakeEditor.value(), fakeEditor.selection.start),
  insertAtCursor(text) {
    if (!fakeEditor.path) throw new Error('no file open in the fake editor');
    const before = fakeEditor.value();
    const { start, end } = fakeEditor.selection;
    const position = positionAt(before, start);
    const after = before.slice(0, start) + text + before.slice(end);
    fakeEditor.models.set(fakeEditor.path, after);
    fakeEditor.selection = { start: start + text.length, end: start + text.length };
    fakeEditor.rerender?.();
    for (const listener of [...fakeEditor.changeListeners]) listener(after);
    return position;
  },
  setReadOnly(readOnly) {
    fakeEditor.readOnly = readOnly;
    fakeEditor.rerender?.();
  },
  focus() {},
};

export function MonacoEditor({ path, initialValue, onReady }: CodeEditorProps) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  // Monaco creates a document the first time it sees a path and ignores the initial value afterwards.
  if (!fakeEditor.models.has(path)) fakeEditor.models.set(path, initialValue);
  fakeEditor.path = path;

  useEffect(() => {
    fakeEditor.rerender = rerender;
    fakeEditor.mounts++;
    onReady(adapter);
    return () => {
      onReady(null);
      // The real component disposes its documents on unmount.
      fakeEditor.models.clear();
      fakeEditor.path = null;
      fakeEditor.rerender = null;
    };
  }, []);

  return (
    <textarea
      data-testid="fake-editor"
      aria-label="Code editor"
      readOnly={fakeEditor.readOnly}
      value={fakeEditor.models.get(path) ?? ''}
      onChange={(event) => fakeEditor.type(event.target.value)}
    />
  );
}
