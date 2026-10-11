import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RoadmapResponse } from '@lp/shared';
import type { RoadmapProps } from '../contracts';
import { Roadmap } from './Roadmap';

afterEach(cleanup);

const topics: RoadmapResponse = [
  {
    id: 'workflow',
    title: 'The AI-assisted workflow',
    blurb: 'Orient, plan, ask scoped questions.',
    step: 0,
    learningScenarios: [{ scenarioId: 'guard-walk', title: 'Guard walkthrough' }],
    marks: { learned: true, practised: false, tested: false },
  },
  {
    id: 'validation-guards',
    title: 'Validation & guards',
    blurb: 'Missing input, existence and ownership checks.',
    step: 1,
    learningScenarios: [
      { scenarioId: 'guard-walk', title: 'Guard walkthrough' },
      { scenarioId: 'owner-walk', title: 'Ownership walkthrough' },
    ],
    marks: { learned: true, practised: true, tested: false },
  },
  {
    id: 'async',
    title: 'Async',
    blurb: 'Missing await and ordering mistakes.',
    step: 5,
    learningScenarios: [],
    marks: { learned: false, practised: false, tested: false },
  },
];

function renderRoadmap(props: Partial<RoadmapProps> = {}) {
  const onLearn = vi.fn();
  render(<Roadmap topics={topics} starting={false} onLearn={onLearn} {...props} />);
  return { onLearn };
}

function item(title: string): HTMLElement {
  return screen.getByRole('heading', { name: title }).closest('li') as HTMLElement;
}

describe('Roadmap', () => {
  it('is a Roadmap section with a one-line note', () => {
    renderRoadmap();
    const section = within(screen.getByRole('region', { name: 'Roadmap' }));
    expect(section.getByRole('heading', { level: 2, name: 'Roadmap' })).toBeInTheDocument();
    expect(section.getByText('Learn each topic, then practise it, then test yourself.')).toBeInTheDocument();
  });

  it('lists the topics in the given order, with step label, title and blurb', () => {
    renderRoadmap();
    const section = within(screen.getByRole('region', { name: 'Roadmap' }));
    expect(section.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'The AI-assisted workflow',
      'Validation & guards',
      'Async',
    ]);
    const list = section.getAllByRole('list')[0] as HTMLElement;
    expect(list.tagName).toBe('OL');
    expect(Array.from(list.children).map((li) => li.querySelector('h3')?.textContent)).toEqual([
      'The AI-assisted workflow',
      'Validation & guards',
      'Async',
    ]);

    const workflow = within(item('The AI-assisted workflow'));
    expect(workflow.getByText('Step 0')).toBeInTheDocument();
    expect(workflow.getByText('Orient, plan, ask scoped questions.')).toBeInTheDocument();
    expect(within(item('Validation & guards')).getByText('Step 1')).toBeInTheDocument();
    expect(within(item('Async')).getByText('Step 5')).toBeInTheDocument();
  });

  it('shows three chips per topic, lit by aria-label', () => {
    renderRoadmap();
    const workflow = within(item('The AI-assisted workflow'));
    expect(workflow.getByLabelText('Learned: done')).toHaveTextContent('Learned');
    expect(workflow.getByLabelText('Practised: not yet')).toHaveTextContent('Practised');
    expect(workflow.getByLabelText('Tested: not yet')).toHaveTextContent('Tested');

    const guards = within(item('Validation & guards'));
    expect(guards.getByLabelText('Learned: done')).toBeInTheDocument();
    expect(guards.getByLabelText('Practised: done')).toBeInTheDocument();
    expect(guards.getByLabelText('Tested: not yet')).toBeInTheDocument();

    const async = within(item('Async'));
    expect(async.getByLabelText('Learned: not yet')).toBeInTheDocument();
    expect(async.getByLabelText('Practised: not yet')).toBeInTheDocument();
    expect(async.getByLabelText('Tested: not yet')).toBeInTheDocument();
    expect(async.queryByLabelText(/: done$/)).not.toBeInTheDocument();
  });

  it('gives a lit chip a different style from an unlit one', () => {
    renderRoadmap();
    const guards = within(item('Validation & guards'));
    const lit = guards.getByLabelText('Learned: done');
    const unlit = guards.getByLabelText('Tested: not yet');
    expect(lit).toHaveAttribute('data-lit', 'true');
    expect(unlit).toHaveAttribute('data-lit', 'false');
    expect(lit.className).not.toBe(unlit.className);
  });

  it('has one Learn button per learning scenario, named after the scenario and the topic', () => {
    renderRoadmap();
    const guards = within(item('Validation & guards'));
    expect(guards.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Learn: Guard walkthrough',
      'Learn: Ownership walkthrough',
    ]);
    expect(guards.getByRole('button', { name: 'Learn Guard walkthrough — Validation & guards' })).toBeInTheDocument();
    expect(guards.getByRole('button', { name: 'Learn Ownership walkthrough — Validation & guards' })).toBeInTheDocument();
    // A scenario covering several topics appears under each of them.
    expect(
      within(item('The AI-assisted workflow')).getByRole('button', { name: 'Learn Guard walkthrough — The AI-assisted workflow' }),
    ).toBeInTheDocument();
  });

  it('starts the scenario of the Learn button that was clicked', async () => {
    const { onLearn } = renderRoadmap();
    await userEvent.click(screen.getByRole('button', { name: 'Learn Ownership walkthrough — Validation & guards' }));
    expect(onLearn).toHaveBeenCalledExactlyOnceWith('owner-walk');
  });

  it('says so when a topic has no learning scenario yet, and gives it no button', () => {
    renderRoadmap();
    const async = within(item('Async'));
    expect(async.getByText('No learning scenario yet.')).toBeInTheDocument();
    expect(async.queryByRole('button')).not.toBeInTheDocument();
    expect(within(item('Validation & guards')).queryByText('No learning scenario yet.')).not.toBeInTheDocument();
  });

  it('disables every Learn button while starting', () => {
    renderRoadmap({ starting: true });
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(3);
    for (const button of buttons) expect(button).toBeDisabled();
  });

  it('renders the section with an empty list when there are no topics', () => {
    renderRoadmap({ topics: [] });
    expect(screen.getByRole('heading', { level: 2, name: 'Roadmap' })).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });
});
