import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotePage } from './NotePage';
import type { Note } from './notes';

const NOTE: Note = {
  id: 'made-up',
  group: 'class-design',
  title: 'A made-up note',
  summary: 'Only for this test.',
  body: ['Some words first.', '', '## Section', '', 'More words.', '', '```python', 'x = 1', '```', ''].join('\n'),
};

// jsdom does not implement scrollIntoView, so each test gives elements a stand-in and takes it away again.
const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  cleanup();
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

describe('NotePage', () => {
  it('shows the title as the level-1 heading', () => {
    render(<NotePage note={NOTE} />);
    expect(screen.getByRole('heading', { name: 'A made-up note', level: 1 })).toBeInTheDocument();
  });

  it('turns a ## line in the body into a level-2 heading', () => {
    render(<NotePage note={NOTE} />);
    expect(screen.getByRole('heading', { name: 'Section', level: 2 })).toBeInTheDocument();
  });

  it('turns a fenced block into a pre holding the code', () => {
    const { container } = render(<NotePage note={NOTE} />);
    const pre = container.querySelector('pre');
    expect(pre).not.toBeNull();
    expect(pre?.textContent).toBe('x = 1\n');
  });

  it('links back to the list above and below the note', () => {
    render(<NotePage note={NOTE} />);
    const links = screen.getAllByRole('link', { name: 'All design notes' });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('href', '#/notes');
  });

  it('brings its own top into view when it opens', () => {
    const { container } = render(<NotePage note={NOTE} />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    // Called on the page's outermost element, the one that holds the title.
    expect(scrollIntoView.mock.contexts[0]).toBe(container.firstElementChild);
  });

  it('opens without an error where scrollIntoView does not exist', () => {
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    render(<NotePage note={NOTE} />);
    expect(screen.getByRole('heading', { name: 'A made-up note', level: 1 })).toBeInTheDocument();
  });
});
