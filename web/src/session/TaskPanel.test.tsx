import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { StageInfo } from '../contracts';
import { TaskPanel } from './TaskPanel';

afterEach(cleanup);

const stage: StageInfo = {
  index: 1,
  total: 3,
  title: 'Fix the cache',
  description: 'Make the **cache** respect `ttl`.',
  aiAllowed: true,
};

describe('TaskPanel', () => {
  it('renders the title and the markdown headings, inline code and code blocks', () => {
    const markdown = '# Build a widget\n\nUse `foo()` carefully.\n\n```js\nconst answer = 42;\n```\n\n## Notes\n';
    const { container } = render(<TaskPanel title="Widget task" markdown={markdown} />);

    expect(screen.getByRole('heading', { name: 'Widget task' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Build a widget' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Notes' })).toBeInTheDocument();
    expect(screen.getByText('foo()').tagName).toBe('CODE');
    const block = container.querySelector('pre code');
    expect(block).toHaveTextContent('const answer = 42;');
  });

  it('does not render raw HTML from the task text', () => {
    const { container } = render(<TaskPanel title="T" markdown={'before <b>bold</b> <script>alert(1)</script> after'} />);
    expect(container.querySelector('b')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
  });

  it('shows the stage line, the AI allowed badge and the markdown description', () => {
    const { container } = render(<TaskPanel title="T" markdown="body" stage={stage} />);

    expect(screen.getByText('Stage 2 of 3 · Fix the cache')).toBeInTheDocument();
    expect(screen.getByText('AI allowed')).toBeInTheDocument();
    expect(screen.queryByText('AI off')).not.toBeInTheDocument();
    expect(screen.getByText('cache').tagName).toBe('STRONG');
    expect(screen.getByText('ttl').tagName).toBe('CODE');
    expect(container).toHaveTextContent('body');
  });

  it('shows the AI off badge when the stage forbids AI', () => {
    render(<TaskPanel title="T" markdown="body" stage={{ ...stage, aiAllowed: false }} />);
    expect(screen.getByText('AI off')).toBeInTheDocument();
    expect(screen.queryByText('AI allowed')).not.toBeInTheDocument();
  });

  it('opens markdown links in a new tab, in the task text and the stage description', () => {
    render(
      <TaskPanel
        title="T"
        markdown="See [the docs](https://example.com/docs)."
        stage={{ ...stage, description: 'Read [the spec](https://example.com/spec).' }}
      />,
    );
    for (const name of ['the docs', 'the spec']) {
      const link = screen.getByRole('link', { name });
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noreferrer');
    }
    expect(screen.getByRole('link', { name: 'the docs' })).toHaveAttribute('href', 'https://example.com/docs');
  });

  it('has no stage line or badge without a stage', () => {
    render(<TaskPanel title="T" markdown="body" />);
    expect(screen.queryByText(/Stage \d+ of/)).not.toBeInTheDocument();
    expect(screen.queryByText('AI allowed')).not.toBeInTheDocument();
    expect(screen.queryByText('AI off')).not.toBeInTheDocument();
  });
});
