import { useEffect, useRef, useState } from 'react';
import type { TimerProps } from '../contracts';
import styles from './Timer.module.css';

const DEFAULT_WARN_AT_MINUTES = [10, 5, 1];
/** The warning style escalates to "critical" at one minute. */
const CRITICAL_SECONDS = 60;

type TimerState = 'normal' | 'warning' | 'critical';

function formatRemaining(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`;
  return `${minutes}:${seconds}`;
}

export function Timer({
  deadlineAt,
  now = Date.now,
  onExpire,
  warnAtMinutes = DEFAULT_WARN_AT_MINUTES,
}: TimerProps) {
  const deadline = Date.parse(deadlineAt);

  // Latest props in refs so the interval is not restarted when a parent passes new closures.
  const nowRef = useRef(now);
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    nowRef.current = now;
    onExpireRef.current = onExpire;
  });

  const [current, setCurrent] = useState(() => now());
  const remainingMs = deadline - current;
  const expired = remainingMs <= 0;

  useEffect(() => {
    // Catch up with the clock right away: it may have moved since render, or the deadline changed.
    setCurrent(nowRef.current());
    const id = setInterval(() => {
      const t = nowRef.current();
      setCurrent(t);
      if (t >= deadline) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [deadline]);

  // Remember which deadline already fired so StrictMode's double effect run cannot fire twice.
  const firedForRef = useRef<number | null>(null);
  useEffect(() => {
    if (!expired || firedForRef.current === deadline) return;
    firedForRef.current = deadline;
    onExpireRef.current();
  }, [expired, deadline]);

  const remainingSeconds = expired ? 0 : Math.ceil(remainingMs / 1000);
  const text = formatRemaining(remainingSeconds);

  let state: TimerState = 'normal';
  if (warnAtMinutes.length > 0 && remainingSeconds <= Math.max(...warnAtMinutes) * 60) {
    state = remainingSeconds <= CRITICAL_SECONDS ? 'critical' : 'warning';
  }

  const className = [styles.timer, state === 'warning' && styles.warning, state === 'critical' && styles.critical]
    .filter(Boolean)
    .join(' ');

  return (
    <span role="timer" aria-label={`Time remaining ${text}`} className={className} data-state={state}>
      {text}
    </span>
  );
}
