import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card } from '@lp/shared';
import { TimedRound, type TimedRoundProps } from './TimedRound';
import { FIXTURE_DECK, KEEP_ORDER } from './testData';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const [alpha, beta, gamma, loop] = FIXTURE_DECK as [Card, Card, Card, Card];
/** A true/false card whose right choice is False. */
const tfCard: Card = { ...alpha, id: 'sort-tf', question: 'Is it true?', right: 'False', wrong: ['True'] };

/**
 * With KEEP_ORDER each four-choice card shows its right choice as choice 1 (and choice 2 is wrong); the cards come
 * in the order `draw` returns them, because the round does not shuffle them.
 */
function renderRound(props: Partial<TimedRoundProps> = {}) {
  const onAnswer = vi.fn<(cardId: string, correct: boolean) => void>();
  const draw = vi.fn<() => readonly Card[]>(() => FIXTURE_DECK);
  const view = render(<TimedRound title="Timed 20" draw={draw} onAnswer={onAnswer} rng={KEEP_ORDER} {...props} />);
  return { onAnswer, draw, ...view };
}

const choice = (n: number) => screen.getAllByRole('radio')[n - 1]!;
const pick = (n: number) => fireEvent.click(choice(n));
const press = (key: string) => fireEvent.keyDown(document.body, { key });
const clickButton = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const start = () => clickButton('Start');
/** Moves the fake clock; the round's interval callbacks run inside act, so React applies what they set. */
const tick = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const timer = () => screen.getByRole('timer', { name: 'Time left' });

/** Leaves each question in turn: `true` picks choice 1 (right), `false` picks choice 2 (wrong), `null` lets time run out. */
function answerAll(results: (boolean | null)[]) {
  for (const result of results) {
    if (result === null) tick(20_000);
    else {
      pick(result ? 1 : 2);
      clickButton(/^(Next|Finish)$/);
    }
  }
}

