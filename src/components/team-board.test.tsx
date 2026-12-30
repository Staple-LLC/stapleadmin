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
function proposal(github = false, learning?: boolean) {
  mount({
    ...example,
    enabled: true,
    github,
    learning,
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
it.each([
  ['approve', 'Approve internally', 'Approved internally.'],
  ['reject', 'Reject', 'Proposal rejected.'],
])(
  'sends optional, bounded feedback for %s',
  async (decision, label, status) => {
    proposal(false, true);
    fireEvent.change(screen.getByLabelText('Review decision'), {
      target: { value: decision },
    });
    const field = screen.getByLabelText('Feedback (optional)');
    expect(field.getAttribute('maxlength')).toBe('240');
    expect(field.hasAttribute('required')).toBe(false);
    fireEvent.change(field, { target: { value: '  Be specific  ' } });
    click(label);
    await screen.findByText(status);
    expect(action).toHaveBeenCalledWith({
      action: decision,
      id: '1',
      title: 'Be specific',
    });
  },
);
it('keeps optional feedback out of GitHub requests', async () => {
  proposal(true, true);
  fireEvent.change(screen.getByLabelText('Feedback (optional)'), {
    target: { value: 'Shorter please' },
  });
  fireEvent.change(screen.getByLabelText('Review decision'), {
    target: { value: 'issue-mobile' },
  });
  expect(screen.queryByLabelText('Feedback (optional)')).toBeNull();
  click('Approve & execute');
  await screen.findByText(/GitHub action queued/);
  expect(action).toHaveBeenCalledWith({ action: 'issue-mobile', id: '1' });
});
it('keeps approval available without capturing feedback while learning is off', async () => {
  proposal(false, false);
  expect(screen.queryByLabelText('Feedback (optional)')).toBeNull();
  click('Approve internally');
  await screen.findByText('Approved internally.');
  expect(action).toHaveBeenCalledWith({ action: 'approve', id: '1' });
});
it('turns learning off without pausing work', async () => {
  const { refresh } = mount({ ...example, learning: true });
  click('Turn off learning');
  await screen.findByText('Automatic learning turned off.');
  expect(action).toHaveBeenCalledWith({ action: 'learning-off' });
  expect(refresh).toHaveBeenCalledOnce();
});
it('requires confirmation before enabling automatic learning', async () => {
  mount({ ...example, learning: false });
  click('Turn on learning');
  expect(screen.getByText(/WhatsApp messages/)).toBeTruthy();
  click('Cancel');
  expect(action).not.toHaveBeenCalled();
  click('Turn on learning');
  click('Confirm learning');
  await screen.findByText('Automatic learning turned on.');
  expect(action).toHaveBeenCalledWith({ action: 'learning-on' });
});
it('can request a revision when learning is off', async () => {
  proposal(false, false);
  fireEvent.change(screen.getByLabelText('Review decision'), {
    target: { value: 'revise' },
  });
  const field = screen.getByLabelText('Instructions');
  expect(field.hasAttribute('required')).toBe(true);
  fireEvent.change(field, { target: { value: 'Check the timeframe.' } });
  click('Request changes');
  await screen.findByText('Revision queued.');
  expect(action).toHaveBeenCalledWith({
    action: 'revise',
    id: '1',
    title: 'Check the timeframe.',
  });
});
it('omits the controls when the dashboard connects to an earlier release', () => {
  proposal();
  expect(
    screen.queryByRole('region', { name: 'Automatic learning' }),
  ).toBeNull();
  expect(screen.queryByLabelText('Feedback (optional)')).toBeNull();
});
it('shows decision-only lessons, renders feedback as text, and removes only the confirmed lesson', async () => {
  const lesson = {
    id: '8',
    desk: 'operations' as const,
    decision: 'reject',
    title: 'Audit review',
    feedback: '<em>Avoid speculation</em>',
    updatedAt: at,
  };
  const { refresh } = mount({
    ...example,
    learning: false,
    lessons: [
      lesson,
      { ...lesson, id: '9', decision: 'approve', feedback: '' },
    ],
  });
  fireEvent.click(screen.getByText('Recent review lessons (2)'));
  expect(screen.getByText('<em>Avoid speculation</em>')).toBeTruthy();
  expect(screen.getByText(/Decision only/)).toBeTruthy();
  click('Forget lesson for task #9');
  click('Cancel');
  expect(action).not.toHaveBeenCalled();
  click('Forget lesson for task #8');
  click('Confirm removal');
  await screen.findByText('Review lesson removed.');
  expect(action).toHaveBeenCalledWith({ action: 'forget-lesson', id: '8' });
  expect(action).toHaveBeenCalledOnce();
  expect(refresh).toHaveBeenCalledOnce();
});
