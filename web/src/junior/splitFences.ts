export type Segment = { kind: 'prose'; text: string } | { kind: 'fence' };

// CommonMark-style openers: backtick fences can't carry backticks in the info string.
const OPEN_BACKTICK = /^ {0,3}(`{3,})[^`]*$/;
const OPEN_TILDE = /^ {0,3}(~{3,}).*$/;

/**
 * Splits assistant text into prose segments and fence markers, in order. The fence bodies are
 * dropped: the caller renders the matching `codeBlocks[i]` instead. A fence that never closes is
 * left in the prose (react-markdown shows it as code) so it does not count as a fence.
 */
export function splitFences(text: string): { segments: Segment[]; fenceCount: number } {
  const segments: Segment[] = [];
  let prose: string[] = [];
  let fenceCount = 0;
  let open: { marker: string; lines: string[] } | null = null;

  const flushProse = () => {
    const joined = prose.join('\n');
    if (joined.trim() !== '') segments.push({ kind: 'prose', text: joined });
    prose = [];
  };

  for (const line of text.split(/\r?\n/)) {
    if (open) {
      open.lines.push(line);
      const close = new RegExp(`^ {0,3}${open.marker[0]}{${open.marker.length},}\\s*$`);
      if (close.test(line)) {
        flushProse();
        segments.push({ kind: 'fence' });
        fenceCount += 1;
        open = null;
      }
      continue;
    }
    const match = OPEN_BACKTICK.exec(line) ?? OPEN_TILDE.exec(line);
    if (match?.[1]) {
      open = { marker: match[1], lines: [line] };
    } else {
      prose.push(line);
    }
  }

  if (open) prose.push(...open.lines);
  flushProse();
  return { segments, fenceCount };
}
