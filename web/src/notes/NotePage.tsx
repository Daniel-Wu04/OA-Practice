import { useEffect, useRef } from 'react';
import { MarkdownText } from '../report/MarkdownText';
import { notesHash } from '../routes/navigate';
import type { Note } from './notes';
import styles from './Notes.module.css';

/** One design note, to read from the top. */
export function NotePage({ note }: { note: Note }) {
  const top = useRef<HTMLDivElement>(null);

  // A note opens at the top, even when the page before it was scrolled down. The window never
  // scrolls in this app (the <main> around every page does), so bring this page's own top into
  // view and let the browser find the box that scrolls. jsdom has no scrollIntoView.
  useEffect(() => {
    const el = top.current;
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'start' });
  }, []);

  return (
    <div className={styles.page} ref={top}>
      <div className={styles.reading}>
        <p className={styles.back}>
          <a href={notesHash}>All design notes</a>
        </p>
        <h1>{note.title}</h1>
        <article className={styles.prose}>
          <MarkdownText>{note.body}</MarkdownText>
        </article>
        <p className={styles.backBottom}>
          <a href={notesHash}>All design notes</a>
        </p>
      </div>
    </div>
  );
}
