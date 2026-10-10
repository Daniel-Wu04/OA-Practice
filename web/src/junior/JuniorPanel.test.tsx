import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FileEntry, JuniorMessageView } from '@lp/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JuniorPanelProps } from '../contracts';
import { JuniorPanel } from './index';

const FILES: FileEntry[] = [
  { path: 'src/a.js', readOnly: false, isTest: false },
  { path: 'src/b.js', readOnly: false, isTest: false },
  { path: 'test/a.test.js', readOnly: true, isTest: true },
];

function setup(overrides: Partial<JuniorPanelProps> = {}) {
  const props: JuniorPanelProps = {
    messages: [],
    files: FILES,
    activePath: null,
    sending: false,
    modelLabel: 'Haiku (fake)',
    showApply: true,
    onSend: vi.fn(),
    onApply: vi.fn(),
    onCopy: vi.fn(),
    ...overrides,
  };
  const user = userEvent.setup();
  // user-event installs its own clipboard stub in setup(); replace it with the spy.
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(<JuniorPanel {...props} />);
  return { props, user };
}

const input = () => screen.getByLabelText('Message the junior AI');

const assistantWithTwoBlocks: JuniorMessageView = {
  messageId: 'a1',
  role: 'assistant',
  at: '2026-10-10T10:00:00.000Z',
  text: 'Try this first:\n\n```js\nconst x = 1;\n```\n\nThen this:\n\n```ts\nconst y: number = 2;\n```\n\nDone.',
  codeBlocks: [
    { index: 0, lang: 'js', code: 'const x = 1;' },
    { index: 1, lang: 'ts', code: 'const y: number = 2;' },
  ],
};

let writeText: ReturnType<typeof vi.fn>;

