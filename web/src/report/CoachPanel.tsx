import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { CoachPanelProps } from '../contracts';
import { formatTokenUsage } from '../ui/usage';
import { MarkdownText } from './MarkdownText';
import styles from './CoachPanel.module.css';

const INTRO = 'Ask anything about this session — the bugs, your choices, what to try next.';

const DEFAULT_SUGGESTIONS = [
  'Explain the bugs in this scenario simply.',
  'What should I have done in the first five minutes?',
  'Which of my AI prompts was best, and why?',
];

export function CoachPanel({
  messages,
  sending,
  modelLabel,
  onSend,
  suggestions = DEFAULT_SUGGESTIONS,
  embedded = false,
}: CoachPanelProps) {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const wasSending = useRef(sending);

  // Scrolls the list itself, never the page.
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length, sending]);

  // The textarea is disabled while sending, which drops focus; give it back for the next question.
  useEffect(() => {
    if (wasSending.current && !sending) inputRef.current?.focus();
    wasSending.current = sending;
  }, [sending]);

  function send() {
    const trimmed = text.trim();
    if (sending || trimmed === '') return;
    onSend(trimmed);
    setText('');
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      send();
    }
  }

  return (
    <section className={embedded ? `${styles.panel} ${styles.embedded}` : styles.panel} aria-label="Coach chat">
      <header className={styles.header}>
        <h2 className={styles.title}>Ask the coach</h2>
        <span className={styles.model}>{modelLabel}</span>
      </header>
      <p className={styles.intro}>{INTRO}</p>

      <div ref={listRef} className={styles.list} role="log" aria-live="polite" aria-label="Conversation" tabIndex={0}>
        {messages.length === 0 && !sending && suggestions.length > 0 && (
          <ul className={styles.examples} aria-label="Example questions">
            {suggestions.map((question) => (
              <li key={question}>
                <button type="button" className={styles.example} onClick={() => onSend(question)}>
                  {question}
                </button>
              </li>
            ))}
          </ul>
        )}
        {messages.map((message) =>
          message.role === 'user' ? (
            <article key={message.messageId} className={`${styles.message} ${styles.user}`} aria-label="You">
              <p className={styles.userText}>{message.text}</p>
            </article>
          ) : (
            <article key={message.messageId} className={`${styles.message} ${styles.assistant}`} aria-label="Coach">
              <div className={styles.prose}>
                <MarkdownText>{message.text}</MarkdownText>
              </div>
              {message.usage && <p className={styles.usage}>{formatTokenUsage(message.usage)}</p>}
            </article>
          ),
        )}
        {sending && (
          <article className={`${styles.message} ${styles.assistant}`} aria-label="Coach">
            <p className={styles.thinking}>Thinking…</p>
          </article>
        )}
      </div>

      <div className={styles.composer}>
        <textarea
          ref={inputRef}
          className={`field ${styles.input}`}
          aria-label="Ask the coach"
          rows={3}
          value={text}
          disabled={sending}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <button type="button" className={`btn btn-primary ${styles.send}`} disabled={sending} onClick={send}>
          Send
        </button>
      </div>
    </section>
  );
}
