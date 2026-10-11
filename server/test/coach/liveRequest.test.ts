import { describe, expect, it } from 'vitest';
import { PLAYBOOK_STEPS, type EventPayload, type LearnStateResponse, type SessionEvent } from '@lp/shared';
import { buildLiveCoachRequest, OPEN_FILES_MAX_CHARS, openFilesSection, type LiveCoachRequestInput } from '../../src/coach/liveRequest';
import { loadCoachLiveSystemPrompt } from '../../src/coach/prompts';
import { buildJuniorRequest } from '../../src/junior/request';
import { ev } from '../judge/helpers';

const log = (...payloads: EventPayload[]): SessionEvent[] => payloads.map((p, i) => ev(i + 1, i * 1000, p));
const opened = (...paths: string[]): SessionEvent[] => log(...paths.map((path): EventPayload => ({ type: 'file_open', path })));

const LEARN: LearnStateResponse = {
  playbook: PLAYBOOK_STEPS.map((s, i) => ({ ...s, done: i < 2, ...(i < 2 ? { doneAtSeq: i + 1 } : {}) })),
  scenarioBugs: [
    { bugId: 'bug-1', number: 1, topic: 'rest-contracts', hints: [{ level: 1, text: 'Look at the status.' }, { level: 2, text: 'The POST handler.' }], status: 'open' },
    { bugId: 'bug-2', number: 2, topic: 'types-coercion', hints: [], status: 'fixed' },
  ],
  plantedBugs: [
    { flawId: 'f-1', messageId: 'a2', blockIndex: 1, hints: [{ level: 1, text: 'The AI swapped a status.' }, { level: 2, text: 'Look closely at line 3 of this code block.', line: 3 }], status: 'applied' },
  ],
};

function input(over: Partial<LiveCoachRequestInput> = {}): LiveCoachRequestInput {
  return {
    model: 'coach-model',
    mode: 'learn',
    taskText: 'Fix the tasks API.',
    learn: LEARN,
    events: log({ type: 'file_open', path: 'src/app.js' }),
    starterFiles: { 'src/app.js': 'a\n', 'README.md': 'Fix the tasks API.\n' },
    workspaceFiles: { 'src/app.js': 'a\nb\n', 'README.md': 'Fix the tasks API.\n' },
    history: [],
    question: 'What should I look at next?',
    ...over,
  };
}

const TAGS = ['mode', 'playbook', 'hints_opened', 'log', 'changed_files', 'open_files'];

