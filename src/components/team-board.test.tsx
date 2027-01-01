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
import type {
  CodeRun,
  Investigation,
  OfficeMonitoring,
  TeamJob,
  Workforce,
} from '../lib/api';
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
function mount(team = example, monitoring?: OfficeMonitoring) {
  const refresh = vi.fn().mockResolvedValue(null),
    viewRun = vi.fn();
  const client = new QueryClient();
  const board = (team: Workforce, feed = monitoring) => (
    <QueryClientProvider client={client}>
      <TeamBoard
        team={team}
        monitoring={feed}
        runs={[{ id: 'job-3' }]}
        refresh={refresh}
        viewRun={viewRun}
      />
    </QueryClientProvider>
  );
  const { rerender } = render(board(team));
  return {
    refresh,
    viewRun,
    update: (next: Workforce, feed?: OfficeMonitoring) =>
      rerender(board(next, feed)),
  };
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
const teamReady = { ...example, enabled: true, dynamicTeams: true };
const specialistsOption = () =>
  screen.getByRole<HTMLInputElement>('checkbox', {
    name: 'Bring in three specialists',
  });
it('queues a parallel advisory review only for the selected task', async () => {
  const { refresh } = mount(teamReady);
  click('New task');
  expect(specialistsOption().checked).toBe(false);
  const change = (label: string | RegExp, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  change('Task', '  Review split receipts  ');
  change(/Priority/, 'high');
  change(/Due date/, '2027-01-03');
  fireEvent.click(specialistsOption());
  expect(screen.getByText(/Backend, Frontend and QA review/)).toBeTruthy();
  expect(screen.getByText(/first pass reserves \$0.05/)).toBeTruthy();
  expect(
    screen.getByText(/Retries count toward the same AI budget/),
  ).toBeTruthy();
  expect(
    screen.getByText(/won’t change code. You can get an approval alert/),
  ).toBeTruthy();
  expect(action).not.toHaveBeenCalled();
  click('Queue team review');
  await screen.findByText(/Team review queued/);
  expect(action).toHaveBeenCalledOnce();
  expect(action).toHaveBeenCalledWith({
    action: 'create-team',
    desk: 'engineering',
    title: 'Review split receipts',
    priority: 'high',
    due: '2027-01-03',
  });
  expect(refresh).toHaveBeenCalledOnce();
  click('New task');
  expect(specialistsOption().checked).toBe(false);
});
it('clears specialist opt-in when changing desk or cancelling a draft', async () => {
  mount(teamReady);
  const selectDesk = (value: string) =>
    fireEvent.change(screen.getByLabelText(/Assign to/), { target: { value } });
  click('New task');
  fireEvent.click(specialistsOption());
  click('Cancel');
  click('New task');
  expect(specialistsOption().checked).toBe(false);
  fireEvent.click(specialistsOption());
  selectDesk('operations');
  expect(screen.queryByRole('checkbox')).toBeNull();
  selectDesk('engineering');
  expect(specialistsOption().checked).toBe(false);
  fireEvent.change(screen.getByLabelText('Task'), {
    target: { value: 'Review OCR' },
  });
  click('Queue task');
  await screen.findByText('Task queued.');
  expect(action).toHaveBeenCalledWith({
    action: 'create',
    title: 'Review OCR',
    desk: 'engineering',
    priority: 'normal',
    due: null,
  });
});
it('keeps old servers compatible and prevents accidental downgrade after a refresh', () => {
  const { update } = mount();
  click('New task');
  expect(screen.queryByRole('checkbox')).toBeNull();
  update(teamReady);
  const field = screen.getByLabelText<HTMLInputElement>('Task');
  fireEvent.change(field, { target: { value: 'Check the release' } });
  fireEvent.click(specialistsOption());
  update({ ...teamReady, dynamicTeams: false });
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.getByRole('alert').textContent).toContain(
    'Team reviews are unavailable',
  );
  fireEvent.submit(field.form!);
  expect(action).not.toHaveBeenCalled();
});
it('marks team assignments on the board through completion and preserves replay', () => {
  const { viewRun } = mount({
    ...teamReady,
    jobs: [
      { ...example.jobs[2], source: 'owner', specialists: true },
      ...example.jobs.slice(0, 2),
    ],
  });
  expect(screen.queryByText(/Backend, Frontend & QA/)).toBeNull();
  fireEvent.change(screen.getByLabelText('Filter task status'), {
    target: { value: 'completed' },
  });
  expect(screen.getByText(/Backend, Frontend & QA/)).toBeTruthy();
  click('View activity');
  expect(viewRun).toHaveBeenCalledWith('job-3');
});
it('retries a blocked team review on the original assignment', async () => {
  mount({
    ...teamReady,
    jobs: [
      {
        ...example.jobs[2],
        source: 'owner',
        state: 'blocked',
        specialists: true,
      },
    ],
  });
  click('Retry team review');
  await screen.findByText('Task queued.');
  expect(action).toHaveBeenCalledOnce();
  expect(action).toHaveBeenCalledWith({ action: 'queue', id: '3' });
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
  expect(screen.queryByText('Prepare a code change')).toBeNull();
  expect(screen.queryByText(/Code changes need/)).toBeNull();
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

const task: TeamJob = {
  ...example.jobs[0],
  desk: 'engineering',
  state: 'approval',
  title: 'Improve labels',
  result: 'Clarify the date format.',
};
const mobile = { repo: 'mobile', path: 'src/date.ts' } as const;
const backend = { repo: 'backend', path: 'src/date.ts' } as const;
const coding: Workforce = {
  ...example,
  enabled: true,
  github: true,
  coding: true,
  targets: [mobile, backend],
  jobs: [task],
};
const check: Investigation = {
  outcome: 'inconclusive',
  summary: 'No recent build was found.',
  nextStep: 'Check again after the next build.',
  evidence: [
    {
      source: 'Backend',
      status: 'No runs',
      checkedAt: at,
      detail: '<b>No build status</b>',
    },
    {
      source: 'Mobile',
      status: 'Unavailable',
      checkedAt: null,
      detail: 'No data.',
    },
  ],
};

it('filters closed checks by finding and desk without offering an approval or retry', () => {
  const closed: TeamJob = {
    ...task,
    id: '20',
    state: 'completed',
    source: 'schedule',
    result: null,
    reason: check.summary + ' ' + check.nextStep,
    investigation: check,
  };
  mount({
    ...coding,
    jobs: [
      closed,
      {
        ...closed,
        id: '22',
        desk: 'chief',
        title: 'Check the queue',
        investigation: { ...check, outcome: 'monitoring' },
      },
      example.jobs[2],
    ],
  });
  expect(screen.queryByText(check.summary)).toBeNull();
  expect(screen.queryByText(/awaiting your review/)).toBeNull();
  const status = screen.getByLabelText('Filter task status');
  fireEvent.change(status, { target: { value: 'inconclusive' } });
  expect(screen.getByText(check.summary)).toBeTruthy();
  expect(screen.getByText(/Check again after the next build/)).toBeTruthy();
  expect(screen.queryByText('Check the queue')).toBeNull();
  fireEvent.click(screen.getByText('What was checked'));
  const evidence = screen.getByLabelText('Sources checked');
  expect(evidence.textContent).toContain('No runs');
  expect(evidence.querySelectorAll('time')).toHaveLength(1);
  expect(evidence.querySelector('time')?.textContent).toBe('31 Dec, 09:00 MYT');
  expect(evidence.textContent).toContain('<b>No build status</b>');
  expect(evidence.querySelector('dd b')).toBeNull();
  expect(screen.queryByText('Retry')).toBeNull();
  expect(screen.queryByText('Review decision')).toBeNull();
  fireEvent.change(status, { target: { value: 'monitoring' } });
  expect(screen.getByText('Check the queue')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Filter task desk'), {
    target: { value: 'engineering' },
  });
  expect(screen.getByText('No matching tasks.')).toBeTruthy();
  expect(action).not.toHaveBeenCalled();
});

it.each(['partial', 'verified'] as const)(
  'shows a %s briefing topic once with a single summary and next step',
  (outcome) => {
    mount({
      ...coding,
      jobs: [
        {
          ...task,
          id: '22',
          title: 'Morning briefing',
          desk: 'chief',
          state: 'completed',
          source: 'schedule',
          investigation: { ...check, outcome },
          result: 'Owner queue\n' + check.summary + ' ' + check.nextStep,
        },
      ],
    });
    fireEvent.change(screen.getByLabelText('Filter task status'), {
      target: { value: outcome },
    });
    fireEvent.click(screen.getByText('What was checked'));
    expect(screen.getByText('Owner queue')).toBeTruthy();
    expect(screen.getAllByText(/No recent build was found/)).toHaveLength(1);
    expect(
      screen.getAllByText(/Check again after the next build/),
    ).toHaveLength(1);
  },
);

it.each(['', 'Engineering draft\n\nChief of Staff\n'])(
  'keeps legacy partial reviews internal even after another draft (%s)',
  (prefix) => {
    const result = prefix + 'Partial review · I could not verify this claim.';
    mount({ ...coding, jobs: [{ ...task, result }] });
    fireEvent.click(screen.getByText('Read report & decide'));
    expect(screen.getByText(/Partial review ·/)).toBeTruthy();
    expect(screen.getByText('Request changes')).toBeTruthy();
    expect(screen.queryByText('Create mobile issue')).toBeNull();
    expect(screen.queryByText('Open backend draft PR')).toBeNull();
    expect(screen.queryByText('Prepare a code change')).toBeNull();
    expect(action).not.toHaveBeenCalled();
  },
);

it('keeps partial proposals internal while showing their evidence and separate report', () => {
  const { update } = mount({
    ...coding,
    jobs: [
      {
        ...task,
        reason: 'Separate context.',
        investigation: { ...check, outcome: 'partial' },
      },
    ],
  });
  fireEvent.click(screen.getByText('Read report & decide'));
  expect(screen.getByText(check.summary)).toBeTruthy();
  expect(screen.getByText(task.result!)).toBeTruthy();
  expect(screen.getByText('Separate context.')).toBeTruthy();
  expect(screen.getByText('Request changes')).toBeTruthy();
  expect(screen.queryByText('Create mobile issue')).toBeNull();
  expect(screen.queryByText('Open backend draft PR')).toBeNull();
  expect(screen.queryByText('Prepare a code change')).toBeNull();
  update({
    ...coding,
    jobs: [{ ...task, investigation: { ...check, outcome: 'verified' } }],
  });
  expect(screen.getByText('Prepare a code change')).toBeTruthy();
  expect(screen.getByText('Create mobile issue')).toBeTruthy();
  expect(action).not.toHaveBeenCalled();
});

it('surfaces a genuine access blocker without suggesting a successful check', () => {
  const blocker: TeamJob = {
    ...task,
    state: 'blocked',
    source: 'monitor',
    result: null,
    investigation: {
      outcome: 'needs_owner',
      summary: 'The source is disconnected.',
      nextStep: 'Reconnect the source.',
      evidence: [],
    },
  };
  mount({
    ...coding,
    jobs: [
      blocker,
      { ...blocker, id: '98', title: 'Old blocker', state: 'completed' },
    ],
  });
  fireEvent.change(screen.getByLabelText('Filter task status'), {
    target: { value: 'needs_owner' },
  });
  expect(screen.queryByText('Old blocker')).toBeNull();
  expect(screen.getByText('Blocked · Needs your input')).toBeTruthy();
  fireEvent.click(screen.getByText('What was checked'));
  expect(screen.getByText('No source details available.')).toBeTruthy();
  expect(screen.queryByText('Retry')).toBeNull();
  expect(screen.queryByText('Read report & decide')).toBeNull();
  expect(action).not.toHaveBeenCalled();
});

const passed: CodeRun = {
  ...backend,
  status: 'passed',
  baseSha: 'a'.repeat(40),
  commitSha: 'b'.repeat(40),
  runId: '74',
  prNumber: null,
  reason: null,
};
const withRun = (changes: Partial<CodeRun>): Workforce => ({
  ...coding,
  jobs: [{ ...task, code: { ...passed, ...changes } }],
});
const openCode = () => {
  fireEvent.click(screen.getByText('Read report & decide'));
  fireEvent.click(screen.getByText('Prepare a code change'));
  return screen.getByLabelText(/File to change/) as HTMLSelectElement;
};

it.each([mobile, backend])(
  'requests permission for exactly one $repo file separately from internal and GitHub decisions',
  async ({ repo, path }) => {
    const { refresh } = mount(coding);
    const field = openCode();
    expect(field.value).toBe('');
    expect(screen.queryByText('Confirm & run checks')).toBeNull();
    expect(screen.getByText('Create mobile issue')).toBeTruthy();
    fireEvent.change(field, { target: { value: repo + ':' + path } });
    expect(
      screen.getByText(
        'Staple-LLC/purrse' + (repo === 'mobile' ? '' : '-backend'),
      ),
    ).toBeTruthy();
    expect(screen.getByText(/Allow up to \$0.08/)).toBeTruthy();
    expect(screen.getByText('purrse-hq/code-1')).toBeTruthy();
    expect(action).not.toHaveBeenCalled();
    click('Confirm & run checks');
    expect(action).not.toHaveBeenCalled();
    const acceptance = 'Display the calendar date',
      test = 'Check the first day of January';
    fireEvent.change(screen.getByLabelText('Expected result'), {
      target: { value: acceptance },
    });
    fireEvent.change(screen.getByLabelText('Regression test'), {
      target: { value: test },
    });
    fireEvent.click(screen.getByLabelText(/reviewed the plan/));
    click('Confirm & run checks');
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(action).toHaveBeenCalledWith({
      action: 'code-' + repo,
      id: task.id,
      title: path,
      plan: { acceptance, test, confirmed: true },
    });
    expect(action).toHaveBeenCalledOnce();
  },
);

it('rechecks the selected file against the latest targets and never substitutes another repository', () => {
  const { update } = mount(coding);
  const field = openCode();
  fireEvent.change(field, { target: { value: 'mobile:' + mobile.path } });
  update({ ...coding, targets: [backend] });
  expect(field.value).toBe('');
  expect(screen.queryByText('Confirm & run checks')).toBeNull();
  fireEvent.submit(field.form!);
  expect(action).not.toHaveBeenCalled();
});

it('limits code requests to owner-assigned Engineering proposals awaiting review', () => {
  const { update } = mount(coding);
  for (const change of [
    { source: 'schedule' },
    { source: 'monitor' },
    { desk: 'marketing' },
    { state: 'review' },
    { decision: 'approve' },
    { result: null },
  ] as Partial<TeamJob>[]) {
    update({ ...coding, jobs: [{ ...task, ...change }] });
    expect(screen.queryByText('Prepare a code change')).toBeNull();
  }
});

it('explains unavailable coding and keeps report decisions available', () => {
  const { update } = mount({ ...coding, coding: false });
  fireEvent.click(screen.getByText('Read report & decide'));
  expect(screen.getByText(/dedicated GitHub key/)).toBeTruthy();
  update({ ...coding, enabled: false });
  expect(screen.getByText(/Resume the team schedule/)).toBeTruthy();
  update({ ...coding, available: false });
  expect(screen.getByText(/team is offline/)).toBeTruthy();
  update({ ...coding, targets: [] });
  expect(screen.getByText(/No files are enabled/)).toBeTruthy();
  expect(screen.queryByText('Prepare a code change')).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Approve internally' }),
  ).toBeTruthy();
});

it.each(['queued', 'preparing', 'testing', 'requested', 'opening'] as const)(
  'locks review and completion while code is %s',
  async (status) => {
    const { update } = mount(withRun({ status }));
    expect(screen.queryByText(/awaiting your review/)).toBeNull();
    expect(screen.queryByLabelText('Review decision')).toBeNull();
    expect(screen.queryByText('Mark complete')).toBeNull();
    expect(screen.queryByText('Open draft PR')).toBeNull();
    expect(screen.queryByText('Prepare a code change')).toBeNull();
    if (status === 'queued' || status === 'requested') {
      click(
        status === 'queued' ? 'Cancel queued change' : 'Cancel queued draft',
      );
      await screen.findByText('Queued request cancelled.');
      expect(action).toHaveBeenCalledWith({
        action: 'code-cancel',
        id: task.id,
      });
      if (status === 'requested') {
        update(withRun({ status: 'passed' }));
        expect(screen.getByText('Open draft PR')).toBeTruthy();
        expect(screen.getByText('View diff')).toBeTruthy();
      }
    } else {
      expect(screen.queryByText(/Cancel queued/)).toBeNull();
    }
  },
);

it.each(['passed', 'cancelled', 'failed', 'unconfirmed'] as const)(
  'restores internal decisions after code is %s without allowing repeat writes',
  (status) => {
    mount(withRun({ status }));
    fireEvent.click(screen.getByText('Read report & decide'));
    const decisions = screen.getByLabelText(
      'Review decision',
    ) as HTMLSelectElement;
    expect([...decisions.options].map((option) => option.value)).toEqual([
      'approve',
      'revise',
      'reject',
    ]);
    expect(screen.getByText('Mark complete')).toBeTruthy();
    expect(screen.queryByText('Prepare a code change')).toBeNull();
    if (status !== 'passed')
      expect(screen.queryByText('Open draft PR')).toBeNull();
  },
);

it('links the exact tested diff and checks, then requires separate confirmation for the draft PR', async () => {
  const { update } = mount(withRun({}));
  const url = 'https://github.com/Staple-LLC/purrse-backend';
  expect(screen.getByText('View diff').getAttribute('href')).toBe(
    url + '/compare/' + passed.baseSha + '...' + passed.commitSha,
  );
  expect(screen.getByText('View checks').getAttribute('href')).toBe(
    url + '/actions/runs/74',
  );
  click('Open draft PR');
  click('Cancel');
  click('Open draft PR');
  update({ ...withRun({}), enabled: false });
  expect(screen.queryByText('Confirm draft PR')).toBeNull();
  update({ ...withRun({}), coding: false });
  expect(screen.queryByText('Open draft PR')).toBeNull();
  update(withRun({ commitSha: 'c'.repeat(40) }));
  expect(screen.queryByText('Confirm draft PR')).toBeNull();
  click('Open draft PR');
  expect(action).not.toHaveBeenCalled();
  click('Confirm draft PR');
  await screen.findByText(/Draft PR queued. Check Completed/);
  expect(action).toHaveBeenCalledOnce();
  expect(action).toHaveBeenCalledWith({ action: 'code-draft', id: task.id });
});

it('shows the draft in Completed and never treats it as a GitHub issue', () => {
  mount({
    ...coding,
    jobs: [
      {
        ...task,
        state: 'completed',
        decision: 'code-draft',
        githubNumber: '14',
        code: { ...passed, ...mobile, status: 'draft', prNumber: '14' },
      },
    ],
  });
  fireEvent.change(screen.getByLabelText('Filter task status'), {
    target: { value: 'completed' },
  });
  expect(screen.getByText('Draft PR #14').getAttribute('href')).toBe(
    'https://github.com/Staple-LLC/purrse/pull/14',
  );
  expect(screen.queryByText('View #14')).toBeNull();
  expect(screen.queryByText('Open draft PR')).toBeNull();
});

it('rejects malformed GitHub identifiers and renders failure details as plain text', () => {
  const { update } = mount(
    withRun({ baseSha: 'main', runId: '../../', prNumber: '3#other' }),
  );
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.queryByText('Open draft PR')).toBeNull();
  update(
    withRun({
      repo: 'other' as CodeRun['repo'],
      status: 'unconfirmed',
      reason: '<i>Check status</i>',
    }),
  );
  expect(screen.getByText('<i>Check status</i>')).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
});

