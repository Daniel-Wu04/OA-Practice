import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HistoryRoute } from './HistoryRoute';
import { makeSummary, mockFetch, resetLocation } from './testUtils';

const active = makeSummary({ sessionId: 's-active', startedAt: '2026-10-10T08:00:00.000Z', status: 'active' });
const graded = makeSummary({ sessionId: 's-graded', startedAt: '2026-10-09T08:00:00.000Z', status: 'graded' });

beforeEach(resetLocation);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('HistoryRoute', () => {
  it('lists sessions and opens active ones in the workspace, others as reports', async () => {
    mockFetch({ 'GET /api/sessions': { body: [active, graded] } });
    const user = userEvent.setup();
    render(<HistoryRoute />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'History', level: 1 })).toBeInTheDocument();

    const rows = screen.getAllByRole('row').slice(1); // skip the header row
    await user.click(rows[0]!.querySelector('button')!);
    await waitFor(() => expect(window.location.hash).toBe('#/session/s-active'));
    await user.click(rows[1]!.querySelector('button')!);
    await waitFor(() => expect(window.location.hash).toBe('#/report/s-graded'));
  });

  it('shows a load error with Retry', async () => {
    const { routes } = mockFetch({ 'GET /api/sessions': { status: 500, body: { error: 'Boom' } } });
    render(<HistoryRoute />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Boom');
    routes['GET /api/sessions'] = { body: [] };
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/No sessions yet/)).toBeInTheDocument();
  });
});
