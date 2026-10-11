/** What installShutdown needs; everything is injectable so tests can drive it with fakes and fake timers. */
export interface ShutdownDeps {
  server: { close(callback: (err?: Error) => void): void };
  /** Watch this process (the native app); shut down when it is gone. Unset: no watchdog. */
  parentPid?: number;
  /** How often the watchdog checks the parent. Default 1000 ms. */
  intervalMs?: number;
  /** Exit anyway if server.close hasn't finished by then (open connections). Default 3000 ms. */
  forceExitMs?: number;
  /** Kills the test runs still in flight (their own process groups would outlive the server). */
  killChildren: () => void;
  exit: (code: number) => void;
  isAlive?: (pid: number) => boolean;
  log?: (message: string) => void;
  signals?: { on(signal: NodeJS.Signals, listener: () => void): unknown };
}

export interface ShutdownHandle {
  shutdown: (reason: string) => void;
  /** Clears the watchdog and force-exit timers (for tests). */
  dispose: () => void;
}

const DEFAULT_INTERVAL_MS = 1000;
const DEFAULT_FORCE_EXIT_MS = 3000;

/**
 * True while `pid` exists. Signal 0 only checks: ESRCH means no such process; EPERM means it exists but
 * belongs to someone else. Any other error is treated as alive, so an odd failure never stops the server.
 */
export function processIsAlive(
  pid: number,
  kill: (pid: number, signal: number) => unknown = (p, s) => process.kill(p, s),
): boolean {
  try {
    kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}

/**
 * Graceful shutdown on SIGTERM / SIGINT, or when the parent process (the native app) disappears:
 * kill in-flight test runs, stop accepting connections, exit 0 once the server has closed — or after
 * forceExitMs if open connections keep it from closing.
 */
export function installShutdown(deps: ShutdownDeps): ShutdownHandle {
  const {
    server,
    parentPid,
    intervalMs = DEFAULT_INTERVAL_MS,
    forceExitMs = DEFAULT_FORCE_EXIT_MS,
    killChildren,
    exit,
    isAlive = processIsAlive,
    log = console.log,
    signals = process,
  } = deps;

  let shuttingDown = false;
  let exited = false;
  let watchdog: NodeJS.Timeout | undefined;
  let forceTimer: NodeJS.Timeout | undefined;

  const dispose = () => {
    if (watchdog !== undefined) clearInterval(watchdog);
    if (forceTimer !== undefined) clearTimeout(forceTimer);
    watchdog = undefined;
    forceTimer = undefined;
  };

  const exitOnce = () => {
    if (exited) return;
    exited = true;
    dispose();
    exit(0);
  };

  const shutdown = (reason: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (watchdog !== undefined) clearInterval(watchdog);
    watchdog = undefined;
    log(`Shutting down (${reason})`);
    try {
      killChildren();
    } catch (err) {
      log(`Could not stop running tests: ${err instanceof Error ? err.message : String(err)}`);
    }
    forceTimer = setTimeout(exitOnce, forceExitMs);
    forceTimer.unref();
    server.close(() => exitOnce());
  };

  signals.on('SIGTERM', () => shutdown('SIGTERM'));
  signals.on('SIGINT', () => shutdown('SIGINT'));

  if (parentPid !== undefined) {
    const check = () => {
      if (!isAlive(parentPid)) shutdown(`parent process ${parentPid} exited`);
    };
    check();
    if (!shuttingDown) {
      watchdog = setInterval(check, intervalMs);
      watchdog.unref();
    }
  }

  return { shutdown, dispose };
}