const monitor: OfficeMonitoring = {
  available: true,
  enabled: false,
  checkedAt: null,
  checks: [],
};
const monitoringTask: TeamJob = {
  ...example.jobs[2],
  source: 'monitor',
  title: 'Review recurring failures',
  result: '<b>Internal review</b>',
};
const findings: OfficeMonitoring = {
  ...monitor,
  enabled: true,
  checkedAt: at,
  checks: [
    {
      id: 'api',
      label: 'API health',
      status: 'healthy',
      checkedAt: at,
      desk: 'operations',
      taskId: null,
      detail: 'Service is reachable.',
    },
    {
      id: 'product',
      label: 'Weekly engagement',
      status: 'unknown',
      checkedAt: null,
      desk: 'marketing',
      taskId: null,
      detail: 'Limited sample.',
    },
    {
      id: 'tasks',
      label: 'Pending reviews',
      status: 'watch',
      checkedAt: at,
      desk: 'chief',
      taskId: '99',
      detail: 'One observation.',
    },
    {
      id: 'errors',
      label: 'Mobile errors',
      status: 'alert',
      checkedAt: at,
      desk: 'engineering',
      taskId: '3',
      detail: '<em>Confirmed signal</em>',
    },
  ],
};
const monitoredTeam: Workforce = {
  ...example,
  enabled: true,
  jobs: [monitoringTask],
};

