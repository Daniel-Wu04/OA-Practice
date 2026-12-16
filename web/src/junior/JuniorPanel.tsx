import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { JuniorPanelProps } from '../contracts';
import { AssistantMessage } from './AssistantMessage';
import styles from './JuniorPanel.module.css';

const EMPTY_TEXT = 'Ask about the code, an error, or syntax. Attach the files it should see.';

export function JuniorPanel({
  messages,
  files,
  activePath,
  disabled,
  sending,
  modelLabel,
  showApply,
  contextNote,
  onSend,
  onApply,
  onCopy,
  plantedBugs,
  onOpenPlantedHint,
}: JuniorPanelProps) {
  const [text, setText] = useState('');
  // Kept across sends: follow-up questions usually concern the same files.
  const [attached, setAttached] = useState<string[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const wasSending = useRef(sending);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length, sending]);

  // The textarea is disabled while sending, which drops focus; give it back for the next question.
  useEffect(() => {
    if (wasSending.current && !sending) inputRef.current?.focus();
    wasSending.current = sending;
  }, [sending]);

  const locked = disabled !== undefined;
  const busy = locked || sending;
  const addable = files.filter((f) => !attached.includes(f.path));

  function attach(path: string) {
    setAttached((current) => (current.includes(path) ? current : [...current, path]));
  }

  function send() {
    const trimmed = text.trim();
    if (busy || trimmed === '') return;
    onSend(trimmed, [...attached]);
    setText('');
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      send();
    }
  }

  return (
    <div className={styles.panel}>
      <header className={styles.header}>
        <h2 className={styles.title}>Junior AI</h2>
        <span className={styles.model}>{modelLabel}</span>
      </header>
      {contextNote && <p className={styles.contextNote}>{contextNote}</p>}

      <div
        ref={listRef}
        className={styles.list}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        tabIndex={0}
      >
        {messages.length === 0 && !sending && <p className={styles.empty}>{EMPTY_TEXT}</p>}
        {messages.map((message) =>
          message.role === 'user' ? (
            <article key={message.messageId} className={`${styles.message} ${styles.user}`} aria-label="You">
              <p className={styles.userText}>{message.text}</p>
              {message.contextFiles && message.contextFiles.length > 0 && (
                <ul className={styles.chips} aria-label="Files sent with this message">
                  {message.contextFiles.map((path) => (
                    <li key={path} className={styles.chip}>
                      {path}
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ) : (
            <article
              key={message.messageId}
              className={`${styles.message} ${styles.assistant}`}
              aria-label="Junior AI"
            >
              <AssistantMessage
                message={message}
                showApply={showApply && !locked}
                onApply={onApply}
                onCopy={onCopy}
                plantedBugs={plantedBugs}
                onOpenPlantedHint={onOpenPlantedHint}
              />
            </article>
          ),
        )}
        {sending && (
          <article className={`${styles.message} ${styles.assistant}`} aria-label="Junior AI">
            <p className={styles.thinking}>Thinking…</p>
          </article>
        )}
      </div>

      {disabled && (
        <p className={styles.notice} role="status">
          {disabled.reason}
        </p>
      )}

      <div className={styles.composer}>
        <div className={styles.context}>
          {attached.length > 0 && (
            <ul className={styles.chips} aria-label="Attached files">
              {attached.map((path) => (
                <li key={path} className={`${styles.chip} ${styles.attached}`}>
                  <span>{path}</span>
                  <button
                    type="button"
                    className={styles.chipRemove}
                    aria-label={`Remove ${path}`}
                    disabled={locked}
                    onClick={() => setAttached((current) => current.filter((p) => p !== path))}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className={styles.contextActions}>
            {activePath !== null && !attached.includes(activePath) && (
              <button type="button" className={styles.chipButton} disabled={locked} onClick={() => attach(activePath)}>
                + {activePath}
              </button>
            )}
            <select
              className={`field ${styles.select}`}
              aria-label="Add file"
              value=""
              disabled={locked}
              onChange={(event) => {
                if (event.target.value !== '') attach(event.target.value);
              }}
            >
              <option value="">Add file…</option>
              {addable.map((file) => (
                <option key={file.path} value={file.path}>
                  {file.path}
                </option>
              ))}
            </select>
          </div>
        </div>
        <textarea
          ref={inputRef}
          className={`field ${styles.input}`}
          aria-label="Message the junior AI"
          rows={3}
          value={text}
          disabled={busy}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <button type="button" className={`btn btn-primary ${styles.send}`} disabled={busy} onClick={send}>
          Send
        </button>
      </div>
    </div>
  );
}
