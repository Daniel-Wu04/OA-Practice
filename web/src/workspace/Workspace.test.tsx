import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientEvent, FileEntry } from '@lp/shared';
import type { ApplyRequest, WorkspaceHandle, WorkspaceProps } from '../contracts';
import { READONLY_THROTTLE_MS } from './editTracker';
import { fakeEditor } from './fakeMonacoEditor';
import { Workspace } from './Workspace';

vi.mock('./MonacoEditor', async () => {
  const fake = await import('./fakeMonacoEditor');
  return { MonacoEditor: fake.MonacoEditor };
});

const INDEX = 'src/index.js';
const UTIL = 'src/util.js';
const VENDOR = 'src/vendor/lib.js';
const TEST = 'test/index.test.js';

const FILES: FileEntry[] = [
  { path: 'README.md', readOnly: false, isTest: false },
  { path: UTIL, readOnly: false, isTest: false },
  { path: INDEX, readOnly: false, isTest: false },
  { path: VENDOR, readOnly: true, isTest: false },
  { path: TEST, readOnly: true, isTest: true },
];

const CONTENT: Record<string, string> = {
  [INDEX]: 'const a = 1;\n',
  [UTIL]: 'export const util = 0;\n',
  [VENDOR]: 'module.exports = {};\n',
  [TEST]: "test('x', () => {});\n",
  'README.md': '# Readme\n',
};
const STARTER_INDEX = 'const a = 0; // starter\n';

// Typing, paste and apply are all timed against fake timers. Only these are faked so Testing
// Library's own polling keeps working.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  fakeEditor.reset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const settle = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

function setup(overrides: Partial<WorkspaceProps> = {}) {
  const handleRef = createRef<WorkspaceHandle>();
  let props: WorkspaceProps = {
    files: FILES,
    loadFile: vi.fn(async (path: string) => CONTENT[path] ?? ''),
    loadStarterFile: vi.fn(async () => STARTER_INDEX),
    saveFile: vi.fn(async () => {}),
    onEvents: vi.fn(),
    aiBlocks: [],
    applyRequest: null,
    onApplyDone: vi.fn(),
    onActivePathChange: vi.fn(),
    handleRef,
    ...overrides,
  };
  const view = render(<Workspace {...props} />);
  const update = (next: Partial<WorkspaceProps>) => {
    props = { ...props, ...next };
    view.rerender(<Workspace {...props} />);
  };
  const tree = () => screen.getByRole('navigation', { name: 'File tree' });
  const open = async (path: string) => {
    fireEvent.click(within(tree()).getByTitle(path));
    await settle();
  };
  const events = (): ClientEvent[] =>
    vi.mocked(props.onEvents).mock.calls.flatMap((call) => call[0]);
  const types = () => events().map((event) => event.type);
  const find = <T extends ClientEvent['type']>(type: T) =>
    events().filter((event): event is Extract<ClientEvent, { type: T }> => event.type === type);
  const typeText = (value: string) =>
    act(() => {
      fakeEditor.type(value);
    });
  const requestApply = (request: Partial<ApplyRequest> = {}) =>
    update({
      applyRequest: { id: 'ap1', responseId: 'r1', blockIndex: 0, code: 'applied();\n', ...request },
    });
  return { props: () => props, update, tree, open, events, types, find, typeText, requestApply, handleRef, view };
}

describe('file tree', () => {
  it('lists folders first, then files, nested and expanded by default', () => {
    const { tree } = setup();
    const order = within(tree())
      .getAllByRole('button')
      .map((button) => button.getAttribute('title') ?? button.textContent?.replace(/[▾▸]/g, ''));
    expect(order).toEqual(['src', 'vendor', VENDOR, INDEX, UTIL, 'test', TEST, 'README.md']);
  });

  it('shows a lock on read-only files and a "test" badge on test files', () => {
    const { tree } = setup();
    const nav = within(tree());
    expect(nav.getAllByRole('img', { name: 'read-only' })).toHaveLength(2);
    expect(within(nav.getByTitle(VENDOR)).getByRole('img', { name: 'read-only' })).toBeInTheDocument();
    expect(within(nav.getByTitle(INDEX)).queryByRole('img', { name: 'read-only' })).toBeNull();
    expect(within(nav.getByTitle(TEST)).getByText('test')).toBeInTheDocument();
    expect(within(nav.getByTitle(INDEX)).queryByText('test')).toBeNull();
  });

  it('collapses and expands a folder', () => {
    const { tree } = setup();
    const nav = within(tree());
    const folder = nav.getByRole('button', { name: 'test' });
    expect(folder).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(folder);
    expect(folder).toHaveAttribute('aria-expanded', 'false');
    expect(nav.queryByTitle(TEST)).toBeNull();
    fireEvent.click(folder);
    expect(nav.getByTitle(TEST)).toBeInTheDocument();
  });
});

