import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JuniorMessageView } from '@lp/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CoachPanelProps } from '../contracts';
import { CoachPanel } from './CoachPanel';

afterEach(cleanup);

const AT = '2026-10-10T10:00:00.000Z';

const EXAMPLES = [
  'Explain the bugs in this scenario simply.',
  'What should I have done in the first five minutes?',
  'Which of my AI prompts was best, and why?',
];

const asked: JuniorMessageView = { messageId: 'u1', role: 'user', text: 'Why did the test fail?', at: AT };
const answered: JuniorMessageView = {
  messageId: 'a1',
  role: 'assistant',
  at: AT,
  text: 'The guard was **inverted**. See [the docs](https://example.com/docs).\n\n```js\nif (!task) return;\n```',
  model: 'claude-sonnet-5-5',
  usage: { inputTokens: 1234, outputTokens: 56 },
};

function setup(overrides: Partial<CoachPanelProps> = {}) {
  const props: CoachPanelProps = { messages: [], sending: false, modelLabel: 'Coach', onSend: vi.fn(), ...overrides };
  const user = userEvent.setup();
  const view = render(<CoachPanel {...props} />);
  return { props, user, ...view };
}

const input = () => screen.getByRole('textbox', { name: 'Ask the coach' });

describe('CoachPanel header and empty state', () => {
  it('shows the heading, the model label and the intro line', () => {
    setup({ modelLabel: 'claude-sonnet-5-5' });
    expect(screen.getByRole('heading', { level: 2, name: 'Ask the coach' })).toBeInTheDocument();
    expect(screen.getByText('claude-sonnet-5-5')).toBeInTheDocument();
    expect(
      screen.getByText('Ask anything about this session — the bugs, your choices, what to try next.'),
    ).toBeInTheDocument();
  });

  it('offers three example questions that send themselves when clicked', async () => {
    const { props, user } = setup();
    const list = screen.getByRole('list', { name: 'Example questions' });
    expect(within(list).getAllByRole('button').map((b) => b.textContent)).toEqual(EXAMPLES);

    await user.click(within(list).getByRole('button', { name: EXAMPLES[1]! }));
    expect(props.onSend).toHaveBeenCalledExactlyOnceWith(EXAMPLES[1]);
  });

  it('shows the given suggestions instead of the report ones, and sends them when clicked', async () => {
    const suggestions = ['What should I do next?', 'What does this error mean?'];
    const { props, user } = setup({ suggestions });
    const list = screen.getByRole('list', { name: 'Example questions' });
    expect(within(list).getAllByRole('button').map((b) => b.textContent)).toEqual(suggestions);
    expect(screen.queryByText(EXAMPLES[0]!)).not.toBeInTheDocument();

    await user.click(within(list).getByRole('button', { name: suggestions[0]! }));
    expect(props.onSend).toHaveBeenCalledExactlyOnceWith(suggestions[0]);
  });

  it('shows no suggestion list when the suggestions are empty', () => {
    setup({ suggestions: [] });
    expect(screen.queryByRole('list', { name: 'Example questions' })).not.toBeInTheDocument();
  });

  it('renders the same content when embedded in a narrow column', () => {
    setup({ embedded: true, messages: [asked, answered] });
    expect(screen.getByRole('heading', { level: 2, name: 'Ask the coach' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Coach' })).toHaveTextContent('The guard was inverted.');
    expect(input()).toBeEnabled();
  });

  it('hides the examples once there are messages', () => {
    setup({ messages: [asked, answered] });
    expect(screen.queryByRole('list', { name: 'Example questions' })).not.toBeInTheDocument();
  });
});

describe('CoachPanel messages', () => {
  it('shows the question as plain text and the answer under its own label', () => {
    setup({ messages: [{ ...asked, text: 'Why did\n  the test fail?' }, answered] });
    expect(screen.getByRole('article', { name: 'You' }).querySelector('p')?.textContent).toBe('Why did\n  the test fail?');
    expect(screen.getByRole('article', { name: 'Coach' })).toHaveTextContent('The guard was inverted.');
  });

  it('renders the answer as markdown, with code in a pre block', () => {
    setup({ messages: [asked, answered] });
    const message = screen.getByRole('article', { name: 'Coach' });
    expect(within(message).getByText('inverted').tagName).toBe('STRONG');
    const pre = message.querySelector('pre');
    expect(pre).not.toBeNull();
    expect(pre?.querySelector('code')?.textContent).toBe('if (!task) return;\n');
  });

  it('opens links in a new tab', () => {
    setup({ messages: [asked, answered] });
    const link = screen.getByRole('link', { name: 'the docs' });
    expect(link).toHaveAttribute('href', 'https://example.com/docs');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noreferrer'));
  });

  it('does not render raw HTML from the model', () => {
    setup({ messages: [{ ...answered, text: 'Hello <script>window.__pwned = true</script><b>bold</b>' }] });
    const message = screen.getByRole('article', { name: 'Coach' });
    expect(message.querySelector('script')).toBeNull();
    expect(message.querySelector('b')).toBeNull();
  });

  it('shows a usage line under the answer, and none under the question or an answer without usage', () => {
    setup({ messages: [asked, answered, { ...answered, messageId: 'a2', usage: undefined, text: 'No usage here.' }] });
    const articles = screen.getAllByRole('article');
    expect(within(articles[1]!).getByText('1.2k in · 56 out tokens')).toBeInTheDocument();
    expect(articles[0]).not.toHaveTextContent('tokens');
    expect(articles[2]).not.toHaveTextContent('tokens');
  });

  it('keeps the conversation in its own focusable, scrollable log', () => {
    setup({ messages: [asked, answered] });
    expect(screen.getByRole('log', { name: 'Conversation' })).toHaveAttribute('tabindex', '0');
  });
});

describe('CoachPanel sending', () => {
  it('sends the trimmed text with the Send button and clears the field', async () => {
    const { props, user } = setup();
    await user.type(input(), '  What should I try next?  ');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(props.onSend).toHaveBeenCalledExactlyOnceWith('What should I try next?');
    expect(input()).toHaveValue('');
  });

  it('sends with Ctrl+Enter and with Cmd+Enter, and Enter alone adds a line', async () => {
    const { props, user } = setup();
    await user.type(input(), 'First{Control>}{Enter}{/Control}');
    expect(props.onSend).toHaveBeenLastCalledWith('First');
    await user.type(input(), 'Second{Meta>}{Enter}{/Meta}');
    expect(props.onSend).toHaveBeenLastCalledWith('Second');
    expect(props.onSend).toHaveBeenCalledTimes(2);

    await user.type(input(), 'line one{Enter}line two');
    expect(props.onSend).toHaveBeenCalledTimes(2);
    expect(input()).toHaveValue('line one\nline two');
  });

  it('does not send blank text', async () => {
    const { props, user } = setup();
    await user.type(input(), '   ');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await user.type(input(), '{Control>}{Enter}{/Control}');
    expect(props.onSend).not.toHaveBeenCalled();
  });

  it('shows a Thinking… bubble and locks the composer while sending', () => {
    setup({ messages: [asked, answered], sending: true });
    const bubbles = screen.getAllByRole('article', { name: 'Coach' });
    expect(bubbles.at(-1)).toHaveTextContent('Thinking…');
    expect(input()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('hides the examples while the first answer is on its way', () => {
    setup({ sending: true });
    expect(screen.queryByRole('list', { name: 'Example questions' })).not.toBeInTheDocument();
    expect(screen.getByText('Thinking…')).toBeInTheDocument();
  });

  it('drops the Thinking… bubble and gives the focus back when the send finishes', () => {
    const props: CoachPanelProps = { messages: [], sending: true, modelLabel: 'Coach', onSend: vi.fn() };
    const { rerender } = render(<CoachPanel {...props} />);
    expect(input()).toBeDisabled();
    rerender(<CoachPanel {...props} sending={false} />);
    expect(screen.queryByText('Thinking…')).not.toBeInTheDocument();
    expect(input()).toBeEnabled();
    expect(input()).toHaveFocus();
  });
});
