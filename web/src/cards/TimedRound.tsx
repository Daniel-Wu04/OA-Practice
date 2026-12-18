import { useEffect, useId, useRef, useState } from 'react';
import type { Card } from '@lp/shared';
import { cx } from '../report/cx';
import { cardsHash, cardsRoundHash } from '../routes/navigate';
import { isTypingTarget, quizChoices } from './round';
import { TIMED_SECONDS } from './timed';
import styles from './Cards.module.css';

export interface TimedRoundProps {
  title: string;
  /** Picks the round's cards. Called once at mount and once on each "Again". */
  draw: () => readonly Card[];
  /** Called exactly once per question, when it is left: right pick → true; wrong pick or no pick → false. */
  onAnswer: (cardId: string, correct: boolean) => void;
  /** For the order of the choices; default Math.random. */
  rng?: () => number;
  /** Per question; default TIMED_SECONDS. */
  seconds?: number;
}

interface Question {
  card: Card;
  /** The choices, in the order they are shown. */
  choices: string[];
}

type Screen = 'ready' | 'question' | 'done';

/** How often the deadline is checked, in milliseconds. */
const TICK_MS = 100;

function buildQuestions(cards: readonly Card[], rng: () => number): Question[] {
  return cards.map((card) => ({ card, choices: quizChoices(card, rng) }));
}

