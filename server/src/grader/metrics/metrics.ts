import { diffLines } from 'diff';
import {
  LARGE_DELETION_LINES,
  LARGE_DELETION_NOTE_WINDOW_S,
  NOTE_BEFORE_PROMPT_WINDOW_S,
  PLAN_NOTE_MIN_WORDS,
  REPROMPT_SIMILARITY,
  type ComputedMetrics,
  type MetricsInput,
  type SessionEvent,
} from '@lp/shared';
import {
  aiInserts,
  isActiveWork,
  isVisibleTestRun,
  matchesPaths,
  ofType,
  sessionBounds,
  sortEvents,
} from './sessionEvents';
import { jaccard, lines, mentionsIdentifier, repoIdentifiers, trimmedLineSet, wordCount } from './text';

/**
 * The rule behind "prompts naming repo files or functions" (`promptIdentifierShare`): a prompt counts when its
 * text names a starter file path or a name declared in the starter. Also ticks the Learn playbook's
 * "Ask a scoped question" step.
 */
export function promptNamesRepo(starterFiles: Record<string, string>): (text: string) => boolean {
  const ids = repoIdentifiers(starterFiles);
  return (text) => mentionsIdentifier(text, ids);
}

const ratio = (numerator: number, denominator: number): number | null =>
  denominator === 0 ? null : numerator / denominator;

const seconds = (ms: number): number => ms / 1000;

/** Pure function of the input; definitions are the doc comments in shared/src/metrics.ts. */
export function computeMetrics(input: MetricsInput): ComputedMetrics {
  const events = sortEvents(input.events);
  const { startT, endT } = sessionBounds(events);
  const inserts = aiInserts(events);

  const prompts = ofType(events, 'ai_prompt');
  const notes = ofType(events, 'note');
  const edits = ofType(events, 'file_edit');
  const visibleRuns = events.filter(isVisibleTestRun);

  const indexOf = (event: SessionEvent): number => events.indexOf(event);
  const firstPrompt = prompts[0];
  const firstPromptIndex = firstPrompt ? indexOf(firstPrompt) : events.length;

  // ---- Approach ----
  const beforeFirstPrompt = events.slice(0, firstPromptIndex);
  const firstEditIndex = edits[0] ? indexOf(edits[0]) : events.length;
  // Plan note window: before the first prompt; with no prompts, before the first file_edit.
  const planWindow = events.slice(0, firstPrompt ? firstPromptIndex : firstEditIndex);
  const planNoteBeforeFirstPrompt = planWindow.some(
    (event) => event.type === 'note' && wordCount(event.text) >= PLAN_NOTE_MIN_WORDS,
  );

  // ---- Control over the AI ----
  const typedLines = edits.reduce((sum, edit) => sum + edit.added, 0);
  const insertedLines = inserts.reduce((sum, insert) => sum + lines(insert.text).length, 0);
  const namesRepo = promptNamesRepo(input.starterFiles);

  // ---- Verification ----
  const testAfterApply = inserts.filter((insert, k) => {
    const next = inserts[k + 1]?.index ?? events.length;
    return events.slice(insert.index + 1, next).some(isVisibleTestRun);
  }).length;
  const unverifiedStacks = inserts.filter((insert, k) => {
    const previous = inserts[k - 1];
    return previous !== undefined && !events.slice(previous.index + 1, insert.index).some(isVisibleTestRun);
  }).length;

  // ---- Communication ----
  const noteIndexes = notes.map(indexOf);
  const promptIndexes = prompts.map(indexOf);
  const noteBeforePrompt = prompts.filter((prompt, k) => {
    const previousIndex = promptIndexes[k - 1] ?? -1;
    return notes.some((note, n) => {
      const noteIndex = noteIndexes[n]!;
      return noteIndex > previousIndex && noteIndex < promptIndexes[k]! && prompt.t - note.t <= NOTE_BEFORE_PROMPT_WINDOW_S * 1000;
    });
  }).length;
  const unexplainedLargeDeletions = edits.filter(
    (edit) =>
      edit.removed >= LARGE_DELETION_LINES &&
      !notes.some((note) => Math.abs(note.t - edit.t) <= LARGE_DELETION_NOTE_WINDOW_S * 1000),
  ).length;

  // ---- Code quality ----
  let insertedNonBlank = 0;
  let insertedChanged = 0;
  for (const insert of inserts) {
    const finalLines = trimmedLineSet(input.finalFiles[insert.path] ?? '');
    for (const line of lines(insert.text)) {
      const trimmed = line.trim();
      if (trimmed === '') continue;
      insertedNonBlank += 1;
      if (!finalLines.has(trimmed)) insertedChanged += 1;
    }
  }

  const referenceChange = changedLines(input.starterFiles, input.referenceFiles);

  return {
    orientationS: firstPrompt ? seconds(firstPrompt.t - startT) : null,
    testsBeforeFirstPrompt: beforeFirstPrompt.filter(isVisibleTestRun).length,
    planNoteBeforeFirstPrompt,
    firstPromptTaskSimilarity: firstPrompt ? jaccard(firstPrompt.text, input.taskText) : null,

    promptCount: prompts.length,
    repromptRuns: countRepromptRuns(events),
    manualEditShare: ratio(typedLines, typedLines + insertedLines),
    promptIdentifierShare: ratio(prompts.filter((prompt) => namesRepo(prompt.text)).length, prompts.length),

    testRunCount: visibleRuns.length,
    timeToFirstTestS: visibleRuns[0] ? seconds(visibleRuns[0].t - startT) : null,
    testAfterApplyRate: ratio(testAfterApply, inserts.length),
    unverifiedStacks,
    testAssertionsRemoved: Math.max(
      0,
      countAssertions(input.starterFiles, input.manifest.visibleTestPaths) -
        countAssertions(input.finalFiles, input.manifest.visibleTestPaths),
    ),
    readOnlyViolations: ofType(events, 'readonly_violation').length + changedReadOnlyFiles(input),

    noteCount: notes.length,
    maxNoteGapS: maxNoteGap(events, notes.map((note) => note.t), startT, endT),
    notesBeforePromptShare: ratio(noteBeforePrompt, prompts.length),
    unexplainedLargeDeletions,

    appliedLinesChangedShare: ratio(insertedChanged, insertedNonBlank),
    diffSizeVsReference: ratio(changedLines(input.starterFiles, input.finalFiles), referenceChange),
  };
}

