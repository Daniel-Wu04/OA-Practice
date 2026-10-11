import Markdown from 'react-markdown';
import type { Components } from 'react-markdown';
import type { CodeBlock, JuniorMessageView, PlantedBugView } from '@lp/shared';
import type { AiBlockRef } from '../contracts';
import { formatTokens, formatTokenUsage } from '../ui/usage';
import { CodeCard } from './CodeCard';
import type { PlantedInfo } from './CodeCard';
import { splitFences } from './splitFences';
import styles from './JuniorPanel.module.css';

// Links open in a new tab: following one in place would leave the session.
const MARKDOWN_COMPONENTS: Components = {
  a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
};

interface AssistantMessageProps {
  message: JuniorMessageView;
  showApply: boolean;
  onApply: (block: AiBlockRef) => void;
  onCopy: (block: AiBlockRef) => void;
  /** Learn mode only. */
  plantedBugs?: PlantedBugView[];
  onOpenPlantedHint?: (flawId: string) => Promise<void>;
}

function usageLine(message: JuniorMessageView): string | null {
  const { usage } = message;
  if (!usage) return null;
  const parts = [message.model, formatTokenUsage(usage)];
  if (usage.cacheReadTokens !== undefined && usage.cacheReadTokens > 0) {
    parts.push(`${formatTokens(usage.cacheReadTokens)} cached`);
  }
  return parts.filter((part) => part !== undefined && part !== '').join(' · ');
}

/** The planted-bug badge data for one block: only the block the message marks, with the state the server last sent. */
function plantedFor(message: JuniorMessageView, block: CodeBlock, plantedBugs: PlantedBugView[] | undefined) {
  const marker = message.planted;
  if (!marker || marker.blockIndex !== block.index) return undefined;
  const view = plantedBugs?.find((p) => p.messageId === message.messageId && p.blockIndex === block.index);
  const info: PlantedInfo = { flawId: marker.flawId, hints: view?.hints ?? [], status: view?.status ?? 'pending' };
  return info;
}

export function AssistantMessage({
  message,
  showApply,
  onApply,
  onCopy,
  plantedBugs,
  onOpenPlantedHint,
}: AssistantMessageProps) {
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
        planted={plantedFor(message, block, plantedBugs)}
        onOpenPlantedHint={onOpenPlantedHint}
      />
    ) : null;
  };

  const prose = (text: string, key: string) => (
    <div key={key} className={styles.prose}>
      <Markdown components={MARKDOWN_COMPONENTS}>{text}</Markdown>
    </div>
  );

  const usage = usageLine(message);
  const usageNote = usage !== null && <p className={styles.usage}>{usage}</p>;

  // Fences line up with codeBlocks one-to-one: interleave. Otherwise prose first, then every block.
  if (fenceCount === codeBlocks.length) {
    let fence = 0;
    return (
      <>
        {segments.map((segment, i) => (segment.kind === 'prose' ? prose(segment.text, `prose-${i}`) : card(fence++)))}
        {usageNote}
      </>
    );
  }
  return (
    <>
      {segments.map((segment, i) => (segment.kind === 'prose' ? prose(segment.text, `prose-${i}`) : null))}
      {codeBlocks.map((_, i) => card(i))}
      {usageNote}
    </>
  );
}
