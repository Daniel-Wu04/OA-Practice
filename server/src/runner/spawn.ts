import { spawn } from 'node:child_process';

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

/** Process groups of runs still in flight (leader pid = group id), so a shutting-down server can kill them. */
const liveGroups = new Set<number>();

/** SIGKILLs every in-flight run's process group. Their runs still settle normally (signal SIGKILL). */
export function killAllDetached(): void {
  for (const pid of liveGroups) killGroup(pid);
}

/**
 * Runs a command as the leader of its own process group. On timeout the whole
 * group is SIGKILLed, so grandchildren (e.g. a test's spawned server) die too.
 * When the run finishes for any reason the group is SIGKILLed again, which reaps
 * stragglers the leader left behind. Never rejects.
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
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({ stdout, stderr, exitCode: null, signal: null, timedOut, spawnError: err as Error });
      return;
    }
    if (child.pid !== undefined) liveGroups.add(child.pid);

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
      killGroup(child.pid); // the leader is gone by now; this only reaps descendants it left behind
      if (child.pid !== undefined) liveGroups.delete(child.pid);
      const result: DetachedResult = {
        stdout: stdout.slice(-cmd.maxBufferChars),
        stderr: stderr.slice(-cmd.maxBufferChars),
        exitCode,
        signal,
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
  try {
    process.kill(-pid, 'SIGKILL'); // negative pid = the whole process group
  } catch {
    // ESRCH: the group already exited.
  }
}
