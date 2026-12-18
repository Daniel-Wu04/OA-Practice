import { CARD_SUBJECTS, CARD_TOPICS, type Card, type CardProgressResponse } from '@lp/shared';
import { cardsRoundHash, cardsTimedHash, type CardScope } from '../routes/navigate';
import { cardsForScope, isKnown } from './round';
import { quickCards, TIMED_QUESTIONS, TIMED_SECONDS, type TimedScope } from './timed';
import styles from './Cards.module.css';

export interface CardsPageProps {
  deck: readonly Card[];
  progress: CardProgressResponse;
}

/** Study and Quiz for a row; `timedScope` adds a Timed link, for the rows that start a timed round. */
function PracticeLinks({ name, scope, timedScope }: { name: string; scope: CardScope; timedScope?: TimedScope }) {
  return (
    <span className={styles.rowActions}>
      <a className="btn btn-primary" href={cardsRoundHash('study', scope)} aria-label={`Study ${name}`}>
        Study
      </a>
      <a className="btn" href={cardsRoundHash('quiz', scope)} aria-label={`Quiz ${name}`}>
        Quiz
      </a>
      {timedScope !== undefined && (
        <a className="btn" href={cardsTimedHash(timedScope)} aria-label={`Timed ${name}`}>
          Timed
        </a>
      )}
    </span>
  );
}

/** The Cards home: where to start a Study, Quiz or Timed round, and how much of the deck is known. */
export function CardsPage({ deck, progress }: CardsPageProps) {
  const knownIn = (cards: readonly Card[]) => cards.filter((card) => isKnown(progress, card.id)).length;
  const missed = cardsForScope(deck, 'missed', progress).length;
  const quickCount = quickCards(deck, 'all').length;
  const subjects = CARD_SUBJECTS.map((subject) => ({
    subject,
    cards: cardsForScope(deck, subject.id, progress),
    hasQuick: quickCards(deck, subject.id).length > 0,
    topics: CARD_TOPICS.filter((topic) => topic.subject === subject.id)
      .map((topic) => ({ topic, cards: cardsForScope(deck, topic.id, progress) }))
      .filter((entry) => entry.cards.length > 0),
  })).filter((entry) => entry.cards.length > 0);

  return (
    <div className={styles.page}>
      <h1>Cards</h1>
      <p className={styles.lead}>
        Theory for online assessments and interviews. Study flips a card; Quiz is multiple choice.
      </p>

      <ul className={styles.rows}>
        {quickCount > 0 && (
          <li className={styles.row}>
            <span className={styles.rowName}>Timed 20</span>
            <span className={styles.rowCount}>
              {`${Math.min(TIMED_QUESTIONS, quickCount)} questions, ${TIMED_SECONDS} seconds each`}
            </span>
            <span className={styles.rowActions}>
              <a className="btn btn-primary" href={cardsTimedHash('all')} aria-label="Start Timed 20">
                Start
              </a>
            </span>
          </li>
        )}
        <li className={styles.row}>
          <span className={styles.rowName}>All topics</span>
          <span className={styles.rowCount}>{`${knownIn(deck)} / ${deck.length} known`}</span>
          <PracticeLinks name="All topics" scope="all" />
        </li>
        <li className={styles.row}>
          <span className={styles.rowName}>Missed cards</span>
          {missed > 0 ? (
            <>
              <span className={styles.rowCount}>{`${missed} to review`}</span>
              <PracticeLinks name="Missed cards" scope="missed" />
            </>
          ) : (
            <span className={styles.rowCount}>Nothing missed.</span>
          )}
        </li>
      </ul>

      {subjects.map(({ subject, cards, hasQuick, topics }) => {
        const headingId = `cards-subject-${subject.id}`;
        return (
          <section key={subject.id} aria-labelledby={headingId}>
            <h2 id={headingId} className={styles.subjectHeading}>
              {subject.title}
            </h2>
            <ul className={styles.rows} aria-label={`${subject.title} topics`}>
              <li className={styles.row}>
                <span className={styles.rowName}>{`All ${subject.title}`}</span>
                <span className={styles.rowCount}>{`${knownIn(cards)} / ${cards.length} known`}</span>
                <PracticeLinks
                  name={`All ${subject.title}`}
                  scope={subject.id}
                  timedScope={hasQuick ? subject.id : undefined}
                />
              </li>
              {topics.map(({ topic, cards: topicCards }) => (
                <li key={topic.id} className={styles.row}>
                  <span className={styles.rowName}>{topic.title}</span>
                  <span className={styles.rowCount}>{`${knownIn(topicCards)} / ${topicCards.length} known`}</span>
                  <PracticeLinks name={topic.title} scope={topic.id} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
