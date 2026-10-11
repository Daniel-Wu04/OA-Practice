import fs from 'node:fs/promises';
import path from 'node:path';
import { isTopicId, SCENARIO_LAYOUT, type HintBug, type HintsFile } from '@lp/shared';
import { errorCode, errorMessage } from './fsutil';
import { KEBAB_CASE } from './manifest';

export type HintsParseResult = { ok: true; hints: HintsFile } | { ok: false; problem: string };
export type HintsFileResult = { present: false } | { present: true; result: HintsParseResult };

const fail = (problem: string): HintsParseResult => ({ ok: false, problem });

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function text(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() !== '' ? v : undefined;
}

/**
 * Hand-written check of a parsed `hints.json` (docs/contracts.md → Scenario folders). On success the
 * returned file is a clean copy holding only the known fields. On failure `problem` names the first
 * failing bug and field.
 */
export function parseHints(json: unknown): HintsParseResult {
  if (!isRecord(json)) return fail('hints.json must be a JSON object.');
  if (json.schemaVersion !== 1) return fail('Field "schemaVersion" must be 1.');
  if (!Array.isArray(json.bugs) || json.bugs.length === 0) return fail('Field "bugs" must be a non-empty array.');

  const bugs: HintBug[] = [];
  const seen = new Set<string>();
  for (const [i, raw] of json.bugs.entries()) {
    const at = `bugs[${i}]`;
    if (!isRecord(raw)) return fail(`Field "${at}" must be an object.`);

    const id = text(raw.id);
    if (id === undefined) return fail(`Field "${at}.id" must be a non-empty string.`);
    if (!KEBAB_CASE.test(id)) {
      return fail(`Field "${at}.id" must be kebab-case (lowercase letters and digits joined by single hyphens), found "${id}".`);
    }
    if (seen.has(id)) return fail(`Field "${at}.id" duplicates the bug id "${id}".`);
    seen.add(id);
    const label = `${at} ("${id}")`;

    const topic = raw.topic;
    if (!isTopicId(topic)) return fail(`Field "topic" of ${label} must be a topic id (found ${JSON.stringify(topic)}).`);
    if (topic === 'workflow') return fail(`Field "topic" of ${label} must be a bug topic, not "workflow".`);

    const hints = raw.hints;
    if (!Array.isArray(hints) || hints.length !== 3) {
      return fail(`Field "hints" of ${label} must be an array of exactly 3 strings (nudge, where, fix).`);
    }
    for (const [level, hint] of hints.entries()) {
      if (text(hint) === undefined) return fail(`Field "hints[${level}]" of ${label} must be a non-empty string.`);
    }

    const tests = raw.tests;
    if (!Array.isArray(tests) || tests.length === 0) return fail(`Field "tests" of ${label} must be a non-empty array of test ids.`);
    const seenTests = new Set<string>();
    for (const t of tests) {
      const testId = text(t);
      if (testId === undefined) return fail(`Field "tests" of ${label} must hold only non-empty strings.`);
      if (seenTests.has(testId)) return fail(`Field "tests" of ${label} has a duplicate test id "${testId}".`);
      seenTests.add(testId);
    }

    bugs.push({ id, topic, hints: [hints[0], hints[1], hints[2]] as [string, string, string], tests: tests as string[] });
  }

  return { ok: true, hints: { schemaVersion: 1, bugs } };
}

/** Reads `<scenarioDir>/hints.json`. A missing file is `{ present: false }`; anything else is parsed. */
export async function readHintsFile(scenarioDir: string): Promise<HintsFileResult> {
  const file = SCENARIO_LAYOUT.hints;
  let raw: string;
  try {
    raw = await fs.readFile(path.join(path.resolve(scenarioDir), file), 'utf8');
  } catch (err) {
    if (errorCode(err) === 'ENOENT') return { present: false };
    return { present: true, result: fail(`${file} could not be read: ${errorMessage(err)}`) };
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (err) {
    return { present: true, result: fail(`${file} is not valid JSON: ${errorMessage(err)}`) };
  }
  return { present: true, result: parseHints(json) };
}
