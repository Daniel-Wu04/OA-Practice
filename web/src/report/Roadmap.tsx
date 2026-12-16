import { useId } from 'react';
import type { RoadmapProps } from '../contracts';
import { cx } from './cx';
import styles from './Roadmap.module.css';

const MARKS = [
  { key: 'learned', label: 'Learned' },
  { key: 'practised', label: 'Practised' },
  { key: 'tested', label: 'Tested' },
] as const;

/** The home page roadmap (D47): topics in teaching order, each with its learning scenarios and three progress marks. */
export function Roadmap({ topics, starting, onLearn }: RoadmapProps) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>Roadmap</h2>
      <p className={styles.note}>Learn each topic, then practise it, then test yourself.</p>
      <ol className={styles.topics}>
        {topics.map((topic) => (
          <li key={topic.id} className={styles.topic}>
            <div className={styles.head}>
              <span className={styles.step}>Step {topic.step}</span>
              <h3 className={styles.title}>{topic.title}</h3>
            </div>
            <p className={styles.blurb}>{topic.blurb}</p>
            <div className={styles.foot}>
              <ul className={styles.marks}>
                {MARKS.map(({ key, label }) => (
                  <li
                    key={key}
                    className={cx(styles.mark, topic.marks[key] && styles.lit)}
                    data-lit={topic.marks[key]}
                    aria-label={`${label}: ${topic.marks[key] ? 'done' : 'not yet'}`}
                  >
                    {label}
                  </li>
                ))}
              </ul>
              {topic.learningScenarios.length === 0 ? (
                <p className={styles.none}>No learning scenario yet.</p>
              ) : (
                <ul className={styles.learn}>
                  {topic.learningScenarios.map((scenario) => (
                    <li key={scenario.scenarioId}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        aria-label={`Learn ${scenario.title} — ${topic.title}`}
                        disabled={starting}
                        onClick={() => onLearn(scenario.scenarioId)}
                      >
                        Learn: {scenario.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
