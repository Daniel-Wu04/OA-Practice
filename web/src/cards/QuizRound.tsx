import { useEffect, useId, useRef, useState } from 'react';
import type { Card } from '@lp/shared';
import { cx } from '../report/cx';
import { cardsHash, cardsRoundHash } from '../routes/navigate';
import { isTypingTarget, quizChoices, shuffle } from './round';
import type { StudyRoundProps } from './StudyRound';
import styles from './Cards.module.css';

export type QuizRoundProps = StudyRoundProps;

interface Question {
  card: Card;
  /** The four choices, in the order they are shown. */
  choices: string[];
}

function buildQuestions(cards: readonly Card[], rng: () => number): Question[] {
  return shuffle(cards, rng).map((card) => ({ card, choices: quizChoices(card, rng) }));
}

/** Multiple choice: pick one of four, Check, read the explanation, Next. The score and the misses come at the end. */
export function QuizRound({ title, cards, onAnswer, rng = Math.random }: QuizRoundProps) {
  const group = useId();
  const [questions, setQuestions] = useState(() => buildQuestions(cards, rng));
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  /** One entry per checked question, in order: was the pick right. */
  const [results, setResults] = useState<boolean[]>([]);
  const question = questions[index];

  function check() {
    if (question === undefined || picked === null || checked) return;
    const right = question.choices[picked] === question.card.right;
    onAnswer(question.card.id, right);
    setResults([...results, right]);
    setChecked(true);
  }

  function next() {
    setIndex(index + 1);
    setPicked(null);
    setChecked(false);
  }

  function again() {
    setQuestions(buildQuestions(cards, rng));
    setIndex(0);
    setPicked(null);
    setChecked(false);
    setResults([]);
  }

  function onKey(event: KeyboardEvent) {
    // A held key repeats: without this, holding Enter would check and skip question after question.
    if (event.repeat) return;
    if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
    if (question === undefined) return;
    if (checked) {
      if (event.key === 'Enter') {
        event.preventDefault();
        next();
      }
    } else if (['1', '2', '3', '4'].includes(event.key)) {
      // A true/false card has two choices: a key beyond them does nothing.
      if (Number(event.key) <= question.choices.length) {
        event.preventDefault();
        setPicked(Number(event.key) - 1);
      }
    } else if (event.key === 'Enter' && picked !== null) {
      event.preventDefault();
      check();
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

  if (question === undefined) {
    const rightCount = results.filter(Boolean).length;
    const missed = questions.filter((_, i) => results[i] === false);
    return (
      <div className={styles.page}>
        <div className={styles.round}>
          <h1>{title}</h1>
          <p className={styles.score}>{`Score: ${rightCount} / ${questions.length}`}</p>
          {missed.length > 0 && (
            <>
              <h2>Missed</h2>
              <ul className={styles.missedList}>
                {missed.map(({ card }) => (
                  <li key={card.id} className={styles.missedItem}>
                    <p className={styles.missedQuestion}>{card.question}</p>
                    <p className={styles.missedRight}>{card.right}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className={styles.actions}>
            {missed.length > 0 && (
              <a className="btn btn-primary" href={cardsRoundHash('study', 'missed')}>
                Study the missed cards
              </a>
            )}
            <button type="button" className="btn" onClick={again}>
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

  const { card, choices } = question;
  const pickedRight = picked !== null && choices[picked] === card.right;
  const isLast = index === questions.length - 1;

  return (
    <div className={styles.page}>
      <div className={styles.round}>
        <h1>{title}</h1>
        <p className={styles.status}>{`Question ${index + 1} of ${questions.length}`}</p>
        <div key={card.id} className={styles.card}>
          <p className={styles.question}>{card.question}</p>
          {card.code !== undefined && <pre className={styles.code}>{card.code}</pre>}
          <fieldset className={styles.choices}>
            <legend className={styles.srOnly}>Choices</legend>
            {choices.map((text, i) => {
              const isRight = text === card.right;
              const isPicked = picked === i;
              return (
                <div
                  key={i}
                  className={cx(
                    styles.choice,
                    checked && isRight && styles.choiceRight,
                    checked && isPicked && !isRight && styles.choiceWrong,
                  )}
                >
                  <label className={styles.choiceLabel}>
                    <input
                      type="radio"
                      name={`${group}-choices`}
                      checked={isPicked}
                      disabled={checked}
                      onChange={() => setPicked(i)}
                    />
                    <span className={styles.num}>{i + 1}</span> <span>{text}</span>
                  </label>
                  {checked && isRight && <strong className={cx(styles.tag, styles.tagRight)}>Correct answer</strong>}
                  {checked && isPicked && !isRight && (
                    <strong className={cx(styles.tag, styles.tagWrong)}>Your answer</strong>
                  )}
                </div>
              );
            })}
          </fieldset>
          {checked && (
            <>
              <p role="status" className={cx(styles.verdict, pickedRight ? styles.verdictRight : styles.verdictWrong)}>
                {pickedRight ? 'Correct.' : 'Not quite.'}
              </p>
              <p className={styles.answer}>{card.answer}</p>
            </>
          )}
          <div className={styles.actions}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!checked && picked === null}
              onClick={checked ? next : check}
            >
              {!checked ? 'Check' : isLast ? 'Finish' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
