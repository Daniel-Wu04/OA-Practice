import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from './App';

function goTo(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('App', () => {
  it('renders the home heading', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Local Practice' })).toBeInTheDocument();
  });

  it('renders the session layout with all seven regions and the id', () => {
    render(<App />);
    goTo('#/session/abc');
    for (const name of ['Task', 'Timer', 'Files', 'Editor', 'Junior AI', 'Tests', 'Notes']) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    }
    expect(screen.getByText('Session abc')).toBeInTheDocument();
  });

  it('renders the report placeholder with the id', () => {
    render(<App />);
    goTo('#/report/xyz');
    expect(screen.getByText('Report xyz')).toBeInTheDocument();
  });

  it('renders Not found for an unknown hash', () => {
    render(<App />);
    goTo('#/nowhere');
    expect(screen.getByText('Not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '#/');
  });
});
