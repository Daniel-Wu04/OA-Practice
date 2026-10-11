import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { PracticeHelpView } from '@lp/shared';
import { makePracticeBug, makeScenarioBug } from '../learn/testData';
import { HelpUsed } from './HelpUsed';

afterEach(cleanup);

const help: PracticeHelpView = {
  scenarioBugs: [
    makeScenarioBug({ status: 'fixed' }),
    makeScenarioBug({
      bugId: 'bug-2',
      number: 2,
      topic: 'types-coercion',
      hints: [
        { level: 1, text: 'A nudge.' },
        { level: 2, text: 'A place.' },
      ],
    }),
    makeScenarioBug({
      bugId: 'bug-3',
      number: 3,
      topic: 'boundaries',
      hints: [
        { level: 1, text: 'A nudge.' },
        { level: 2, text: 'A place.' },
        { level: 3, text: 'The fix.' },
      ],
    }),
  ],
  coachQuestions: [
    { messageId: 'c1', text: 'What does this error mean?', t: 65_000 },
    { messageId: 'c3', text: 'Is my plan okay?', t: 600_000 },
  ],
};

const region = () => within(screen.getByRole('region', { name: 'Help used' }));

describe('HelpUsed', () => {
  it('is a section headed Help used', () => {
    render(<HelpUsed help={help} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Help used' })).toBeInTheDocument();
  });

  it('writes one line per bug with the level names opened, or "no hints"', () => {
    render(<HelpUsed help={help} />);
    const lines = within(region().getByRole('list', { name: 'Hints used' }))
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(lines).toEqual([
      'Bug 1 · Validation & guards — no hints',
      'Bug 2 · Types & coercion — Nudge, Where to look',
      'Bug 3 · Boundaries — Nudge, Where to look, The fix',
    ]);
  });

  it('leaves the topic out when the bug has none', () => {
    render(
      <HelpUsed
        help={{ scenarioBugs: [makePracticeBug({ hints: [{ level: 1, text: 'A nudge.' }] }), makePracticeBug({ bugId: 'bug-2', number: 2 })], coachQuestions: [] }}
      />,
    );
    expect(within(region().getByRole('list', { name: 'Hints used' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Bug 1 — Nudge',
      'Bug 2 — no hints',
    ]);
  });

  it('says so when the scenario has no hints', () => {
    render(<HelpUsed help={{ scenarioBugs: [], coachQuestions: [] }} />);
    expect(region().getByText('This scenario has no hints.')).toBeInTheDocument();
    expect(region().queryByRole('list', { name: 'Hints used' })).not.toBeInTheDocument();
  });

  it('counts the coach questions and lists each with its time', () => {
    render(<HelpUsed help={help} />);
    expect(region().getByRole('heading', { level: 3, name: 'Coach questions during the session (2)' })).toBeInTheDocument();
    const items = within(region().getByRole('list', { name: 'Coach questions' })).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual(['1:05 — What does this error mean?', '10:00 — Is my plan okay?']);
  });

  it('shows 0:00 for a question asked at the very start', () => {
    render(<HelpUsed help={{ scenarioBugs: [], coachQuestions: [{ messageId: 'c1', text: 'Hi', t: 0 }] }} />);
    expect(region().getByText('0:00 — Hi')).toBeInTheDocument();
  });

  it('says "No coach questions." when there were none', () => {
    render(<HelpUsed help={{ ...help, coachQuestions: [] }} />);
    expect(region().getByRole('heading', { level: 3, name: 'Coach questions during the session (0)' })).toBeInTheDocument();
    expect(region().getByText('No coach questions.')).toBeInTheDocument();
    expect(region().queryByRole('list', { name: 'Coach questions' })).not.toBeInTheDocument();
  });
});
