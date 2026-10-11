import { conflict } from './errors';

// Running tasks per owner (the app's services) and key, e.g. `tests:<sessionId>`.
const registries = new WeakMap<object, Map<string, Promise<unknown>>>();

function registry(owner: object): Map<string, Promise<unknown>> {
  let running = registries.get(owner);
  if (!running) {
    running = new Map();
    registries.set(owner, running);
  }
  return running;
}

function start<T>(running: Map<string, Promise<unknown>>, key: string, task: () => Promise<T>): Promise<T> {
  const promise = task().finally(() => running.delete(key));
  running.set(key, promise);
  return promise;
}

export function isRunning(owner: object, key: string): boolean {
  return registry(owner).has(key);
}

/** Runs `task` unless one with the same key is running; a second caller gets a 409 until it settles. */
export function exclusive<T>(owner: object, key: string, busyMessage: string, task: () => Promise<T>): Promise<T> {
  const running = registry(owner);
  if (running.has(key)) return Promise.reject(conflict(busyMessage));
  return start(running, key, task);
}

/** Joins the task already running under `key`, or starts it. */
export function once<T>(owner: object, key: string, task: () => Promise<T>): Promise<T> {
  const running = registry(owner);
  const existing = running.get(key);
  if (existing) return existing as Promise<T>;
  return start(running, key, task);
}

/** Resolves once the task under `key` (if any) has settled, whatever its outcome. */
export async function settled(owner: object, key: string): Promise<void> {
  await registry(owner)
    .get(key)
    ?.catch(() => undefined);
}

export const testsKey = (sessionId: string) => `tests:${sessionId}`;
export const juniorKey = (sessionId: string) => `junior:${sessionId}`;
export const endKey = (sessionId: string) => `end:${sessionId}`;
export const gradeKey = (sessionId: string) => `grade:${sessionId}`;
export const coachKey = (sessionId: string) => `coach:${sessionId}`;
export const hintKey = (sessionId: string) => `hint:${sessionId}`;
