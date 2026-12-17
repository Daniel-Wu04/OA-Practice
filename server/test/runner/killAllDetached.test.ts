import os from 'node:os';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { killAllDetached, runDetached } from '../../src/runner/spawn';

afterEach(() => {
  vi.restoreAllMocks();
  killAllDetached(); // never leave the sleep running if an assertion failed
});

describe('killAllDetached', () => {
  it('SIGKILLs an in-flight detached run and forgets it once it settles', async () => {
    // Windows has no `sleep`: a Node process that idles for 30 s.
    const longRunning =
      process.platform === 'win32'
        ? { command: process.execPath, args: ['-e', 'setTimeout(() => {}, 30000)'] }
        : { command: 'sleep', args: ['30'] };
    const run = runDetached({
      ...longRunning,
      cwd: os.tmpdir(),
      env: process.env,
      timeoutMs: 60_000,
      maxBufferChars: 1000,
    });
    await new Promise((resolve) => setTimeout(resolve, 100));

    const started = Date.now();
    killAllDetached();
    const result = await run;

    expect(Date.now() - started).toBeLessThan(2000);
    expect(result.signal).toBe('SIGKILL');
    expect(result.timedOut).toBe(false);

    // The set is empty: another call has no group left to signal.
    // (On Windows this is trivially true: nothing there calls process.kill.)
    const kill = vi.spyOn(process, 'kill');
    killAllDetached();
    expect(kill).not.toHaveBeenCalled();
  });
});
