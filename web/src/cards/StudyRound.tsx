import { useEffect, useRef, useState } from 'react';
import type { Card } from '@lp/shared';
import { cardsHash } from '../routes/navigate';
import { isTypingTarget, markStudy, startStudy } from './round';
import styles from './Cards.module.css';

export interface StudyRoundProps {
  title: string;
  cards: readonly Card[];
  /** Called once per answer; the round moves on at once and does not wait for it. */
  onAnswer: (cardId: string, correct: boolean) => void;
  rng?: () => number;
}

/** Flip cards: read the question, Show answer, then mark Missed (it comes back later) or Got it. */
export function StudyRound({ title, cards, onAnswer, rng = Math.random }: StudyRoundProps) {
  const [state, setState] = useState(() => startStudy(cards, rng));
  const [revealed, setRevealed] = useState(false);
  const current = state.queue[0];

  function answer(correct: boolean) {
    if (current === undefined) return;
    onAnswer(current.id, correct);
    setState(markStudy(state, correct));
    setRevealed(false);
  }

  function onKey(event: KeyboardEvent) {
    // A held key repeats: without this, holding 2 would mark card after card as Got it.
    if (event.repeat) return;
    if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
    if (current === undefined) return;
    if (!revealed) {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        setRevealed(true);
      }
    } else if (event.key === '1') {
      event.preventDefault();
      answer(false);
    } else if (event.key === '2') {
      event.preventDefault();
      answer(true);
    }
  }

  // One listener for the life of the round; it always calls the handler from the latest render.
  const handler = useRef(onKey);
  useEffect(() => {
    handler.current = onKey;
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handler.current(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  if (cards.length === 0) {
    return (
      <div className={styles.page}>
        <div className={styles.round}>
          <h1>{title}</h1>
          <p>No cards to practise here.</p>
          <a className="btn" href={cardsHash}>
            Back to cards
          </a>
        </div>
      </div>
    );
  }

  if (current === undefined) {
    return (
      <div className={styles.page}>
        <div className={styles.round}>
          <h1>{title}</h1>
          <h2>Round done</h2>
          <p>{`${state.firstTry} of ${state.total} right first time.`}</p>
          <div className={styles.actions}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setState(startStudy(cards, rng));
                setRevealed(false);
              }}
            >
              Again
            </button>
            <a className="btn" href={cardsHash}>
              Back to cards
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.round}>
        <h1>{title}</h1>
        <p className={styles.status} role="status">{`${state.done} of ${state.total} done`}</p>
        <div key={current.id} className={styles.card}>
          <p className={styles.question}>{current.question}</p>
          {current.code !== undefined && <pre className={styles.code}>{current.code}</pre>}
          {revealed && <p className={styles.answer}>{current.answer}</p>}
          <div className={styles.actions}>
            {revealed ? (
              <>
                <button type="button" className="btn" onClick={() => answer(false)}>
                  Missed
                </button>
                <button type="button" className="btn btn-primary" onClick={() => answer(true)}>
                  Got it
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => setRevealed(true)}>
                Show answer
              </button>
            )}
          </div>
          <p className={styles.hint}>Space: show answer · 1: missed · 2: got it</p>
        </div>
      </div>
    </div>
  );
}
