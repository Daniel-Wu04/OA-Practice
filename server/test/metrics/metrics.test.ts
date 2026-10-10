import { describe, expect, it } from 'vitest';
import { computeMetrics } from '../../src/grader/metrics';
import { apply, edit, end, events, input, note, paste, prompt, revert, start, testRun, violation } from './builders';

const TEN_WORDS = 'one two three four five six seven eight nine ten';
const NINE_WORDS = 'one two three four five six seven eight nine';

// Pairwise-similar prompts (Jaccard 0.875) and a chain whose ends differ (adjacent 4/6, ends 3/7).
const SAME_A = 'fix the failing parser tests in the repo please';
const SAME_B = 'fix the failing parser tests in the repo again please';
const CHAIN = [
  'alpha bravo charlie delta echo',
  'bravo charlie delta echo foxtrot',
  'charlie delta echo foxtrot golf',
];

describe('session with no prompts', () => {
  const m = computeMetrics(input({ events: events(start(), testRun(10), testRun(20), testRun(25, 'final'), end(100)) }));

  it('has null prompt-derived values', () => {
    expect(m.orientationS).toBeNull();
    expect(m.firstPromptTaskSimilarity).toBeNull();
    expect(m.promptIdentifierShare).toBeNull();
    expect(m.notesBeforePromptShare).toBeNull();
    expect(m.promptCount).toBe(0);
    expect(m.repromptRuns).toBe(0);
  });

  it('counts every visible run (and not the final run) as before the first prompt', () => {
    expect(m.testsBeforeFirstPrompt).toBe(2);
    expect(m.testRunCount).toBe(2);
    expect(m.timeToFirstTestS).toBe(10);
  });

  it('plan note falls back to "before the first file_edit"', () => {
    const plan = (...specs: Parameters<typeof events>) => computeMetrics(input({ events: events(...specs) })).planNoteBeforeFirstPrompt;
    expect(plan(start(), note(5, TEN_WORDS), edit(10, 'src/a.js', 1), end(60))).toBe(true);
    expect(plan(start(), edit(10, 'src/a.js', 1), note(20, TEN_WORDS), end(60))).toBe(false);
    expect(plan(start(), note(5, NINE_WORDS), edit(10, 'src/a.js', 1), end(60))).toBe(false);
    // No file_edit either: any long note counts.
    expect(plan(start(), testRun(10), note(50, TEN_WORDS), end(60))).toBe(true);
    expect(plan(start(), testRun(10), end(60))).toBe(false);
  });
});

describe('approach metrics with prompts', () => {
  it('measures orientation and test runs before the first prompt, from session start', () => {
    const m = computeMetrics(
      input({
        taskText: 'Fix the failing parser tests',
        events: events(start(), testRun(30), testRun(60, 'final'), prompt(90, 'fix the parser'), testRun(120), end(200)),
      }),
    );
    expect(m.orientationS).toBe(90);
    expect(m.testsBeforeFirstPrompt).toBe(1);
    expect(m.timeToFirstTestS).toBe(30);
    expect(m.firstPromptTaskSimilarity).toBe(jaccardOf('fix the parser', 'Fix the failing parser tests'));
  });

  it('only a plan note before the first prompt counts', () => {
    const plan = (...specs: Parameters<typeof events>) => computeMetrics(input({ events: events(...specs) })).planNoteBeforeFirstPrompt;
    expect(plan(start(), note(5, TEN_WORDS), prompt(10, 'x'), end(60))).toBe(true);
    expect(plan(start(), note(15, TEN_WORDS), prompt(10, 'x'), end(60))).toBe(false);
    expect(plan(start(), note(5, NINE_WORDS), prompt(10, 'x'), end(60))).toBe(false);
  });
});

function jaccardOf(a: string, b: string): number {
  const ta = new Set(a.toLowerCase().split(/[^a-z0-9_]+/).filter((t) => t.length >= 3));
  const tb = new Set(b.toLowerCase().split(/[^a-z0-9_]+/).filter((t) => t.length >= 3));
  const shared = [...ta].filter((t) => tb.has(t)).length;
  return shared / (ta.size + tb.size - shared);
}

describe('event ordering', () => {
  it('sorts by t and breaks ties by seq, whatever order the array arrives in', () => {
    const evs = events(start(), testRun(10), prompt(10, 'x'), end(20));
    // testRun has the lower seq at the same t, so it comes before the prompt.
    expect(computeMetrics(input({ events: [...evs].reverse() })).testsBeforeFirstPrompt).toBe(1);
    const swapped = events(start(), prompt(10, 'x'), testRun(10), end(20));
    expect(computeMetrics(input({ events: [...swapped].reverse() })).testsBeforeFirstPrompt).toBe(0);
  });
});

