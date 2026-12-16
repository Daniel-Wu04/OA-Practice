import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import type { NotesPanelProps } from '../contracts';
import styles from './NotesPanel.module.css';

function formatOffset(startedAt: string, at: string): string {
  const diffMs = Date.parse(at) - Date.parse(startedAt);
  const totalSeconds = Number.isFinite(diffMs) ? Math.max(0, Math.floor(diffMs / 1000)) : 0;
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function NotesPanel({ notes, startedAt, onAddNote, inputRef }: NotesPanelProps) {
  const [draft, setDraft] = useState('');
  const textareaId = useId();
  const listRef = useRef<HTMLDivElement>(null);

  // Oldest first (stable for equal timestamps), so the newest note sits at the bottom.
  const ordered = [...notes].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [notes.length]);

  function submit() {
    const text = draft.trim();
    if (!text) return;
    onAddNote(text);
    setDraft('');
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <div className={styles.panel}>
      <div ref={listRef} className={styles.list} tabIndex={0} role="region" aria-label="Saved notes">
        {ordered.length === 0 ? (
          <p className={styles.empty}>Narrate as you go: what you&apos;re checking, why, and what you&apos;ll do next.</p>
        ) : (
          <ol className={styles.notes}>
            {ordered.map((note, index) => (
              <li key={`${note.at}#${index}`} className={styles.note}>
                <time className={styles.offset} dateTime={note.at}>
                  {formatOffset(startedAt, note.at)}
                </time>{' '}
                <span className={styles.text}>{note.text}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <form className={styles.form} onSubmit={handleSubmit}>
        <label htmlFor={textareaId} className={styles.label}>
          Think-aloud notes
        </label>
        <textarea
          ref={inputRef}
          id={textareaId}
          className={`field ${styles.textarea}`}
          rows={2}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
        />
        <button type="submit" className={`btn ${styles.addButton}`} title="Add note (Ctrl+Enter or Cmd+Enter)">
          Add note
        </button>
      </form>
    </div>
  );
}