/** Whole seconds as `m:ss`: 20 → `0:20`. */
function clock(totalSeconds: number): string {
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

/**
 * A timed round like a real screening test: every question has a countdown, there is no feedback and no way back.
 * When the time is up the round moves on by itself; a question with no pick counts as wrong.
 */
export function TimedRound({ title, draw, onAnswer, rng = Math.random, seconds = TIMED_SECONDS }: TimedRoundProps) {
  const group = useId();
  const [questions, setQuestions] = useState(() => buildQuestions(draw(), rng));
  const [screen, setScreen] = useState<Screen>('ready');
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(seconds);
  /** One entry per question left, in order: the text of the picked choice, or null when no choice was picked. */
  const [answers, setAnswers] = useState<(string | null)[]>([]);
  /**
   * What the round is doing right now, kept outside React state so a timeout and a key press that land before
   * React re-renders still see the same question: `index` is the question being asked, `picked` its pick.
   */
  const live = useRef<{ active: boolean; index: number; picked: number | null }>({
    active: false,
    index: 0,
    picked: null,
  });
  const question = questions[index];

  function start() {
    if (screen !== 'ready' || live.current.active || questions.length === 0) return;
    live.current = { active: true, index: 0, picked: null };
    setIndex(0);
    setPicked(null);
    setSecondsLeft(seconds);
    setAnswers([]);
    setScreen('question');
  }

  function pick(choice: number) {
    if (!live.current.active) return;
    live.current.picked = choice;
    setPicked(choice);
  }

  /** Leaves question `fromIndex`, by the button, Enter or the clock. A question is left once; a second call is ignored. */
  function leave(fromIndex: number) {
    const run = live.current;
    if (!run.active || run.index !== fromIndex) return;
    const left = questions[fromIndex];
    if (left === undefined) return;
    const text = run.picked === null ? null : (left.choices[run.picked] ?? null);
    const last = fromIndex === questions.length - 1;
    run.index = fromIndex + 1;
    run.picked = null;
    run.active = !last;
    onAnswer(left.card.id, text === left.card.right);
    setAnswers((before) => [...before, text]);
    setPicked(null);
    setIndex(fromIndex + 1);
    setSecondsLeft(seconds);
    if (last) setScreen('done');
  }

  function again() {
    live.current = { active: false, index: 0, picked: null };
    setQuestions(buildQuestions(draw(), rng));
    setIndex(0);
    setPicked(null);
    setSecondsLeft(seconds);
    setAnswers([]);
    setScreen('ready');
  }

  function onKey(event: KeyboardEvent) {
    // A held key repeats: without this, holding Enter would skip question after question.
    if (event.repeat) return;
    if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
    if (screen === 'ready') {
      if (event.key === 'Enter' && questions.length > 0) {
        event.preventDefault();
        start();
      }
    } else if (screen === 'question' && question !== undefined) {
      if (['1', '2', '3', '4'].includes(event.key)) {
        // A true/false card has two choices: a key beyond them does nothing.
        if (Number(event.key) <= question.choices.length) {
          event.preventDefault();
          pick(Number(event.key) - 1);
        }
      } else if (event.key === 'Enter' && picked !== null) {
        event.preventDefault();
        leave(index);
      }
    }
  }

  // One listener for the life of the round; it always calls the handlers from the latest render.
  const latest = useRef({ onKey, leave });
  useEffect(() => {
    latest.current = { onKey, leave };
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => latest.current.onKey(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  // The countdown of the question on screen: checked against a deadline, so a throttled tab still ends on time.
  useEffect(() => {
    if (screen !== 'question') return;
    const deadline = Date.now() + seconds * 1000;
    const timer = setInterval(() => {
      const remaining = deadline - Date.now();
      if (remaining <= 0) latest.current.leave(index);
      else if (live.current.index === index) setSecondsLeft(Math.ceil(remaining / 1000));
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [screen, index, seconds]);

  if (questions.length === 0) {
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

  if (screen === 'ready') {
    return (
      <div className={styles.page}>
        <div className={styles.round}>
          <h1>{title}</h1>
          <p>
            {`${questions.length} questions, ${seconds} seconds each. When time runs out the round moves on, and you cannot go back.`}
          </p>
          <div className={styles.actions}>
            <button type="button" className="btn btn-primary" onClick={start}>
              Start
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (screen === 'done' || question === undefined) {
    const rightCount = questions.filter(({ card }, i) => answers[i] === card.right).length;
    const answered = answers.filter((text) => text !== null).length;
    const missed = questions
      .map(({ card }, i) => ({ card, text: answers[i] ?? null }))
      .filter(({ card, text }) => text !== card.right);
    return (
      <div className={styles.page}>
        <div className={styles.round}>
          <h1>{title}</h1>
          <p className={styles.score}>{`Score: ${rightCount} / ${questions.length}`}</p>
          <p>{`Answered in time: ${answered} of ${questions.length}`}</p>
          {missed.length > 0 && (
            <>
              <h2>Missed</h2>
              <ul className={styles.missedList}>
                {missed.map(({ card, text }) => (
                  <li key={card.id} className={styles.missedItem}>
                    <p className={styles.missedQuestion}>{card.question}</p>
                    {card.code !== undefined && <pre className={styles.code}>{card.code}</pre>}
                    <p className={styles.missedRight}>{text === null ? 'No answer in time' : `Your answer: ${text}`}</p>
                    <p className={styles.missedRight}>{`Correct answer: ${card.right}`}</p>
                    <p className={styles.missedWhy}>{card.answer}</p>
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
  const isLast = index === questions.length - 1;

  return (
    <div className={styles.page}>
      <div className={styles.round}>
        <h1>{title}</h1>
        <p className={styles.status}>{`Question ${index + 1} of ${questions.length}`}</p>
        <p role="timer" aria-label="Time left" className={cx(styles.timer, secondsLeft <= 5 && styles.timerLow)}>
          {clock(secondsLeft)}
        </p>
        <div key={index} className={styles.card}>
          <p className={styles.question}>{card.question}</p>
          {card.code !== undefined && <pre className={styles.code}>{card.code}</pre>}
          <fieldset className={styles.choices}>
            <legend className={styles.srOnly}>Choices</legend>
            {choices.map((text, i) => (
              <div key={i} className={styles.choice}>
                <label className={styles.choiceLabel}>
                  <input type="radio" name={`${group}-choices`} checked={picked === i} onChange={() => pick(i)} />
                  <span className={styles.num}>{i + 1}</span> <span>{text}</span>
                </label>
              </div>
            ))}
          </fieldset>
          <div className={styles.actions}>
            <button type="button" className="btn btn-primary" disabled={picked === null} onClick={() => leave(index)}>
              {isLast ? 'Finish' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