it('asks before enabling monitoring and respects a paused team', async () => {
  const { refresh, update } = mount(example, monitor);
  expect(action).not.toHaveBeenCalled();
  click('Turn on monitoring');
  expect(
    screen.getByText(
      /aggregate data and check Purrse’s public health endpoint/,
    ),
  ).toBeTruthy();
  expect(
    screen.getByText(/4 internal reviews a day using your existing AI budget/),
  ).toBeTruthy();
  expect(
    screen.getByText(
      /Urgent alerts can reach you on WhatsApp if you enable them separately/,
    ),
  ).toBeTruthy();
  click('Cancel');
  expect(action).not.toHaveBeenCalled();
  click('Turn on monitoring');
  click('Start monitoring');
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(action).toHaveBeenCalledWith({ action: 'monitor-on' });
  expect(action).toHaveBeenCalledOnce();
  update(example, { ...monitor, enabled: true });
  expect(screen.getByText(/Checks and reviews are paused/)).toBeTruthy();
  update(monitoredTeam, { ...monitor, enabled: true });
  expect(screen.getByText('Waiting for the first scan.')).toBeTruthy();
  expect(screen.queryByText('Healthy')).toBeNull();
});

it('prevents opt-in offline but permits stopping pending reviews with confirmation', async () => {
  const { refresh, update } = mount(example, { ...monitor, available: false });
  click('Turn on monitoring');
  expect(screen.queryByText('Start monitoring')).toBeNull();
  update({ ...example, available: false }, { ...findings, available: false });
  click('Turn off monitoring');
  expect(screen.getByText(/clear the latest readings/)).toBeTruthy();
  click('Cancel');
  expect(action).not.toHaveBeenCalled();
  click('Turn off monitoring');
  click('Stop monitoring');
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(action).toHaveBeenCalledWith({ action: 'monitor-off' });
  expect(action).toHaveBeenCalledOnce();
});

