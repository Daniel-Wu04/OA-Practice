import { useEffect, useMemo, useRef } from 'react';
import type { AppendEventsRequest, ClientEvent } from '@lp/shared';
import { ApiError, appendEvents, eventsUrl } from '../api';

export const BATCH_DELAY_MS = 1000;
export const BATCH_SIZE = 20;
export const RETRY_DELAYS_MS = [1000, 2000, 4000] as const;

interface Entry {
  /** Enqueue order; ids only grow, so "everything before id N" is a prefix. */
  id: number;
  event: ClientEvent;
}

interface Waiter {
  /** Resolves once every event with id < target is delivered. */
  target: number;
  resolve: () => void;
  reject: (error: unknown) => void;
}

export interface EventQueueOptions {
  send: (events: ClientEvent[]) => Promise<unknown>;
  /** Hand events to the browser for delivery after the page is gone; false if it refused. */
  beacon: (events: ClientEvent[]) => boolean;
  /**
   * Called once per queue, with the server's message, the first time a batch is dropped because the
   * server rejected it for good (a 4xx other than 408, 429 or 409). Never called for a 409.
   */
  onDropped?: (message: string) => void;
}

/** 4xx means the server read the batch and refused it, so sending it again cannot help; 408 and 429 are "try later". */
function isRejectedForGood(error: unknown): error is ApiError {
  if (!(error instanceof ApiError)) return false;
  const { status } = error;
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/**
 * Ordered, batched delivery of client events. At most one request is in flight; a failed batch
 * goes back to the head of the queue, so the server always receives events in enqueue order.
 * A batch the server rejects for good (4xx) is dropped instead, so it cannot block the ones behind it.
 */
export class EventQueue {
  private readonly options: EventQueueOptions;
  private pending: Entry[] = [];
  private inFlight: Entry[] | null = null;
  private nextId = 0;
  private failures = 0;
  private reportedDrop = false;
  /** Set when a batch should go out as soon as nothing is in flight. */
  private due = false;
  private batchTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private waiters: Waiter[] = [];

  constructor(options: EventQueueOptions) {
    this.options = options;
  }

  enqueue = (events: ClientEvent[]): void => {
    if (events.length === 0) return;
    for (const event of events) this.pending.push({ id: this.nextId++, event });
    if (this.pending.length >= BATCH_SIZE) this.due = true;
    this.pump();
  };

  /** Resolves when everything enqueued so far has been delivered; rejects when the retries run out. */
  flush = (): Promise<void> => {
    const target = this.nextId;
    if (this.firstUndelivered() >= target) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      this.waiters.push({ target, resolve, reject });
      this.pump();
    });
  };

  /** Page is going away: hand whatever is still buffered (not in flight) to `navigator.sendBeacon`. */
  sendBeacon = (): void => {
    if (this.pending.length === 0) return;
    if (!this.options.beacon(this.pending.map((entry) => entry.event))) return;
    this.pending = [];
    this.due = false;
    this.failures = 0;
    this.clearTimers();
    this.settle();
  };

  private firstUndelivered(): number {
    return this.inFlight?.[0]?.id ?? this.pending[0]?.id ?? this.nextId;
  }

  private pump(): void {
    const head = this.pending[0];
    if (!head) return;
    // A flush waiting on a buffered event should not sit out the batch delay.
    if (this.waiters.some((waiter) => waiter.target > head.id)) this.due = true;
    if (!this.due && this.batchTimer === null) {
      this.batchTimer = setTimeout(() => {
        this.batchTimer = null;
        this.due = true;
        this.pump();
      }, BATCH_DELAY_MS);
    }
    if (this.inFlight || this.retryTimer !== null || !this.due) return;
    this.sendNow();
  }

  private sendNow(): void {
    if (this.batchTimer !== null) clearTimeout(this.batchTimer);
    this.batchTimer = null;
    this.due = false;
    const batch = this.pending;
    this.pending = [];
    this.inFlight = batch;
    this.options.send(batch.map((entry) => entry.event)).then(
      () => {
        this.inFlight = null;
        this.failures = 0;
        this.settle();
        this.pump();
      },
      (error: unknown) => {
        this.inFlight = null;
        if (isRejectedForGood(error)) {
          this.drop(batch, error);
          return;
        }
        this.pending = [...batch, ...this.pending];
        const delay = RETRY_DELAYS_MS[this.failures];
        if (delay !== undefined) {
          this.failures++;
          this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            this.due = true;
            this.pump();
          }, delay);
          return;
        }
        // Out of retries: keep the events (in order) for the next enqueue or flush, and fail the waiters.
        this.failures = 0;
        this.due = false;
        this.clearTimers();
        const waiters = this.waiters;
        this.waiters = [];
        for (const waiter of waiters) waiter.reject(error);
      },
    );
  }

  /** Forget a rejected batch and carry on with the next one. 409 (session no longer active) is expected, so it is silent. */
  private drop(batch: Entry[], error: ApiError): void {
    this.failures = 0;
    if (error.status !== 409) {
      console.error(`Dropped ${batch.length} client event(s) the server rejected: ${error.message}`);
      if (!this.reportedDrop) {
        this.reportedDrop = true;
        this.options.onDropped?.(error.message);
      }
    }
    this.settle();
    this.pump();
  }

  private settle(): void {
    const first = this.firstUndelivered();
    this.waiters = this.waiters.filter((waiter) => {
      if (waiter.target > first) return true;
      waiter.resolve();
      return false;
    });
  }

  private clearTimers(): void {
    if (this.batchTimer !== null) clearTimeout(this.batchTimer);
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.batchTimer = null;
    this.retryTimer = null;
  }
}

function beaconEvents(sessionId: string, events: ClientEvent[]): boolean {
  if (typeof navigator.sendBeacon !== 'function') return false;
  const body: AppendEventsRequest = { events };
  return navigator.sendBeacon(eventsUrl(sessionId), new Blob([JSON.stringify(body)], { type: 'application/json' }));
}

/**
 * The session's event queue. It keeps delivering after the component unmounts, so events emitted
 * while leaving the page (e.g. the Workspace's final flush) are not lost.
 */
export function useEventQueue(sessionId: string, onDropped?: (message: string) => void): EventQueue {
  // Read through a ref so a new callback each render does not rebuild the queue.
  const onDroppedRef = useRef(onDropped);
  useEffect(() => {
    onDroppedRef.current = onDropped;
  }, [onDropped]);

  const queue = useMemo(
    () =>
      new EventQueue({
        send: (events) => appendEvents(sessionId, events),
        beacon: (events) => beaconEvents(sessionId, events),
        onDropped: (message) => onDroppedRef.current?.(message),
      }),
    [sessionId],
  );

  useEffect(() => {
    const onPageHide = () => queue.sendBeacon();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') queue.sendBeacon();
    };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [queue]);

  return queue;
}
