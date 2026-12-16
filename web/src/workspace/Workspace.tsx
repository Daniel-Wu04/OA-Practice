import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { ClientEvent, ClientEventPayload } from '@lp/shared';
import type { ApplyRequest, ApplyResult, WorkspaceHandle, WorkspaceProps } from '../contracts';
import type { EditorAdapter } from './editorAdapter';
import { EditTracker, READONLY_THROTTLE_MS } from './editTracker';
import { FileTree } from './FileTree';
import { MonacoEditor } from './MonacoEditor';
import { matchPaste } from './pasteMatch';
import styles from './Workspace.module.css';

type LoadStatus = 'loading' | 'ready' | 'error';

function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

export function Workspace(props: WorkspaceProps) {
  const [openPaths, setOpenPaths] = useState<string[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, LoadStatus>>({});
  const [adapter, setAdapter] = useState<EditorAdapter | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reverting, setReverting] = useState(false);

  // Callbacks below outlive a render; they read the newest props from here.
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  const activePathRef = useRef<string | null>(null);
  const adapterRef = useRef<EditorAdapter | null>(null);
  const loadingRef = useRef(new Set<string>());
  const lastViolationRef = useRef(new Map<string, number>());
  const handledApplyIdRef = useRef<string | null>(null);
  /** True while we change the editor ourselves (apply / revert), so the change is not mistaken for typing. */
  const programmaticRef = useRef(false);

  const trackerRef = useRef<EditTracker | null>(null);
  if (trackerRef.current === null) {
    trackerRef.current = new EditTracker({
      emit: (event) => latest.current.onEvents([event]),
      save: (path, content) => latest.current.saveFile(path, content),
      onSaveError: (path, error) => console.error(`Saving ${path} failed`, error),
    });
  }
  const tracker = trackerRef.current;

  const emit = useCallback((payload: ClientEventPayload) => {
    const event: ClientEvent = { ...payload, at: new Date().toISOString() };
    latest.current.onEvents([event]);
  }, []);

  const isReadOnly = (path: string) => latest.current.files.find((f) => f.path === path)?.readOnly ?? false;

  const asProgrammatic = <T,>(change: () => T): T => {
    programmaticRef.current = true;
    try {
      return change();
    } finally {
      programmaticRef.current = false;
    }
  };

  const onReady = useCallback((next: EditorAdapter | null) => {
    adapterRef.current = next;
    setAdapter(next);
  }, []);

  useImperativeHandle(
    props.handleRef,
    (): WorkspaceHandle => ({
      flush: () => tracker.flush(),
      activePath: () => activePathRef.current,
    }),
    [tracker],
  );

  // Don't lose typing from the last second and a half when the Workspace goes away.
  useEffect(
    () => () => {
      tracker.flush().catch((error) => console.error('Flush on unmount failed', error));
    },
    [tracker],
  );

  const ensureLoaded = (path: string) => {
    if (tracker.content(path) !== undefined || loadingRef.current.has(path)) return;
    loadingRef.current.add(path);
    setStatuses((prev) => ({ ...prev, [path]: 'loading' }));
    latest.current.loadFile(path).then(
      (content) => {
        loadingRef.current.delete(path);
        tracker.open(path, content);
        setStatuses((prev) => ({ ...prev, [path]: 'ready' }));
      },
      () => {
        loadingRef.current.delete(path);
        setStatuses((prev) => ({ ...prev, [path]: 'error' }));
      },
    );
  };

  /** Make `path` the active file (or none). Only called when the active file really changes. */
  const switchTo = (path: string | null) => {
    const previous = activePathRef.current;
    if (previous) tracker.flushFile(previous);
    activePathRef.current = path;
    setActivePath(path);
    setNotice(null);
    if (path) {
      emit({ type: 'file_open', path });
      ensureLoaded(path);
    }
    latest.current.onActivePathChange?.(path);
  };

  const openFile = (path: string) => {
    setOpenPaths((open) => (open.includes(path) ? open : [...open, path]));
    if (activePathRef.current !== path) switchTo(path);
  };

  const closeTab = (path: string) => {
    const index = openPaths.indexOf(path);
    const rest = openPaths.filter((p) => p !== path);
    setOpenPaths(rest);
    if (activePathRef.current === path) switchTo(rest[index] ?? rest[index - 1] ?? null);
  };

  // Wire the editor's events into the tracker and the session log.
  useEffect(() => {
    if (!adapter) return;
    const offChange = adapter.onChange((value) => {
      const path = activePathRef.current;
      if (programmaticRef.current || !path || isReadOnly(path)) return;
      tracker.edit(path, value);
    });
    const offPaste = adapter.onPaste(({ text, line, column }) => {
      const path = activePathRef.current;
      if (!path || isReadOnly(path)) return;
      tracker.paste(path, adapter.getValue());
      const match = matchPaste(text, latest.current.aiBlocks);
      emit({
        type: 'paste',
        path,
        line,
        column,
        text,
        ...(match ? { matchedResponseId: match.responseId, matchedBlockIndex: match.blockIndex } : {}),
      });
    });
    const offReadOnly = adapter.onReadOnlyEditAttempt(() => {
      const path = activePathRef.current;
      if (!path) return;
      const now = Date.now();
      const last = lastViolationRef.current.get(path);
      if (last !== undefined && now - last < READONLY_THROTTLE_MS) return;
      lastViolationRef.current.set(path, now);
      emit({ type: 'readonly_violation', path });
    });
    return () => {
      offChange();
      offPaste();
      offReadOnly();
    };
    // isReadOnly / emit / tracker only read refs or are stable.
  }, [adapter]);

  const activeEntry = props.files.find((f) => f.path === activePath);
  const activeReadOnly = activeEntry?.readOnly ?? false;
  useEffect(() => {
    adapter?.setReadOnly(activeReadOnly);
  }, [adapter, activePath, activeReadOnly]);

  const applyBlock = (request: ApplyRequest): ApplyResult => {
    const fail = (reason: string): ApplyResult => ({ requestId: request.id, ok: false, reason });
    const path = activePathRef.current;
    if (!path) return fail('Open a file first');
    if (isReadOnly(path)) return fail('This file is read-only');
    const editor = adapterRef.current;
    if (!editor || tracker.content(path) === undefined) return fail('The file is still loading');

    tracker.flushTyping(path);
    const start = asProgrammatic(() => editor.insertAtCursor(request.code));
    emit({
      type: 'apply',
      responseId: request.responseId,
      blockIndex: request.blockIndex,
      path,
      line: start.line,
      column: start.column,
      text: request.code,
    });
    tracker.commit(path, editor.getValue());
    editor.focus();
    return { requestId: request.id, ok: true, path, line: start.line, column: start.column };
  };

  // Each request id is handled exactly once (the effect also re-runs under StrictMode).
  useEffect(() => {
    const request = props.applyRequest;
    if (!request || handledApplyIdRef.current === request.id) return;
    handledApplyIdRef.current = request.id;
    latest.current.onApplyDone(applyBlock(request));
  }, [props.applyRequest]);

  const revertFile = async () => {
    const path = activePathRef.current;
    if (!path || isReadOnly(path)) return;
    if (!window.confirm(`Revert ${path} to its starting version?`)) return;
    setReverting(true);
    setNotice(null);
    try {
      const starter = await latest.current.loadStarterFile(path);
      const editor = adapterRef.current;
      // The candidate may have switched files while the starter version was loading.
      if (activePathRef.current !== path || !editor) return;
      tracker.flushTyping(path);
      asProgrammatic(() => editor.setValue(starter));
      emit({ type: 'revert', path });
      tracker.commit(path, starter);
      editor.focus();
    } catch {
      setNotice(`Could not revert ${path}`);
    } finally {
      setReverting(false);
    }
  };

  const status = activePath ? statuses[activePath] : undefined;

  return (
    <div className={styles.workspace}>
      <nav className={styles.tree} aria-label="File tree">
        <FileTree files={props.files} activePath={activePath} onOpen={openFile} />
      </nav>
      <div className={styles.editorPane}>
        <div className={styles.tabBar}>
          <div className={styles.tabs} role="tablist" aria-label="Open files">
            {openPaths.map((path) => {
              const active = path === activePath;
              return (
                <div
                  key={path}
                  role="presentation"
                  className={`${styles.tab} ${active ? styles.tabActive : ''}`}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    title={path}
                    className={styles.tabLabel}
                    onClick={() => openFile(path)}
                  >
                    {baseName(path)}
                  </button>
                  <button
                    type="button"
                    aria-label={`Close ${path}`}
                    className={styles.tabClose}
                    onClick={() => closeTab(path)}
                  >
                    {'×'}
                  </button>
                </div>
              );
            })}
          </div>
          {activePath && activeEntry && !activeReadOnly && (
            <button
              type="button"
              className={`btn btn-quiet btn-sm ${styles.revert}`}
              disabled={reverting || status !== 'ready'}
              onClick={revertFile}
            >
              Revert file
            </button>
          )}
        </div>
        {activeReadOnly && <div className={styles.banner}>Read-only file</div>}
        {notice && (
          <div className={styles.notice} role="alert">
            {notice}
          </div>
        )}
        <div className={styles.editorArea}>
          {activePath === null ? (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>Open a file from the tree.</p>
              <p className={styles.emptyHint}>
                The task is in the Task tab below. Run the tests before you change anything.
              </p>
            </div>
          ) : status === 'ready' ? (
            <MonacoEditor path={activePath} initialValue={tracker.content(activePath) ?? ''} onReady={onReady} />
          ) : status === 'error' ? (
            <div className={styles.message} role="alert">
              Could not load {activePath}.
            </div>
          ) : (
            <div className={styles.message}>Loading…</div>
          )}
        </div>
      </div>
    </div>
  );
}