it('does not expose provider failures or automatically repeat an uncertain change', async () => {
  action.mockRejectedValue(new Error('private diagnostic'));
  mount(monitoredTeam, monitor);
  click('Turn on monitoring');
  click('Start monitoring');
  const message = await screen.findByRole('alert');
  expect(message.textContent).toContain('Check the monitoring status');
  expect(message.textContent).not.toContain('private diagnostic');
  expect(action).toHaveBeenCalledOnce();
});

it('prioritizes alerts, shows MYT times and presents the linked review as plain text', () => {
  const { update } = mount(monitoredTeam, findings);
  const area = screen.getByRole('region', { name: 'Automatic monitoring' });
  expect(screen.getByText('1 alert across 4 checks')).toBeTruthy();
  expect(screen.getByText('Last scan · 31 Dec, 09:00 MYT')).toBeTruthy();
  expect(
    [...area.querySelectorAll('summary b')].map((node) => node.textContent),
  ).toEqual(['Alert', 'Watching', 'Unknown', 'Healthy']);
  expect(screen.getByText('Engineering · Task #3 · Completed')).toBeTruthy();
  fireEvent.click(screen.getByText('Mobile errors'));
  expect(screen.getByText('<em>Confirmed signal</em>')).toBeTruthy();
  expect(screen.getByText('<b>Internal review</b>')).toBeTruthy();
  expect(area.querySelector('em')).toBeNull();
  expect(screen.getByText('This task is no longer on the board.')).toBeTruthy();
  update(monitoredTeam, { ...findings, checkedAt: at + 60_000 });
  expect(area.querySelector('details[open]')).toBeTruthy();
  expect(action).not.toHaveBeenCalled();
});