describe('tabs and loading', () => {
  it('opens a tab, shows Loading… until the file arrives, loads once, emits file_open and reports the active path', async () => {
    let resolveLoad!: (content: string) => void;
    const loadFile = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const { open, props, events, update } = setup({ loadFile });

    fireEvent.click(within(screen.getByRole('navigation', { name: 'File tree' })).getByTitle(INDEX));
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'index.js' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByTestId('fake-editor')).toBeNull();

    await act(async () => {
      resolveLoad(CONTENT[INDEX] ?? '');
    });
    expect(screen.queryByText('Loading…')).toBeNull();
    expect(screen.getByTestId('fake-editor')).toHaveValue(CONTENT[INDEX]);

    expect(loadFile).toHaveBeenCalledTimes(1);
    expect(loadFile).toHaveBeenCalledWith(INDEX);
    expect(events()).toMatchObject([{ type: 'file_open', path: INDEX }]);
    expect(props().onActivePathChange).toHaveBeenCalledTimes(1);
    expect(props().onActivePathChange).toHaveBeenCalledWith(INDEX);

    // Re-rendering is not an activation.
    update({ aiBlocks: [{ responseId: 'r1', blockIndex: 0, code: 'x' }] });
    expect(events()).toHaveLength(1);
    expect(props().onActivePathChange).toHaveBeenCalledTimes(1);

    // Clicking the file that is already active does nothing either.
    await open(INDEX);
    expect(events()).toHaveLength(1);
  });

  it('stamps events with an ISO time', async () => {
    const { open, events } = setup();
    await open(INDEX);
    expect((events()[0] as ClientEvent).at).toBe(new Date().toISOString());
  });

  it('switching tabs emits file_open per activation, flushes the old file first, and loads each file once', async () => {
    const { open, events, types, typeText, props } = setup();
    await open(INDEX);
    await typeText('const a = 2;\n');
    expect(types()).toEqual(['file_open']); // still inside the idle window

    await open(UTIL);
    expect(types()).toEqual(['file_open', 'file_edit', 'file_open']);
    expect(events()[1]).toMatchObject({ type: 'file_edit', path: INDEX, added: 1, removed: 1 });

    fireEvent.click(screen.getByRole('tab', { name: 'index.js' }));
    await settle();
    expect(types()).toEqual(['file_open', 'file_edit', 'file_open', 'file_open']);
    expect(events()[3]).toMatchObject({ type: 'file_open', path: INDEX });
    expect(props().onActivePathChange).toHaveBeenLastCalledWith(INDEX);
    expect(props().loadFile).toHaveBeenCalledTimes(2);
    // The edited text is still there.
    expect(screen.getByTestId('fake-editor')).toHaveValue('const a = 2;\n');
  });

  it('closing the active tab activates its neighbour, and closing the last tab leaves no active file', async () => {
    const { open, events, types, props } = setup();
    await open(INDEX);
    await open(UTIL);

    fireEvent.click(screen.getByRole('button', { name: `Close ${UTIL}` }));
    await settle();
    expect(screen.queryByRole('tab', { name: 'util.js' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'index.js' })).toHaveAttribute('aria-selected', 'true');
    expect(events().at(-1)).toMatchObject({ type: 'file_open', path: INDEX });
    expect(props().onActivePathChange).toHaveBeenLastCalledWith(INDEX);

    const before = types().length;
    fireEvent.click(screen.getByRole('button', { name: `Close ${INDEX}` }));
    await settle();
    expect(props().onActivePathChange).toHaveBeenLastCalledWith(null);
    expect(types()).toHaveLength(before);
    expect(screen.queryByTestId('fake-editor')).toBeNull();
  });

  it('keeps edits in memory when a tab is closed and reopened', async () => {
    const { open, typeText, props, find } = setup();
    await open(INDEX);
    await typeText('const a = 3;\n');
    fireEvent.click(screen.getByRole('button', { name: `Close ${INDEX}` }));
    await settle();
    expect(find('file_edit')).toHaveLength(1); // closing flushes like a file switch

    await open(INDEX);
    expect(screen.getByTestId('fake-editor')).toHaveValue('const a = 3;\n');
    expect(props().loadFile).toHaveBeenCalledTimes(1);
  });

  it('shows an error when a file cannot be loaded', async () => {
    const { open } = setup({ loadFile: vi.fn(async () => Promise.reject(new Error('nope'))) });
    await open(INDEX);
    expect(screen.getByRole('alert')).toHaveTextContent(`Could not load ${INDEX}`);
  });
});

