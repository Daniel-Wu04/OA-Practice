import { isTopicId, type ProfileId, type ScenarioKind, type ScenarioManifest, type StageSpec, type TopicId } from '@lp/shared';

export type ParseResult = { ok: true; manifest: ScenarioManifest } | { ok: false; problem: string };

export const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PROFILES: readonly ProfileId[] = ['amazon-oa', 'meta'];

const fail = (problem: string): ParseResult => ({ ok: false, problem });

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function text(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() !== '' ? v : undefined;
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

/**
 * Hand-written check of a parsed `scenario.json`. On success the returned manifest is a clean
 * copy holding only the known fields. On failure `problem` names the first failing field.
 */
export function parseManifest(json: unknown, folderName: string): ParseResult {
  if (!isRecord(json)) return fail('The manifest must be a JSON object.');
  const m = json;

  if (m.schemaVersion !== 1) return fail('Field "schemaVersion" must be 1.');

  const id = text(m.id);
  if (id === undefined) return fail('Field "id" must be a non-empty string.');
  if (id !== folderName) return fail(`Field "id" must equal the folder name "${folderName}" (found "${id}").`);
  if (!KEBAB_CASE.test(id)) {
    return fail('Field "id" must be kebab-case (lowercase letters and digits joined by single hyphens).');
  }

  const title = text(m.title);
  if (title === undefined) return fail('Field "title" must be a non-empty string.');

  const profile = PROFILES.find((p) => p === m.profile);
  if (profile === undefined) return fail('Field "profile" must be "amazon-oa" or "meta".');

  const summary = text(m.summary);
  if (summary === undefined) return fail('Field "summary" must be a non-empty string.');

  const minutes = m.timeLimitMinutes;
  if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes <= 0) {
    return fail('Field "timeLimitMinutes" must be a positive integer.');
  }

  if (m.language !== 'javascript') return fail('Field "language" must be "javascript".');
  if (m.testRunner !== 'jest') return fail('Field "testRunner" must be "jest".');

  const taskFile = text(m.taskFile);
  if (taskFile === undefined) return fail('Field "taskFile" must be a non-empty string.');

  if (!isStringArray(m.readOnlyPaths)) return fail('Field "readOnlyPaths" must be an array of strings.');
  if (!isStringArray(m.visibleTestPaths)) return fail('Field "visibleTestPaths" must be an array of strings.');

  if (!Array.isArray(m.stages) || m.stages.length === 0) {
    return fail('Field "stages" must be a non-empty array.');
  }
  if (profile === 'amazon-oa' && m.stages.length !== 1) {
    return fail('Field "stages" must hold exactly one stage for the amazon-oa profile.');
  }
  const stages: StageSpec[] = [];
  for (const [i, raw] of m.stages.entries()) {
    const at = `stages[${i}]`;
    if (!isRecord(raw)) return fail(`Field "${at}" must be an object.`);
    const stageId = text(raw.id);
    if (stageId === undefined) return fail(`Field "${at}.id" must be a non-empty string.`);
    const stageTitle = text(raw.title);
    if (stageTitle === undefined) return fail(`Field "${at}.title" must be a non-empty string.`);
    const description = text(raw.description);
    if (description === undefined) return fail(`Field "${at}.description" must be a non-empty string.`);
    if (typeof raw.aiAllowed !== 'boolean') return fail(`Field "${at}.aiAllowed" must be a boolean.`);
    const stage: StageSpec = { id: stageId, title: stageTitle, description, aiAllowed: raw.aiAllowed };
    if (raw.gateTests !== undefined) {
      if (!isStringArray(raw.gateTests)) return fail(`Field "${at}.gateTests" must be an array of strings.`);
      stage.gateTests = raw.gateTests;
    }
    stages.push(stage);
  }

  const createdAt = text(m.createdAt);
  if (createdAt === undefined) return fail('Field "createdAt" must be a non-empty string.');
  const author = text(m.author);
  if (author === undefined) return fail('Field "author" must be a non-empty string.');

  let kind: ScenarioKind = 'practice';
  if (m.kind !== undefined) {
    if (m.kind !== 'learning' && m.kind !== 'practice') return fail('Field "kind" must be "learning" or "practice".');
    kind = m.kind;
  }

  const topics: TopicId[] = [];
  if (m.topics !== undefined) {
    if (!isStringArray(m.topics)) return fail('Field "topics" must be an array of strings.');
    for (const raw of m.topics) {
      if (!isTopicId(raw)) return fail(`Field "topics" has an unknown topic "${raw}".`);
      if (topics.includes(raw)) return fail(`Field "topics" has a duplicate topic "${raw}".`);
      topics.push(raw);
    }
  }
  if (kind === 'learning' && topics.length === 0) return fail('A learning scenario must list at least one topic.');

  return {
    ok: true,
    manifest: {
      schemaVersion: 1,
      id,
      title,
      profile,
      summary,
      timeLimitMinutes: minutes,
      language: 'javascript',
      testRunner: 'jest',
      taskFile,
      readOnlyPaths: m.readOnlyPaths,
      visibleTestPaths: m.visibleTestPaths,
      stages,
      createdAt,
      author,
      kind,
      topics,
    },
  };
}