it('explains deferred reviews only for alerts without a task', () => {
  const { update } = mount(monitoredTeam, findings);
  expect(screen.queryByText(/Review deferred/)).toBeNull();
  update(monitoredTeam, {
    ...findings,
    checks: findings.checks.map((check) => ({ ...check, taskId: null })),
  });
  fireEvent.click(screen.getByText('Mobile errors'));
  expect(screen.getByText(/daily limit or 24-hour cooldown/)).toBeTruthy();
  expect(screen.getByText('1 alert across 4 checks')).toBeTruthy();
  expect(action).not.toHaveBeenCalled();
});

it('never displays a different type of task as a monitoring report', () => {
  mount(example, findings);
  expect(screen.queryByText('<i>report</i>')).toBeNull();
  expect(
    screen.getAllByText('This task is no longer on the board.'),
  ).toHaveLength(2);
});

it('shows the linked investigation in Monitoring without treating a closed check as verified', () => {
  mount(
    {
      ...monitoredTeam,
      jobs: [
        {
          ...monitoringTask,
          result: null,
          reason: check.summary + ' ' + check.nextStep,
          investigation: check,
        },
      ],
    },
    findings,
  );
  expect(screen.getByText('Engineering · Task #3 · Inconclusive')).toBeTruthy();
  fireEvent.click(screen.getByText('Mobile errors'));
  expect(screen.getByText(check.summary + ' ' + check.nextStep)).toBeTruthy();
  expect(action).not.toHaveBeenCalled();
});

