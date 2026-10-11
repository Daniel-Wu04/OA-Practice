import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnswerKey, ExplainBlock, GraderReport, RevealedFlaw, SessionSummary } from '@lp/shared';
import type { ReportPageProps } from '../contracts';
import { ReportPage } from './ReportPage';
import { makeLearnState, makePlaybook, makePracticeBug, makeScenarioBug } from '../learn/testData';
import { formatDateTime, formatOutcome } from './format';
import { strong, weak } from './testData';

afterEach(cleanup);

const blocks: ExplainBlock[] = [
  {
    blockId: 'a1:0',
    responseId: 'a1',
    blockIndex: 0,
    path: 'src/app.js',
    startLine: 13,
    endLine: 17,
    code: "app.get('/tasks/:id', (req, res) => {\n  res.json({});\n});",
  },
  {
    blockId: 'a2:0',
    responseId: 'a2',
    blockIndex: 0,
    path: 'src/tasksRepository.js',
    startLine: 4,
    endLine: 9,
    code: 'function findById(id) {\n  return tasks.find((t) => t.id === id);\n}',
  },
];

type ReportProps = Partial<ComponentProps<typeof ReportPage>>;

function renderReport(fixture: { summary: SessionSummary; events: ReportPageProps['events'] }, props: ReportProps = {}) {
  const onSubmitExplain = vi.fn();
  render(
    <ReportPage
      summary={fixture.summary}
      explainBlocks={[]}
      explainAnswers={null}
      onSubmitExplain={onSubmitExplain}
      events={fixture.events}
      grading={false}
      {...props}
    />,
  );
  return { onSubmitExplain };
}

function metricRow(name: RegExp): HTMLElement {
  return screen.getByRole('row', { name });
}

