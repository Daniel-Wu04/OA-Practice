import { useRef, useState } from 'react';
import { isCardSubjectId, type CardMode, type CardProgressResponse } from '@lp/shared';
import { errorMessage, getCardProgress, saveCardAnswer } from '../api';
import { CardsPage, QuizRound, StudyRound, TimedRound } from '../cards';
import { DECK } from '../cards/deck';
import { cardsForScope, scopeTitle } from '../cards/round';
import { drawTimed, timedTitle, type TimedScope } from '../cards/timed';
import { useResource } from '../hooks/useResource';
import { LoadError, Loading, NotFound } from '../ui/LoadState';
import type { CardScope } from './navigate';

interface HostProps {
  progress: CardProgressResponse;
  setProgress: (progress: CardProgressResponse) => void;
}

/**
 * Saves each answer of a round with the given mode, without waiting for it, and keeps the newest progress.
 * `alert` is the failed-save message to show above the round, or false when the last save worked.
 */
function useAnswerSaving(mode: CardMode, { progress, setProgress }: HostProps) {
  const [saveError, setSaveError] = useState<string | null>(null);
  /** The newest progress this host knows of, so two answers saved close together both end up in it. */
  const latest = useRef(progress);

  // Not awaited by the round: it moves on at once. A failed save is shown until a later one succeeds.
  function onAnswer(cardId: string, correct: boolean) {
    void saveCardAnswer(cardId, { mode, correct }).then(
      (mark) => {
        latest.current = { ...latest.current, [cardId]: mark };
        setProgress(latest.current);
        setSaveError(null);
      },
      (error: unknown) => setSaveError(errorMessage(error)),
    );
  }

  const alert = saveError !== null && (
    <p role="alert" className="route-error">{`Could not save your answer: ${saveError}`}</p>
  );
  return { onAnswer, alert };
}

interface RoundHostProps extends HostProps {
  mode: CardMode;
  scope: CardScope;
}

/**
 * Mounted once the progress has loaded. The round's cards are taken from that first progress and kept:
 * an answer given during the round changes the saved progress, but never which cards the round holds.
 */
function RoundHost({ mode, scope, progress, setProgress }: RoundHostProps) {
  const [cards] = useState(() => cardsForScope(DECK, scope, progress));
  const { onAnswer, alert } = useAnswerSaving(mode, { progress, setProgress });

  const Round = mode === 'study' ? StudyRound : QuizRound;
  return (
    <>
      {alert}
      <Round title={scopeTitle(scope)} cards={cards} onAnswer={onAnswer} />
    </>
  );
}

/** A timed round draws its own cards (from the whole deck, not the progress) and saves its answers as quiz answers. */
function TimedHost({ scope, progress, setProgress }: HostProps & { scope: TimedScope }) {
  const { onAnswer, alert } = useAnswerSaving('quiz', { progress, setProgress });
  return (
    <>
      {alert}
      <TimedRound
        title={timedTitle(scope)}
        draw={() => drawTimed(DECK, scope, Math.random)}
        onAnswer={onAnswer}
      />
    </>
  );
}

/** `#/cards` (the topic list) and `#/cards/<mode>/<scope>` (a round). */
export function CardsRoute({ mode, scope }: { mode?: CardMode | 'timed'; scope?: CardScope }) {
  const { state, reload, setData } = useResource(getCardProgress, 'cards');

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <LoadError error={state.error} onRetry={reload} />;

  if (mode === undefined || scope === undefined) return <CardsPage deck={DECK} progress={state.data} />;
  if (mode === 'timed') {
    if (scope !== 'all' && !isCardSubjectId(scope)) return <NotFound />;
    return <TimedHost scope={scope} progress={state.data} setProgress={setData} />;
  }
  return <RoundHost mode={mode} scope={scope} progress={state.data} setProgress={setData} />;
}
