import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuizRound, type QuizRoundProps } from './QuizRound';
import { FIXTURE_DECK, KEEP_ORDER } from './testData';

afterEach(cleanup);

/** With KEEP_ORDER the questions come in deck order and each card's right choice is choice 1. */
function renderRound(props: Partial<QuizRoundProps> = {}) {
  const onAnswer = vi.fn<(cardId: string, correct: boolean) => void>();
  const view = render(
    <QuizRound title="Sorting" cards={FIXTURE_DECK} onAnswer={onAnswer} rng={KEEP_ORDER} {...props} />,
  );
  return { onAnswer, ...view };
}

const choice = (n: number) => screen.getAllByRole('radio')[n - 1]!;
const pick = (n: number) => userEvent.click(choice(n));
const check = () => userEvent.click(screen.getByRole('button', { name: 'Check' }));
const next = () => userEvent.click(screen.getByRole('button', { name: /^(Next|Finish)$/ }));
/** The element that holds one choice: its label and the words beside it. */
const choiceBox = (n: number) => choice(n).closest('div')!;

/** Answers every question in order: `true` picks choice 1 (right), `false` picks choice 2 (wrong). */
async function answerAll(results: boolean[]) {
  for (const right of results) {
    await pick(right ? 1 : 2);
    await check();
    await next();
  }
}