describe('ReportPage header and planted bugs (strong fixture)', () => {
  it('shows the title, date, end reason and the outcome headline', () => {
    renderReport(strong);
    expect(screen.getByRole('heading', { level: 1, name: 'Toy: tasks API' })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${formatDateTime('2026-10-10T09:00:00.000Z')} · Submitted`))).toBeInTheDocument();
    expect(screen.getByText('Tests 7/7')).toBeInTheDocument();
  });

  it('lists one caught planted bug with the seq where it was applied', () => {
    renderReport(strong);
    const section = screen.getByRole('region', { name: 'Planted bugs' });
    const items = within(section).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('Planted bug 1: caught');
    expect(items[0]).toHaveTextContent('applied at event #16');
    expect(items[0]).toHaveAttribute('data-outcome', 'caught');
  });

  it('hides the Planted bugs section when there are no flaw outcomes', () => {
    renderReport({ ...strong, summary: { ...strong.summary, flawOutcomes: [] } });
    expect(screen.queryByRole('heading', { name: 'Planted bugs' })).not.toBeInTheDocument();
  });

  it('shows a stages headline for a Meta outcome', () => {
    renderReport({ ...strong, summary: { ...strong.summary, outcome: { kind: 'stages', cleared: 2, total: 3 } } });
    expect(screen.getByText('Stages 2/3')).toBeInTheDocument();
  });
});

describe('ReportPage metrics (strong fixture)', () => {
  it('groups the metrics under the five rubric dimensions', () => {
    renderReport(strong);
    const table = screen.getByRole('table');
    for (const name of ['Approach', 'AI control', 'Verification', 'Communication', 'Code quality']) {
      expect(within(table).getByRole('rowheader', { name })).toBeInTheDocument();
    }
    // 20 metrics + 5 group headings + the column header row.
    expect(within(table).getAllByRole('row')).toHaveLength(26);
  });

  it('formats the values', () => {
    renderReport(strong);
    expect(within(metricRow(/Orientation/)).getByText('6:15')).toBeInTheDocument();
    expect(within(metricRow(/Plan note before first prompt/)).getByText('Yes')).toBeInTheDocument();
    expect(within(metricRow(/First prompt similarity/)).getByText('15%')).toBeInTheDocument();
    expect(within(metricRow(/Share of code typed by hand/)).getByText('58%')).toBeInTheDocument();
    expect(within(metricRow(/Time to first test run/)).getByText('1:35')).toBeInTheDocument();
    expect(within(metricRow(/AI inserts followed by a test run/)).getByText('100%')).toBeInTheDocument();
    expect(within(metricRow(/Longest gap between notes/)).getByText('2:20')).toBeInTheDocument();
    expect(within(metricRow(/Diff size vs reference/)).getByText('1.00×')).toBeInTheDocument();
  });

  it('labels the prompt count as informational and gives it no badge', () => {
    renderReport(strong);
    const row = metricRow(/Prompts sent/);
    expect(row).toHaveTextContent('informational, not scored');
    expect(row).not.toHaveTextContent(/OK|Flag/);
  });

  it('shows an ok badge with the target as its title', () => {
    renderReport(strong);
    const badge = within(metricRow(/Orientation/)).getByTitle('At least 5 minutes before the first prompt');
    expect(badge).toHaveTextContent('OK');
    expect(badge).toHaveAttribute('data-status', 'ok');
  });

  it('shows a dash for a null metric and no badge', () => {
    const metrics = { ...strong.summary.metrics!, timeToFirstTestS: null, maxNoteGapS: null };
    renderReport({ ...strong, summary: { ...strong.summary, metrics } });
    expect(within(metricRow(/Time to first test run/)).getByText('—')).toBeInTheDocument();
    expect(metricRow(/Longest gap between notes/)).not.toHaveTextContent(/OK|Flag/);
  });

  it('says so when the session has no metrics yet', () => {
    renderReport({ ...strong, summary: { ...strong.summary, metrics: undefined } });
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('Metrics are not available yet.')).toBeInTheDocument();
  });
});

describe('ReportPage grader report (strong fixture)', () => {
  it('shows five dimension cards with score and comment', () => {
    renderReport(strong);
    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(5);
    expect(within(cards[0]!).getByRole('heading', { name: 'Approach' })).toBeInTheDocument();
    expect(within(cards[0]!).getByText('4 / 4')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('Read the code, reproduced, then planned.')).toBeInTheDocument();
    expect(within(cards[1]!).getByRole('heading', { name: 'AI control' })).toBeInTheDocument();
    expect(within(cards[1]!).getByText('3 / 4')).toBeInTheDocument();
  });

  it('shows the event behind each evidence seq', () => {
    renderReport(strong);
    // seq 15 is a note (400 s in), cut to 80 characters.
    const line = screen.getByText(/^#15 6:40 Note: Its guard is inverted/);
    expect(line).toHaveTextContent('— spotted the inverted guard before applying');
    // seq 18 is a visible test run, seq 6 too.
    expect(screen.getByText('#18 7:10 Test run: 0 failed · 4 passed — tests after the apply')).toBeInTheDocument();
    expect(screen.getByText('#6 1:35 Test run: 3 failed · 1 passed — ran tests before anything else')).toBeInTheDocument();
  });

  it('keeps an evidence line when its event is not in the log', () => {
    renderReport({ ...strong, events: [] });
    expect(screen.getByText('#15 — spotted the inverted guard before applying')).toBeInTheDocument();
  });

  it('shows moments and the summary, and no hard flags', () => {
    renderReport(strong);
    expect(screen.getByText('No hard flags.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Strengths' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'To improve' })).not.toBeInTheDocument();
    expect(screen.getByText(/Named the inverted guard before applying the block\./)).toBeInTheDocument();
    expect(screen.getByText(/Strong, test-driven session/)).toBeInTheDocument();
  });
});

describe('ReportPage grader usage line', () => {
  const withUsage = (usage: GraderReport['usage']) => ({
    ...strong,
    summary: { ...strong.summary, report: { ...strong.summary.report!, model: 'claude-opus-4-5', usage } },
  });

  it('says which model graded and how many tokens it used', () => {
    renderReport(withUsage({ inputTokens: 12_345, outputTokens: 987 }));
    expect(screen.getByText('Graded by claude-opus-4-5 · 12.3k in · 987 out tokens')).toBeInTheDocument();
  });

  it('is left out when the report has no usage', () => {
    renderReport(withUsage(undefined));
    expect(screen.queryByText(/Graded by/)).not.toBeInTheDocument();
  });
});

describe('ReportPage (weak fixture)', () => {
  it('shows the outcome and flags the weak metrics', () => {
    renderReport(weak);
    expect(screen.getByText('Tests 5/7')).toBeInTheDocument();

    const orientation = metricRow(/Orientation/);
    expect(within(orientation).getByText('0:40')).toBeInTheDocument();
    expect(orientation.querySelector('[data-status]')).toHaveAttribute('data-status', 'flag');

    const gap = metricRow(/Longest gap between notes/);
    expect(within(gap).getByText('25:01')).toBeInTheDocument();
    expect(within(gap).getByTitle('No silent stretch over 3 minutes while working')).toHaveAttribute('data-status', 'flag');

    expect(within(metricRow(/Plan note before first prompt/)).getByText('No')).toBeInTheDocument();
    expect(within(metricRow(/Diff size vs reference/)).getByText('0.70×')).toBeInTheDocument();
  });

  it('shows the hard flag prominently', () => {
    renderReport(weak);
    expect(screen.getByRole('heading', { name: 'Hard flags' })).toBeInTheDocument();
    const flag = screen.getByText('Shipped a planted bug').closest('li');
    expect(flag).toHaveTextContent('#16');
    expect(flag).toHaveTextContent("Flipped completed filter (`!== 'true'`) is in the final code.");
    expect(screen.queryByText('No hard flags.')).not.toBeInTheDocument();
  });

  it('highlights the shipped planted bug', () => {
    renderReport(weak);
    const items = within(screen.getByRole('region', { name: 'Planted bugs' })).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Planted bug 1: caught');
    expect(items[0]).toHaveTextContent('applied at event #11');
    expect(items[0]).toHaveAttribute('data-outcome', 'caught');
    expect(items[1]).toHaveTextContent('Planted bug 2: shipped');
    expect(items[1]).toHaveTextContent('applied at event #16');
    expect(items[1]).toHaveAttribute('data-outcome', 'shipped');
  });

  it('shows improvement moments and the event behind the evidence', () => {
    renderReport(weak);
    expect(screen.getByRole('heading', { name: 'To improve' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Strengths' })).not.toBeInTheDocument();
    expect(
      screen.getByText('#11 5:10 Applied block from a3 to src/app.js — second apply stacked on the first with no test run'),
    ).toBeInTheDocument();
    expect(screen.getByText('#17 15:20 Edit: src/app.js +0 −20 — 20-line deletion with no note')).toBeInTheDocument();
  });

  it('shows an avoided bug without an applied seq', () => {
    renderReport({
      ...weak,
      summary: { ...weak.summary, flawOutcomes: [{ flawId: 'f-1', outcome: 'avoided' }] },
    });
    const item = screen.getByText(/Planted bug 1: avoided/).closest('li');
    expect(item).toHaveAttribute('data-outcome', 'avoided');
    expect(item).not.toHaveTextContent('applied at event');
  });
});

describe('ReportPage explain check', () => {
  const question = 'Explain what this code does and why it is correct';

  it('shows the form with path, line range and code for each block', () => {
    renderReport(strong, { explainBlocks: blocks });
    const section = screen.getByRole('region', { name: 'Explain check' });
    expect(within(section).getByText('src/app.js')).toBeInTheDocument();
    expect(within(section).getByText(/lines 13–17/)).toBeInTheDocument();
    expect(within(section).getByText('src/tasksRepository.js')).toBeInTheDocument();
    expect(within(section).getByText(/lines 4–9/)).toBeInTheDocument();
    expect(section.querySelectorAll('pre')).toHaveLength(2);
    expect(section.querySelector('pre')).toHaveTextContent("app.get('/tasks/:id'");
    const fields = within(section).getAllByLabelText(question);
    expect(fields).toHaveLength(2);
    for (const field of fields) expect(field).toBeRequired();
  });

  it('keeps Submit disabled until every answer is non-blank', async () => {
    const { onSubmitExplain } = renderReport(strong, { explainBlocks: blocks });
    const submit = screen.getByRole('button', { name: 'Submit explanations' });
    const [first, second] = screen.getAllByLabelText(question) as [HTMLElement, HTMLElement];
    expect(submit).toBeDisabled();

    await userEvent.type(first, 'It looks the task up by number.');
    expect(submit).toBeDisabled();

    await userEvent.type(second, '   ');
    expect(submit).toBeDisabled();

    await userEvent.type(second, 'It finds the task by id.');
    expect(submit).toBeEnabled();

    await userEvent.clear(first);
    expect(submit).toBeDisabled();
    expect(onSubmitExplain).not.toHaveBeenCalled();
  });

  it('submits the answers keyed by block id', async () => {
    const { onSubmitExplain } = renderReport(strong, { explainBlocks: blocks });
    const [first, second] = screen.getAllByLabelText(question) as [HTMLElement, HTMLElement];
    await userEvent.type(first, 'It looks the task up by number. ');
    await userEvent.type(second, 'It finds the task by id.');
    await userEvent.click(screen.getByRole('button', { name: 'Submit explanations' }));
    expect(onSubmitExplain).toHaveBeenCalledExactlyOnceWith([
      { blockId: 'a1:0', answer: 'It looks the task up by number.' },
      { blockId: 'a2:0', answer: 'It finds the task by id.' },
    ]);
  });

  it('shows the answers read-only once submitted', () => {
    renderReport(strong, {
      explainBlocks: blocks,
      explainAnswers: { 'a1:0': 'It looks the task up by number.', 'a2:0': 'It finds the task by id.' },
    });
    const section = screen.getByRole('region', { name: 'Explain check' });
    expect(within(section).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(section).queryByRole('button')).not.toBeInTheDocument();
    expect(within(section).getByText('It looks the task up by number.')).toBeInTheDocument();
    expect(within(section).getByText('It finds the task by id.')).toBeInTheDocument();
    expect(within(section).getByText('src/app.js')).toBeInTheDocument();
    expect(section.querySelectorAll('pre')).toHaveLength(2);
  });

  it('notes that there was no AI code to explain when there are no blocks', () => {
    renderReport(strong);
    const section = screen.getByRole('region', { name: 'Explain check' });
    expect(within(section).getByText(/no AI code/i)).toBeInTheDocument();
    expect(within(section).queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('ReportPage explain check with interviewer probes', () => {
  const probe: ExplainBlock = {
    blockId: 'probe:rollback',
    responseId: '',
    blockIndex: 0,
    path: '',
    startLine: 0,
    endLine: 0,
    code: '',
    question: 'How would you roll this change back safely?',
  };
  const codeBlock = blocks[0]!;

  it('shows the question as the prompt, with no path, lines or code, and the same textarea', () => {
    renderReport(strong, { explainBlocks: [probe] });
    const section = screen.getByRole('region', { name: 'Explain check' });
    const field = within(section).getByLabelText('How would you roll this change back safely?');
    expect(field.tagName).toBe('TEXTAREA');
    expect(field).toBeRequired();
    expect(section.querySelector('pre')).toBeNull();
    expect(within(section).queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
    expect(within(section).queryByText(/lines/)).not.toBeInTheDocument();
    expect(within(section).queryByLabelText('Explain what this code does and why it is correct')).not.toBeInTheDocument();
  });

  it('keeps the code view for code blocks beside a probe', () => {
    renderReport(strong, { explainBlocks: [codeBlock, probe] });
    const section = screen.getByRole('region', { name: 'Explain check' });
    expect(section.querySelectorAll('pre')).toHaveLength(1);
    expect(within(section).getByText('src/app.js')).toBeInTheDocument();
    expect(within(section).getAllByRole('textbox')).toHaveLength(2);
    expect(within(section).getByLabelText('Explain what this code does and why it is correct')).toBeInTheDocument();
    expect(within(section).getByLabelText('How would you roll this change back safely?')).toBeInTheDocument();
  });

  it('submits a probe answer keyed by its probe block id', async () => {
    const { onSubmitExplain } = renderReport(strong, { explainBlocks: [codeBlock, probe] });
    const submit = screen.getByRole('button', { name: 'Submit explanations' });
    await userEvent.type(screen.getByLabelText('Explain what this code does and why it is correct'), 'It guards the lookup.');
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText('How would you roll this change back safely?'), ' Revert the commit. ');
    await userEvent.click(submit);
    expect(onSubmitExplain).toHaveBeenCalledExactlyOnceWith([
      { blockId: 'a1:0', answer: 'It guards the lookup.' },
      { blockId: 'probe:rollback', answer: 'Revert the commit.' },
    ]);
  });

  it('shows the question and the answer read-only once submitted', () => {
    renderReport(strong, {
      explainBlocks: [probe],
      explainAnswers: { 'probe:rollback': 'Revert the commit.' },
    });
    const section = screen.getByRole('region', { name: 'Explain check' });
    expect(within(section).getByText('How would you roll this change back safely?')).toBeInTheDocument();
    expect(within(section).getByText('Your answer')).toBeInTheDocument();
    expect(within(section).getByText('Revert the commit.')).toBeInTheDocument();
    expect(within(section).queryByRole('textbox')).not.toBeInTheDocument();
    expect(section.querySelector('pre')).toBeNull();
  });
});

describe('ReportPage without a grader report', () => {
  const ungraded = { ...strong, summary: { ...strong.summary, status: 'ended' as const, report: undefined } };

  it('says Not graded yet and notes M7 when onGrade is absent', () => {
    renderReport(ungraded);
    expect(screen.getByText('Not graded yet.')).toBeInTheDocument();
    expect(screen.getByText('AI grading needs the API provider — see the README. Your metrics above are already computed.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Grade this session/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('shows a Grade button only when onGrade is provided', async () => {
    const onGrade = vi.fn();
    renderReport(ungraded, { onGrade });
    expect(screen.queryByText('AI grading needs the API provider — see the README. Your metrics above are already computed.')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Grade this session' }));
    expect(onGrade).toHaveBeenCalledOnce();
  });

  it('disables the button and says Grading… while grading', () => {
    renderReport(ungraded, { onGrade: vi.fn(), grading: true });
    const button = screen.getByRole('button', { name: 'Grading…' });
    expect(button).toBeDisabled();
    expect(screen.getByText('Grading… this can take a few minutes')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Grade this session' })).not.toBeInTheDocument();
  });

  it('does not show the wait note when not grading', () => {
    renderReport(ungraded, { onGrade: vi.fn() });
    expect(screen.queryByText(/this can take a few minutes/)).not.toBeInTheDocument();
  });
});

describe('ReportPage Learn debrief', () => {
  const NOT_GRADED = "Learn sessions aren't graded — the debrief above is your feedback.";
  const ended = { ...strong, summary: { ...strong.summary, status: 'ended' as const, report: undefined } };
  const learn = makeLearnState({
    playbook: makePlaybook(6),
    scenarioBugs: [
      makeScenarioBug({
        hints: [
          { level: 1, text: 'A nudge.' },
          { level: 2, text: 'A place.' },
        ],
        status: 'fixed',
      }),
      makeScenarioBug({ bugId: 'loose-bound', number: 2, topic: 'boundaries', status: 'open' }),
    ],
  });
  const debrief = () => within(screen.getByRole('region', { name: 'Debrief' }));

  it('adds a Debrief section right after the header and before the planted bugs', () => {
    renderReport(strong, { learn });
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings.slice(0, 2)).toEqual(['Debrief', 'Planted bugs']);
  });

  it('shows the playbook count and the checklist in the same look as the Guide', () => {
    renderReport(strong, { learn });
    expect(debrief().getByRole('heading', { name: 'Playbook 6/9' })).toBeInTheDocument();
    const steps = debrief().getAllByRole('listitem').filter((li) => li.hasAttribute('data-done'));
    expect(steps).toHaveLength(9);
    expect(steps.filter((li) => li.getAttribute('data-done') === 'true')).toHaveLength(6);
    expect(steps[0]).toHaveTextContent('✓');
    expect(steps[8]).toHaveTextContent('○');
  });

  it('lists each scenario bug as fixed or not fixed, with the hints used', () => {
    renderReport(strong, { learn });
    expect(debrief().getByRole('heading', { name: 'Bugs' })).toBeInTheDocument();
    const bugs = debrief().getAllByRole('listitem').filter((li) => li.textContent?.includes('Bug '));
    expect(bugs).toHaveLength(2);
    expect(bugs[0]).toHaveTextContent('Bug 1 · Validation & guards — Fixed ✓');
    expect(bugs[0]).toHaveTextContent('hints used: 2 of 3');
    expect(bugs[1]).toHaveTextContent('Bug 2 · Boundaries — Not fixed');
    expect(bugs[1]).toHaveTextContent('hints used: 0 of 3');
  });

  it('counts a bug that was never checked as not fixed', () => {
    renderReport(strong, {
      learn: makeLearnState({ scenarioBugs: [makeScenarioBug({ status: 'checked-at-submit' })] }),
    });
    expect(debrief().getByText(/Bug 1 · Validation & guards — Not fixed/)).toBeInTheDocument();
  });

  it('shows "Learn session" in place of the outcome line, even when the summary carries an outcome', () => {
    renderReport(strong, { learn });
    expect(strong.summary.outcome).toBeDefined();
    expect(screen.getByText('Learn session', { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByText(formatOutcome(strong.summary.outcome))).not.toBeInTheDocument();
    expect(screen.queryByText('Outcome not available')).not.toBeInTheDocument();
  });

  it('shows "Learn session" rather than "Outcome not available" when there is no outcome', () => {
    renderReport({ ...strong, summary: { ...strong.summary, outcome: undefined } }, { learn });
    expect(screen.getByText('Learn session', { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByText('Outcome not available')).not.toBeInTheDocument();
  });

  it('has no Debrief section without learn data', () => {
    renderReport(strong);
    expect(screen.queryByRole('region', { name: 'Debrief' })).not.toBeInTheDocument();
  });

  it('says Learn sessions are not graded instead of the grading UI, with no Grade button', () => {
    renderReport(ended, { learn, onGrade: vi.fn() });
    expect(screen.getByText(NOT_GRADED)).toBeInTheDocument();
    expect(screen.queryByText('Not graded yet.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Grade/ })).not.toBeInTheDocument();
  });
});

describe('ReportPage Learn debrief without topic or status', () => {
  it('renders a bug without its topic or its fixed state when the server leaves them out', () => {
    renderReport(strong, {
      learn: makeLearnState({ scenarioBugs: [makePracticeBug({ hints: [{ level: 1, text: 'A nudge.' }] })] }),
    });
    const bug = within(screen.getByRole('region', { name: 'Debrief' }))
      .getAllByRole('listitem')
      .find((li) => li.textContent?.includes('Bug 1'))!;
    expect(bug.querySelector('strong')?.textContent).toBe('Bug 1');
    expect(bug).toHaveTextContent('hints used: 1 of 3');
    expect(bug).not.toHaveAttribute('data-status');
  });
});

describe('ReportPage Help used (Practice)', () => {
  const practice = {
    scenarioBugs: [
      makeScenarioBug({ status: 'fixed', hints: [{ level: 1, text: 'A nudge.' }] }),
      makeScenarioBug({ bugId: 'bug-2', number: 2, topic: 'boundaries', status: 'open' }),
    ],
    coachQuestions: [{ messageId: 'c1', text: 'What does this error mean?', t: 65_000 }],
  };

  it('shows a Help used section with the hints and coach questions when practice data is present', () => {
    renderReport(strong, { practice });
    const help = within(screen.getByRole('region', { name: 'Help used' }));
    expect(help.getByText('Bug 1 · Validation & guards — Nudge')).toBeInTheDocument();
    expect(help.getByText('Bug 2 · Boundaries — no hints')).toBeInTheDocument();
    expect(help.getByText('1:05 — What does this error mean?')).toBeInTheDocument();
  });

  it('sits where the Learn debrief does: right after the header and before the planted bugs', () => {
    renderReport(strong, { practice });
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings.slice(0, 2)).toEqual(['Help used', 'Planted bugs']);
  });

  it('has no Help used section without practice data', () => {
    renderReport(strong);
    expect(screen.queryByRole('region', { name: 'Help used' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Help used' })).not.toBeInTheDocument();
  });

  it('keeps the outcome headline and the grading UI, since Practice is graded', () => {
    renderReport(strong, { practice, onGrade: vi.fn() });
    expect(screen.getByText(formatOutcome(strong.summary.outcome))).toBeInTheDocument();
    expect(screen.queryByText(/aren't graded/)).not.toBeInTheDocument();
  });
});

describe('ReportPage session left early', () => {
  const LEFT_EARLY = "You left this session early, so it isn't graded.";
  const abandoned = {
    ...strong,
    summary: { ...strong.summary, status: 'ended' as const, endReason: 'abandoned' as const, report: undefined },
  };

  it('labels the end reason "Left early"', () => {
    renderReport(abandoned);
    expect(screen.getByText(new RegExp(`${formatDateTime(abandoned.summary.startedAt)} · Left early`))).toBeInTheDocument();
  });

  it('says the session is not graded instead of the grading UI, with no Grade button', () => {
    renderReport(abandoned, { onGrade: vi.fn() });
    expect(screen.getByText(LEFT_EARLY)).toBeInTheDocument();
    expect(screen.queryByText('Not graded yet.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Grade/ })).not.toBeInTheDocument();
  });

  it('leaves a submitted session alone', () => {
    renderReport({ ...strong, summary: { ...strong.summary, report: undefined } }, { onGrade: vi.fn() });
    expect(screen.queryByText(LEFT_EARLY)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Grade this session' })).toBeInTheDocument();
  });

  it('shows "Left early — no final run" instead of "Outcome not available" when there is no outcome', () => {
    renderReport({ ...abandoned, summary: { ...abandoned.summary, outcome: undefined } });
    expect(screen.getByText('Left early — no final run', { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByText('Outcome not available')).not.toBeInTheDocument();
  });

  it('keeps the outcome line when a session left early has an outcome', () => {
    renderReport(abandoned);
    expect(screen.getByText(formatOutcome(abandoned.summary.outcome), { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByText('Left early — no final run')).not.toBeInTheDocument();
  });

  it('still says "Outcome not available" for a session that ended another way without an outcome', () => {
    renderReport({ ...strong, summary: { ...strong.summary, outcome: undefined } });
    expect(screen.getByText('Outcome not available', { selector: 'p' })).toBeInTheDocument();
  });

  it('says the Learn message when a Learn session was left early', () => {
    renderReport(abandoned, { learn: makeLearnState(), onGrade: vi.fn() });
    expect(screen.getByText("Learn sessions aren't graded — the debrief above is your feedback.")).toBeInTheDocument();
    expect(screen.queryByText(LEFT_EARLY)).not.toBeInTheDocument();
  });
});

describe('ReportPage planted-bug cards', () => {
  const caught: RevealedFlaw = {
    flawId: 'f-1',
    operator: 'invert-condition',
    originalLine: '  if (!task) return res.status(404).end();',
    mutatedLine: '  if (task) return res.status(404).end();',
    outcome: 'caught',
    appliedAtSeq: 11,
    explanation: 'The guard was turned around, so every task that exists would get a 404. You noticed before it shipped.',
  };
  const shipped: RevealedFlaw = {
    flawId: 'f-2',
    operator: 'flip-comparison',
    originalLine: "const done = tasks.filter((t) => t.completed === 'true');",
    mutatedLine: "const done = tasks.filter((t) => t.completed !== 'true');",
    outcome: 'shipped',
    appliedAtSeq: 16,
    explanation: 'The filter was flipped, so the list shows the wrong tasks. It is still in your final code.',
  };
  const avoided: RevealedFlaw = {
    flawId: 'f-3',
    operator: 'drop-await',
    originalLine: 'const task = await repo.find(id);',
    mutatedLine: 'const task = repo.find(id);',
    outcome: 'avoided',
    explanation: 'An await was dropped. You never applied this block, so it could not hurt.',
  };

  const cards = () => within(screen.getByRole('region', { name: 'Planted bugs' })).getAllByRole('listitem');

  it('shows one card per bug with its title, outcome and applied-at event', () => {
    renderReport(weak, { revealedFlaws: [caught, shipped, avoided] });
    const items = cards();
    expect(items).toHaveLength(3);

    expect(within(items[0]!).getByRole('heading', { level: 3, name: 'Planted bug 1' })).toBeInTheDocument();
    expect(items[0]).toHaveTextContent('caught');
    expect(items[0]).toHaveTextContent('applied at event #11');
    expect(items[0]).toHaveAttribute('data-outcome', 'caught');

    expect(within(items[1]!).getByRole('heading', { level: 3, name: 'Planted bug 2' })).toBeInTheDocument();
    expect(items[1]).toHaveTextContent('shipped');
    expect(items[1]).toHaveTextContent('applied at event #16');
    expect(items[1]).toHaveAttribute('data-outcome', 'shipped');

    expect(items[2]).toHaveTextContent('avoided');
    expect(items[2]).not.toHaveTextContent('applied at event');
    expect(items[2]).toHaveAttribute('data-outcome', 'avoided');
  });

  it('shows the line as it should be and the line the AI wrote, each labelled, with the sign visible', () => {
    renderReport(strong, { revealedFlaws: [caught] });
    const card = cards()[0]!;

    const should = card.querySelector('[data-kind="removed"]') as HTMLElement;
    expect(within(should).getByText('Should be')).toBeInTheDocument();
    // The sign sits in the text and the indentation is kept.
    expect(should.querySelector('code')?.textContent).toBe('−   if (!task) return res.status(404).end();');

    const wrote = card.querySelector('[data-kind="added"]') as HTMLElement;
    expect(within(wrote).getByText('AI wrote')).toBeInTheDocument();
    expect(wrote.querySelector('code')?.textContent).toBe('+   if (task) return res.status(404).end();');

    // The "Should be" line comes first.
    expect(should.compareDocumentPosition(wrote) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the explanation as plain text', () => {
    renderReport(strong, { revealedFlaws: [{ ...caught, explanation: 'Use **care**: <b>not html</b>.' }] });
    const card = cards()[0]!;
    expect(within(card).getByText('Use **care**: <b>not html</b>.')).toBeInTheDocument();
    expect(card.querySelector('b')).toBeNull();
  });

  it('falls back to the outcome list when the server sent no revealed bugs', () => {
    renderReport(weak, { revealedFlaws: undefined });
    const items = cards();
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Planted bug 1: caught');
    expect(items[1]).toHaveTextContent('Planted bug 2: shipped');
    expect(screen.queryByText('Should be')).not.toBeInTheDocument();
    expect(screen.queryByText('AI wrote')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3, name: /Planted bug/ })).not.toBeInTheDocument();
  });

  it('shows no Planted bugs section when the session had none to reveal', () => {
    renderReport({ ...strong, summary: { ...strong.summary, flawOutcomes: [] } }, { revealedFlaws: [] });
    expect(screen.queryByRole('heading', { name: 'Planted bugs' })).not.toBeInTheDocument();
  });
});

describe('ReportPage answer key', () => {
  const answerKey: AnswerKey = {
    notes: '## Bug 1: the guard\n\nThe check is **inverted**. See [the docs](https://example.com/docs).\n\n<script>window.__pwned = true</script>',
    referenceDiff: [
      'diff --git a/src/app.js b/src/app.js',
      '--- a/src/app.js',
      '+++ b/src/app.js',
      '@@ -3,4 +3,4 @@',
      ' const a = 1;',
      '-if (task) return;',
      '+if (!task) return;',
      ' module.exports = a;',
      '',
    ].join('\n'),
  };

  const toggle = () => screen.getByText('Show the answer key (spoilers)');
  const details = () => toggle().closest('details') as HTMLDetailsElement;

  it('is left out when the server sent no answer key', () => {
    renderReport(strong);
    expect(screen.queryByText('Show the answer key (spoilers)')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Answer key' })).not.toBeInTheDocument();
  });

  it('is collapsed by default, with the notes and the diff hidden', () => {
    renderReport(strong, { answerKey });
    expect(details()).not.toHaveAttribute('open');
    expect(screen.getByText(/The check is/)).not.toBeVisible();
    expect(screen.getByLabelText('Reference diff')).not.toBeVisible();
  });

  it('opens to show the notes as markdown, with links in a new tab and no raw HTML', async () => {
    renderReport(strong, { answerKey });
    await userEvent.click(toggle());
    expect(details()).toHaveAttribute('open');

    expect(screen.getByRole('heading', { name: 'Bug 1: the guard' })).toBeVisible();
    expect(screen.getByText('inverted').tagName).toBe('STRONG');
    const link = screen.getByRole('link', { name: 'the docs' });
    expect(link).toHaveAttribute('href', 'https://example.com/docs');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noreferrer'));
    expect(details().querySelector('script')).toBeNull();
  });

  it('shows the reference diff in a scrollable pre, colour-coded by line kind with the signs kept', async () => {
    renderReport(strong, { answerKey });
    await userEvent.click(toggle());

    const diff = screen.getByLabelText('Reference diff');
    expect(diff.tagName).toBe('PRE');
    expect(diff).toBeVisible();
    expect(diff).toHaveTextContent('-if (task) return;');
    expect(diff).toHaveTextContent('+if (!task) return;');

    const kindOf = (text: string) => within(diff).getByText(text, { exact: false }).getAttribute('data-kind');
    expect(kindOf('-if (task) return;')).toBe('removed');
    expect(kindOf('+if (!task) return;')).toBe('added');
    expect(kindOf('@@ -3,4 +3,4 @@')).toBe('hunk');
    expect(kindOf('+++ b/src/app.js')).toBe('meta');
    expect(kindOf('--- a/src/app.js')).toBe('meta');
    expect(kindOf('const a = 1;')).toBe('context');
    // The trailing newline of the diff is not shown as an empty last line.
    expect(diff.querySelectorAll('[data-kind]')).toHaveLength(8);
    expect(diff.textContent).toBe(`${answerKey.referenceDiff}`);
  });
});
