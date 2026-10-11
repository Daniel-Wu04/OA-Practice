import type { CompletionRequest } from '@lp/shared';

const TASK_BLOCK = /<task>[\s\S]*?<\/task>/g;
const FILE_BLOCK = /<file path="([^"]*)">[\s\S]*?<\/file>/g;
const CLOSING_TAG_LINE = /^<\/[a-z_]+>[ \t]*$/gm;

// Backticks in echoed text would open a stray code fence and break "exactly one js block".
function plain(text: string): string {
  return text.replace(/`/g, "'");
}

/**
 * The question in a coach request's last user message. The live request puts its sections (`<playbook>…</playbook>`
 * and so on) before the question, so it is the text after the last closing-tag line; with no such line the message
 * is the question.
 */
function coachQuestion(content: string): string {
  let start = 0;
  for (const match of content.matchAll(CLOSING_TAG_LINE)) start = match.index + match[0].length;
  return content.slice(start).trim();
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
  if (req.purpose === 'coach') return coachReply(coachQuestion(content));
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
