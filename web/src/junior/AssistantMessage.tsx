import Markdown from 'react-markdown';
import type { JuniorMessageView } from '@lp/shared';
import type { AiBlockRef } from '../contracts';
import { CodeCard } from './CodeCard';
import { splitFences } from './splitFences';
import styles from './JuniorPanel.module.css';

interface AssistantMessageProps {
  message: JuniorMessageView;
  showApply: boolean;
  onApply: (block: AiBlockRef) => void;
  onCopy: (block: AiBlockRef) => void;
}

export function AssistantMessage({ message, showApply, onApply, onCopy }: AssistantMessageProps) {
  const codeBlocks = message.codeBlocks ?? [];
  const { segments, fenceCount } = splitFences(message.text);

  const card = (i: number) => {
    const block = codeBlocks[i];
    return block ? (
      <CodeCard
        key={`code-${i}`}
        messageId={message.messageId}
        block={block}
        showApply={showApply}
        onApply={onApply}
        onCopy={onCopy}
      />
    ) : null;
  };

  const prose = (text: string, key: string) => (
    <div key={key} className={styles.prose}>
      <Markdown>{text}</Markdown>
    </div>
  );

  // Fences line up with codeBlocks one-to-one: interleave. Otherwise prose first, then every block.
  if (fenceCount === codeBlocks.length) {
    let fence = 0;
    return (
      <>
        {segments.map((segment, i) => (segment.kind === 'prose' ? prose(segment.text, `prose-${i}`) : card(fence++)))}
      </>
    );
  }
  return (
    <>
      {segments.map((segment, i) => (segment.kind === 'prose' ? prose(segment.text, `prose-${i}`) : null))}
      {codeBlocks.map((_, i) => card(i))}
    </>
  );
}
