import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installShutdown, processIsAlive, type ShutdownDeps } from '../src/lifecycle';

/** Fakes for every dependency; `calls` records the order of the side effects. */
function setup(overrides: Partial<ShutdownDeps> = {}) {
  const calls: string[] = [];
  let closeCallback: ((err?: Error) => void) | undefined;
  const server = {
    close: vi.fn((cb: (err?: Error) => void) => {
      calls.push('close');
      closeCallback = cb;
    }),
  };
  const killChildren = vi.fn(() => {
    calls.push('killChildren');
  });
  const exit = vi.fn((code: number) => {
    calls.push(`exit:${code}`);
  });
  const log = vi.fn();
  const signals = new EventEmitter();
  const handle = installShutdown({ server, killChildren, exit, log, signals, ...overrides });
  return { calls, server, killChildren, exit, log, signals, handle, finishClose: () => closeCallback?.() };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('installShutdown: signals', () => {
  it('SIGTERM shuts down once even if it arrives twice', () => {
    const { signals, killChildren, server, log, handle } = setup();
    signals.emit('SIGTERM');
    signals.emit('SIGTERM');
    expect(killChildren).toHaveBeenCalledTimes(1);
    expect(server.close).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('Shutting down (SIGTERM)');
    handle.dispose();
  });

  it('SIGINT shuts down too', () => {
    const { signals, killChildren, server, handle } = setup();
    signals.emit('SIGINT');
    expect(killChildren).toHaveBeenCalledTimes(1);
    expect(server.close).toHaveBeenCalledTimes(1);
    handle.dispose();
  });

  it('kills the children before closing the server, and exits 0 only after close finishes', () => {
    const { signals, calls, exit, finishClose } = setup();
    signals.emit('SIGTERM');
    expect(calls).toEqual(['killChildren', 'close']);
    expect(exit).not.toHaveBeenCalled();
    finishClose();
    expect(calls).toEqual(['killChildren', 'close', 'exit:0']);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('force-exits with 0 after forceExitMs when close never calls back, and only once', () => {
    const { signals, exit, finishClose } = setup({ forceExitMs: 3000 });
    signals.emit('SIGTERM');
    vi.advanceTimersByTime(2999);
    expect(exit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
    finishClose(); // a late close callback must not exit again
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('defaults forceExitMs to 3000', () => {
    const { handle, exit } = setup();
    handle.shutdown('test');
    vi.advanceTimersByTime(2999);
    expect(exit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('the force-exit timer does not keep the process alive (unref)', () => {
    vi.useRealTimers();
    const spy = vi.spyOn(globalThis, 'setTimeout');
    const { handle } = setup({ forceExitMs: 60_000 });
    handle.shutdown('test');
    const timer = spy.mock.results.at(-1)?.value as NodeJS.Timeout;
    expect(timer.hasRef()).toBe(false);
    handle.dispose();
  });
});

describe('installShutdown: parent watchdog', () => {
  it('starts no interval without a parentPid', () => {
    const { handle } = setup();
    expect(vi.getTimerCount()).toBe(0);
    handle.dispose();
  });

  it('checks the parent once at install time', () => {
    const isAlive = vi.fn(() => true);
    const { handle, killChildren } = setup({ parentPid: 4242, isAlive });
    expect(isAlive).toHaveBeenCalledTimes(1);
    expect(isAlive).toHaveBeenCalledWith(4242);
    expect(killChildren).not.toHaveBeenCalled();
    handle.dispose();
  });

  it('shuts down at install time when the parent is already gone', () => {
    const { killChildren, server, log, handle } = setup({ parentPid: 4242, isAlive: () => false });
    expect(killChildren).toHaveBeenCalledTimes(1);
    expect(server.close).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('Shutting down (parent process 4242 exited)');
    handle.dispose();
  });

  it('shuts down when isAlive turns false, and not before', () => {
    let alive = true;
    const isAlive = vi.fn(() => alive);
    const { killChildren, server, handle } = setup({ parentPid: 4242, isAlive, intervalMs: 1000 });
    vi.advanceTimersByTime(5000);
    expect(isAlive).toHaveBeenCalledTimes(6); // once at install + every second
    expect(killChildren).not.toHaveBeenCalled();
    alive = false;
    vi.advanceTimersByTime(999);
    expect(killChildren).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(killChildren).toHaveBeenCalledTimes(1);
    expect(server.close).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000); // the watchdog stops after shutting down
    expect(isAlive).toHaveBeenCalledTimes(7);
    handle.dispose();
  });

  it('defaults intervalMs to 1000', () => {
    const isAlive = vi.fn(() => true);
    const { handle } = setup({ parentPid: 4242, isAlive });
    vi.advanceTimersByTime(999);
    expect(isAlive).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(isAlive).toHaveBeenCalledTimes(2);
    handle.dispose();
  });

  it('the watchdog does not keep the process alive (unref)', () => {
    vi.useRealTimers();
    const spy = vi.spyOn(globalThis, 'setInterval');
    const { handle } = setup({ parentPid: 4242, isAlive: () => true });
    const timer = spy.mock.results.at(-1)?.value as NodeJS.Timeout;
    expect(timer.hasRef()).toBe(false);
    handle.dispose();
  });

  it('dispose clears the watchdog', () => {
    const isAlive = vi.fn(() => true);
    const { handle } = setup({ parentPid: 4242, isAlive });
    handle.dispose();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(isAlive).toHaveBeenCalledTimes(1);
  });
});

describe('processIsAlive', () => {
  const failingKill = (code: string) => () => {
    throw Object.assign(new Error(code), { code });
  };

  it('is true when signal 0 succeeds', () => {
    const kill = vi.fn(() => true);
    expect(processIsAlive(4242, kill)).toBe(true);
    expect(kill).toHaveBeenCalledWith(4242, 0);
  });

  it('is false on ESRCH (no such process)', () => {
    expect(processIsAlive(4242, failingKill('ESRCH'))).toBe(false);
  });

  it('is true on EPERM (the process exists but belongs to someone else)', () => {
    expect(processIsAlive(4242, failingKill('EPERM'))).toBe(true);
  });

  it('with the real process.kill: this process is alive, an exited one is not', () => {
    vi.useRealTimers();
    expect(processIsAlive(process.pid)).toBe(true);
    // launchd/init: EPERM for a normal user, still "alive". Windows has no pid 1; pid 4 (System) gives EPERM too.
    expect(processIsAlive(process.platform === 'win32' ? 4 : 1)).toBe(true);
    const exited =
      process.platform === 'win32' ? spawnSync(process.execPath, ['-e', '']) : spawnSync('true');
    expect(exited.pid).toBeGreaterThan(1);
    expect(processIsAlive(exited.pid)).toBe(false);
  });
});
