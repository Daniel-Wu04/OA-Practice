import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FileEntry, HintView, JuniorMessageView, PlantedBugView } from '@lp/shared';
import type { JuniorPanelProps } from '../contracts';
import { makePlantedBug } from '../learn/testData';
import { deferred } from '../routes/testUtils';
import { JuniorPanel } from './index';

afterEach(cleanup);

const FILES: FileEntry[] = [{ path: 'src/a.js', readOnly: false, isTest: false }];
const WARNING = '⚠ This answer contains a planted bug. Find it before you apply.';
const CAUGHT = '✓ You caught the planted bug.';

const CODE_0 = 'const a = 1;';
const CODE_1 = 'function f(x) {\n  if (x > 0) return 1;\n  return 0;\n}';

/** Two code blocks; the planted bug (when `planted` is set) sits in block 1. */
function message(overrides: Partial<JuniorMessageView> = {}): JuniorMessageView {
  return {
    messageId: 'a1',
    role: 'assistant',
    at: '2026-10-10T10:00:00.000Z',
    text: `First:\n\n\`\`\`js\n${CODE_0}\n\`\`\`\n\nThen:\n\n\`\`\`js\n${CODE_1}\n\`\`\`\n`,
    codeBlocks: [
      { index: 0, lang: 'js', code: CODE_0 },
      { index: 1, lang: 'js', code: CODE_1 },
    ],
    planted: { flawId: 'f-1', blockIndex: 1 },
    ...overrides,
  };
}

function setup(overrides: Partial<JuniorPanelProps> = {}, msg: JuniorMessageView = message()) {
  const onOpenPlantedHint = vi.fn<(flawId: string) => Promise<void>>().mockResolvedValue(undefined);
  const props: JuniorPanelProps = {
    messages: [msg],
    files: FILES,
    activePath: null,
    sending: false,
    modelLabel: 'fake-junior',
    showApply: true,
    onSend: vi.fn(),
    onApply: vi.fn(),
    onCopy: vi.fn(),
    plantedBugs: [makePlantedBug({ messageId: 'a1', blockIndex: 1 })],
    onOpenPlantedHint,
    ...overrides,
  };
  const user = userEvent.setup();
  const view = render(<JuniorPanel {...props} />);
  return { props, user, onOpenPlantedHint, ...view };
}

const hint = (level: HintView['level'], text: string, line?: number): HintView => ({ level, text, ...(line ? { line } : {}) });
const planted = (hints: HintView[], status: PlantedBugView['status'] = 'pending') =>
  [makePlantedBug({ messageId: 'a1', blockIndex: 1, hints, status })];

/** The code card that holds the n-th block (1-based). */
const card = (container: HTMLElement, n: number) => container.querySelectorAll<HTMLElement>('pre')[n - 1]!.parentElement!;

describe('planted-bug badge', () => {
  it('shows the warning strip and the three hint buttons on the planted block only', () => {
    const { container } = setup();
    expect(screen.getAllByText(WARNING)).toHaveLength(1);
    expect(within(card(container, 2)).getByText(WARNING)).toBeInTheDocument();
    expect(within(card(container, 1)).queryByText(WARNING)).not.toBeInTheDocument();
    expect(within(card(container, 1)).queryByRole('button', { name: 'What kind of bug?' })).not.toBeInTheDocument();
    for (const name of ['What kind of bug?', 'Which line?', 'Show the original line']) {
      expect(within(card(container, 2)).getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('shows nothing when the message carries no planted marker, even if the state lists planted bugs', () => {
    setup({}, message({ planted: undefined }));
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'What kind of bug?' })).not.toBeInTheDocument();
  });

  it('is absent without any Learn props (Test mode)', () => {
    setup({ plantedBugs: undefined, onOpenPlantedHint: undefined }, message({ planted: undefined }));
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy code block 2' })).toBeInTheDocument();
  });

  it('still shows the strip before the learn state has loaded, with the first hint ready', () => {
    setup({ plantedBugs: undefined });
    expect(screen.getByText(WARNING)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'What kind of bug?' })).toBeEnabled();
  });

  it('keeps Apply and Copy on the planted block', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Apply code block 2' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Copy code block 2' })).toBeEnabled();
  });
});

