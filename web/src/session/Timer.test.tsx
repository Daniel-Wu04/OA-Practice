import { StrictMode } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Timer } from './Timer';

const START = Date.parse('2026-10-10T10:00:00.000Z');
let clock = START;
const now = () => clock;

/** Moves the injected clock and the fake timers forward together. */
function advance(ms: number) {
  clock += ms;
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** An ISO deadline `seconds` after the injected clock. */
function deadlineIn(seconds: number): string {
  return new Date(clock + seconds * 1000).toISOString();
}

function timer() {
  return screen.getByRole('timer');
}

beforeEach(() => {
  clock = START;
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Timer', () => {
  it('formats mm:ss and h:mm:ss with an aria-label', () => {
    render(<Timer deadlineAt={deadlineIn(59 * 60 + 59)} now={now} onExpire={vi.fn()} />);
    expect(timer()).toHaveTextContent('59:59');
    expect(timer()).toHaveAttribute('aria-label', 'Time remaining 59:59');
    cleanup();

    render(<Timer deadlineAt={deadlineIn(3600)} now={now} onExpire={vi.fn()} />);
    expect(timer()).toHaveTextContent('1:00:00');
    cleanup();

    render(<Timer deadlineAt={deadlineIn(12 * 60 + 34)} now={now} onExpire={vi.fn()} />);
    expect(screen.getByRole('timer', { name: 'Time remaining 12:34' })).toHaveTextContent('12:34');
  });

  it('ticks down every second', () => {
    render(<Timer deadlineAt={deadlineIn(12 * 60 + 34)} now={now} onExpire={vi.fn()} />);
    expect(timer()).toHaveTextContent('12:34');
    advance(1000);
    expect(timer()).toHaveTextContent('12:33');
    advance(3000);
    expect(timer()).toHaveTextContent('12:30');
  });

  it('turns to the warning style at 10 minutes and escalates at 1 minute', () => {
    render(<Timer deadlineAt={deadlineIn(11 * 60)} now={now} onExpire={vi.fn()} />);
    expect(timer()).toHaveAttribute('data-state', 'normal');
    const normalClass = timer().className;

    advance(59_000); // 10:01
    expect(timer()).toHaveAttribute('data-state', 'normal');

    advance(1000); // 10:00
    expect(timer()).toHaveTextContent('10:00');
    expect(timer()).toHaveAttribute('data-state', 'warning');
    const warningClass = timer().className;
    expect(warningClass).not.toBe(normalClass);

    advance(8 * 60_000); // 2:00
    expect(timer()).toHaveAttribute('data-state', 'warning');

    advance(60_000); // 1:00
    expect(timer()).toHaveTextContent('1:00');
    expect(timer()).toHaveAttribute('data-state', 'critical');
    expect(timer().className).not.toBe(warningClass);
  });

  it('honours custom warnAtMinutes thresholds', () => {
    render(<Timer deadlineAt={deadlineIn(3 * 60)} now={now} onExpire={vi.fn()} warnAtMinutes={[2]} />);
    expect(timer()).toHaveAttribute('data-state', 'normal');
    advance(60_000); // 2:00
    expect(timer()).toHaveAttribute('data-state', 'warning');
  });

  it('never warns with an empty threshold list', () => {
    render(<Timer deadlineAt={deadlineIn(30)} now={now} onExpire={vi.fn()} warnAtMinutes={[]} />);
    expect(timer()).toHaveAttribute('data-state', 'normal');
  });

  it('calls onExpire exactly once at zero and shows 0:00', () => {
    const onExpire = vi.fn();
    render(<Timer deadlineAt={deadlineIn(3)} now={now} onExpire={onExpire} />);

    advance(2000);
    expect(onExpire).not.toHaveBeenCalled();
    expect(timer()).toHaveTextContent('0:01');

    advance(1000);
    expect(timer()).toHaveTextContent('0:00');
    expect(onExpire).toHaveBeenCalledTimes(1);

    advance(10_000);
    expect(timer()).toHaveTextContent('0:00');
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('calls onExpire immediately when the deadline is already past on mount', () => {
    const onExpire = vi.fn();
    render(<Timer deadlineAt={deadlineIn(-30)} now={now} onExpire={onExpire} />);
    expect(timer()).toHaveTextContent('0:00');
    expect(onExpire).toHaveBeenCalledTimes(1);

    advance(5000);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('calls onExpire once under StrictMode', () => {
    const onExpire = vi.fn();
    render(
      <StrictMode>
        <Timer deadlineAt={deadlineIn(-1)} now={now} onExpire={onExpire} />
      </StrictMode>,
    );
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('keeps one interval across re-renders with new closures and clears it on unmount', () => {
    const deadlineAt = deadlineIn(600);
    const { rerender, unmount } = render(<Timer deadlineAt={deadlineAt} now={() => clock} onExpire={vi.fn()} />);
    expect(vi.getTimerCount()).toBe(1);

    rerender(<Timer deadlineAt={deadlineAt} now={() => clock} onExpire={vi.fn()} />);
    expect(vi.getTimerCount()).toBe(1);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
