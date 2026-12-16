import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import type { ExplainBlock } from '@lp/shared';
import type { ReportPageProps } from '../contracts';
import styles from './ReportPage.module.css';

const QUESTION = 'Explain what this code does and why it is correct';

function BlockHeading({ block, id }: { block: ExplainBlock; id: string }) {
  return (
    <h3 id={id} className={styles.blockHeading}>
      <code>{block.path}</code>
      <span className={styles.muted}>
        {' '}
        lines {block.startLine}–{block.endLine}
      </span>
    </h3>
  );
}

/** Interviewer-style probes (Meta profile) carry a question instead of pointing at code. */
function isProbe(block: ExplainBlock): block is ExplainBlock & { question: string } {
  return Boolean(block.question);
}

function ExplainForm({
  blocks,
  onSubmit,
}: {
  blocks: ExplainBlock[];
  onSubmit: ReportPageProps['onSubmitExplain'];
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const baseId = useId();
  const complete = blocks.every((block) => (answers[block.blockId] ?? '').trim() !== '');

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!complete) return;
    onSubmit(blocks.map((block) => ({ blockId: block.blockId, answer: (answers[block.blockId] ?? '').trim() })));
  }

  return (
    <form onSubmit={handleSubmit} className={styles.explainForm}>
      <p className={styles.muted}>
        Answer in writing for each block of AI code that ended up in your solution. Every answer is required.
      </p>
      {blocks.map((block, i) => {
        const headingId = `${baseId}-h${i}`;
        const fieldId = `${baseId}-a${i}`;
        const answerField = (describedBy?: string) => (
          <textarea
            id={fieldId}
            className="field"
            required
            rows={4}
            aria-describedby={describedBy}
            value={answers[block.blockId] ?? ''}
            onChange={(e) => setAnswers((prev) => ({ ...prev, [block.blockId]: e.target.value }))}
          />
        );
        if (isProbe(block)) {
          return (
            <div key={block.blockId} className={styles.explainBlock}>
              <label htmlFor={fieldId} className={styles.question}>
                {block.question}
              </label>
              {answerField()}
            </div>
          );
        }
        return (
          <div key={block.blockId} className={styles.explainBlock}>
            <BlockHeading block={block} id={headingId} />
            <pre className={styles.code}>
              <code>{block.code}</code>
            </pre>
            <label htmlFor={fieldId}>{QUESTION}</label>
            {answerField(headingId)}
          </div>
        );
      })}
      <button type="submit" className={`btn btn-primary ${styles.submitExplain}`} disabled={!complete}>
        Submit explanations
      </button>
    </form>
  );
}

function ExplainAnswers({ blocks, answers }: { blocks: ExplainBlock[]; answers: Record<string, string> }) {
  const baseId = useId();
  return (
    <div className={styles.explainForm}>
      {blocks.map((block, i) => {
        const headingId = `${baseId}-h${i}`;
        return (
          <div key={block.blockId} className={styles.explainBlock}>
            {isProbe(block) ? (
              <p className={styles.question}>{block.question}</p>
            ) : (
              <>
                <BlockHeading block={block} id={headingId} />
                <pre className={styles.code}>
                  <code>{block.code}</code>
                </pre>
              </>
            )}
            <p className={styles.muted}>Your answer</p>
            <p className={styles.answer}>
              {answers[block.blockId] ?? '(no answer)'}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export function ExplainCheck({
  blocks,
  answers,
  onSubmit,
}: {
  blocks: ExplainBlock[];
  answers: Record<string, string> | null;
  onSubmit: ReportPageProps['onSubmitExplain'];
}) {
  if (blocks.length === 0) {
    return <p className={styles.muted}>There was no AI code in your solution to explain.</p>;
  }
  if (answers === null) return <ExplainForm blocks={blocks} onSubmit={onSubmit} />;
  return <ExplainAnswers blocks={blocks} answers={answers} />;
}
