import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudyRound, type StudyRoundProps } from './StudyRound';
import { FIXTURE_DECK, KEEP_ORDER } from './testData';

afterEach(cleanup);

function renderRound(props: Partial<StudyRoundProps> = {}) {
  const onAnswer = vi.fn<(cardId: string, correct: boolean) => void>();
  const view = render(
    <StudyRound title="Sorting" cards={FIXTURE_DECK} onAnswer={onAnswer} rng={KEEP_ORDER} {...props} />,
  );
  return { onAnswer, ...view };
}

const show = () => userEvent.click(screen.getByRole('button', { name: 'Show answer' }));
const missed = () => userEvent.click(screen.getByRole('button', { name: 'Missed' }));
const gotIt = () => userEvent.click(screen.getByRole('button', { name: 'Got it' }));

describe('StudyRound: one card', () => {
  it('shows the title, the counter and the first question, with the answer hidden', () => {
    renderRound();
    expect(screen.getByRole('heading', { name: 'Sorting', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('0 of 4 done');
    expect(screen.getByText('Alpha question?')).toBeInTheDocument();
    expect(screen.queryByText(/Alpha answer/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show answer' })).toHaveClass('btn', 'btn-primary');
    expect(screen.queryByRole('button', { name: 'Missed' })).not.toBeInTheDocument();
    expect(screen.getByText('Space: show answer · 1: missed · 2: got it')).toBeInTheDocument();
  });

  it('Show answer reveals the answer under the question and swaps in Missed and Got it', async () => {
    renderRound();
    await show();
    expect(screen.getByText(/Alpha answer\./)).toBeInTheDocument();
    expect(screen.getByText('Alpha question?')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show answer' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Missed' })).toHaveClass('btn');
    expect(screen.getByRole('button', { name: 'Got it' })).toHaveClass('btn', 'btn-primary');
  });

  it('keeps the line breaks of the question and the answer', async () => {
    renderRound();
    await show();
    const answer = screen.getByText(/Alpha answer\./);
    expect(answer.textContent).toBe('Alpha answer.\nSecond line.');
    expect(answer.tagName).toBe('P');
  });

  it('shows a card with code in a pre block, as text', () => {
    renderRound({ cards: [FIXTURE_DECK[3]!] });
    const pre = document.querySelector('pre')!;
    expect(pre.textContent).toBe('for i in range(n):\n    for j in range(n):\n        total += 1');
    expect(screen.getByText('What does this loop cost?')).toBeInTheDocument();
  });

  it('shows no pre block for a card without code', () => {
    renderRound();
    expect(document.querySelector('pre')).toBeNull();
  });

  it('renders card text as text, never as HTML', () => {
    const card = { ...FIXTURE_DECK[0]!, question: '<b>bold</b> & <i>x</i>', code: '<script>alert(1)</script>' };
    renderRound({ cards: [card] });
    expect(screen.getByText('<b>bold</b> & <i>x</i>')).toBeInTheDocument();
    expect(document.querySelector('b, i, script')).toBeNull();
    expect(document.querySelector('pre')!.textContent).toBe('<script>alert(1)</script>');
  });

  it('hides the answer again for the next card', async () => {
    renderRound();
    await show();
    await gotIt();
    expect(screen.getByText('Beta question?')).toBeInTheDocument();
    expect(screen.queryByText(/Beta answer/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show answer' })).toBeInTheDocument();
  });
});

describe('StudyRound: answering', () => {
  it('Got it calls onAnswer(id, true) and Missed calls onAnswer(id, false)', async () => {
    const { onAnswer } = renderRound();
    await show();
    await missed();
    expect(onAnswer).toHaveBeenLastCalledWith('sort-alpha', false);
    await show();
    await gotIt();
    expect(onAnswer).toHaveBeenLastCalledWith('sort-beta', true);
    expect(onAnswer).toHaveBeenCalledTimes(2);
  });

  it('puts a missed card back after the others', async () => {
    renderRound();
    await show();
    await missed(); // Alpha goes to the back
    for (const question of ['Beta question?', 'Gamma question?', 'What does this loop cost?', 'Alpha question?']) {
      expect(screen.getByText(question)).toBeInTheDocument();
      await show();
      await gotIt();
    }
    expect(screen.getByRole('heading', { name: 'Round done' })).toBeInTheDocument();
  });

  it('counts a card done only when it is marked Got it', async () => {
    renderRound();
    const counter = screen.getByRole('status');
    await show();
    await missed();
    expect(counter).toHaveTextContent('0 of 4 done');
    await show();
    await gotIt();
    expect(counter).toHaveTextContent('1 of 4 done');
    await show();
    await gotIt();
    expect(counter).toHaveTextContent('2 of 4 done');
  });

  it('shows a one-card round\'s card again after Missed', async () => {
    renderRound({ cards: [FIXTURE_DECK[0]!] });
    await show();
    await missed();
    expect(screen.getByText('Alpha question?')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('0 of 1 done');
    expect(screen.queryByText(/Alpha answer/)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Round done' })).not.toBeInTheDocument();
  });

  it('uses rng for the order', () => {
    renderRound({ rng: () => 0 });
    expect(screen.getByText('Beta question?')).toBeInTheDocument();
  });

  it('does not restart when the cards prop is re-created', async () => {
    const onAnswer = vi.fn();
    const { rerender } = render(
      <StudyRound title="Sorting" cards={[...FIXTURE_DECK]} onAnswer={onAnswer} rng={KEEP_ORDER} />,
    );
    await show();
    await gotIt();
    rerender(<StudyRound title="Sorting" cards={[...FIXTURE_DECK]} onAnswer={onAnswer} rng={() => 0} />);
    expect(screen.getByRole('status')).toHaveTextContent('1 of 4 done');
    expect(screen.getByText('Beta question?')).toBeInTheDocument();
  });
});

describe('StudyRound: the end', () => {
  async function finish(misses: number) {
    renderRound();
    for (let i = 0; i < 4; i++) {
      await show();
      if (i < misses) await missed();
      else await gotIt();
    }
    // Every missed card now comes back at the end of the queue.
    for (let i = 0; i < misses; i++) {
      await show();
      await gotIt();
    }
  }

  it('says how many cards were right first time', async () => {
    await finish(1);
    expect(screen.getByRole('heading', { name: 'Sorting', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Round done', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('3 of 4 right first time.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show answer' })).not.toBeInTheDocument();
  });

  it('counts a card missed twice as not right first time, once', async () => {
    renderRound({ cards: [FIXTURE_DECK[0]!, FIXTURE_DECK[1]!] });
    await show();
    await missed(); // Alpha
    await show();
    await gotIt(); // Beta, first time
    await show();
    await missed(); // Alpha again
    await show();
    await gotIt();
    expect(screen.getByText('1 of 2 right first time.')).toBeInTheDocument();
  });

  it('says 4 of 4 when nothing was missed', async () => {
    await finish(0);
    expect(screen.getByText('4 of 4 right first time.')).toBeInTheDocument();
  });

  it('has a Back to cards link', async () => {
    await finish(0);
    const link = screen.getByRole('link', { name: 'Back to cards' });
    expect(link).toHaveAttribute('href', '#/cards');
    expect(link).toHaveClass('btn');
  });

  it('Again restarts the round from the first card with fresh counters', async () => {
    const { onAnswer } = renderRound();
    for (let i = 0; i < 4; i++) {
      await show();
      await gotIt();
    }
    await userEvent.click(screen.getByRole('button', { name: 'Again' }));
    expect(screen.getByRole('status')).toHaveTextContent('0 of 4 done');
    expect(screen.getByText('Alpha question?')).toBeInTheDocument();
    expect(screen.queryByText(/Alpha answer/)).not.toBeInTheDocument();
    await show();
    await missed();
    await show();
    await gotIt();
    expect(screen.getByRole('status')).toHaveTextContent('1 of 4 done');
    expect(onAnswer).toHaveBeenCalledTimes(6);
  });

  it('reshuffles on Again with the rng it was given', async () => {
    const rng = vi.fn(() => 0.999);
    renderRound({ rng });
    const callsAtStart = rng.mock.calls.length;
    for (let i = 0; i < 4; i++) {
      await show();
      await gotIt();
    }
    await userEvent.click(screen.getByRole('button', { name: 'Again' }));
    expect(rng.mock.calls.length).toBeGreaterThan(callsAtStart);
  });
});

describe('StudyRound: no cards', () => {
  it('shows the empty state with a link back', () => {
    const { onAnswer } = renderRound({ cards: [], title: 'Missed cards' });
    expect(screen.getByRole('heading', { name: 'Missed cards', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('No cards to practise here.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to cards' })).toHaveAttribute('href', '#/cards');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: ' ' });
    fireEvent.keyDown(document.body, { key: '2' });
    expect(onAnswer).not.toHaveBeenCalled();
  });
});

describe('StudyRound: keys', () => {
  it('Space shows the answer, and does not scroll the page', () => {
    renderRound();
    const notPrevented = fireEvent.keyDown(document.body, { key: ' ' });
    expect(notPrevented).toBe(false);
    expect(screen.getByText(/Alpha answer/)).toBeInTheDocument();
  });

  it('Enter shows the answer', async () => {
    renderRound();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText(/Alpha answer/)).toBeInTheDocument();
  });

  it('Enter on the focused Show answer button shows the answer once, without a second click', async () => {
    const { onAnswer } = renderRound();
    screen.getByRole('button', { name: 'Show answer' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText(/Alpha answer/)).toBeInTheDocument();
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByText('Alpha question?')).toBeInTheDocument();
  });

  it('1 marks Missed and 2 marks Got it, once the answer is shown', async () => {
    const { onAnswer } = renderRound();
    await userEvent.keyboard(' ');
    await userEvent.keyboard('1');
    expect(onAnswer).toHaveBeenLastCalledWith('sort-alpha', false);
    await userEvent.keyboard(' ');
    await userEvent.keyboard('2');
    expect(onAnswer).toHaveBeenLastCalledWith('sort-beta', true);
    expect(screen.getByRole('status')).toHaveTextContent('1 of 4 done');
    expect(onAnswer).toHaveBeenCalledTimes(2);
  });

  it('ignores 1 and 2 while the answer is hidden', async () => {
    const { onAnswer } = renderRound();
    await userEvent.keyboard('1');
    await userEvent.keyboard('2');
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.queryByText(/Alpha answer/)).not.toBeInTheDocument();
  });

  it('ignores other keys', async () => {
    const { onAnswer } = renderRound();
    await userEvent.keyboard('a3{Escape}{ArrowRight}');
    expect(screen.queryByText(/Alpha answer/)).not.toBeInTheDocument();
    await userEvent.keyboard(' ');
    await userEvent.keyboard('3{Enter}x');
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByText(/Alpha answer/)).toBeInTheDocument();
  });

  it.each(['Control', 'Meta', 'Alt'])('does nothing when %s is held', async (modifier) => {
    const { onAnswer } = renderRound();
    await userEvent.keyboard(`{${modifier}>}{Enter}{/${modifier}}`);
    await userEvent.keyboard(`{${modifier}>} {/${modifier}}`);
    expect(screen.queryByText(/Alpha answer/)).not.toBeInTheDocument();
    await userEvent.keyboard(' ');
    await userEvent.keyboard(`{${modifier}>}1{/${modifier}}`);
    await userEvent.keyboard(`{${modifier}>}2{/${modifier}}`);
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByText('Alpha question?')).toBeInTheDocument();
  });

  it('leaves keys alone while typing in an input, textarea or select', async () => {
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
    const fields = ['note', 'long note', 'pick'].map((label) => screen.getByLabelText(label));
    for (const field of fields) {
      field.focus();
      fireEvent.keyDown(field, { key: 'Enter' });
      fireEvent.keyDown(field, { key: ' ' });
    }
    expect(screen.queryByText(/Alpha answer/)).not.toBeInTheDocument();

    await show();
    for (const field of fields) {
      fireEvent.keyDown(field, { key: '1' });
      fireEvent.keyDown(field, { key: '2' });
    }
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByText(/Alpha answer/)).toBeInTheDocument();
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
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(onAnswer).not.toHaveBeenCalled();
    add.mockRestore();
    remove.mockRestore();
  });
});

describe('StudyRound: a held key', () => {
  it('ignores repeats: holding 2 marks one card, not several', () => {
    const { onAnswer } = renderRound();
    fireEvent.keyDown(document.body, { key: ' ' });
    fireEvent.keyDown(document.body, { key: '2' });
    fireEvent.keyDown(document.body, { key: ' ', repeat: true });
    fireEvent.keyDown(document.body, { key: '2', repeat: true });
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('1 of 4 done');
    expect(screen.getByRole('button', { name: 'Show answer' })).toBeInTheDocument();
  });
});
