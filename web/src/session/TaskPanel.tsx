import Markdown from 'react-markdown';
import type { Components } from 'react-markdown';
import type { TaskPanelProps } from '../contracts';
import styles from './TaskPanel.module.css';

// Links open in a new tab: following one in place would leave the session (and break the hash router).
const MARKDOWN_COMPONENTS: Components = {
  a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
};

// react-markdown with no plugins: raw HTML in the task text is not rendered.
export function TaskPanel({ title, markdown, stage }: TaskPanelProps) {
  return (
    <div className={styles.panel}>
      <h2 className={styles.title}>{title}</h2>
      {stage && (
        <div className={styles.stage}>
          <p className={styles.stageLine}>
            <span>{`Stage ${stage.index + 1} of ${stage.total} · ${stage.title}`}</span>{' '}
            <span
              className={`chip ${stage.aiAllowed ? 'chip-success' : 'chip-danger'} ${styles.badge}`}
              data-ai-allowed={stage.aiAllowed}
            >
              {stage.aiAllowed ? 'AI allowed' : 'AI off'}
            </span>
          </p>
          {stage.description && (
            <div className={styles.markdown}>
              <Markdown components={MARKDOWN_COMPONENTS}>{stage.description}</Markdown>
            </div>
          )}
        </div>
      )}
      <div className={styles.markdown}>
        <Markdown components={MARKDOWN_COMPONENTS}>{markdown}</Markdown>
      </div>
    </div>
  );
}
