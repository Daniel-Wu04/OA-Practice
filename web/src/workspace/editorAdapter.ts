/**
 * The small surface the Workspace needs from a code editor. Monaco lives behind it
 * (MonacoEditor.tsx) so the Workspace logic can be tested without a real editor.
 */

/** 1-based, as in Monaco and in the session log. */
export interface EditorPosition {
  line: number;
  column: number;
}

export interface PasteInfo extends EditorPosition {
  /** The pasted text; line/column are where it was inserted. */
  text: string;
}

export type Unsubscribe = () => void;

export interface EditorAdapter {
  getValue(): string;
  /** Replaces the whole document. Fires the change listener. */
  setValue(value: string): void;
  /**
   * Fires for every content change, programmatic ones included (setValue, insertAtCursor).
   * For a paste, the change fires before the paste listener.
   */
  onChange(listener: (value: string) => void): Unsubscribe;
  onPaste(listener: (paste: PasteInfo) => void): Unsubscribe;
  /** An edit was attempted while the editor is read-only (and blocked). */
  onReadOnlyEditAttempt(listener: () => void): Unsubscribe;
  /** Start of the selection; the cursor when nothing is selected. */
  getCursor(): EditorPosition;
  /** Replaces the selection with `text`; returns where the text starts. Fires the change listener. */
  insertAtCursor(text: string): EditorPosition;
  setReadOnly(readOnly: boolean): void;
  focus(): void;
}

/** What the Workspace renders for the active file. */
export interface CodeEditorProps {
  /** Identifies the file; the editor keeps one document (and undo history) per path. */
  path: string;
  /** Used only when the editor first opens `path`; afterwards the editor owns the text. */
  initialValue: string;
  /** Called with the adapter once the editor is ready, and with null when it goes away. */
  onReady: (editor: EditorAdapter | null) => void;
}

/** Monaco language id for a file path. */
export function languageForPath(path: string): string {
  const dot = path.lastIndexOf('.');
  const ext = dot === -1 ? '' : path.slice(dot).toLowerCase();
  switch (ext) {
    case '.js':
    case '.cjs':
    case '.mjs':
      return 'javascript';
    case '.json':
      return 'json';
    case '.md':
      return 'markdown';
    default:
      return 'plaintext';
  }
}
