// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, it, expect, vi } from 'vitest';
import type { Workforce } from '../lib/api';
import TeamBoard from './team-board';

const action = vi.hoisted(() => vi.fn());
vi.mock('../lib/api', () => ({
  api: { workforce: action },
  ApiError: class extends Error {},
}));
const at = Date.UTC(2026, 11, 31, 1);
const example: Workforce = {
  available: true,
  enabled: false,
  budget: {
    used: 50,
    limit: 3000,
    automatedUsed: 20,
    automatedLimit: 2400,
    todayUsed: 2,
    todayLimit: 80,
    desks: { chief: 2 },
  },
  schedule: [{ desk: 'chief', title: 'Morning plan', nextAt: at }],
  jobs: [
    {
      id: '1',
      desk: 'marketing',
      title: 'Write copy',
      priority: 'normal',
      state: 'backlog',
      source: 'owner',
      result: null,
      reason: null,
      updatedAt: at,
      due: null,
    },
    {
      id: '2',
      desk: 'operations',
      title: 'Upcoming review',
      priority: 'high',
      state: 'running',
      source: 'owner',
      result: null,
      reason: null,
      updatedAt: at,
      due: null,
    },
    {
      id: '3',
      desk: 'engineering',
      title: 'Test plan',
      priority: 'low',
      state: 'completed',
      source: 'schedule',
      result: '<i>report</i>',
      reason: null,
      updatedAt: at,
      due: null,
    },
  ],
};
function mount(team = example) {
  const refresh = vi.fn().mockResolvedValue(null),
    viewRun = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TeamBoard
        team={team}
        runs={[{ id: 'job-3' }]}
        refresh={refresh}
        viewRun={viewRun}
      />
    </QueryClientProvider>,
  );
  return { refresh, viewRun };
}
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));
it('shows MYT schedule and reserved dollars, resumes explicitly and refreshes', async () => {
  const { refresh } = mount();
  expect(screen.getByText(/31 Dec, 09:00/, { selector: 'time' })).toBeTruthy();
  expect(screen.getByText('$0.02 / $0.80')).toBeTruthy();
  expect(action).not.toHaveBeenCalled();
  click('Resume');
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(action).toHaveBeenCalledWith({ action: 'resume' });
});
it('queues a trimmed owner assignment with a desk, date and priority', async () => {
  mount();
  click('New task');
  const field = (label: string | RegExp, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  field('Task', '  Plan a campaign  ');
  field(/Assign to/, 'marketing');
  field(/Priority/, 'high');
  field(/Due date/, '2027-01-02');
  click('Queue task');
  await screen.findByText('Task queued.');
  expect(action).toHaveBeenCalledWith({
    action: 'create',
    title: 'Plan a campaign',
    desk: 'marketing',
    priority: 'high',
    due: '2027-01-02',
  });
});
it('filters by status, escapes reports and opens recorded activity', () => {
  const { viewRun } = mount();
  expect(screen.queryByText('Test plan')).toBeNull();
  expect(screen.getAllByText('Mark complete')).toHaveLength(1);
  fireEvent.change(screen.getByLabelText('Filter task status'), {
    target: { value: 'completed' },
  });
  expect(screen.getByText('<i>report</i>')).toBeTruthy();
  expect(screen.queryByText('Mark complete')).toBeNull();
  click('View activity');
  expect(viewRun).toHaveBeenCalledWith('job-3');
});
it('blocks assignments when unavailable but still allows confirmed closure', async () => {
  mount({ ...example, available: false });
  expect((screen.getByText('Queue review') as HTMLButtonElement).disabled).toBe(
    true,
  );
  click('Mark complete');
  expect(action).not.toHaveBeenCalled();
  click('Confirm completion');
  await screen.findByText('Task marked complete.');
  expect(action).toHaveBeenCalledWith({ action: 'complete', id: '1' });
});
it('does not retry or expose raw errors if a queue action is unconfirmed', async () => {
  action.mockRejectedValue(new Error('private provider detail'));
  const { refresh } = mount();
  click('Queue review');
  expect((await screen.findByRole('alert')).textContent).not.toContain(
    'private provider detail',
  );
  expect(refresh).toHaveBeenCalledOnce();
  expect(action).toHaveBeenCalledOnce();
  expect(action).toHaveBeenCalledWith({ action: 'queue', id: '1' });
});
it('explains that blocked work needs a retry and still allows pausing', async () => {
  mount({
    ...example,
    enabled: true,
    budget: { ...example.budget, todayUsed: 80 },
  });
  expect(
    screen.getByText(/Requeue blocked tasks after the reset/),
  ).toBeTruthy();
  click('Pause');
  await screen.findByText('New automated work paused.');
  expect(action).toHaveBeenCalledWith({ action: 'pause' });
});
function proposal(github = false) {
  mount({
    ...example,
    enabled: true,
    github,
    jobs: [
      {
        ...example.jobs[0],
        desk: 'engineering',
        state: 'approval',
        result: 'Sample report',
      },
    ],
  });
  fireEvent.click(screen.getByText('Read report & decide'));
}
it('separates approval from publication when GitHub is off', async () => {
  proposal();
  expect(screen.queryByText('Create mobile issue')).toBeNull();
  click('Approve internally');
  await screen.findByText('Approved internally.');
  expect(action).toHaveBeenCalledWith({ action: 'approve', id: '1' });
});
it('requests a new revision with owner feedback', async () => {
  proposal();
  fireEvent.change(screen.getByLabelText('Review decision'), {
    target: { value: 'revise' },
  });
  fireEvent.change(screen.getByLabelText('Instructions'), {
    target: { value: 'Shorter please' },
  });
  click('Request changes');
  await screen.findByText('Revision queued.');
  expect(action).toHaveBeenCalledWith({
    action: 'revise',
    title: 'Shorter please',
    id: '1',
  });
});
it('shows the exact repository before authorizing a draft', async () => {
  proposal(true);
  fireEvent.change(screen.getByLabelText('Review decision'), {
    target: { value: 'draft-backend' },
  });
  expect(screen.getByText('Staple-LLC/purrse-backend')).toBeTruthy();
  expect(action).not.toHaveBeenCalled();
  click('Approve & execute');
  await screen.findByText(/GitHub action queued/);
  expect(action).toHaveBeenCalledWith({ action: 'draft-backend', id: '1' });
});
it('links a completed GitHub delivery to the intended repository', () => {
  mount({
    ...example,
    jobs: [
      {
        ...example.jobs[2],
        decision: 'issue-mobile',
        delivery: 'created',
        githubNumber: '31',
      },
    ],
  });
  fireEvent.change(screen.getByLabelText('Filter task status'), {
    target: { value: 'completed' },
  });
  expect(
    screen.getByRole('link', { name: 'View #31' }).getAttribute('href'),
  ).toBe('https://github.com/Staple-LLC/purrse/issues/31');
});