/** Maximal runs of >= 2 consecutive prompts, each adjacent pair similar and with no work between them. */
function countRepromptRuns(events: readonly SessionEvent[]): number {
  const promptIndexes: number[] = [];
  events.forEach((event, i) => {
    if (event.type === 'ai_prompt') promptIndexes.push(i);
  });
  let runs = 0;
  let inRun = false;
  for (let k = 1; k < promptIndexes.length; k += 1) {
    const from = promptIndexes[k - 1]!;
    const to = promptIndexes[k]!;
    const a = events[from]!;
    const b = events[to]!;
    const linked =
      a.type === 'ai_prompt' &&
      b.type === 'ai_prompt' &&
      jaccard(a.text, b.text) >= REPROMPT_SIMILARITY &&
      !events.slice(from + 1, to).some(breaksReprompt);
    if (linked && !inRun) runs += 1;
    inRun = linked;
  }
  return runs;
}

function breaksReprompt(event: SessionEvent): boolean {
  return (
    event.type === 'file_edit' ||
    event.type === 'apply' ||
    event.type === 'paste' ||
    event.type === 'revert' ||
    isVisibleTestRun(event)
  );
}

/** `expect(` occurrences across the visible-test files of `files`. */
function countAssertions(files: Record<string, string>, visibleTestPaths: readonly string[]): number {
  let count = 0;
  for (const [path, content] of Object.entries(files)) {
    if (matchesPaths(path, visibleTestPaths)) count += content.split('expect(').length - 1;
  }
  return count;
}

/** Read-only files whose final content differs from the starter (absent counts as different). */
function changedReadOnlyFiles(input: MetricsInput): number {
  const paths = new Set([...Object.keys(input.starterFiles), ...Object.keys(input.finalFiles)]);
  let changed = 0;
  for (const path of paths) {
    if (matchesPaths(path, input.manifest.readOnlyPaths) && input.starterFiles[path] !== input.finalFiles[path]) changed += 1;
  }
  return changed;
}

/** Longest boundary interval (session start, notes, session end) that contains active work. */
function maxNoteGap(events: readonly SessionEvent[], noteTimes: number[], startT: number, endT: number): number | null {
  const activeTimes = events.filter(isActiveWork).map((event) => event.t);
  if (activeTimes.length === 0) return null;
  const boundaries = [startT, ...noteTimes, endT].sort((a, b) => a - b);
  let longest = 0;
  for (let i = 0; i + 1 < boundaries.length; i += 1) {
    const from = boundaries[i]!;
    const to = boundaries[i + 1]!;
    if (activeTimes.some((t) => t >= from && t <= to)) longest = Math.max(longest, to - from);
  }
  return seconds(longest);
}

/** Added + removed lines (jsdiff diffLines) over the union of paths; a missing file counts as ''. */
function changedLines(from: Record<string, string>, to: Record<string, string>): number {
  let total = 0;
  for (const path of new Set([...Object.keys(from), ...Object.keys(to)])) {
    for (const change of diffLines(from[path] ?? '', to[path] ?? '')) {
      if (change.added || change.removed) total += change.count;
    }
  }
  return total;
}
