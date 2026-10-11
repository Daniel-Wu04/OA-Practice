import Markdown from 'react-markdown';
import type { Components } from 'react-markdown';

// No raw HTML (react-markdown ignores it unless a plugin is added). Links open in a new tab:
// following one in place would leave the report.
const COMPONENTS: Components = {
  a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
};

export function MarkdownText({ children }: { children: string }) {
  return <Markdown components={COMPONENTS}>{children}</Markdown>;
}
