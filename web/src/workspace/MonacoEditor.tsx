import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import TsWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import { useEffect, useRef } from 'react';
import { languageForPath } from './editorAdapter';
import type { CodeEditorProps, EditorAdapter, Unsubscribe } from './editorAdapter';

// Bundle Monaco with the app instead of letting the loader fetch it from a CDN.
loader.config({ monaco });
self.MonacoEnvironment = {
  getWorker(_workerId: string, label: string) {
    return label === 'javascript' || label === 'typescript' ? new TsWorker() : new EditorWorker();
  },
};

const EDITOR_OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
  automaticLayout: true,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  fontSize: 13,
};

function createAdapter(editor: monaco.editor.IStandaloneCodeEditor): EditorAdapter {
  const subscribe = (disposable: monaco.IDisposable): Unsubscribe => () => disposable.dispose();
  return {
    getValue: () => editor.getValue(),
    setValue: (value) => editor.setValue(value),
    onChange: (listener) => subscribe(editor.onDidChangeModelContent(() => listener(editor.getValue()))),
    onPaste: (listener) =>
      subscribe(
        editor.onDidPaste(({ range }) => {
          const model = editor.getModel();
          if (!model) return;
          // The paste has already been applied; `range` spans the inserted text.
          listener({
            text: model.getValueInRange(range),
            line: range.startLineNumber,
            column: range.startColumn,
          });
        }),
      ),
    onReadOnlyEditAttempt: (listener) => subscribe(editor.onDidAttemptReadOnlyEdit(listener)),
    getCursor: () => {
      const selection = editor.getSelection();
      return selection
        ? { line: selection.startLineNumber, column: selection.startColumn }
        : { line: 1, column: 1 };
    },
    insertAtCursor: (text) => {
      const selection = editor.getSelection();
      const start = selection
        ? { line: selection.startLineNumber, column: selection.startColumn }
        : { line: 1, column: 1 };
      const range = selection ?? new monaco.Range(1, 1, 1, 1);
      // Leave the cursor at the end of the inserted text.
      editor.executeEdits('apply', [{ range, text, forceMoveMarkers: true }], (inverse) => {
        const inserted = inverse[0]?.range;
        return inserted
          ? [new monaco.Selection(inserted.endLineNumber, inserted.endColumn, inserted.endLineNumber, inserted.endColumn)]
          : null;
      });
      return start;
    },
    setReadOnly: (readOnly) => editor.updateOptions({ readOnly }),
    focus: () => editor.focus(),
  };
}

export function MonacoEditor({ path, initialValue, onReady }: CodeEditorProps) {
  const onReadyRef = useRef(onReady);
  const pathsRef = useRef(new Set<string>());

  useEffect(() => {
    onReadyRef.current = onReady;
  });

  useEffect(() => {
    pathsRef.current.add(path);
  }, [path]);

  // One model per path lives in Monaco's global registry; drop ours so a later Workspace starts clean.
  useEffect(() => {
    const paths = pathsRef.current;
    return () => {
      onReadyRef.current(null);
      for (const p of paths) monaco.editor.getModel(monaco.Uri.parse(p))?.dispose();
      paths.clear();
    };
  }, []);

  return (
    <Editor
      height="100%"
      theme="vs-dark"
      path={path}
      language={languageForPath(path)}
      defaultValue={initialValue}
      options={EDITOR_OPTIONS}
      loading="Loading editor…"
      onMount={(editor) => onReadyRef.current(createAdapter(editor))}
    />
  );
}