describe('planted-bug hint buttons', () => {
  it('enables only the next unopened level', () => {
    const { unmount } = setup();
    expect(screen.getByRole('button', { name: 'What kind of bug?' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Which line?' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Show the original line' })).toBeDisabled();
    unmount();

    setup({ plantedBugs: planted([hint(1, 'A boundary slip.')]) });
    expect(screen.getByRole('button', { name: 'What kind of bug?' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Which line?' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Show the original line' })).toBeDisabled();
  });

  it('disables all three once every level is open', () => {
    setup({ plantedBugs: planted([hint(1, 'One.'), hint(2, 'Two.', 2), hint(3, 'Three.', 2)]) });
    for (const name of ['What kind of bug?', 'Which line?', 'Show the original line']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  });

  it('renders the opened hint texts under the strip', () => {
    setup({ plantedBugs: planted([hint(1, 'A boundary slip.'), hint(2, 'Look at the comparison.', 2)]) });
    const list = screen.getByRole('list', { name: 'Hints for the planted bug' });
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'A boundary slip.',
      'Look at the comparison.',
    ]);
  });

  it('asks for the next level of this flaw when clicked', async () => {
    const { user, onOpenPlantedHint } = setup();
    await user.click(screen.getByRole('button', { name: 'What kind of bug?' }));
    expect(onOpenPlantedHint).toHaveBeenCalledExactlyOnceWith('f-1');
  });

  it('disables the button while the request is pending', async () => {
    const pending = deferred<void>();
    const open = vi.fn(() => pending.promise);
    const { user } = setup({ onOpenPlantedHint: open });
    await user.click(screen.getByRole('button', { name: 'What kind of bug?' }));
    expect(screen.getByRole('button', { name: 'What kind of bug?' })).toBeDisabled();
    expect(open).toHaveBeenCalledOnce();
    pending.resolve();
    expect(await screen.findByRole('button', { name: 'What kind of bug?' })).toBeEnabled();
  });

  it('shows the error message when opening a hint fails', async () => {
    const { user } = setup({ onOpenPlantedHint: vi.fn().mockRejectedValue(new Error('Session is not active')) });
    await user.click(screen.getByRole('button', { name: 'What kind of bug?' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Session is not active');
    expect(screen.getByRole('button', { name: 'What kind of bug?' })).toBeEnabled();
  });

  it('disables the buttons when nothing can open a hint', () => {
    setup({ onOpenPlantedHint: undefined });
    expect(screen.getByRole('button', { name: 'What kind of bug?' })).toBeDisabled();
  });
});

describe('planted-bug line highlight', () => {
  const highlighted = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[data-highlighted="true"]')];

  it('highlights nothing before a hint names a line', () => {
    const { container } = setup({ plantedBugs: planted([hint(1, 'A boundary slip.')]) });
    expect(highlighted(container)).toHaveLength(0);
  });

  it('highlights the 1-based line a level 2 hint names, leaving the code text unchanged', () => {
    const { container } = setup({ plantedBugs: planted([hint(1, 'A slip.'), hint(2, 'Look closer.', 2)]) });
    const lines = highlighted(container);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toHaveAttribute('data-line', '2');
    expect(lines[0]?.textContent).toBe('  if (x > 0) return 1;\n');
    expect(card(container, 2).querySelector('pre')?.textContent).toBe(CODE_1);
    // The other block is untouched.
    expect(card(container, 1).querySelector('[data-line]')).toBeNull();
  });

  it('keeps highlighting the line at level 3', () => {
    const { container } = setup({
      plantedBugs: planted([hint(1, 'A slip.'), hint(2, 'Look closer.', 2), hint(3, 'It was >=.', 2)]),
    });
    expect(highlighted(container).map((el) => el.getAttribute('data-line'))).toEqual(['2']);
  });
});

describe('planted-bug caught state', () => {
  it('turns the strip green with the caught message and drops the warning', () => {
    const { container } = setup({ plantedBugs: planted([hint(1, 'A slip.')], 'caught') });
    expect(screen.getByText(CAUGHT)).toBeInTheDocument();
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    expect(container.querySelector('[data-status="caught"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Which line?' })).toBeDisabled();
  });

  it('keeps the warning while the bug is pending or applied', () => {
    const { unmount } = setup({ plantedBugs: planted([], 'applied') });
    expect(screen.getByText(WARNING)).toBeInTheDocument();
    unmount();
    setup({ plantedBugs: planted([], 'pending') });
    expect(screen.getByText(WARNING)).toBeInTheDocument();
  });
});