describe('manual edit share and AI inserts', () => {
  it('has null ratios when there are no AI inserts', () => {
    const m = computeMetrics(input({ events: events(start(), edit(10, 'src/a.js', 3), testRun(20), end(30)) }));
    expect(m.testAfterApplyRate).toBeNull();
    expect(m.appliedLinesChangedShare).toBeNull();
    expect(m.unverifiedStacks).toBe(0);
    expect(m.manualEditShare).toBe(1);
    expect(computeMetrics(input({ events: events(start(), end(30)) })).manualEditShare).toBeNull();
    expect(computeMetrics(input({ events: events(start(), edit(5, 'src/a.js', 0, 4), end(30)) })).manualEditShare).toBeNull();
  });

  it('counts a matched paste as an AI insert and an unmatched paste as neither', () => {
    const m = computeMetrics(
      input({
        events: events(
          start(),
          edit(5, 'src/a.js', 3),
          paste(10, 'src/a.js', 'one();\ntwo();\nthree();', { responseId: 'a1', blockIndex: 0 }),
          paste(15, 'src/a.js', 'x();\ny();\nz();\nw();'),
          end(30),
        ),
      }),
    );
    expect(m.manualEditShare).toBe(3 / 6); // typed 3, AI-inserted 3 (the unmatched paste is ignored)
    expect(m.testAfterApplyRate).toBe(0); // one AI insert, no test after it
  });

  it('measures AI-inserted lines with Lines(): a trailing newline is not an extra line', () => {
    const m = computeMetrics(input({ events: events(start(), edit(5, 'a.js', 4), apply(10, 'a1', 0, 'a.js', 'x();\ny();\n'), end(30)) }));
    expect(m.manualEditShare).toBe(4 / 6);
  });

  it('testAfterApplyRate and unverifiedStacks follow visible runs between inserts; final runs do not count', () => {
    const m = computeMetrics(
      input({
        events: events(
          start(),
          apply(10, 'a1', 0, 'a.js', 'one();'),
          apply(20, 'a2', 0, 'a.js', 'two();'),
          testRun(30),
          apply(40, 'a3', 0, 'a.js', 'three();'),
          testRun(50, 'final'),
          end(60),
        ),
      }),
    );
    expect(m.testAfterApplyRate).toBe(1 / 3); // only a2 is followed by a visible run before the next insert
    expect(m.unverifiedStacks).toBe(1); // a2 stacked on a1; a3 follows a visible run
  });

  it('stacking a matched paste on an apply is an unverified stack', () => {
    const m = computeMetrics(
      input({ events: events(start(), apply(10, 'a1', 0, 'a.js', 'one();'), paste(20, 'a.js', 'two();', { responseId: 'a2', blockIndex: 0 }), end(30)) }),
    );
    expect(m.unverifiedStacks).toBe(1);
  });

  it('appliedLinesChangedShare ignores blank lines and compares trimmed text with the same file', () => {
    const m = computeMetrics(
      input({
        finalFiles: { 'a.js': 'one();\n    two();\nextra();\n', 'b.js': 'three();\n' },
        events: events(
          start(),
          apply(10, 'a1', 0, 'a.js', '  one();\n\ntwo();\nthree();'), // three() exists only in b.js
          apply(20, 'a2', 0, 'gone.js', 'four();'), // file missing from final
          end(30),
        ),
      }),
    );
    expect(m.appliedLinesChangedShare).toBe(2 / 4);
  });
});

