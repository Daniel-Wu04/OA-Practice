import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ScenarioListItem } from '@lp/shared';
import type { StartDialogProps } from '../contracts';
import { StartDialog } from './StartDialog';

afterEach(cleanup);

const scenario: ScenarioListItem = {
  id: 'tasks-api',
  title: 'Tasks API',
  profile: 'amazon-oa',
  summary: 'Fix two bugs in a small tasks API.',
  timeLimitMinutes: 60,
  stageCount: 1,
  kind: 'practice',
  valid: true,
};

function renderDialog(props: Partial<StartDialogProps> = {}) {
  const onStart = vi.fn();
  const onCancel = vi.fn();
  render(<StartDialog scenario={scenario} starting={false} onStart={onStart} onCancel={onCancel} {...props} />);
  return { onStart, onCancel };
}

describe('StartDialog', () => {
  it('is a modal dialog labelled by its "Start {title}" heading', () => {
    renderDialog();
    const dialog = screen.getByRole('dialog', { name: 'Start Tasks API' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.tagName).toBe('DIV');
    expect(within(dialog).getByRole('heading', { name: 'Start Tasks API' })).toBeInTheDocument();
  });

  it('shows the scenario time limit', () => {
    renderDialog({ scenario: { ...scenario, timeLimitMinutes: 45 } });
    expect(screen.getByText('Time limit: 45 min')).toBeInTheDocument();
  });

  it('offers Practice (selected) and Test in a Mode group, each with its hint', () => {
    renderDialog();
    const group = within(screen.getByRole('group', { name: 'Mode' }));
    expect(group.getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual(['practice', 'test']);
    expect(group.getByRole('radio', { name: 'Practice' })).toBeChecked();
    expect(group.getByRole('radio', { name: 'Test' })).not.toBeChecked();
    expect(
      group.getByText("The timer won't stop you; hints and a coach on request, recorded and shown to the grader."),
    ).toBeInTheDocument();
    expect(group.getByText('Hard time limit; no help until you submit.')).toBeInTheDocument();
    expect(group.getByRole('radio', { name: 'Practice' })).toHaveAccessibleDescription(
      "The timer won't stop you; hints and a coach on request, recorded and shown to the grader.",
    );
    expect(group.getByRole('radio', { name: 'Test' })).toHaveAccessibleDescription(
      'Hard time limit; no help until you submit.',
    );
  });

  it('has the unreliable junior checkbox checked by default', () => {
    renderDialog();
    expect(
      screen.getByRole('checkbox', { name: 'Unreliable junior (plants subtle bugs in some answers)' }),
    ).toBeChecked();
  });

  it('focuses the selected radio on open', () => {
    renderDialog();
    expect(screen.getByRole('radio', { name: 'Practice' })).toHaveFocus();
  });

  it('starts Practice with unreliable on by default', async () => {
    const { onStart, onCancel } = renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith({ mode: 'practice', unreliable: true });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('starts Test with unreliable off once Test is chosen and the box unticked', async () => {
    const { onStart } = renderDialog();
    await userEvent.click(screen.getByRole('radio', { name: 'Test' }));
    expect(screen.getByRole('radio', { name: 'Test' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Practice' })).not.toBeChecked();
    await userEvent.click(screen.getByRole('checkbox', { name: /Unreliable junior/ }));
    expect(screen.getByRole('checkbox', { name: /Unreliable junior/ })).not.toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith({ mode: 'test', unreliable: false });
  });

  it('starts Test with unreliable still on when only the mode is changed', async () => {
    const { onStart } = renderDialog();
    await userEvent.click(screen.getByRole('radio', { name: 'Test' }));
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith({ mode: 'test', unreliable: true });
  });

  it('Cancel calls onCancel and does not start', async () => {
    const { onStart, onCancel } = renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onStart).not.toHaveBeenCalled();
  });

  it('Escape calls onCancel and does not start', async () => {
    const { onStart, onCancel } = renderDialog();
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onStart).not.toHaveBeenCalled();
  });

  it('disables Start and Cancel while starting, and Escape does nothing', async () => {
    const { onStart, onCancel } = renderDialog({ starting: true });
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(onCancel).not.toHaveBeenCalled();
    expect(onStart).not.toHaveBeenCalled();
  });

  it('shows no alert without an error', () => {
    renderDialog();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    renderDialog({ error: null });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the error as an alert above the buttons, and the buttons work again', async () => {
    const { onStart, onCancel } = renderDialog({ error: 'Could not start the session: no disk space' });
    const dialog = within(screen.getByRole('dialog', { name: 'Start Tasks API' }));
    const alert = dialog.getByRole('alert');
    expect(alert).toHaveTextContent('Could not start the session: no disk space');
    const start = dialog.getByRole('button', { name: 'Start' });
    expect(alert.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(start).toBeEnabled();
    expect(dialog.getByRole('button', { name: 'Cancel' })).toBeEnabled();

    await userEvent.click(start);
    expect(onStart).toHaveBeenCalledExactlyOnceWith({ mode: 'practice', unreliable: true });
    await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('keeps its choices when starting flips on and back off after a failed start', async () => {
    const onStart = vi.fn();
    const onCancel = vi.fn();
    const { rerender } = render(<StartDialog scenario={scenario} starting={false} onStart={onStart} onCancel={onCancel} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Test' }));
    rerender(<StartDialog scenario={scenario} starting onStart={onStart} onCancel={onCancel} />);
    rerender(<StartDialog scenario={scenario} starting={false} onStart={onStart} onCancel={onCancel} />);
    expect(screen.getByRole('radio', { name: 'Test' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
