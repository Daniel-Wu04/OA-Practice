import { createRef } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NoteView } from '../contracts';
import { NotesPanel } from './NotesPanel';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const STARTED_AT = '2026-10-10T10:00:00.000Z';

function noteAt(secondsAfterStart: number, text: string): NoteView {
  return { at: new Date(Date.parse(STARTED_AT) + secondsAfterStart * 1000).toISOString(), text };
}

function box() {
  return screen.getByLabelText('Think-aloud notes');
}

describe('NotesPanel', () => {
  it('attaches the inputRef to the note textarea', () => {
    const inputRef = createRef<HTMLTextAreaElement>();
    render(<NotesPanel notes={[]} startedAt={STARTED_AT} onAddNote={vi.fn()} inputRef={inputRef} />);
    expect(inputRef.current).toBe(box());
    expect(inputRef.current?.tagName).toBe('TEXTAREA');
  });

  it('submits with the Add note button, clears the box and trims', async () => {
    const user = userEvent.setup();
    const onAddNote = vi.fn();
    render(<NotesPanel notes={[]} startedAt={STARTED_AT} onAddNote={onAddNote} />);

    await user.type(box(), '  checking the null case  ');
    await user.click(screen.getByRole('button', { name: 'Add note' }));

    expect(onAddNote).toHaveBeenCalledTimes(1);
    expect(onAddNote).toHaveBeenCalledWith('checking the null case');
    expect(box()).toHaveValue('');
  });

  it('submits with Ctrl+Enter and Cmd+Enter but not with plain Enter', async () => {
    const user = userEvent.setup();
    const onAddNote = vi.fn();
    render(<NotesPanel notes={[]} startedAt={STARTED_AT} onAddNote={onAddNote} />);

    await user.type(box(), 'first{Enter}second');
    expect(onAddNote).not.toHaveBeenCalled();
    expect(box()).toHaveValue('first\nsecond');

    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onAddNote).toHaveBeenLastCalledWith('first\nsecond');
    expect(box()).toHaveValue('');

    await user.type(box(), 'third');
    await user.keyboard('{Meta>}{Enter}{/Meta}');
    expect(onAddNote).toHaveBeenLastCalledWith('third');
    expect(onAddNote).toHaveBeenCalledTimes(2);
  });

  it('ignores empty and whitespace-only notes', async () => {
    const user = userEvent.setup();
    const onAddNote = vi.fn();
    render(<NotesPanel notes={[]} startedAt={STARTED_AT} onAddNote={onAddNote} />);

    await user.click(screen.getByRole('button', { name: 'Add note' }));
    await user.type(box(), '   ');
    await user.click(screen.getByRole('button', { name: 'Add note' }));
    await user.keyboard('{Control>}{Enter}{/Control}');

    expect(onAddNote).not.toHaveBeenCalled();
  });

  it('shows each note with its mm:ss offset since startedAt', () => {
    render(
      <NotesPanel
        notes={[noteAt(5, 'read the task'), noteAt(375, 'found the off-by-one')]}
        startedAt={STARTED_AT}
        onAddNote={vi.fn()}
      />,
    );
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('00:05');
    expect(items[0]).toHaveTextContent('read the task');
    expect(items[1]).toHaveTextContent('06:15');
    expect(items[1]).toHaveTextContent('found the off-by-one');
  });

  it('lists the oldest note first even when given out of order', () => {
    render(
      <NotesPanel notes={[noteAt(90, 'later'), noteAt(10, 'earlier')]} startedAt={STARTED_AT} onAddNote={vi.fn()} />,
    );
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('earlier');
    expect(items[1]).toHaveTextContent('later');
  });

  it('shows the empty state until there is a note', () => {
    const emptyText = "Narrate as you go: what you're checking, why, and what you'll do next.";
    const { rerender } = render(<NotesPanel notes={[]} startedAt={STARTED_AT} onAddNote={vi.fn()} />);
    expect(screen.getByText(emptyText)).toBeInTheDocument();

    rerender(<NotesPanel notes={[noteAt(1, 'hello')]} startedAt={STARTED_AT} onAddNote={vi.fn()} />);
    expect(screen.queryByText(emptyText)).not.toBeInTheDocument();
  });

  it('scrolls the list to the bottom when a note is added', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(480);
    const { rerender } = render(<NotesPanel notes={[noteAt(1, 'one')]} startedAt={STARTED_AT} onAddNote={vi.fn()} />);
    const list = screen.getByRole('region', { name: 'Saved notes' });
    list.scrollTop = 0;

    rerender(
      <NotesPanel notes={[noteAt(1, 'one'), noteAt(2, 'two')]} startedAt={STARTED_AT} onAddNote={vi.fn()} />,
    );
    expect(list.scrollTop).toBe(480);
  });
});
