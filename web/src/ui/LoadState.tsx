import { errorMessage } from '../api';
import styles from './LoadState.module.css';

export function Loading() {
  return <p className={styles.box}>Loading…</p>;
}

export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className={styles.box} role="alert">
      <p className={styles.message}>{errorMessage(error)}</p>
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

export function NotFound({ message }: { message?: string }) {
  return (
    <div className={styles.box}>
      <h2>Not found</h2>
      {message && <p>{message}</p>}
      <a href="#/">Back to home</a>
    </div>
  );
}
