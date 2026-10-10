import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientEvent } from '@lp/shared';
import { EDIT_IDLE_MS, EditTracker, READONLY_THROTTLE_MS } from './editTracker';

const PATH = 'src/index.js';
const START = 'one\ntwo\nthree\n';

function setup() {
  const emit = vi.fn<(event: ClientEvent) => void>();
  const save = vi.fn<(path: string, content: string) => Promise<void>>(async () => {});
  const tracker = new EditTracker({ emit, save, now: () => '2026-10-10T10:00:00.000Z' });
  tracker.open(PATH, START);
  const fileEdits = () => emit.mock.calls.map((c) => c[0]).filter((e) => e.type === 'file_edit');
  return { tracker, emit, save, fileEdits };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('constants', () => {
  it('idles for 1.5 s and throttles read-only violations to 10 s', () => {
    expect(EDIT_IDLE_MS).toBe(1500);
    expect(READONLY_THROTTLE_MS).toBe(10_000);
  });
});

describe('EditTracker idle flush', () => {
  it('emits one file_edit with added/removed counts after 1.5 s of idle', async () => {
    const { tracker, fileEdits } = setup();
    tracker.edit(PATH, 'one\ntwo\nthree\nfour\n');
    tracker.edit(PATH, 'one\nTWO\nthree\nfour\n');

    await vi.advanceTimersByTimeAsync(EDIT_IDLE_MS - 1);
    expect(fileEdits()).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1);
    const edits = fileEdits();
    expect(edits).toHaveLength(1);
    expect(edits[0]).toMatchObject({
      type: 'file_edit',
      path: PATH,
      added: 2,
      removed: 1,
      at: '2026-10-10T10:00:00.000Z',
    });
    // jsdiff patch against the snapshot, with the path as the file name.
    const patch = (edits[0] as { patch: string }).patch;
    expect(patch).toContain(PATH);
    expect(patch).toContain('-two');
    expect(patch).toContain('+TWO');
    expect(patch).toContain('+four');
  });

  it('restarts the idle window on every keystroke', async () => {
    const { tracker, fileEdits } = setup();
    tracker.edit(PATH, `${START}a`);
    await vi.advanceTimersByTimeAsync(1000);
    tracker.edit(PATH, `${START}ab`);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fileEdits()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(500);
    expect(fileEdits()).toHaveLength(1);
  });

  it('measures the next edit from the new snapshot', async () => {
    const { tracker, fileEdits } = setup();
    tracker.edit(PATH, `${START}a\n`);
    await vi.advanceTimersByTimeAsync(EDIT_IDLE_MS);
    tracker.edit(PATH, `${START}a\nb\n`);
    await vi.advanceTimersByTimeAsync(EDIT_IDLE_MS);
    const edits = fileEdits() as { added: number; removed: number }[];
    expect(edits).toHaveLength(2);
    expect(edits[1]).toMatchObject({ added: 1, removed: 0 });
  });

  it('emits nothing when the content returns to the snapshot', async () => {
    const { tracker, fileEdits } = setup();
    tracker.edit(PATH, `${START}x`);
    tracker.edit(PATH, START);
    await vi.advanceTimersByTimeAsync(EDIT_IDLE_MS);
    expect(fileEdits()).toHaveLength(0);
  });

  it('does not mistake an added line starting with "++" for a patch header', async () => {
    const { tracker, fileEdits } = setup();
    tracker.edit(PATH, 'one\n++i;\nthree\n');
    await vi.advanceTimersByTimeAsync(EDIT_IDLE_MS);
    expect(fileEdits()[0]).toMatchObject({ added: 1, removed: 1 });
  });
});

describe('EditTracker file switch and flush', () => {
  it('flushFile emits pending typing immediately', () => {
    const { tracker, fileEdits } = setup();
    tracker.edit(PATH, `${START}more\n`);
    tracker.flushFile(PATH);
    expect(fileEdits()).toHaveLength(1);
  });

  it('flushFile ignores a file that was never opened', () => {
    const { tracker, emit } = setup();
    tracker.flushFile('never/opened.js');
    expect(emit).not.toHaveBeenCalled();
  });

  it('flush() emits pending edits for every file and waits for the saves', async () => {
    const { tracker, fileEdits, save } = setup();
    tracker.open('src/b.js', 'b\n');
    tracker.edit(PATH, `${START}more\n`);
    tracker.edit('src/b.js', 'bb\n');

    let finishSaves!: () => void;
    const gate = new Promise<void>((resolve) => {
      finishSaves = resolve;
    });
    save.mockImplementation(() => gate);

    let done = false;
    const flushed = tracker.flush().then(() => {
      done = true;
    });
    expect(fileEdits()).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(done).toBe(false);

    finishSaves();
    await flushed;
    expect(done).toBe(true);
  });

  it('flush() rejects when a save fails, and the next flush retries it', async () => {
    const { tracker, save } = setup();
    tracker.edit(PATH, `${START}more\n`);
    save.mockRejectedValueOnce(new Error('disk full'));
    await expect(tracker.flush()).rejects.toThrow('disk full');

    await tracker.flush();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(PATH, `${START}more\n`);
  });
});

