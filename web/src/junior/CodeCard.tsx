import { useEffect, useRef, useState } from 'react';
import type { CodeBlock } from '@lp/shared';
import type { AiBlockRef } from '../contracts';
import styles from './JuniorPanel.module.css';

interface CodeCardProps {
  messageId: string;
  block: CodeBlock;
  showApply: boolean;
  onApply: (block: AiBlockRef) => void;
  onCopy: (block: AiBlockRef) => void;
}

const COPIED_MS = 1500;

export function CodeCard({ messageId, block, showApply, onApply, onCopy }: CodeCardProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const ref: AiBlockRef = { responseId: messageId, blockIndex: block.index, code: block.code };
  const number = block.index + 1;

  async function copy() {
    try {
      await navigator.clipboard.writeText(block.code);
    } catch {
      return; // nothing reached the clipboard, so don't log a copy
    }
    onCopy(ref);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <div className={styles.codeCard}>
      <div className={styles.codeBar}>
        <span className={styles.codeLang}>{block.lang || 'code'}</span>
        <div className={styles.codeActions}>
          {showApply && (
            <button
              type="button"
              className={styles.smallButton}
              aria-label={`Apply code block ${number}`}
              onClick={() => onApply(ref)}
            >
              Apply
            </button>
          )}
          <button
            type="button"
            className={styles.smallButton}
            aria-label={`Copy code block ${number}`}
            onClick={copy}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <pre className={styles.codePre} tabIndex={0}>
        <code>{block.code}</code>
      </pre>
    </div>
  );
}