describe('TimedRound: the Ready screen', () => {
  it('shows the title, the sentence with the numbers, a Start button, no timer, and draws once', () => {
    const { draw, onAnswer } = renderRound();
    expect(screen.getByRole('heading', { name: 'Timed 20', level: 1 })).toBeInTheDocument();
    expect(
      screen.getByText('4 questions, 20 seconds each. When time runs out the round moves on, and you cannot go back.'),
    ).toBeInTheDocument();
    const startButton = screen.getByRole('button', { name: 'Start' });
    expect(startButton).toHaveClass('btn', 'btn-primary');
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(draw).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    tick(60_000);
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('uses the seconds it is given in the sentence and the countdown', () => {
    renderRound({ seconds: 5 });
    expect(screen.getByText(/^4 questions, 5 seconds each\./)).toBeInTheDocument();
    start();
    expect(timer()).toHaveTextContent('0:05');
  });

  it('shows the empty state, with a link back and no Start button, when the draw is empty', () => {
    const { onAnswer } = renderRound({ draw: () => [] });
    expect(screen.getByRole('heading', { name: 'Timed 20', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('No cards to practise here.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to cards' })).toHaveAttribute('href', '#/cards');
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
    press('Enter');
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    expect(onAnswer).not.toHaveBeenCalled();
  });
});

describe('TimedRound: starting and the clock', () => {
  it.each(['the Start button', 'Enter'])('starts with %s: Question 1 of N and a timer at 0:20', (how) => {
    renderRound();
    if (how === 'Enter') press('Enter');
    else start();
    expect(screen.getByRole('heading', { name: 'Timed 20', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Question 1 of 4')).toBeInTheDocument();
    expect(screen.getByText('Alpha question?')).toBeInTheDocument();
    expect(timer()).toHaveTextContent('0:20');
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
  });

  it('counts down in whole seconds, rounded up, with two digits', () => {
    renderRound();
    start();
    tick(1000);
    expect(timer()).toHaveTextContent('0:19');
    tick(500);
    expect(timer()).toHaveTextContent('0:19');
    tick(10_500); // 12 s in
    expect(timer()).toHaveTextContent('0:08');
    tick(7000); // 19 s in
    expect(timer()).toHaveTextContent('0:01');
    tick(900); // 19.9 s in
    expect(timer()).toHaveTextContent('0:01');
  });

  it('asks the questions in the order draw gives them', () => {
    renderRound({ draw: () => [gamma, alpha] });
    start();
    expect(screen.getByText('Gamma question?')).toBeInTheDocument();
  });

  it('starts once when Enter is held, and Enter after Start does nothing without a pick', () => {
    const { onAnswer } = renderRound();
    fireEvent.keyDown(document.body, { key: 'Enter' });
    fireEvent.keyDown(document.body, { key: 'Enter', repeat: true });
    press('Enter');
    expect(screen.getByText('Question 1 of 4')).toBeInTheDocument();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('shows the question, its numbered choices in a group, and Next disabled until a choice is picked', () => {
    renderRound();
    start();
    const group = screen.getByRole('group', { name: 'Choices' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.closest('label')!.textContent)).toEqual([
      '1 Alpha right',
      '2 Alpha wrong 1',
      '3 Alpha wrong 2',
      '4 Alpha wrong 3',
    ]);
    const next = screen.getByRole('button', { name: 'Next' });
    expect(next).toBeDisabled();
    expect(next).toHaveClass('btn', 'btn-primary');
    pick(3);
    expect(next).toBeEnabled();
    expect(choice(3)).toBeChecked();
  });

  it('shows a card with code in a pre block', () => {
    renderRound({ draw: () => [loop] });
    start();
    expect(document.querySelector('pre')!.textContent).toBe(loop.code);
  });

  it('says Finish on the last question', () => {
    renderRound({ draw: () => [alpha, beta] });
    start();
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
    pick(1);
    clickButton('Next');
    expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });
});

describe('TimedRound: leaving a question with the button', () => {
  it.each([
    ['right', 1, true],
    ['wrong', 2, false],
  ])('a %s pick: goes to question 2 with the timer back at 0:20 and calls onAnswer once', (_name, choiceNo, correct) => {
    const { onAnswer } = renderRound();
    start();
    tick(7000);
    expect(timer()).toHaveTextContent('0:13');
    pick(choiceNo);
    clickButton('Next');
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(screen.getByText('Beta question?')).toBeInTheDocument();
    expect(timer()).toHaveTextContent('0:20');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', correct);
    // The new question has nothing picked, and its own full 20 seconds.
    for (const radio of screen.getAllByRole('radio')) expect(radio).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    tick(19_000);
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(timer()).toHaveTextContent('0:01');
  });

  it('keeps one clock running at a time: no extra timers pile up from question to question', () => {
    renderRound();
    start();
    expect(vi.getTimerCount()).toBe(1);
    pick(1);
    clickButton('Next');
    expect(vi.getTimerCount()).toBe(1);
    answerAll([true, true, true]);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('TimedRound: when time runs out', () => {
  it('with nothing picked: moves on, calls onAnswer(id, false), and the review says No answer in time', () => {
    const { onAnswer } = renderRound();
    start();
    tick(19_900);
    expect(screen.getByText('Question 1 of 4')).toBeInTheDocument();
    expect(onAnswer).not.toHaveBeenCalled();
    tick(100);
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(timer()).toHaveTextContent('0:20');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', false);

    answerAll([null, null, null]);
    expect(onAnswer.mock.calls).toEqual([
      ['sort-alpha', false],
      ['sort-beta', false],
      ['search-gamma', false],
      ['search-loop', false],
    ]);
    expect(screen.getAllByText('No answer in time')).toHaveLength(4);
    expect(screen.queryByText(/^Your answer:/)).not.toBeInTheDocument();
    expect(screen.getByText('Score: 0 / 4')).toBeInTheDocument();
    expect(screen.getByText('Answered in time: 0 of 4')).toBeInTheDocument();
  });

  it.each([
    ['right', 1, true],
    ['wrong', 2, false],
  ])('with a %s choice picked: that choice is the answer', (_name, choiceNo, correct) => {
    const { onAnswer } = renderRound();
    start();
    tick(5000);
    pick(choiceNo);
    expect(onAnswer).not.toHaveBeenCalled();
    tick(15_000);
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', correct);
  });

  it('takes a pick made in the last moment', () => {
    const { onAnswer } = renderRound();
    start();
    tick(19_900);
    pick(1);
    tick(100);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', true);
  });

  it('ends the last question by itself and shows the result', () => {
    const { onAnswer } = renderRound({ draw: () => [alpha] });
    start();
    pick(1);
    tick(20_000);
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', true);
    expect(screen.getByText('Score: 1 / 1')).toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    tick(60_000);
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it('ends on time even when the clock jumps, as in a throttled background tab', () => {
    const { onAnswer } = renderRound();
    start();
    vi.setSystemTime(Date.now() + 45_000);
    tick(100);
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    // The next question gets its own full countdown from here.
    expect(timer()).toHaveTextContent('0:20');
  });
});

describe('TimedRound: no feedback and no way back', () => {
  it('shows nothing about right or wrong, and no explanation, after a pick', () => {
    renderRound();
    start();
    pick(1);
    expect(screen.queryByText(/Correct/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Not quite/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Your answer/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Alpha answer\./)).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    pick(2);
    expect(screen.queryByText(/Correct|Not quite|Alpha answer\./i)).not.toBeInTheDocument();
    // Moving on shows nothing about the question left, either.
    clickButton('Next');
    expect(screen.queryByText(/Correct|Not quite|Alpha/i)).not.toBeInTheDocument();
  });

  it('has no Back or Previous control on a question, first or later', () => {
    renderRound();
    const noWayBack = () => {
      expect(screen.queryByRole('button', { name: /back|previous|prev/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /back|previous|prev/i })).not.toBeInTheDocument();
    };
    start();
    noWayBack();
    pick(1);
    clickButton('Next');
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    noWayBack();
  });

  it('does not go back to an earlier question on a key press', () => {
    renderRound();
    start();
    pick(1);
    clickButton('Next');
    press('ArrowLeft');
    press('Backspace');
    press('Escape');
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
  });
});

describe('TimedRound: keys', () => {
  it('a number key picks that choice, a later one moves the pick, and Enter leaves the question', () => {
    const { onAnswer } = renderRound();
    start();
    const notPrevented = fireEvent.keyDown(document.body, { key: '3' });
    expect(notPrevented).toBe(false);
    expect(choice(3)).toBeChecked();
    press('2');
    expect(choice(2)).toBeChecked();
    expect(choice(3)).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    press('1');
    const enterNotPrevented = fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(enterNotPrevented).toBe(false);
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', true);
  });

  it('Enter with nothing picked does nothing', () => {
    const { onAnswer } = renderRound();
    start();
    press('Enter');
    expect(screen.getByText('Question 1 of 4')).toBeInTheDocument();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('on a true/false card the choices are True then False, and the key 3 does nothing', () => {
    // KEEP_ORDER would show the right choice (False) first if the card were shuffled.
    const { onAnswer } = renderRound({ draw: () => [tfCard] });
    start();
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')!.textContent)).toEqual(['1 True', '2 False']);
    const notPrevented = fireEvent.keyDown(document.body, { key: '3' });
    expect(notPrevented).toBe(true);
    press('4');
    for (const radio of screen.getAllByRole('radio')) expect(radio).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
    press('Enter');
    expect(onAnswer).not.toHaveBeenCalled();
    press('2'); // False, which is right
    press('Enter');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-tf', true);
  });

  it('ignores a held Enter, modifier keys, and keys typed into a field', () => {
    const { onAnswer } = renderRound();
    start();
    fireEvent.keyDown(document.body, { key: '1' });
    fireEvent.keyDown(document.body, { key: 'Enter', repeat: true });
    fireEvent.keyDown(document.body, { key: 'Enter', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: 'Enter', metaKey: true });
    fireEvent.keyDown(document.body, { key: 'Enter', altKey: true });
    fireEvent.keyDown(document.body, { key: '2', ctrlKey: true });
    expect(onAnswer).not.toHaveBeenCalled();
    expect(choice(1)).toBeChecked();
    render(<input aria-label="note" />);
    const field = screen.getByLabelText('note');
    field.focus();
    fireEvent.keyDown(field, { key: '2' });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onAnswer).not.toHaveBeenCalled();
    expect(choice(1)).toBeChecked();
  });

  it('Enter with a focused radio (after a mouse pick) leaves the question once', () => {
    const { onAnswer } = renderRound();
    start();
    pick(2);
    choice(2).focus();
    fireEvent.keyDown(choice(2), { key: 'Enter' });
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', false);
  });

  it('registers one keydown listener and removes it, and its clock, when it unmounts', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const { unmount, onAnswer } = renderRound();
    const added = add.mock.calls.filter(([type]) => type === 'keydown');
    expect(added).toHaveLength(1);
    start();
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    const removed = remove.mock.calls.filter(([type]) => type === 'keydown');
    expect(removed).toHaveLength(1);
    expect(removed[0]![1]).toBe(added[0]![1]);
    press('1');
    press('Enter');
    tick(60_000);
    expect(onAnswer).not.toHaveBeenCalled();
    add.mockRestore();
    remove.mockRestore();
  });
});

describe('TimedRound: a question is left exactly once', () => {
  it('pick, 19.9 s, Next, 0.2 s more: the round is on question 2, and onAnswer was called once', () => {
    const { onAnswer } = renderRound();
    start();
    pick(1);
    tick(19_900);
    clickButton('Next');
    tick(200);
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', true);
  });

  it('the button and the timeout landing before React renders: one move, one result', () => {
    const { onAnswer } = renderRound();
    start();
    pick(1);
    tick(19_900);
    // One act: React applies nothing until the end, so the old question's clock is still running when it fires.
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', true);
    answerAll([true, true, true]);
    expect(screen.getByText('Score: 4 / 4')).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(4);
  });

  it('the timeout and Enter landing before React renders: one move, one result', () => {
    const { onAnswer } = renderRound();
    start();
    pick(1);
    act(() => {
      vi.advanceTimersByTime(20_000);
      fireEvent.keyDown(document.body, { key: 'Enter' });
    });
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', true);
    expect(timer()).toHaveTextContent('0:20');
    // The last question too: it is recorded once, and the round is done once.
    answerAll([true, true]);
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(screen.getByText('Score: 3 / 4')).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(4);
  });

  it('Enter pressed twice before React renders leaves one question', () => {
    const { onAnswer } = renderRound();
    start();
    pick(1);
    act(() => {
      fireEvent.keyDown(document.body, { key: 'Enter' });
      fireEvent.keyDown(document.body, { key: 'Enter' });
    });
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });
});

describe('TimedRound: the end', () => {
  /** Q1 right, Q2 wrong, Q3 no answer in time, Q4 (the code card) wrong. */
  function finishMixed() {
    const view = renderRound();
    start();
    answerAll([true, false, null, false]);
    return view;
  }

  it('shows the score, how many were answered in time, and what was missed with the explanation', () => {
    const { onAnswer } = finishMixed();
    expect(onAnswer.mock.calls).toEqual([
      ['sort-alpha', true],
      ['sort-beta', false],
      ['search-gamma', false],
      ['search-loop', false],
    ]);
    expect(screen.getByRole('heading', { name: 'Timed 20', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Score: 1 / 4')).toBeInTheDocument();
    expect(screen.getByText('Answered in time: 3 of 4')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Missed', level: 2 })).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);

    const [second, third, fourth] = items as [HTMLElement, HTMLElement, HTMLElement];
    expect(within(second).getByText('Beta question?')).toBeInTheDocument();
    expect(within(second).getByText('Your answer: Beta wrong 1')).toBeInTheDocument();
    expect(within(second).getByText('Correct answer: Beta right')).toBeInTheDocument();
    expect(within(second).getByText('Beta answer.')).toBeInTheDocument();

    expect(within(third).getByText('Gamma question?')).toBeInTheDocument();
    expect(within(third).getByText('No answer in time')).toBeInTheDocument();
    expect(within(third).queryByText(/^Your answer/)).not.toBeInTheDocument();
    expect(within(third).getByText('Correct answer: Gamma right')).toBeInTheDocument();
    expect(within(third).getByText('Gamma answer.')).toBeInTheDocument();

    expect(within(fourth).getByText('What does this loop cost?')).toBeInTheDocument();
    expect(fourth.querySelector('pre')!.textContent).toBe(loop.code);
    expect(within(fourth).getByText('Your answer: Loop wrong 1')).toBeInTheDocument();
    expect(within(fourth).getByText('Correct answer: Loop right')).toBeInTheDocument();
    expect(within(fourth).getByText('Loop answer.')).toBeInTheDocument();

    // The card answered right is not listed, and nothing is left to answer or time.
    expect(screen.queryByText('Alpha question?')).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('links Study the missed cards, Back to cards, and has an Again button', () => {
    finishMixed();
    expect(screen.getByRole('link', { name: 'Study the missed cards' })).toHaveAttribute('href', '#/cards/study/missed');
    expect(screen.getByRole('link', { name: 'Back to cards' })).toHaveAttribute('href', '#/cards');
    expect(screen.getByRole('button', { name: 'Again' })).toBeInTheDocument();
  });

  it('has no Missed list and no Study link when every answer was right', () => {
    renderRound();
    start();
    answerAll([true, true, true, true]);
    expect(screen.getByText('Score: 4 / 4')).toBeInTheDocument();
    expect(screen.getByText('Answered in time: 4 of 4')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Missed' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Study the missed cards' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to cards' })).toBeInTheDocument();
  });

  it('lists a missed true/false card with the answer it was given', () => {
    renderRound({ draw: () => [tfCard] });
    start();
    press('1'); // True, wrong
    press('Enter');
    expect(screen.getByText('Score: 0 / 1')).toBeInTheDocument();
    expect(screen.getByText('Your answer: True')).toBeInTheDocument();
    expect(screen.getByText('Correct answer: False')).toBeInTheDocument();
  });

  it('Again draws again, shows the Ready screen for the new cards, and starts a fresh round', () => {
    const second = [beta, gamma];
    const { draw, onAnswer } = renderRound();
    draw.mockReturnValueOnce(second); // the draw at mount already happened; this is the one for Again
    start();
    answerAll([true, true, true, true]);
    expect(draw).toHaveBeenCalledTimes(1);
    clickButton('Again');
    expect(draw).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/^2 questions, 20 seconds each\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Score:/)).not.toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(0);

    start();
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByText('Beta question?')).toBeInTheDocument();
    expect(timer()).toHaveTextContent('0:20');
    answerAll([false, true]);
    expect(screen.getByText('Score: 1 / 2')).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(6);
  });

  it('Again with an empty draw shows the empty state', () => {
    const { draw } = renderRound();
    start();
    answerAll([true, true, true, true]);
    draw.mockReturnValueOnce([]);
    clickButton('Again');
    expect(screen.getByText('No cards to practise here.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
  });

  it('does not start the next round when Enter is pressed on the Done screen', () => {
    renderRound({ draw: () => [alpha] });
    start();
    pick(1);
    clickButton('Finish');
    press('Enter');
    expect(screen.getByText('Score: 1 / 1')).toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });
});
