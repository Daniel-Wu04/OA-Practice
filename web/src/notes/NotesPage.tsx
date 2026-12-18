import { noteHash } from '../routes/navigate';
import { NOTE_GROUPS, NOTES } from './notes';
import styles from './Notes.module.css';

/** Design notes: ten worked designs to read. Nothing here is quizzed or tracked. */
export function NotesPage() {
  return (
    <div className={styles.page}>
      <h1>Design notes</h1>
      <p className={styles.lead}>
        Worked designs to read before a class-design task or a design interview. Nothing here is quizzed or tracked.
      </p>

      {NOTE_GROUPS.map((group) => {
        const notes = NOTES.filter((note) => note.group === group.id);
        if (notes.length === 0) return null;
        const headingId = `notes-group-${group.id}`;
        return (
          <section key={group.id} aria-labelledby={headingId}>
            <h2 id={headingId} className={styles.groupHeading}>
              {group.title}
            </h2>
            <ul className={styles.rows} aria-label={`${group.title} notes`}>
              {notes.map((note) => (
                <li key={note.id} className={styles.row}>
                  <a className={styles.rowName} href={noteHash(note.id)}>
                    {note.title}
                  </a>
                  <span className={styles.rowSummary}>{note.summary}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