describe('buildLiveCoachRequest', () => {
  it('sends the live prompt in system, the task in systemContext, caches system, and puts the sections then the question last', () => {
    const history = [
      { role: 'user' as const, content: 'Earlier question?' },
      { role: 'assistant' as const, content: 'Earlier answer.' },
    ];
    const req = buildLiveCoachRequest(input({ history }));
    expect(req).toMatchObject({ purpose: 'coach', model: 'coach-model', cache: 'system', maxTokens: 4096 });
    expect(req.system).toBe(loadCoachLiveSystemPrompt());
    expect(req.systemContext).toBe('<task>\nFix the tasks API.\n</task>');
    expect(req.messages.slice(0, 2)).toEqual(history);
    expect(req.messages).toHaveLength(3);
    const content = req.messages[2]?.content ?? '';
    const positions = TAGS.map((tag) => content.indexOf(`<${tag}>\n`));
    expect(positions.every((p) => p >= 0), JSON.stringify(positions)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(content.startsWith('<mode>\nLearn\n</mode>\n\n<playbook>\n')).toBe(true);
    expect(content.endsWith('</open_files>\n\nWhat should I look at next?')).toBe(true);
  });

  it('in Practice: a Practice mode section, no playbook section, and bug titles without a topic', () => {
    const learn: LearnStateResponse = {
      playbook: [],
      scenarioBugs: [
        { bugId: 'bug-1', number: 1, hints: [{ level: 1, text: 'Look at the status.' }] },
        { bugId: 'bug-2', number: 2, hints: [] },
      ],
      plantedBugs: [],
    };
    const content = buildLiveCoachRequest(input({ mode: 'practice', learn })).messages.at(-1)?.content ?? '';
    const tags = TAGS.filter((tag) => tag !== 'playbook');
    const positions = tags.map((tag) => content.indexOf(`<${tag}>\n`));
    expect(positions.every((p) => p >= 0), JSON.stringify(positions)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(content.startsWith('<mode>\nPractice\n</mode>\n\n<hints_opened>\n')).toBe(true);
    expect(content).not.toContain('<playbook>');
    expect(content).toContain(
      [
        '<hints_opened>',
        'Bug 1 — opened: Nudge; next: Where to look',
        '  Nudge: Look at the status.',
        'Bug 2 — no hints opened; next: Nudge',
        '</hints_opened>',
      ].join('\n'),
    );
    expect(content.endsWith('</open_files>\n\nWhat should I look at next?')).toBe(true);
  });

  it('builds systemContext exactly as the junior does, stage included for multi-stage scenarios', () => {
    for (const stage of [undefined, { index: 0, total: 1, title: 'Only', description: 'one' }, { index: 1, total: 3, title: 'Scale', description: 'Make it fast.' }]) {
      const junior = buildJuniorRequest({ profile: 'meta', model: 'm', taskText: 'Build it.', contextFiles: [], history: [], userText: 'q', stage });
      expect(buildLiveCoachRequest(input({ taskText: 'Build it.', stage })).systemContext).toBe(junior.systemContext);
    }
  });

  it('renders the playbook as a checklist and the opened hints per bug', () => {
    const content = buildLiveCoachRequest(input()).messages.at(-1)?.content ?? '';
    const playbook = PLAYBOOK_STEPS.map((s, i) => `[${i < 2 ? 'x' : ' '}] ${s.title}`).join('\n');
    expect(content).toContain(`<playbook>\n${playbook}\n</playbook>`);
    expect(content).toContain(
      [
        '<hints_opened>',
        'Bug 1 (rest-contracts) — opened: Nudge, Where to look; next: The fix',
        '  Nudge: Look at the status.',
        '  Where to look: The POST handler.',
        'Bug 2 (types-coercion) — no hints opened; next: Nudge',
        'Planted bug in answer a2 block 1 — opened: Kind of bug, Which line; next: Original line',
        '  Kind of bug: The AI swapped a status.',
        '  Which line: Look closely at line 3 of this code block.',
        '</hints_opened>',
      ].join('\n'),
    );
    const empty = buildLiveCoachRequest(input({ learn: { ...LEARN, scenarioBugs: [], plantedBugs: [] } })).messages.at(-1)?.content;
    expect(empty).toContain('<hints_opened>\nnone\n</hints_opened>');
  });

  it('says all levels are open, with the fix open, once a scenario bug has all three hints', () => {
    const learn: LearnStateResponse = {
      ...LEARN,
      scenarioBugs: [
        {
          bugId: 'bug-1',
          number: 1,
          topic: 'rest-contracts',
          hints: [{ level: 1, text: 'Look at the status.' }, { level: 2, text: 'The POST handler.' }, { level: 3, text: 'Return 201.' }],
          status: 'open',
        },
      ],
      plantedBugs: [],
    };
    const content = buildLiveCoachRequest(input({ learn })).messages.at(-1)?.content ?? '';
    expect(content).toContain(
      [
        '<hints_opened>',
        'Bug 1 (rest-contracts) — all levels open (the fix is open)',
        '  Nudge: Look at the status.',
        '  Where to look: The POST handler.',
        '  The fix: Return 201.',
        '</hints_opened>',
      ].join('\n'),
    );
  });

  it('names the one opened level and the next, for a scenario bug and for a planted bug with none opened', () => {
    const learn: LearnStateResponse = {
      ...LEARN,
      scenarioBugs: [{ bugId: 'bug-1', number: 1, topic: 'rest-contracts', hints: [{ level: 1, text: 'Look at the status.' }], status: 'open' }],
      plantedBugs: [{ flawId: 'f-1', messageId: 'a2', blockIndex: 1, hints: [], status: 'pending' }],
    };
    const content = buildLiveCoachRequest(input({ learn })).messages.at(-1)?.content ?? '';
    expect(content).toContain('Bug 1 (rest-contracts) — opened: Nudge; next: Where to look\n  Nudge: Look at the status.');
    expect(content).toContain('Planted bug in answer a2 block 1 — no hints opened; next: Kind of bug\n</hints_opened>');
  });

  it('derives the opened levels and the next one from the levels, not from the array order', () => {
    const learn: LearnStateResponse = {
      ...LEARN,
      scenarioBugs: [
        { bugId: 'bug-1', number: 1, topic: 'rest-contracts', hints: [{ level: 2, text: 'The POST handler.' }, { level: 1, text: 'Look at the status.' }], status: 'open' },
      ],
      plantedBugs: [],
    };
    const content = buildLiveCoachRequest(input({ learn })).messages.at(-1)?.content ?? '';
    expect(content).toContain('Bug 1 (rest-contracts) — opened: Nudge, Where to look; next: The fix');
  });

  it('sends the log through the shared renderer and the workspace diff against the starter', () => {
    const content = buildLiveCoachRequest(input()).messages.at(-1)?.content ?? '';
    expect(content).toContain('<log>\n#1 00:00 file_open src/app.js\n</log>');
    expect(content).toMatch(/<changed_files>\n[\s\S]*\n\+b\n[\s\S]*<\/changed_files>/);
    const same = buildLiveCoachRequest(input({ workspaceFiles: input().starterFiles })).messages.at(-1)?.content;
    expect(same).toContain('<changed_files>\nno changes\n</changed_files>');
  });
});

describe('openFilesSection', () => {
  const files = { 'README.md': 'Read me.\n', 'src/app.js': 'app();\n', 'src/repo.js': 'repo();\n' };

  it('sends each opened workspace file once, in first-open order, with its current content', () => {
    expect(openFilesSection(opened('src/repo.js', 'README.md', 'src/repo.js'), files)).toBe(
      '<file path="src/repo.js">\nrepo();\n</file>\n\n<file path="README.md">\nRead me.\n</file>',
    );
    expect(openFilesSection(log({ type: 'note', text: 'n' }), files)).toBe('none');
  });

  it('skips logged paths that are not workspace files', () => {
    const events = opened('../../../scenarios/toy/notes.md', 'hints.json', '__proto__', 'src/app.js', '/etc/passwd');
    expect(openFilesSection(events, files)).toBe('<file path="src/app.js">\napp();\n</file>');
  });

  it(`caps the contents at ${OPEN_FILES_MAX_CHARS} characters: cuts the file that crosses it and says so, leaves the rest out`, () => {
    const big = {
      'a.js': 'a'.repeat(50_000),
      'b.js': 'b'.repeat(20_000),
      'c.js': 'c'.repeat(10),
      'd.js': 'd'.repeat(10),
    };
    const section = openFilesSection(opened('a.js', 'b.js', 'c.js', 'd.js'), big);
    expect(section).toContain(`<file path="a.js">\n${'a'.repeat(50_000)}\n</file>`);
    expect(section).toContain(
      `<file path="b.js" truncated="true">\n${'b'.repeat(10_000)}\n…[truncated: opened files are capped at 60000 characters; 2 more opened files left out]\n</file>`,
    );
    expect(section).not.toContain('b'.repeat(10_001));
    expect(section).not.toContain('c.js');
    // Exactly at the cap: nothing is cut.
    const exact = openFilesSection(opened('a.js', 'c.js'), { 'a.js': 'a'.repeat(59_990), 'c.js': 'c'.repeat(10) });
    expect(exact).not.toContain('truncated');
    // The last file crossing the cap: no "left out" count.
    const last = openFilesSection(opened('a.js'), { 'a.js': 'a'.repeat(60_001) });
    expect(last).toContain('…[truncated: opened files are capped at 60000 characters]\n</file>');
  });
});

describe('coach-live.md', () => {
  it('tells the coach how tests are run in this app and that it sees only opened hints', () => {
    const prompt = loadCoachLiveSystemPrompt();
    expect(prompt).toBe(prompt.trim());
    expect(prompt).toContain('In this app the candidate runs tests only with the **Run tests** button (no terminal). Say "run the tests", never `npm test`.');
    expect(prompt).toContain('You see only the hints they have opened.');
    expect(prompt).toContain('Guide tab');
    expect(prompt).toContain('Never go more than one level past the highest hint opened for that bug.');
    expect(prompt).toContain('your answer must read the same whether its code has a problem or not.');
  });
});