it.each(['blocked', 'approval', 'queued'] as const)(
  'keeps %s monitor tasks read-only even with GitHub enabled',
  (state) => {
    mount(
      {
        ...monitoredTeam,
        coding: true,
        github: true,
        jobs: [{ ...monitoringTask, state }],
      },
      monitor,
    );
    expect(screen.getByText(/· Monitoring ·/)).toBeTruthy();
    expect(screen.queryByText('Mark complete')).toBeNull();
    expect(screen.queryByText('Retry')).toBeNull();
    expect(screen.queryByText('Read report & decide')).toBeNull();
    expect(screen.queryByText('Prepare a code change')).toBeNull();
    expect(screen.queryByText(/awaiting your review/)).toBeNull();
    expect(action).not.toHaveBeenCalled();
  },
);

it('selects parallel review only for cross-stack work with room in the budget and leaves queueing to the owner', () => {
  const { update } = mount(teamReady);
  click('New task');
  fireEvent.change(screen.getByLabelText('Task'), {
    target: { value: 'Review the iOS receipt screen and backend API' },
  });
  click('Choose team for me');
  expect(specialistsOption().checked).toBe(true);
  update({ ...teamReady, budget: { ...teamReady.budget, todayUsed: 79 } });
  click('Choose team for me');
  expect(specialistsOption().checked).toBe(false);
  expect(action).not.toHaveBeenCalled();
});

it('explains the next step for paused and scheduled reviews without changing a task', () => {
  const team: Workforce = {
    ...example,
    jobs: [{ ...example.jobs[0], state: 'review', result: 'Draft work' }],
  };
  const { update } = mount(team);
  expect(screen.getByText(/Resume the team schedule to continue/)).toBeTruthy();
  const row = screen.getByText('Write copy').closest('li');
  expect(row?.dataset.taskId).toBe('1');
  expect(row?.tabIndex).toBe(-1);
  update({ ...team, enabled: true });
  expect(
    screen.getByText(/Chief of Staff checks this report next/),
  ).toBeTruthy();
  expect(screen.queryByText('Read report & decide')).toBeNull();
  expect(action).not.toHaveBeenCalled();
});

it('makes closing a report distinct from approving it', () => {
  proposal();
  click('Mark complete');
  expect(screen.getByText(/without approving it/)).toBeTruthy();
  click('Cancel');
  expect(action).not.toHaveBeenCalled();
});
