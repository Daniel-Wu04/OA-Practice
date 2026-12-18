import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NotesPage } from './NotesPage';
import { NOTE_GROUPS, NOTES } from './notes';

afterEach(cleanup);

describe('NotesPage', () => {
  it('shows the heading and the lead paragraph', () => {
    render(<NotesPage />);
    expect(screen.getByRole('heading', { name: 'Design notes', level: 1 })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Worked designs to read before a class-design task or a design interview. Nothing here is quizzed or tracked.',
      ),
    ).toBeInTheDocument();
  });

  it('has the three group headings, in order', () => {
    render(<NotesPage />);
    const headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual(['How to run a round', 'Class design', 'System design']);
  });

  it('names each list after its group', () => {
    render(<NotesPage />);
    for (const group of NOTE_GROUPS) {
      expect(screen.getByRole('list', { name: `${group.title} notes` })).toBeInTheDocument();
    }
  });

  it('links every note title to its page, under its own group', () => {
    render(<NotesPage />);
    for (const note of NOTES) {
      const group = NOTE_GROUPS.find((g) => g.id === note.group)!;
      const list = screen.getByRole('list', { name: `${group.title} notes` });
      expect(within(list).getByRole('link', { name: note.title })).toHaveAttribute('href', `#/notes/${note.id}`);
    }
    expect(screen.getAllByRole('link')).toHaveLength(10);
  });

  it('shows a summary under a title', () => {
    render(<NotesPage />);
    const item = screen.getByRole('link', { name: 'LRU cache' }).closest('li')!;
    expect(within(item).getByText('A hash map plus a doubly linked list: get and put in O(1).')).toBeInTheDocument();
  });
});
