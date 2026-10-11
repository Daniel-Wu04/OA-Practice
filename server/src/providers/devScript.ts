import type { CompletionRequest } from '@lp/shared';

const TASK_BLOCK = /<task>[\s\S]*?<\/task>/g;
const FILE_BLOCK = /<file path="([^"]*)">[\s\S]*?<\/file>/g;

// Backticks in echoed text would open a stray code fence and break "exactly one js block".
function plain(text: string): string {
  return text.replace(/`/g, "'");
}

/** The offline coach's reply: says what it is and echoes the question. No code block. */
function coachReply(question: string): string {
  const echoed = plain(question.slice(0, 80).replace(/\s+/g, ' ').trim());
  return [
    'This is the **offline coach**. No model is running, so this reply is canned.',
    `You asked: "${echoed}"`,
  ].join('\n\n');
}

/**
 * Default dev reply for FakeProvider: no model, no network. A junior reply always ends with one js block
 * so Apply and flaw injection can be exercised in the UI; a coach reply has no code.
 */
export function devScript(req: CompletionRequest): string {
  const content = req.messages.findLast((m) => m.role === 'user')?.content ?? '';
  if (req.purpose === 'coach') return coachReply(content);
  const paths = [...content.matchAll(FILE_BLOCK)].map((m) => m[1] ?? '');
  const question = content.replace(TASK_BLOCK, '').replace(FILE_BLOCK, '').trim();
  const echoed = plain(question.slice(0, 80).replace(/\s+/g, ' ').trim());

  const attached =
    paths.length > 0
      ? ['You attached:', ...paths.map((p) => `- \`${plain(p)}\``)].join('\n')
      : 'No files were attached.';

  return [
    'This is the **offline fake assistant**. No model is running, so this reply is canned.',
    attached,
    `You asked: "${echoed}"`,
    'Here is a sample snippet you can try to apply:',
    ['```js', "if (!item) return res.status(404).json({ error: 'Not found' });", '```'].join('\n'),
  ].join('\n\n');
}
