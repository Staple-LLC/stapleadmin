// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import {
  api,
  type TeamFeature,
  type TeamJob,
  type Workforce,
} from '../lib/api';
import PurrseOffice from './purrse-office';

vi.mock('../lib/api', () => ({
  api: {
    office: vi.fn(),
    growth: vi.fn(),
    evaluations: vi.fn(),
    changeGrowth: vi.fn(),
    features: vi.fn(),
    featureAction: vi.fn(),
    featureQA: vi.fn(),
    qaStatus: vi.fn(),
    workforce: vi.fn(),
    updateWhatsAppAlerts: vi.fn(),
    getWhatsAppAlerts: async () => ({
      enabled: false,
      history: [],
      available: true,
    }),
    getOutcomes: async () => ({
      enabled: false,
      outcomes: [],
      eligible: [],
      metrics: [],
    }),
  },
  ApiError: class extends Error {},
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
const now = Date.UTC(2026, 11, 31, 2);
const review: TeamJob = {
  id: '10',
  title: 'Draft launch plan',
  priority: 'normal',
  desk: 'marketing',
  source: 'owner',
  state: 'approval',
  updatedAt: now,
  due: null,
  reason: null,
  result: 'Launch in phases.',
};
const team: Workforce = {
  enabled: true,
  available: true,
  learning: false,
  schedule: [
    { desk: 'engineering', title: 'Check the build', nextAt: now + 3600000 },
  ],
  budget: {
    used: 200,
    limit: 3000,
    automatedUsed: 0,
    automatedLimit: 2400,
    todayUsed: 0,
    todayLimit: 80,
    desks: {},
  },
  jobs: [
    review,
    {
      ...review,
      id: '11',
      title: 'Draft blocked',
      state: 'blocked',
      reason: 'Unverified claim withheld. Retry limit reached.',
      result: null,
    },
    {
      ...review,
      id: '12',
      title: 'Check app',
      desk: 'engineering',
      code: {
        repo: 'mobile',
        path: 'src/file.ts',
        status: 'testing',
        baseSha: null,
        commitSha: null,
        runId: null,
        prNumber: null,
        reason: null,
      },
    },
    { ...review, id: '13', title: 'Completed report', state: 'completed' },
    { ...review, id: '14', title: 'Another report', state: 'approval' },
  ],
};
async function mount(
  features: TeamFeature[] = [],
  enabled = true,
  workforce = team,
) {
  vi.mocked(api.features).mockResolvedValue({ features, enabled });
  vi.mocked(api.featureQA).mockResolvedValue(null);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.mocked(api.office).mockResolvedValue({
    now,
    runs: [{ id: 'job-12', status: 'active' }],
    workforce,
  });
  vi.mocked(api.qaStatus).mockResolvedValue({
    tester: {
      state: 'passed',
      updated: now,
      review: 'Automated visual checks · 1 review signal across 7 screens',
    },
  });
  const client = new QueryClient();
  const { container } = render(
    <QueryClientProvider client={client}>
      <PurrseOffice />
    </QueryClientProvider>,
  );
  const frame = container.querySelector('iframe')!;
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(readFileSync('public/office/index.html', 'utf8'));
  doc.close();
  fireEvent.load(frame);
  const root = doc.getElementById('purrse-studio')!;
  await waitFor(() => expect(root.dataset.view).toBe('overview'));
  const get = (id: string) => within(doc.getElementById(id)!);
  const nav = get('hq-nav');
  const inbox = get('hq-inbox');
  return { root, doc, inbox, nav, get, client };
}

it('shows a closed monitoring check outside the inbox and opens its evidence directly', async () => {
  const { get, doc } = await mount([], true, {
    ...team,
    jobs: [
      {
        ...review,
        id: '22',
        title: 'Check the morning priorities',
        state: 'completed',
        source: 'schedule',
        result: null,
        investigation: {
          outcome: 'monitoring',
          summary: 'No decision is due.',
          nextStep: 'Check again tomorrow.',
          evidence: [
            {
              source: 'Task board',
              status: 'Checked',
              checkedAt: now,
              detail: 'No urgent tasks.',
            },
          ],
        },
      },
    ],
  });
  expect(
    get('hq-today').getByText(/0 awaiting review · 0 blocked/),
  ).toBeTruthy();
  fireEvent.click(
    get('hq-summary').getByRole('button', {
      name: /morning priorities.*Monitoring/,
    }),
  );
  expect(doc.querySelector('.task-report[open]')?.textContent).toContain(
    'No urgent tasks.',
  );
  expect(api.workforce).not.toHaveBeenCalled();
});

it('opens only the requested report and never submits an owner decision while navigating', async () => {
  const { inbox, root, doc, get } = await mount();
  expect(get('hq-live').getByText('Engineering task in progress')).toBeTruthy();
  expect(inbox.getByRole('button', { name: /To review 2/ })).toBeTruthy();
  fireEvent.click(inbox.getByRole('button', { name: /Draft launch plan/ }));
  expect(root.dataset.view).toBe('task');
  expect(doc.querySelectorAll('.jobs li')).toHaveLength(1);
  expect(doc.querySelector('.task-report[open]')?.textContent).toContain(
    'Launch in phases.',
  );
  fireEvent.click(
    get('workforce').getByRole('button', { name: /Back to Today/ }),
  );
  expect(root.dataset.view).toBe('overview');
  fireEvent.click(inbox.getByRole('button', { name: /In progress 1/ }));
  expect(inbox.getByRole('button', { name: /Check app/ })).toBeTruthy();
  fireEvent.click(inbox.getByRole('button', { name: /Blocked 1/ }));
  fireEvent.click(inbox.getByRole('button', { name: /Draft blocked/ }));
  expect(doc.querySelector('.jobs .reason')?.textContent).toContain(
    'could not verify',
  );
  expect(api.workforce).not.toHaveBeenCalled();
});

it('takes an access blocker from Today to its guidance and connection status without retrying', async () => {
  const summary = 'GitHub Actions · Backend · The provider denied read access.';
  const nextStep = 'Check Actions read access for this repository only.';
  const { get, root, inbox } = await mount([], true, {
    ...team,
    jobs: [
      {
        ...review,
        title: 'Check backend builds',
        desk: 'engineering',
        source: 'monitor',
        state: 'blocked',
        result: null,
        reason: summary + ' ' + nextStep,
        investigation: {
          outcome: 'needs_owner',
          summary,
          nextStep,
          evidence: [
            {
              checkId: 'backend-ci',
              source: 'GitHub Actions · Backend',
              status: 'Access denied',
              checkedAt: now,
              detail: summary,
            },
          ],
        },
      },
    ],
  });
  expect(get('hq-today').getByText('A source needs your help')).toBeTruthy();
  expect(
    inbox.getByRole('button', {
      name: /Check backend builds.*Needs your input/,
    }),
  ).toBeTruthy();
  fireEvent.click(get('hq-today').getByRole('button', { name: 'See why' }));
  expect(root.dataset.view).toBe('task');
  const board = get('workforce');
  expect(board.getAllByText(/The provider denied read access/)).toHaveLength(1);
  expect(board.getAllByText(/Check Actions read access/)).toHaveLength(1);
  expect(board.getByText('Access denied')).toBeTruthy();
  fireEvent.click(board.getByRole('button', { name: 'View connections' }));
  expect(root.dataset.view).toBe('sources');
  expect(api.workforce).not.toHaveBeenCalled();
});
it('keeps unsent task text through switches, shows QA flags and never opts into alerts', async () => {
  const { root, get, nav, doc } = await mount();
  fireEvent.click(get('hq-action').getByText('New task'));
  const input = doc.querySelector<HTMLInputElement>('.queue form input')!;
  fireEvent.change(input, { target: { value: 'Review the budget' } });
  fireEvent.click(nav.getByText('Settings'));
  fireEvent.click(get('hq-menu').getByText('WhatsApp alerts'));
  expect(root.dataset.view).toBe('alerts');
  fireEvent.click(nav.getByText('Today'));
  fireEvent.click(
    get('hq-summary').getByRole('button', { name: /Passed · 1 to inspect/ }),
  );
  expect(root.dataset.view).toBe('qa');
  fireEvent.click(get('hq-action').getByText('Continue draft'));
  expect(root.dataset.view).toBe('tasks');
  expect(doc.querySelector<HTMLInputElement>('.queue form input')?.value).toBe(
    'Review the budget',
  );
  expect(api.workforce).not.toHaveBeenCalled();
  expect(api.updateWhatsAppAlerts).not.toHaveBeenCalled();
});
it('switches from desks to activity, resets replay on return and clears private summaries after disconnect', async () => {
  const { doc, root, nav, client } = await mount();
  const follow = vi.fn();
  doc.addEventListener('office-follow', follow);
  fireEvent(doc, new Event('office-activity'));
  expect(root.dataset.view).toBe('activity');
  fireEvent.click(nav.getByText('Today'));
  expect(follow).toHaveBeenCalledOnce();
  vi.mocked(api.office).mockRejectedValue(new Error('unavailable'));
  await client.refetchQueries({ queryKey: ['purrse-office'] });
  await waitFor(() => expect(root.dataset.view).toBe('loading'));
  expect(root.textContent).not.toContain('Draft launch plan');
  expect(root.textContent).toContain('Retry now');
});
const feature: TeamFeature = {
  id: '123',
  version: 2,
  brief: 'Find transactions by merchant',
  scope: 'mobile',
  state: 'review',
  attempt: 1,
  reservedCents: 6,
  updatedAt: now,
  steps: [
    {
      role: 'Engineering',
      status: 'Passed',
      summary: 'Search tests passed',
      url: 'https://github.com/Staple-LLC/purrse/actions/runs/10',
    },
    {
      role: 'QA',
      status: 'Ready',
      summary: 'Checked device',
      url: 'https://github.com.example.org/a',
    },
  ],
  note: 'Review the change',
};
it('creates a scoped build only after consent and a meaningful brief', async () => {
  const { nav, get, root } = await mount();
  fireEvent.click(nav.getByText('Tasks'));
  fireEvent.click(get('hq-menu').getByText('Feature builds'));
  expect(root.dataset.view).toBe('features');
  const view = within(
    get('workforce').getByRole('region', { name: 'Feature review centre' }),
  );
  fireEvent.click(await view.findByText('New feature'));
  const form = within(view.getByRole('form', { name: 'New feature' }));
  const submit = form.getByText('Queue feature') as HTMLButtonElement;
  fireEvent.click(form.getByRole('checkbox'));
  expect(submit.disabled).toBe(true);
  fireEvent.change(form.getByRole('textbox'), {
    target: { value: feature.brief },
  });
  fireEvent.change(form.getByRole('combobox'), { target: { value: 'both' } });
  expect(submit.disabled).toBe(true);
  expect(api.featureAction).not.toHaveBeenCalled();
  fireEvent.click(form.getByRole('checkbox'));
  fireEvent.click(submit);
  await waitFor(() =>
    expect(api.featureAction).toHaveBeenCalledWith({
      action: 'create',
      brief: feature.brief,
      scope: 'both',
    }),
  );
});
it('shows evidence for the matching build and separates internal approval from opening drafts', async () => {
  const { get, client } = await mount([feature]);
  vi.mocked(api.featureQA).mockResolvedValue({
    id: feature.id,
    images: { search: '/9j/' },
  });
  fireEvent.click(get('hq-summary').getByText(/Feature builds/));
  const view = within(
    get('workforce').getByRole('region', { name: 'Feature review centre' }),
  );
  fireEvent.click(await view.findByText(feature.brief));
  expect(await view.findByAltText('search')).toBeTruthy();
  expect(view.getAllByText('View on GitHub')).toHaveLength(1);
  fireEvent.click(view.getByText('Approve internally'));
  expect(api.featureAction).not.toHaveBeenCalled();
  expect(view.queryByText('Open draft PRs')).toBeNull();
  const approved = { ...feature, state: 'approved', version: 3 };
  vi.mocked(api.features).mockResolvedValue({
    features: [approved],
    enabled: true,
  });
  fireEvent.click(view.getByText('Confirm · Approve internally'));
  await waitFor(() =>
    expect(api.featureAction).toHaveBeenCalledWith({
      action: 'approve',
      id: '123',
      version: 2,
    }),
  );
  fireEvent.click(await view.findByText('Open draft PRs'));
  expect(api.featureAction).toHaveBeenCalledTimes(1);
  vi.mocked(api.features).mockResolvedValue({
    features: [{ ...approved, version: 4 }],
    enabled: true,
  });
  await client.refetchQueries({ queryKey: ['purrse-features'], exact: true });
  await waitFor(() =>
    expect(view.queryByText('Confirm · Open draft PRs')).toBeNull(),
  );
  fireEvent.click(view.getByText('Open draft PRs'));
  fireEvent.click(view.getByText('Confirm · Open draft PRs'));
  await waitFor(() =>
    expect(api.featureAction).toHaveBeenCalledWith({
      action: 'release',
      id: '123',
      version: 4,
    }),
  );
});
it('respects attempt limits and locks unknown states and disabled builds', async () => {
  const { get, client } = await mount([
    { ...feature, state: 'blocked', attempt: 3 },
  ]);
  fireEvent.click(get('hq-summary').getByText(/Feature builds/));
  const view = within(
    get('workforce').getByRole('region', { name: 'Feature review centre' }),
  );
  fireEvent.click(await view.findByText(feature.brief));
  await view.findByText(/All three attempts/);
  expect(view.queryByText('Retry build')).toBeNull();
  expect(view.queryByText('Request changes')).toBeNull();
  vi.mocked(api.features).mockResolvedValue({
    features: [{ ...feature, state: 'unknown' }],
    enabled: true,
  });
  await client.refetchQueries({ queryKey: ['purrse-features'], exact: true });
  await view.findByText('Check status');
  expect(view.queryByText('Cancel build')).toBeNull();
  vi.mocked(api.features).mockResolvedValue({
    features: [feature],
    enabled: false,
  });
  await client.refetchQueries({ queryKey: ['purrse-features'], exact: true });
  await view.findByText(/Feature builds are off/);
  expect(view.queryByText('Approve internally')).toBeNull();
  expect(view.queryByText('New feature')).toBeNull();
  expect(api.featureAction).not.toHaveBeenCalled();
});
it('replaces the full brief and never shows another build’s screenshots', async () => {
  const { get } = await mount([{ ...feature, state: 'blocked' }]);
  vi.mocked(api.featureQA).mockResolvedValue({
    id: '456',
    images: { other: '/9j/' },
  });
  fireEvent.click(get('hq-summary').getByText(/Feature builds/));
  const view = within(
    get('workforce').getByRole('region', { name: 'Feature review centre' }),
  );
  fireEvent.click(await view.findByText(feature.brief));
  await view.findByText(/No test screenshots/);
  expect(view.queryByAltText('other')).toBeNull();
  fireEvent.click(view.getByText('Request changes'));
  const submit = view.getByText(
    'Confirm · Request changes',
  ) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  const brief = 'Search by payee and handle empty results';
  fireEvent.change(view.getByRole('textbox'), { target: { value: brief } });
  fireEvent.click(submit);
  await waitFor(() =>
    expect(api.featureAction).toHaveBeenCalledWith({
      action: 'revise',
      version: feature.version,
      id: feature.id,
      brief,
    }),
  );
});

it('shows the live delivery setting and a direct review action without spending or sending', async () => {
  const { get, root } = await mount();
  const panel = get('hq-summary');
  fireEvent.click(await panel.findByRole('button', { name: /WhatsApp Off/ }));
  expect(root.dataset.view).toBe('alerts');
  fireEvent.click(get('hq-nav').getByText('Today'));
  fireEvent.click(get('hq-today').getByText('Review next'));
  expect(root.dataset.view).toBe('task');
  expect(api.workforce).not.toHaveBeenCalled();
  expect(api.updateWhatsAppAlerts).not.toHaveBeenCalled();
});

it('opens goals inside Performance without starting a trial', async () => {
  vi.mocked(api.growth).mockResolvedValue({
    goals: [],
    rules: [],
    automatic: false,
    scheduled: true,
    learning: true,
    monitoring: true,
  });
  const { root, get, nav } = await mount();
  fireEvent.click(nav.getByText('Performance'));
  fireEvent.click(get('hq-menu').getByText('Goals & projects'));
  expect(root.dataset.view).toBe('growth');
  await waitFor(() => expect(root.textContent).toContain('Set a target'));
  expect(api.changeGrowth).not.toHaveBeenCalled();
});