beforeEach(() => {
  writeText = vi.fn().mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('JuniorPanel', () => {
  it('shows the empty state and the model label in the header', () => {
    setup();
    expect(screen.getByRole('heading', { name: 'Junior AI' })).toBeInTheDocument();
    expect(screen.getByText('Haiku (fake)')).toBeInTheDocument();
    expect(
      screen.getByText('Ask about the code, an error, or syntax. Attach the files it should see.'),
    ).toBeInTheDocument();
  });

  it('shows the context note under the header when set, and nothing when not', () => {
    const { rerender } = render(
      <JuniorPanel
        messages={[]}
        files={FILES}
        activePath={null}
        sending={false}
        modelLabel="m"
        showApply
        contextNote="Sees the whole project"
        onSend={vi.fn()}
        onApply={vi.fn()}
        onCopy={vi.fn()}
      />,
    );
    expect(screen.getByText('Sees the whole project')).toBeInTheDocument();
    rerender(
      <JuniorPanel
        messages={[]}
        files={FILES}
        activePath={null}
        sending={false}
        modelLabel="m"
        showApply
        onSend={vi.fn()}
        onApply={vi.fn()}
        onCopy={vi.fn()}
      />,
    );
    expect(screen.queryByText('Sees the whole project')).not.toBeInTheDocument();
  });

  it('shows a user message with its context chips', () => {
    setup({
      messages: [
        {
          messageId: 'u1',
          role: 'user',
          at: '2026-10-10T10:00:00.000Z',
          text: 'Why does\n  this fail?',
          contextFiles: ['src/a.js', 'src/b.js'],
        },
      ],
    });
    expect(
      screen.queryByText('Ask about the code, an error, or syntax. Attach the files it should see.'),
    ).not.toBeInTheDocument();
    const message = screen.getByRole('article', { name: 'You' });
    expect(message.querySelector('p')?.textContent).toBe('Why does\n  this fail?');
    const chips = within(within(message).getByRole('list')).getAllByRole('listitem');
    expect(chips.map((c) => c.textContent)).toEqual(['src/a.js', 'src/b.js']);
  });

  it('renders prose and two code cards in order; Apply and Copy report the right block', async () => {
    const { props, user } = setup({ messages: [assistantWithTwoBlocks] });

    const message = screen.getByRole('article', { name: 'Junior AI' });
    expect(message.textContent).toMatch(/Try this first:.*const x = 1;.*Then this:.*const y: number = 2;.*Done\./s);
    const pres = message.querySelectorAll('pre');
    expect(Array.from(pres).map((p) => p.textContent)).toEqual(['const x = 1;', 'const y: number = 2;']);
    expect(screen.getAllByRole('button', { name: /^Apply code block/ })).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Apply code block 2' }));
    expect(props.onApply).toHaveBeenCalledWith({ responseId: 'a1', blockIndex: 1, code: 'const y: number = 2;' });

    await user.click(screen.getByRole('button', { name: 'Copy code block 1' }));
    expect(writeText).toHaveBeenCalledWith('const x = 1;');
    expect(props.onCopy).toHaveBeenCalledWith({ responseId: 'a1', blockIndex: 0, code: 'const x = 1;' });
    expect(screen.getByRole('button', { name: 'Copy code block 1' })).toHaveTextContent('Copied');
  });

  describe('token usage line', () => {
    const withUsage = (overrides: Partial<JuniorMessageView>): JuniorMessageView => ({
      messageId: 'a7',
      role: 'assistant',
      at: '2026-10-10T10:00:00.000Z',
      text: 'Check the guard.',
      codeBlocks: [],
      model: 'claude-haiku-4-5',
      ...overrides,
    });

    it('shows model, input and output tokens under the reply, with thousands as k', () => {
      setup({ messages: [withUsage({ usage: { inputTokens: 1234, outputTokens: 56 } })] });
      const message = screen.getByRole('article', { name: 'Junior AI' });
      expect(within(message).getByText('claude-haiku-4-5 · 1.2k in · 56 out tokens')).toBeInTheDocument();
    });

    it('adds the cached count when cacheReadTokens is above zero', () => {
      setup({
        messages: [withUsage({ usage: { inputTokens: 300, outputTokens: 2000, cacheReadTokens: 4500 } })],
      });
      expect(screen.getByText('claude-haiku-4-5 · 300 in · 2k out tokens · 4.5k cached')).toBeInTheDocument();
    });

    it('leaves out the cached count when it is zero or absent', () => {
      setup({
        messages: [
          withUsage({ messageId: 'a8', usage: { inputTokens: 10, outputTokens: 20, cacheReadTokens: 0 } }),
          withUsage({ messageId: 'a9', usage: { inputTokens: 11, outputTokens: 21 } }),
        ],
      });
      expect(screen.getByText('claude-haiku-4-5 · 10 in · 20 out tokens')).toBeInTheDocument();
      expect(screen.getByText('claude-haiku-4-5 · 11 in · 21 out tokens')).toBeInTheDocument();
      expect(screen.queryByText(/cached/)).not.toBeInTheDocument();
    });

    it('is also shown under a reply that has code cards', () => {
      setup({
        messages: [{ ...assistantWithTwoBlocks, model: 'fake-junior', usage: { inputTokens: 5, outputTokens: 7 } }],
      });
      expect(screen.getByText('fake-junior · 5 in · 7 out tokens')).toBeInTheDocument();
    });

    it('is not shown when the reply has no usage', () => {
      setup({ messages: [withUsage({})] });
      expect(screen.queryByText(/out tokens/)).not.toBeInTheDocument();
    });
  });

  it('hides Apply when showApply is false but keeps Copy', () => {
    setup({ messages: [assistantWithTwoBlocks], showApply: false });
    expect(screen.queryByRole('button', { name: /Apply code block/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Copy code block/ })).toHaveLength(2);
  });

  it('falls back to prose then cards when fences and codeBlocks disagree', () => {
    const fewerBlocks: JuniorMessageView = {
      ...assistantWithTwoBlocks,
      messageId: 'a2',
      codeBlocks: [{ index: 0, lang: 'js', code: 'const x = 1;' }],
    };
    const noFences: JuniorMessageView = {
      messageId: 'a3',
      role: 'assistant',
      at: '2026-10-10T10:00:00.000Z',
      text: 'Just prose here.',
      codeBlocks: [{ index: 0, lang: '', code: 'orphan()' }],
    };
    const noBlocksField: JuniorMessageView = {
      messageId: 'a4',
      role: 'assistant',
      at: '2026-10-10T10:00:00.000Z',
      text: 'Before\n\n```js\nlost();\n```\n\nAfter',
    };
    setup({ messages: [fewerBlocks, noFences, noBlocksField] });

    const [first, second, third] = screen.getAllByRole('article', { name: 'Junior AI' });
    // Prose segments first (fence bodies dropped), then each codeBlocks entry as a card.
    expect(first?.textContent).toContain('Try this first:');
    expect(first?.textContent).toContain('Done.');
    expect(first?.textContent).not.toContain('const y: number = 2;');
    expect(first?.querySelectorAll('pre')).toHaveLength(1);
    expect(second).toHaveTextContent('Just prose here.');
    expect(second?.querySelector('pre')).toHaveTextContent('orphan()');
    expect(third).toHaveTextContent('Before');
    expect(third).toHaveTextContent('After');
    expect(third?.querySelectorAll('pre')).toHaveLength(0);
  });

  it('attaches the current file from its chip', async () => {
    const { user } = setup({ activePath: 'src/a.js' });
    await user.click(screen.getByRole('button', { name: '+ src/a.js' }));
    expect(screen.queryByRole('button', { name: '+ src/a.js' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove src/a.js' })).toBeInTheDocument();
  });

  it('attaches from the Add file select, which lists only unattached files, and resets', async () => {
    const { user } = setup();
    const select = screen.getByLabelText('Add file');
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Add file…',
      'src/a.js',
      'src/b.js',
      'test/a.test.js',
    ]);
    await user.selectOptions(select, 'src/b.js');
    expect(screen.getByRole('button', { name: 'Remove src/b.js' })).toBeInTheDocument();
    expect(select).toHaveValue('');
    expect(within(select).queryByRole('option', { name: 'src/b.js' })).not.toBeInTheDocument();
  });

  it('removes an attached file', async () => {
    const { user } = setup({ activePath: 'src/a.js' });
    await user.click(screen.getByRole('button', { name: '+ src/a.js' }));
    await user.click(screen.getByRole('button', { name: 'Remove src/a.js' }));
    expect(screen.queryByRole('button', { name: 'Remove src/a.js' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ src/a.js' })).toBeInTheDocument();
  });

  it('sends trimmed text with the attached paths, clears the text and keeps the chips', async () => {
    const { props, user } = setup({ activePath: 'src/a.js' });
    await user.click(screen.getByRole('button', { name: '+ src/a.js' }));
    await user.selectOptions(screen.getByLabelText('Add file'), 'test/a.test.js');
    await user.type(input(), '  what is wrong?  ');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(props.onSend).toHaveBeenCalledTimes(1);
    expect(props.onSend).toHaveBeenCalledWith('what is wrong?', ['src/a.js', 'test/a.test.js']);
    expect(input()).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Remove src/a.js' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove test/a.test.js' })).toBeInTheDocument();
  });

  it('sends on Ctrl+Enter and on Cmd+Enter, but not on plain Enter', async () => {
    const { props, user } = setup();
    await user.type(input(), 'first{Control>}{Enter}{/Control}');
    expect(props.onSend).toHaveBeenLastCalledWith('first', []);
    await user.type(input(), 'second{Meta>}{Enter}{/Meta}');
    expect(props.onSend).toHaveBeenLastCalledWith('second', []);
    await user.type(input(), 'third{Enter}');
    expect(props.onSend).toHaveBeenCalledTimes(2);
    expect(input()).toHaveValue('third\n');
  });

  it('does not send empty or whitespace-only text', async () => {
    const { props, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await user.type(input(), '   {Control>}{Enter}{/Control}');
    expect(props.onSend).not.toHaveBeenCalled();
  });

  it('opens links in assistant replies in a new tab', () => {
    setup({
      messages: [
        {
          messageId: 'a9',
          role: 'assistant',
          at: '2026-10-10T10:00:00.000Z',
          text: 'See [the Express docs](https://expressjs.com/en/api.html).',
          codeBlocks: [],
        },
      ],
    });
    const link = screen.getByRole('link', { name: 'the Express docs' });
    expect(link).toHaveAttribute('href', 'https://expressjs.com/en/api.html');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  });

  it('re-focuses the textarea when a send finishes, and not before', () => {
    const props: JuniorPanelProps = {
      messages: [],
      files: FILES,
      activePath: null,
      sending: false,
      modelLabel: 'm',
      showApply: true,
      onSend: vi.fn(),
      onApply: vi.fn(),
      onCopy: vi.fn(),
    };
    const { rerender } = render(<JuniorPanel {...props} />);
    expect(input()).not.toHaveFocus();

    rerender(<JuniorPanel {...props} sending />);
    expect(input()).toBeDisabled();
    expect(input()).not.toHaveFocus();

    rerender(<JuniorPanel {...props} sending={false} />);
    expect(input()).toHaveFocus();
  });

  it('shows Thinking… and disables Send while sending', () => {
    setup({ sending: true });
    expect(screen.getByText('Thinking…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('shows the reason and disables input, chips and Send when disabled; Copy works, Apply is hidden', async () => {
    const { props, user } = setup({
      disabled: { reason: 'AI is not available in this stage.' },
      activePath: 'src/a.js',
      messages: [assistantWithTwoBlocks],
    });
    expect(screen.getByText('AI is not available in this stage.')).toBeInTheDocument();
    expect(input()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '+ src/a.js' })).toBeDisabled();
    expect(screen.getByLabelText('Add file')).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Apply code block/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copy code block 2' }));
    expect(props.onCopy).toHaveBeenCalledWith({ responseId: 'a1', blockIndex: 1, code: 'const y: number = 2;' });
  });
});