describe('EditTracker saves', () => {
  it('saves on the same idle schedule as file_edit', async () => {
    const { tracker, save } = setup();
    tracker.edit(PATH, `${START}more\n`);
    await vi.advanceTimersByTimeAsync(EDIT_IDLE_MS - 1);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(PATH, `${START}more\n`);
  });

  it('does not save a file that was never changed', async () => {
    const { tracker, save } = setup();
    await tracker.flush();
    expect(save).not.toHaveBeenCalled();
  });

  it('never runs two saves of one file at the same time', async () => {
    const { tracker, save } = setup();
    let running = 0;
    let maxRunning = 0;
    save.mockImplementation(async () => {
      running++;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((resolve) => setTimeout(resolve, 100));
      running--;
    });
    tracker.edit(PATH, `${START}a\n`);
    tracker.flushFile(PATH);
    await vi.advanceTimersByTimeAsync(0); // the first save is now in flight
    tracker.edit(PATH, `${START}ab\n`);
    const flushed = tracker.flush();
    await vi.advanceTimersByTimeAsync(500);
    await flushed;
    expect(save).toHaveBeenCalledTimes(2);
    expect(maxRunning).toBe(1);
  });
});

describe('EditTracker apply / paste / revert', () => {
  it('apply: flushTyping emits the typing first, commit moves the snapshot without a file_edit', async () => {
    const { tracker, emit, save } = setup();
    tracker.edit(PATH, 'typed\n');
    tracker.flushTyping(PATH);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit.mock.calls[0]?.[0]).toMatchObject({ type: 'file_edit', added: 1, removed: 3 });

    tracker.commit(PATH, 'typed\nAI CODE\n');
    await vi.advanceTimersByTimeAsync(EDIT_IDLE_MS);
    expect(emit).toHaveBeenCalledTimes(1); // no file_edit for the applied text
    expect(save).toHaveBeenCalledWith(PATH, 'typed\nAI CODE\n');

    // Later typing is measured from the post-apply snapshot.
    tracker.edit(PATH, 'typed\nAI CODE\nmore\n');
    await vi.advanceTimersByTimeAsync(EDIT_IDLE_MS);
    expect(emit).toHaveBeenCalledTimes(2);
    expect(emit.mock.calls[1]?.[0]).toMatchObject({ type: 'file_edit', added: 1, removed: 0 });
  });

  it('apply without pending typing emits no file_edit at all', async () => {
    const { tracker, emit } = setup();
    tracker.flushTyping(PATH);
    tracker.commit(PATH, `${START}AI\n`);
    await vi.advanceTimersByTimeAsync(EDIT_IDLE_MS);
    expect(emit).not.toHaveBeenCalled();
  });

  it('paste: typing before the paste is flushed, the pasted text is not part of any file_edit', async () => {
    const { tracker, emit, save } = setup();
    tracker.edit(PATH, `${START}ab`); // typing
    tracker.edit(PATH, `${START}abPASTED\n`); // the editor reports the paste's change first...
    tracker.paste(PATH, `${START}abPASTED\n`); // ...then the paste itself

    expect(emit).toHaveBeenCalledTimes(1);
    const typed = emit.mock.calls[0]?.[0] as { patch: string; added: number; removed: number };
    expect(typed).toMatchObject({ type: 'file_edit', added: 1, removed: 0 });
    expect(typed.patch).toContain('+ab');
    expect(typed.patch).not.toContain('PASTED');

    await vi.advanceTimersByTimeAsync(EDIT_IDLE_MS);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(PATH, `${START}abPASTED\n`);
  });

  it('paste with nothing typed before it emits no file_edit', async () => {
    const { tracker, emit } = setup();
    tracker.edit(PATH, `${START}PASTED\n`);
    tracker.paste(PATH, `${START}PASTED\n`);
    await vi.advanceTimersByTimeAsync(EDIT_IDLE_MS);
    expect(emit).not.toHaveBeenCalled();
  });

  it('paste: typing from an earlier tick is not swallowed when the paste changed nothing', async () => {
    const { tracker, emit } = setup();
    tracker.edit(PATH, `${START}typed\n`);
    await Promise.resolve(); // a later tick: the typing is no longer the paste's change
    tracker.paste(PATH, `${START}typed\n`);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit.mock.calls[0]?.[0]).toMatchObject({ type: 'file_edit', added: 1, removed: 0 });
  });

  it('revert: pending typing is flushed, then the starter content becomes the snapshot silently', async () => {
    const { tracker, emit, save } = setup();
    tracker.edit(PATH, 'broken\n');
    tracker.flushTyping(PATH);
    tracker.commit(PATH, START);
    await vi.advanceTimersByTimeAsync(EDIT_IDLE_MS);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(PATH, START);
  });
});
