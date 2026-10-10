import Markdown from 'react-markdown';
import type { TaskPanelProps } from '../contracts';
import styles from './TaskPanel.module.css';

// react-markdown with no plugins: raw HTML in the task text is not rendered.
export function TaskPanel({ title, markdown, stage }: TaskPanelProps) {
  return (
    <div className={styles.panel}>
      <h2 className={styles.title}>{title}</h2>
      {stage && (
        <div className={styles.stage}>
          <p className={styles.stageLine}>
            <span>{`Stage ${stage.index + 1} of ${stage.total} · ${stage.title}`}</span>{' '}
            <span className={styles.badge} data-ai-allowed={stage.aiAllowed}>
              {stage.aiAllowed ? 'AI allowed' : 'AI off'}
            </span>
          </p>
          {stage.description && (
            <div className={styles.markdown}>
              <Markdown>{stage.description}</Markdown>
            </div>
          )}
        </div>
      )}
      <div className={styles.markdown}>
        <Markdown>{markdown}</Markdown>
      </div>
    </div>
  );
}