describe('reprompt runs', () => {
  const runs = (...specs: Parameters<typeof events>) => computeMetrics(input({ events: events(start(), ...specs, end(1000)) })).repromptRuns;

  it('counts a pair of near-identical prompts once', () => {
    expect(runs(prompt(10, SAME_A), prompt(20, SAME_B))).toBe(1);
  });

  it('counts a run of three similar prompts once', () => {
    expect(runs(prompt(10, SAME_A), prompt(20, SAME_B), prompt(30, SAME_A))).toBe(1);
  });

  it('only needs adjacent pairs to be similar', () => {
    expect(runs(prompt(10, CHAIN[0]!), prompt(20, CHAIN[1]!), prompt(30, CHAIN[2]!))).toBe(1);
  });

  it('counts dissimilar prompts as no run', () => {
    expect(runs(prompt(10, 'alpha bravo charlie'), prompt(20, 'delta echo foxtrot'))).toBe(0);
  });

  it('is broken by a visible test run', () => {
    expect(runs(prompt(10, SAME_A), testRun(15), prompt(20, SAME_B))).toBe(0);
    // p1 ~ p2 stays a run; the test run separates p2 from p3, so p3 starts nothing.
    expect(runs(prompt(10, SAME_A), prompt(20, SAME_B), testRun(25), prompt(30, SAME_A))).toBe(1);
    // Two runs, split by the test run.
    expect(runs(prompt(10, SAME_A), prompt(20, SAME_B), testRun(25), prompt(30, SAME_A), prompt(40, SAME_B))).toBe(2);
  });

  it('is broken by edits, applies, pastes and reverts, but not by final runs, notes or responses', () => {
    expect(runs(prompt(10, SAME_A), edit(15, 'a.js', 1), prompt(20, SAME_B))).toBe(0);
    expect(runs(prompt(10, SAME_A), apply(15, 'a1', 0, 'a.js', 'x();'), prompt(20, SAME_B))).toBe(0);
    expect(runs(prompt(10, SAME_A), paste(15, 'a.js', 'x();'), prompt(20, SAME_B))).toBe(0);
    expect(runs(prompt(10, SAME_A), revert(15, 'a.js'), prompt(20, SAME_B))).toBe(0);
    expect(runs(prompt(10, SAME_A), testRun(15, 'final'), note(16), violation(17, 'README.md'), prompt(20, SAME_B))).toBe(1);
  });
});

describe('prompt identifiers', () => {
  it('counts prompts naming a starter path or declared name', () => {
    const m = computeMetrics(
      input({
        starterFiles: { 'src/app.js': 'function handleRequest() {}\n', 'src/util.js': 'const abc = 1;\n' },
        events: events(
          start(),
          prompt(10, 'what does handleRequest do'),
          prompt(20, 'see src/util.js'),
          prompt(30, 'handleRequestAsync?'),
          prompt(40, 'make it work'),
          end(100),
        ),
      }),
    );
    expect(m.promptIdentifierShare).toBe(2 / 4);
  });
});

describe('tests, assertions and read-only files', () => {
  it('counts removed assertions in visible-test files only', () => {
    const starterFiles = {
      'tests/a.test.js': "expect(a).toBe(1);\nexpect(b).toBe(2);\nexpect(c).toBe(3);\n",
      'src/x.js': 'expect(not a test)\n',
    };
    const metricsFor = (finalFiles: Record<string, string>) => computeMetrics(input({ starterFiles, finalFiles })).testAssertionsRemoved;
    expect(metricsFor({ ...starterFiles })).toBe(0);
    expect(metricsFor({ ...starterFiles, 'tests/a.test.js': 'expect(a).toBe(1);\n' })).toBe(2);
    expect(metricsFor({ ...starterFiles, 'src/x.js': '' })).toBe(0);
    // A deleted visible-test file loses all its assertions.
    const { 'tests/a.test.js': _deleted, ...withoutTests } = starterFiles;
    expect(metricsFor(withoutTests)).toBe(3);
  });

  it('never goes negative when assertions were added', () => {
    const starterFiles = { 'tests/a.test.js': 'expect(a)\n' };
    const finalFiles = { 'tests/a.test.js': 'expect(a)\nexpect(b)\nexpect(c)\n' };
    expect(computeMetrics(input({ starterFiles, finalFiles })).testAssertionsRemoved).toBe(0);
  });

  it('counts a read-only file that changed in the final code as a violation', () => {
    const starterFiles = { 'README.md': 'task', 'tests/a.test.js': 'expect(a)', 'src/a.js': 'a' };
    const violations = (finalFiles: Record<string, string>, ...specs: Parameters<typeof events>) =>
      computeMetrics(input({ starterFiles, finalFiles, events: events(start(), ...specs, end(60)) })).readOnlyViolations;

    expect(violations({ ...starterFiles })).toBe(0);
    expect(violations({ ...starterFiles, 'src/a.js': 'changed' })).toBe(0); // not read-only
    expect(violations({ ...starterFiles, 'README.md': 'edited' })).toBe(1);
    expect(violations({ ...starterFiles, 'README.md': 'edited', 'tests/a.test.js': 'weakened' })).toBe(2);
    expect(violations({ 'README.md': 'task', 'src/a.js': 'a' })).toBe(1); // a read-only file deleted
    expect(violations({ ...starterFiles, 'tests/new.test.js': 'added' })).toBe(1); // a new file under a read-only directory
  });

  it('adds readonly_violation events to the changed read-only files', () => {
    const starterFiles = { 'README.md': 'task' };
    const m = computeMetrics(
      input({
        starterFiles,
        finalFiles: { 'README.md': 'edited' },
        events: events(start(), violation(10, 'README.md'), violation(30, 'README.md'), end(60)),
      }),
    );
    expect(m.readOnlyViolations).toBe(3);
  });
});