describe('read-only files', () => {
  it('shows a banner, blocks typing and emits readonly_violation at most once per file per 10 s', async () => {
    const { open, typeText, find, handleRef, props } = setup();
    await open(VENDOR);
    expect(screen.getByText('Read-only file')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Revert file' })).toBeNull();

    await typeText('hacked');
    await typeText('hacked again');
    expect(find('readonly_violation')).toHaveLength(1);
    expect(find('readonly_violation')[0]).toMatchObject({ path: VENDOR });
    expect(screen.getByTestId('fake-editor')).toHaveValue(CONTENT[VENDOR]);

    await advance(READONLY_THROTTLE_MS - 1);
    await typeText('x');
    expect(find('readonly_violation')).toHaveLength(1);

    await advance(1);
    await typeText('x');
    expect(find('readonly_violation')).toHaveLength(2);

    // Each file has its own window.
    await open(TEST);
    await typeText('x');
    expect(find('readonly_violation')).toHaveLength(3);
    expect(find('readonly_violation')[2]).toMatchObject({ path: TEST });

    await act(async () => {
      await handleRef.current?.flush();
    });
    expect(props().saveFile).not.toHaveBeenCalled();
    expect(find('file_edit')).toHaveLength(0);
  });

  it('lets a writable file be edited again after a read-only one', async () => {
    const { open, typeText, find } = setup();
    await open(VENDOR);
    await open(INDEX);
    expect(screen.queryByText('Read-only file')).toBeNull();
    await typeText('const a = 5;\n');
    expect(screen.getByTestId('fake-editor')).toHaveValue('const a = 5;\n');
    expect(find('readonly_violation')).toHaveLength(0);
  });
});

describe('paste', () => {
  const aiBlocks = [
    { responseId: 'r1', blockIndex: 0, code: 'foo();\nbar();' },
    { responseId: 'r2', blockIndex: 1, code: '  foo();\n\n    bar();  ' },
    { responseId: 'r3', blockIndex: 0, code: 'other();' },
  ];

  it('emits a matched paste (latest block wins) with the 1-based insertion position, and no file_edit', async () => {
    const { open, types, find, handleRef, props } = setup({ aiBlocks });
    await open(INDEX);
    const end = (CONTENT[INDEX] ?? '').length;
    fakeEditor.setSelection(end);
    await act(async () => {
      fakeEditor.paste('foo();\nbar();');
    });

    expect(types()).toEqual(['file_open', 'paste']);
    expect(find('paste')[0]).toMatchObject({
      path: INDEX,
      line: 2,
      column: 1,
      text: 'foo();\nbar();',
      matchedResponseId: 'r2',
      matchedBlockIndex: 1,
    });

    await act(async () => {
      await handleRef.current?.flush();
    });
    expect(find('file_edit')).toHaveLength(0);
    expect(props().saveFile).toHaveBeenCalledWith(INDEX, `${CONTENT[INDEX]}foo();\nbar();`);
  });

  it('emits an unmatched paste without match fields', async () => {
    const { open, find } = setup({ aiBlocks });
    await open(INDEX);
    fakeEditor.setSelection(6);
    await act(async () => {
      fakeEditor.paste('something else');
    });
    const paste = find('paste')[0];
    expect(paste).toMatchObject({ path: INDEX, line: 1, column: 7, text: 'something else' });
    expect(paste).not.toHaveProperty('matchedResponseId');
    expect(paste).not.toHaveProperty('matchedBlockIndex');
  });

  it('flushes pending typing as file_edit before the paste, without the pasted text in it', async () => {
    const { open, typeText, types, find } = setup({ aiBlocks });
    await open(INDEX);
    await typeText('const a = 2;\n');
    await act(async () => {
      fakeEditor.paste('other();');
    });

    expect(types()).toEqual(['file_open', 'file_edit', 'paste']);
    const edit = find('file_edit')[0];
    expect(edit).toMatchObject({ added: 1, removed: 1 });
    expect(edit?.patch).not.toContain('other();');

    // Idle time later there is still no file_edit for the pasted text.
    await advance(5000);
    expect(find('file_edit')).toHaveLength(1);
  });
});

describe('apply', () => {
  it('inserts at the cursor, emits apply, then reports ok with the position', async () => {
    const { open, requestApply, find, props, handleRef, types } = setup();
    await open(INDEX);
    fakeEditor.setSelection((CONTENT[INDEX] ?? '').length);
    requestApply({ code: 'applied();\n', responseId: 'r7', blockIndex: 2 });
    await settle();

    expect(find('apply')).toHaveLength(1);
    expect(find('apply')[0]).toMatchObject({
      responseId: 'r7',
      blockIndex: 2,
      path: INDEX,
      line: 2,
      column: 1,
      text: 'applied();\n',
    });
    expect(props().onApplyDone).toHaveBeenCalledTimes(1);
    expect(props().onApplyDone).toHaveBeenCalledWith({
      requestId: 'ap1',
      ok: true,
      path: INDEX,
      line: 2,
      column: 1,
    });
    expect(screen.getByTestId('fake-editor')).toHaveValue(`${CONTENT[INDEX]}applied();\n`);

    // The applied text is not typing: no file_edit, but it is saved.
    await act(async () => {
      await handleRef.current?.flush();
    });
    expect(types()).toEqual(['file_open', 'apply']);
    expect(props().saveFile).toHaveBeenCalledWith(INDEX, `${CONTENT[INDEX]}applied();\n`);
  });

  it('replaces the selection', async () => {
    const { open, requestApply, find, props } = setup();
    await open(INDEX);
    fakeEditor.setSelection(6, 7); // the "a" in "const a"
    requestApply({ code: 'total' });
    await settle();
    expect(screen.getByTestId('fake-editor')).toHaveValue('const total = 1;\n');
    expect(find('apply')[0]).toMatchObject({ line: 1, column: 7 });
    expect(props().onApplyDone).toHaveBeenCalledWith(expect.objectContaining({ ok: true, line: 1, column: 7 }));
  });

  it('flushes pending typing first and keeps it apart from the applied text', async () => {
    const { open, typeText, requestApply, types, find } = setup();
    await open(INDEX);
    await typeText('const a = 2;\n');
    requestApply({ code: 'applied();\n' });
    await settle();

    expect(types()).toEqual(['file_open', 'file_edit', 'apply']);
    expect(find('file_edit')[0]?.patch).not.toContain('applied();');
    await advance(5000);
    expect(find('file_edit')).toHaveLength(1);
  });

  it('refuses with "Open a file first" when no file is active', async () => {
    const { requestApply, props, events } = setup();
    requestApply();
    await settle();
    expect(props().onApplyDone).toHaveBeenCalledWith({ requestId: 'ap1', ok: false, reason: 'Open a file first' });
    expect(events()).toHaveLength(0);
  });

  it('refuses when the active file is read-only', async () => {
    const { open, requestApply, props, find } = setup();
    await open(VENDOR);
    requestApply();
    await settle();
    expect(props().onApplyDone).toHaveBeenCalledWith({
      requestId: 'ap1',
      ok: false,
      reason: 'This file is read-only',
    });
    expect(find('apply')).toHaveLength(0);
    expect(screen.getByTestId('fake-editor')).toHaveValue(CONTENT[VENDOR]);
  });

  it('handles each request id once', async () => {
    const { open, requestApply, props, find } = setup();
    await open(INDEX);
    fakeEditor.setSelection(0);
    requestApply({ id: 'same' });
    await settle();
    requestApply({ id: 'same' }); // a fresh object with the same id (e.g. a parent re-render)
    await settle();
    expect(props().onApplyDone).toHaveBeenCalledTimes(1);
    expect(find('apply')).toHaveLength(1);
    expect(screen.getByTestId('fake-editor')).toHaveValue(`applied();\n${CONTENT[INDEX]}`);

    requestApply({ id: 'next' });
    await settle();
    expect(props().onApplyDone).toHaveBeenCalledTimes(2);
    expect(find('apply')).toHaveLength(2);
  });
});

describe('revert', () => {
  it('asks to confirm, loads the starter version, emits revert and saves it', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { open, typeText, types, events, props, handleRef } = setup();
    await open(INDEX);
    await typeText('const a = 99;\n');

    fireEvent.click(screen.getByRole('button', { name: 'Revert file' }));
    await settle();

    expect(confirm).toHaveBeenCalledWith(`Revert ${INDEX} to its starting version?`);
    expect(props().loadStarterFile).toHaveBeenCalledWith(INDEX);
    expect(screen.getByTestId('fake-editor')).toHaveValue(STARTER_INDEX);
    // Pending typing is flushed first; the revert itself is not a file_edit.
    expect(types()).toEqual(['file_open', 'file_edit', 'revert']);
    expect(events()[2]).toMatchObject({ type: 'revert', path: INDEX });

    await act(async () => {
      await handleRef.current?.flush();
    });
    expect(props().saveFile).toHaveBeenLastCalledWith(INDEX, STARTER_INDEX);
    expect(types()).toEqual(['file_open', 'file_edit', 'revert']);
  });

  it('does nothing when the candidate cancels', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { open, types, props } = setup();
    await open(INDEX);
    fireEvent.click(screen.getByRole('button', { name: 'Revert file' }));
    await settle();
    expect(props().loadStarterFile).not.toHaveBeenCalled();
    expect(types()).toEqual(['file_open']);
    expect(screen.getByTestId('fake-editor')).toHaveValue(CONTENT[INDEX]);
  });

  it('only offers Revert for the active writable file', async () => {
    const { open } = setup();
    expect(screen.queryByRole('button', { name: 'Revert file' })).toBeNull();
    await open(INDEX);
    expect(screen.getByRole('button', { name: 'Revert file' })).toBeEnabled();
    await open(TEST);
    expect(screen.queryByRole('button', { name: 'Revert file' })).toBeNull();
  });
});

