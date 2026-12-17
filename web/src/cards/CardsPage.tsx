import { CARD_TOPICS, type Card, type CardProgressResponse } from '@lp/shared';
import { cardsRoundHash, type CardScope } from '../routes/navigate';
import { cardsForScope, isKnown } from './round';
import styles from './Cards.module.css';

export interface CardsPageProps {
  deck: readonly Card[];
  progress: CardProgressResponse;
}

function PracticeLinks({ name, scope }: { name: string; scope: CardScope }) {
  return (
    <span className={styles.rowActions}>
      <a className="btn btn-primary" href={cardsRoundHash('study', scope)} aria-label={`Study ${name}`}>
        Study
      </a>
      <a className="btn" href={cardsRoundHash('quiz', scope)} aria-label={`Quiz ${name}`}>
        Quiz
      </a>
    </span>
  );
}

/** The Cards home: where to start a Study or Quiz round, and how much of the deck is known. */
export function CardsPage({ deck, progress }: CardsPageProps) {
  const knownIn = (cards: readonly Card[]) => cards.filter((card) => isKnown(progress, card.id)).length;
  const missed = cardsForScope(deck, 'missed', progress).length;
  const topics = CARD_TOPICS.map((topic) => ({ topic, cards: cardsForScope(deck, topic.id, progress) })).filter(
    (entry) => entry.cards.length > 0,
  );

  return (
    <div className={styles.page}>
      <h1>Cards</h1>
      <p className={styles.lead}>DSA theory for online assessments. Study flips a card; Quiz is multiple choice.</p>

      <ul className={styles.rows}>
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

      <ul className={styles.rows} aria-label="Topics">
        {topics.map(({ topic, cards }) => (
          <li key={topic.id} className={styles.row}>
            <span className={styles.rowName}>{topic.title}</span>
            <span className={styles.rowCount}>{`${knownIn(cards)} / ${cards.length} known`}</span>
            <PracticeLinks name={topic.title} scope={topic.id} />
          </li>
        ))}
      </ul>
    </div>
  );
}
