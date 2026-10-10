import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach } from 'vitest';
import { DEFAULT_SESSION_SETTINGS, type ClientEvent, type SessionSummary } from '@lp/shared';
import { createSessionStore, type SessionStore } from '../../src/sessions';

export const START = new Date('2026-10-10T12:00:00.000Z');

/** A fresh temp sessions dir and store per test, removed afterwards. */
export function useStore(): { dir: () => string; store: () => SessionStore } {
  let root = '';
  let store: SessionStore;
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'lp-sessions-'));
    store = createSessionStore(path.join(root, 'sessions'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });
  return { dir: () => path.join(root, 'sessions'), store: () => store };
}

export function createOne(store: SessionStore, now: Date = START): Promise<SessionSummary> {
  return store.create({
    scenarioId: 'toy',
    scenarioTitle: 'Toy scenario',
    profile: 'amazon-oa',
    timeLimitMinutes: 60,
    firstStageId: 'main',
    settings: DEFAULT_SESSION_SETTINGS,
    now,
  });
}

export function noteAt(text: string, at: string = '2026-10-10T12:00:05.000Z'): ClientEvent {
  return { type: 'note', text, at };
}