describe('flush and saves', () => {
  it('handle.flush() emits pending edits and waits for the save', async () => {
    const { open, typeText, find, props, handleRef } = setup();
    expect(handleRef.current?.activePath()).toBeNull();
    await open(INDEX);
    expect(handleRef.current?.activePath()).toBe(INDEX);

    await typeText('const a = 2;\n');
    expect(find('file_edit')).toHaveLength(0);
    expect(props().saveFile).not.toHaveBeenCalled();

    await act(async () => {
      await handleRef.current?.flush();
    });
    expect(find('file_edit')).toHaveLength(1);
    expect(find('file_edit')[0]).toMatchObject({ path: INDEX, added: 1, removed: 1 });
    expect(props().saveFile).toHaveBeenCalledWith(INDEX, 'const a = 2;\n');
  });

  it('emits file_edit and saves after 1.5 s of idle', async () => {
    const { open, typeText, find, props } = setup();
    await open(INDEX);
    await typeText('const a = 2;\n');
    await advance(1499);
    expect(find('file_edit')).toHaveLength(0);
    await advance(1);
    expect(find('file_edit')).toHaveLength(1);
    expect(props().saveFile).toHaveBeenCalledWith(INDEX, 'const a = 2;\n');
  });

  it('flushes pending typing when the Workspace unmounts', async () => {
    const { open, typeText, find, props, view } = setup();
    await open(INDEX);
    await typeText('const a = 2;\n');
    view.unmount();
    expect(find('file_edit')).toHaveLength(1);
    await settle();
    expect(props().saveFile).toHaveBeenCalledWith(INDEX, 'const a = 2;\n');
  });
});
