import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';

export interface DetachedCommand {
  command: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeoutMs: number;
  /** Per stream; only the tail is kept so a chatty test cannot exhaust memory. */
  maxBufferChars: number;
}

export interface DetachedResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  /** Set when the process could not be started at all. */
  spawnError?: Error;
}

/**
 * Runs still in flight, so a shutting-down server can kill them. POSIX: the pid is the process group's leader and
 * group id. Windows: the pid is the leader of the process tree (there are no groups).
 */
const liveGroups = new Set<number>();

/**
 * Windows only (there are no process groups): the leader of each run still in flight, and whether this module
 * has asked for it to be killed. Keyed by pid and removed when the run closes, so a pid the OS reuses later is
 * never killed.
 */
const winRuns = new Map<number, { child: ChildProcess; killRequested: boolean }>();

/**
 * Kills every in-flight run (POSIX: SIGKILLs its process group; Windows: kills its process tree).
 * Their runs still settle normally (signal SIGKILL).
 */
export function killAllDetached(): void {
  for (const pid of liveGroups) killGroup(pid);
}

/**
 * Runs a command so that a timeout can kill it together with everything it started.
 *
 * POSIX: the command is the leader of its own process group. On timeout the whole group is SIGKILLed, so
 * grandchildren (e.g. a test's spawned server) die too. When the run finishes for any reason the group is
 * SIGKILLed again, which reaps stragglers the leader left behind.
 *
 * Windows: there are no process groups, so the command is NOT detached and runs hidden. On timeout (or
 * killAllDetached) its whole process tree is killed with `taskkill /T /F`. There is no second kill after
 * the run closes: a child that is not detached is killed by the OS together with its Node parent, so nothing is
 * left to reap, and the pid may already belong to another process.
 *
 * On both platforms a run this module killed reports signal SIGKILL. Never rejects.
 */
export function runDetached(cmd: DetachedCommand): Promise<DetachedResult> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    let child;
    try {
      child = spawn(cmd.command, cmd.args, {
        cwd: cmd.cwd,
        env: cmd.env,
        detached: process.platform !== 'win32',
        ...(process.platform === 'win32' ? { windowsHide: true } : {}),
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({ stdout, stderr, exitCode: null, signal: null, timedOut, spawnError: err as Error });
      return;
    }
    if (child.pid !== undefined) {
      liveGroups.add(child.pid);
      if (process.platform === 'win32') winRuns.set(child.pid, { child, killRequested: false });
    }

    const keepTail = (s: string) => (s.length > 2 * cmd.maxBufferChars ? s.slice(-cmd.maxBufferChars) : s);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout = keepTail(stdout + chunk);
    });
    child.stderr.on('data', (chunk: string) => {
      stderr = keepTail(stderr + chunk);
    });

    const timer = setTimeout(() => {
      timedOut = true;
      killGroup(child.pid);
    }, cmd.timeoutMs);

    const finish = (exitCode: number | null, signal: NodeJS.Signals | null, spawnError?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      // Windows reports a killed tree as exit code 1, not as a signal: show the shape POSIX gives.
      const winKilled =
        process.platform === 'win32' &&
        !spawnError &&
        child.pid !== undefined &&
        winRuns.get(child.pid)?.killRequested === true;
      if (process.platform !== 'win32') {
        killGroup(child.pid); // the leader is gone by now; this only reaps descendants it left behind
      }
      if (child.pid !== undefined) {
        liveGroups.delete(child.pid);
        winRuns.delete(child.pid);
      }
      const result: DetachedResult = {
        stdout: stdout.slice(-cmd.maxBufferChars),
        stderr: stderr.slice(-cmd.maxBufferChars),
        exitCode: winKilled ? null : exitCode,
        signal: winKilled ? 'SIGKILL' : signal,
        timedOut,
      };
      if (spawnError) result.spawnError = spawnError;
      resolve(result);
    };

    child.on('error', (err) => finish(null, null, err));
    // 'close' (not 'exit') so all buffered output has been read.
    child.on('close', (code, signal) => finish(code, signal));
  });
}

function killGroup(pid: number | undefined): void {
  if (pid === undefined) return;
  if (process.platform === 'win32') {
    killTree(pid);
    return;
  }
  try {
    process.kill(-pid, 'SIGKILL'); // negative pid = the whole process group
  } catch {
    // ESRCH: the group already exited.
  }
}

/** Windows: kills the run's leader and all its descendants. Asynchronous; never throws. */
function killTree(pid: number): void {
  const run = winRuns.get(pid);
  if (!run) return; // not in flight (already closed): the pid may have been reused
  run.killRequested = true;

  // If taskkill cannot do it, at least kill the leader itself.
  let fallbackDone = false;
  const killLeader = () => {
    if (fallbackDone) return;
    fallbackDone = true;
    if (winRuns.get(pid) !== run) return; // the run has closed meanwhile
    try {
      run.child.kill();
    } catch {
      // already gone
    }
  };

  const systemRoot = process.env.SystemRoot ?? 'C:\\Windows';
  try {
    const taskkill = spawn(path.join(systemRoot, 'System32', 'taskkill.exe'), ['/T', '/F', '/PID', String(pid)], {
      stdio: 'ignore',
      windowsHide: true,
    });
    taskkill.on('error', killLeader); // without a listener an 'error' event would crash the server
    taskkill.on('close', (code) => {
      if (code !== 0) killLeader(); // e.g. 128: process not found
    });
  } catch {
    killLeader();
  }
}