describe('QuizRound: one question', () => {
  it('shows the title, the position, the question and four numbered choices in a group', () => {
    renderRound();
    expect(screen.getByRole('heading', { name: 'Sorting', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Question 1 of 4')).toBeInTheDocument();
    expect(screen.getByText('Alpha question?')).toBeInTheDocument();
    const group = screen.getByRole('group', { name: 'Choices' });
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(4);
    expect(radios.map((r) => r.closest('label')!.textContent)).toEqual([
      '1 Alpha right',
      '2 Alpha wrong 1',
      '3 Alpha wrong 2',
      '4 Alpha wrong 3',
    ]);
    expect(radios.every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect(radios.every((r) => (r as HTMLInputElement).name === (radios[0] as HTMLInputElement).name)).toBe(true);
  });

  it('keeps Check disabled until a choice is picked', async () => {
    renderRound();
    const button = screen.getByRole('button', { name: 'Check' });
    expect(button).toBeDisabled();
    expect(button).toHaveClass('btn', 'btn-primary');
    await pick(3);
    expect(button).toBeEnabled();
    expect(choice(3)).toBeChecked();
  });

  it('shows a card with code in a pre block, as text', async () => {
    renderRound({ cards: [FIXTURE_DECK[3]!] });
    expect(document.querySelector('pre')!.textContent).toBe(
      'for i in range(n):\n    for j in range(n):\n        total += 1',
    );
    expect(screen.getByText('What does this loop cost?')).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
  });

  it('renders card text as text, never as HTML', () => {
    const card = { ...FIXTURE_DECK[0]!, question: '<b>q</b>', right: '<i>right</i>' };
    renderRound({ cards: [card] });
    expect(screen.getByText('<b>q</b>')).toBeInTheDocument();
    expect(screen.getByText('<i>right</i>')).toBeInTheDocument();
    expect(document.querySelector('b, i')).toBeNull();
  });

  it('shows the choices in the order the rng gives', () => {
    renderRound({ rng: () => 0, cards: [FIXTURE_DECK[0]!] });
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')!.textContent)).toEqual([
      '1 Alpha wrong 1',
      '2 Alpha wrong 2',
      '3 Alpha wrong 3',
      '4 Alpha right',
    ]);
  });
});

describe('QuizRound: Check', () => {
  it('marks a right pick: status, Correct answer, no Your answer, onAnswer(id, true), radios disabled', async () => {
    const { onAnswer } = renderRound();
    await pick(1);
    await check();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', true);
    expect(screen.getByRole('status')).toHaveTextContent('Correct.');
    expect(within(choiceBox(1)).getByText('Correct answer')).toBeInTheDocument();
    expect(screen.queryByText('Your answer')).not.toBeInTheDocument();
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
    expect(choice(1)).toBeChecked();
    expect(screen.getByText(/Alpha answer\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Check' })).not.toBeInTheDocument();
  });

  it('marks a wrong pick: Not quite., Correct answer beside the right one, Your answer beside the pick', async () => {
    const { onAnswer } = renderRound();
    await pick(3);
    await check();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', false);
    expect(screen.getByRole('status')).toHaveTextContent('Not quite.');
    expect(within(choiceBox(1)).getByText('Correct answer')).toBeInTheDocument();
    expect(within(choiceBox(3)).getByText('Your answer')).toBeInTheDocument();
    expect(screen.getAllByText('Correct answer')).toHaveLength(1);
    expect(screen.getAllByText('Your answer')).toHaveLength(1);
    expect(within(choiceBox(2)).queryByText(/answer/i)).not.toBeInTheDocument();
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
    expect(choice(3)).toBeChecked();
    expect(screen.getByText(/Alpha answer\./)).toBeInTheDocument();
  });

  it('keeps each radio\'s name the same after Check, since the words sit outside the label', async () => {
    renderRound();
    const before = screen.getAllByRole('radio').map((r) => r.closest('label')!.textContent);
    await pick(2);
    await check();
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')!.textContent)).toEqual(before);
    expect(screen.getByRole('radio', { name: '2 Alpha wrong 1' })).toBeInTheDocument();
  });

  it('has one status element, and none before Check', async () => {
    renderRound();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await pick(1);
    await check();
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('does not call onAnswer again for the same question', async () => {
    const { onAnswer } = renderRound();
    await pick(1);
    await check();
    fireEvent.keyDown(document.body, { key: '2' });
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });
});

describe('QuizRound: moving on', () => {
  it('Next shows the next question with nothing picked, then the last one says Finish', async () => {
    renderRound();
    await pick(1);
    await check();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(screen.getByText('Beta question?')).toBeInTheDocument();
    expect(screen.queryByText(/Alpha/)).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio).toBeEnabled();
      expect(radio).not.toBeChecked();
    }
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();

    await answerAll([true, true]); // Beta, Gamma
    expect(screen.getByText('Question 4 of 4')).toBeInTheDocument();
    await pick(1);
    await check();
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByText('Score: 4 / 4')).toBeInTheDocument();
  });

  it('asks the questions in the order the rng gives', () => {
    renderRound({ rng: () => 0 });
    expect(screen.getByText('Beta question?')).toBeInTheDocument();
  });

  it('does not restart when the cards prop is re-created', async () => {
    const onAnswer = vi.fn();
    const { rerender } = render(
      <QuizRound title="Sorting" cards={[...FIXTURE_DECK]} onAnswer={onAnswer} rng={KEEP_ORDER} />,
    );
    await pick(2);
    rerender(<QuizRound title="Sorting" cards={[...FIXTURE_DECK]} onAnswer={onAnswer} rng={() => 0} />);
    expect(choice(2)).toBeChecked();
    expect(screen.getByText('Alpha question?')).toBeInTheDocument();
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')!.textContent)[0]).toBe('1 Alpha right');
  });
});

describe('QuizRound: the end', () => {
  it('shows the score, the missed cards with their right answer, and the links', async () => {
    const { onAnswer } = renderRound();
    await answerAll([true, false, true, false]);
    expect(onAnswer.mock.calls).toEqual([
      ['sort-alpha', true],
      ['sort-beta', false],
      ['search-gamma', true],
      ['search-loop', false],
    ]);
    expect(screen.getByRole('heading', { name: 'Sorting', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Score: 2 / 4')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Missed', level: 2 })).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      'Beta question?Beta right',
      'What does this loop cost?Loop right',
    ]);
    const study = screen.getByRole('link', { name: 'Study the missed cards' });
    expect(study).toHaveAttribute('href', '#/cards/study/missed');
    expect(screen.getByRole('button', { name: 'Again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to cards' })).toHaveAttribute('href', '#/cards');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('has no Missed list and no Study link when every answer was right', async () => {
    renderRound();
    await answerAll([true, true, true, true]);
    expect(screen.getByText('Score: 4 / 4')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Missed' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Study the missed cards' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to cards' })).toBeInTheDocument();
  });

  it('shows the Study link when only one card was missed', async () => {
    renderRound();
    await answerAll([true, true, true, false]);
    expect(screen.getByText('Score: 3 / 4')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Study the missed cards' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('Again starts over from the first question with a fresh score', async () => {
    const { onAnswer } = renderRound();
    await answerAll([false, false, false, false]);
    expect(screen.getByText('Score: 0 / 4')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Again' }));
    expect(screen.getByText('Question 1 of 4')).toBeInTheDocument();
    expect(screen.getByText('Alpha question?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    await answerAll([true, true, true, true]);
    expect(screen.getByText('Score: 4 / 4')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Missed' })).not.toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(8);
  });

  it('reshuffles on Again with the rng it was given', async () => {
    const rng = vi.fn(() => 0.999);
    renderRound({ rng });
    const callsAtStart = rng.mock.calls.length;
    await answerAll([true, true, true, true]);
    await userEvent.click(screen.getByRole('button', { name: 'Again' }));
    expect(rng.mock.calls.length).toBeGreaterThan(callsAtStart);
  });
});

describe('QuizRound: no cards', () => {
  it('shows the empty state with a link back', () => {
    const { onAnswer } = renderRound({ cards: [], title: 'Missed cards' });
    expect(screen.getByRole('heading', { name: 'Missed cards', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('No cards to practise here.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to cards' })).toHaveAttribute('href', '#/cards');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: '1' });
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(onAnswer).not.toHaveBeenCalled();
  });
});

describe('QuizRound: keys', () => {
  it.each([1, 2, 3, 4])('%i selects that choice, and preventDefault stops the key', (n) => {
    renderRound();
    const notPrevented = fireEvent.keyDown(document.body, { key: String(n) });
    expect(notPrevented).toBe(false);
    expect(choice(n)).toBeChecked();
    expect(screen.getAllByRole('radio').filter((r) => (r as HTMLInputElement).checked)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Check' })).toBeEnabled();
  });

  it('a later number moves the selection', async () => {
    renderRound();
    await userEvent.keyboard('2');
    await userEvent.keyboard('4');
    expect(choice(4)).toBeChecked();
    expect(choice(2)).not.toBeChecked();
  });

  it('Enter checks when a choice is selected, and does nothing when none is', async () => {
    const { onAnswer } = renderRound();
    await userEvent.keyboard('{Enter}');
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await userEvent.keyboard('2{Enter}');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', false);
    expect(screen.getByRole('status')).toHaveTextContent('Not quite.');
  });

  it('after Check, Enter goes to the next question and number keys do nothing', async () => {
    const { onAnswer } = renderRound();
    await userEvent.keyboard('1{Enter}');
    await userEvent.keyboard('3');
    expect(choice(1)).toBeChecked();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    const notPrevented = fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(notPrevented).toBe(false);
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
  });

  it('moves exactly one question when Enter is pressed with the Next button focused after a mouse Check', async () => {
    const { onAnswer } = renderRound();
    await pick(1);
    await check(); // the button keeps focus and now reads Next
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next' }));
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('Question 2 of 4')).toBeInTheDocument();
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it('Enter on the focused Check button checks once', async () => {
    const { onAnswer } = renderRound();
    await userEvent.keyboard('1');
    screen.getByRole('button', { name: 'Check' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Question 1 of 4')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
  });

  it('Enter on the last question finishes the round', async () => {
    renderRound({ cards: [FIXTURE_DECK[0]!] });
    await userEvent.keyboard('1{Enter}');
    expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('Score: 1 / 1')).toBeInTheDocument();
  });

  it('ignores other keys, and 5 or 0', async () => {
    const { onAnswer } = renderRound();
    await userEvent.keyboard('a5059 {Escape}{ArrowDown}');
    expect(screen.getAllByRole('radio').filter((r) => (r as HTMLInputElement).checked)).toHaveLength(0);
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it.each(['Control', 'Meta', 'Alt'])('does nothing when %s is held', async (modifier) => {
    const { onAnswer } = renderRound();
    await userEvent.keyboard(`{${modifier}>}1{/${modifier}}`);
    expect(screen.getAllByRole('radio').filter((r) => (r as HTMLInputElement).checked)).toHaveLength(0);
    await userEvent.keyboard('1');
    await userEvent.keyboard(`{${modifier}>}{Enter}{/${modifier}}`);
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('leaves keys alone while typing in a text input, textarea or select', () => {
    const { onAnswer } = renderRound();
    render(
      <>
        <input aria-label="note" />
        <textarea aria-label="long note" />
        <select aria-label="pick">
          <option>x</option>
        </select>
      </>,
    );
    for (const label of ['note', 'long note', 'pick']) {
      const field = screen.getByLabelText(label);
      field.focus();
      fireEvent.keyDown(field, { key: '2' });
      fireEvent.keyDown(field, { key: 'Enter' });
    }
    expect(screen.getAllByRole('radio').filter((r) => (r as HTMLInputElement).checked)).toHaveLength(0);
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('registers one keydown listener and removes it when it unmounts', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const { unmount, onAnswer } = renderRound();
    const added = add.mock.calls.filter(([type]) => type === 'keydown');
    expect(added).toHaveLength(1);
    unmount();
    const removed = remove.mock.calls.filter(([type]) => type === 'keydown');
    expect(removed).toHaveLength(1);
    expect(removed[0]![1]).toBe(added[0]![1]);
    fireEvent.keyDown(document.body, { key: '1' });
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(onAnswer).not.toHaveBeenCalled();
    add.mockRestore();
    remove.mockRestore();
  });
});

describe('QuizRound: a true/false card', () => {
  const trueFalse = { ...FIXTURE_DECK[0]!, id: 'sort-tf', right: 'False', wrong: ['True'] as [string] };

  it('shows True then False although the right choice is False, and the keys beyond two do nothing', async () => {
    // KEEP_ORDER would show the right choice (False) first if the card were shuffled.
    const { onAnswer } = renderRound({ cards: [trueFalse] });
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => r.closest('label')!.textContent)).toEqual(['1 True', '2 False']);
    // Key 3 is not a choice: it picks nothing and prevents nothing, and Check stays disabled.
    const notPrevented = fireEvent.keyDown(document.body, { key: '3' });
    expect(notPrevented).toBe(true);
    expect(radios.every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    fireEvent.keyDown(document.body, { key: '4' });
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    // Key 2 picks False, which is right; Enter checks it.
    await userEvent.keyboard('2');
    expect(choice(2)).toBeChecked();
    await userEvent.keyboard('{Enter}');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-tf', true);
    expect(screen.getByRole('status')).toHaveTextContent('Correct.');
  });
});

describe('QuizRound: keys after a mouse pick (focus on the radio)', () => {
  it('Enter checks and number keys move the selection while a choice has the focus', async () => {
    const { onAnswer } = renderRound();
    await pick(2);
    expect(choice(2)).toHaveFocus();
    await userEvent.keyboard('1');
    expect(choice(1)).toBeChecked();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent('Correct.');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith('sort-alpha', true);
  });

  it('ignores a held key: repeats of Enter do not check or move on', () => {
    const { onAnswer } = renderRound();
    fireEvent.keyDown(document.body, { key: '1' });
    fireEvent.keyDown(document.body, { key: 'Enter', repeat: true });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(onAnswer).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: 'Enter', repeat: true });
    fireEvent.keyDown(document.body, { key: 'Enter', repeat: true });
    expect(screen.getByText('Question 1 of 4')).toBeInTheDocument();
  });
});