describe('communication metrics', () => {
  it('maxNoteGapS is the longest note-bounded interval that contains active work', () => {
    const gap = (...specs: Parameters<typeof events>) => computeMetrics(input({ events: events(...specs) })).maxNoteGapS;
    // 0–100 has an edit (100 s); 100–400 has no active work and is ignored.
    expect(gap(start(), edit(50, 'a.js', 1), note(100), end(400))).toBe(100);
    // file_open, final runs and responses are not active work.
    expect(gap(start(), testRun(200, 'final'), end(400))).toBeNull();
    expect(gap(start(), end(400))).toBeNull();
    // Work in the later interval: 100–400.
    expect(gap(start(), edit(50, 'a.js', 1), note(100), testRun(300), end(400))).toBe(300);
    // Without a session_end, the last event closes the session.
    expect(gap(start(), edit(60, 'a.js', 1))).toBe(60);
    // No notes at all: the whole session.
    expect(gap(start(), prompt(10, 'x'), end(90))).toBe(90);
    // Notes split the session; the longest working interval wins.
    expect(gap(start(), edit(10, 'a.js', 1), note(30), edit(40, 'a.js', 1), note(140), edit(150, 'a.js', 1), end(200))).toBe(110);
  });

  it('has noteCount 0 and notesBeforePromptShare 0 when there are no notes', () => {
    const m = computeMetrics(input({ events: events(start(), prompt(10, 'x'), end(60)) }));
    expect(m.noteCount).toBe(0);
    expect(m.notesBeforePromptShare).toBe(0);
  });

  it('notesBeforePromptShare needs a note in the window, after the previous prompt', () => {
    const m = computeMetrics(
      input({
        events: events(
          start(),
          note(100),
          prompt(200, 'one'), // note 100 s before -> yes
          prompt(300, 'two'), // the only note precedes the previous prompt -> no
          note(381),
          prompt(500, 'three'), // note 119 s before -> yes
          note(579),
          prompt(700, 'four'), // note 121 s before -> no
          end(800),
        ),
      }),
    );
    expect(m.notesBeforePromptShare).toBe(2 / 4);
  });

  it('unexplainedLargeDeletions needs removed >= 10 and no note within +-60 s', () => {
    const count = (...specs: Parameters<typeof events>) => computeMetrics(input({ events: events(start(), ...specs, end(1000)) })).unexplainedLargeDeletions;
    expect(count(edit(100, 'a.js', 0, 10))).toBe(1);
    expect(count(edit(100, 'a.js', 0, 9))).toBe(0);
    expect(count(edit(100, 'a.js', 0, 12), note(40))).toBe(0); // 60 s before
    expect(count(edit(100, 'a.js', 0, 12), note(160))).toBe(0); // 60 s after
    expect(count(edit(100, 'a.js', 0, 12), note(39))).toBe(1);
    expect(count(edit(100, 'a.js', 0, 12), note(161))).toBe(1);
    expect(count(edit(100, 'a.js', 0, 12), edit(500, 'a.js', 0, 30), note(120))).toBe(1);
  });
});

describe('diffSizeVsReference', () => {
  const starterFiles = { 'a.js': 'l1\nl2\nl3\n', 'b.js': 'x\n' };
  const referenceFiles = { 'a.js': 'l1\nl2\nl3\n', 'b.js': 'x\ny\n' }; // one added line

  it('counts a deleted file in the final code toward the diff', () => {
    const m = computeMetrics(input({ starterFiles, referenceFiles, finalFiles: { 'b.js': 'x\n' } }));
    expect(m.diffSizeVsReference).toBe(3 / 1); // a.js removed: 3 lines; reference changed 1 line
  });

  it('counts added lines, removed lines and new files; a missing file counts as empty', () => {
    const m = computeMetrics(
      input({
        starterFiles,
        referenceFiles,
        finalFiles: { 'a.js': 'l1\nL2\nl3\n', 'b.js': 'x\n', 'new.js': 'n1\nn2\n' }, // 1 removed + 1 added + 2 new
      }),
    );
    expect(m.diffSizeVsReference).toBe(4 / 1);
  });

  it('is 1 when the final code equals the reference and null when the reference changed nothing', () => {
    expect(computeMetrics(input({ starterFiles, referenceFiles, finalFiles: referenceFiles })).diffSizeVsReference).toBe(1);
    expect(computeMetrics(input({ starterFiles, referenceFiles: starterFiles, finalFiles: starterFiles })).diffSizeVsReference).toBeNull();
  });
});
