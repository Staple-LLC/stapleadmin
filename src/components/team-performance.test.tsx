// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type {
  OfficeMonitoring,
  OutcomeReport,
  TeamJob,
  TeamOutcome,
  Workforce,
} from '../lib/api';
import TeamPerformance from './team-performance';

const api = vi.hoisted(() => ({ getOutcomes: vi.fn(), startOutcome: vi.fn() }));
vi.mock('../lib/api', () => ({ api }));

const at = Date.UTC(2026, 11, 31, 1);
const base: TeamJob = {
  desk: 'engineering',
  id: '4',
  source: 'owner',
  state: 'completed',
  decision: 'approve',
  title: 'Ship the new tutorial',
  priority: 'high',
  due: null,
  reason: null,
  result: 'Reduce the number of steps.',
  updatedAt: at,
};
const example: Workforce = {
  available: true,
  enabled: true,
  learning: true,
  schedule: [],
  budget: {
    used: 10,
    limit: 3000,
    automatedUsed: 10,
    automatedLimit: 2400,
    todayUsed: 1,
    todayLimit: 80,
    desks: { engineering: 10 },
  },
  lessons: [
    {
      id: '4',
      title: base.title,
      desk: base.desk,
      decision: 'approve',
      feedback: '',
      updatedAt: at,
    },
  ],
  jobs: [base],
};
const report: OutcomeReport = {
  enabled: true,
  eligible: ['4'],
  metrics: [
    {
      id: 'onboarding',
      source: 'PostHog',
      label: 'Onboarding completion',
      days: 8,
      baseline: '51.0% (51/100)',
    },
    {
      id: 'sentry-fatal',
      source: 'Sentry',
      label: 'Unresolved fatal issues',
      days: 7,
      baseline: null,
    },
  ],
  outcomes: [],
};
const outcome: TeamOutcome = {
  taskId: '4',
  desk: 'engineering',
  title: base.title,
  metric: 'onboarding',
  status: 'pending',
  baseline: '51.0% (51/100)',
  followup: null,
  startedAt: at,
  dueAt: at + 8 * 86400000,
  measuredAt: null,
  detail: 'Waiting for a full window.',
};
function mount(team = example, monitoring?: OfficeMonitoring) {
  const client = new QueryClient();
  const ui = (data: Workforce) => (
    <QueryClientProvider client={client}>
      <TeamPerformance team={data} monitoring={monitoring} />
    </QueryClientProvider>
  );
  const { rerender } = render(ui(team));
  return (next: Workforce) => rerender(ui(next));
}
beforeEach(() => {
  api.getOutcomes.mockResolvedValue(report);
  api.startOutcome.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('separates decisions, open work, discarded drafts, repeated monitor reviews and reserved cost', async () => {
  mount({
    ...example,
    jobs: [
      base,
      { ...base, id: '5', decision: 'revise' },
      { ...base, id: '6', decision: 'reject' },
      { ...base, id: '7', decision: 'complete' },
      { ...base, id: '8', decision: 'draft-mobile' },
      { ...base, id: '9', decision: null, state: 'approval' },
      {
        ...base,
        id: '10',
        decision: null,
        source: 'monitor',
        monitorId: 'mobile-ci',
      },
      {
        ...base,
        id: '11',
        decision: null,
        source: 'monitor',
        monitorId: 'mobile-ci',
        reason: 'No longer current.',
      },
    ],
  });
  await screen.findByText('Approved recommendation');
  const engineering = within(screen.getByText('Engineering').closest('li')!);
  const count = (label: string) =>
    engineering.getByText(label).nextElementSibling?.textContent;
  expect(count('Approved / rejected')).toBe('1 / 1');
  expect(count('Revisions requested')).toBe('1');
  expect(count('Reports finished')).toBe('5');
  expect(count('Open now')).toBe('1');
  expect(count('Reserved this month')).toBe('$0.10');
  expect(
    screen.getByText(/mobile-ci · 2 reviews · Latest status unknown/),
  ).toBeTruthy();
  expect(api.startOutcome).not.toHaveBeenCalled();
});

it('counts only verified investigations as finished reports', async () => {
  const outcomes = [
    'verified',
    'partial',
    'monitoring',
    'inconclusive',
  ] as const;
  mount({
    ...example,
    jobs: outcomes.map((outcome) => ({
      ...base,
      id: outcome,
      decision: null,
      investigation: { outcome, summary: 'Status', nextStep: '', evidence: [] },
    })),
  });
  await screen.findByText('Approved recommendation');
  const engineering = within(screen.getByText('Engineering').closest('li')!);
  expect(
    engineering.getByText('Reports finished').nextElementSibling?.textContent,
  ).toBe('1');
  expect(
    engineering.getByText('Open now').nextElementSibling?.textContent,
  ).toBe('0');
});
async function selectChange() {
  const select = await screen.findByLabelText('Approved recommendation');
  fireEvent.change(select, { target: { value: '4' } });
  const metric = screen.getByLabelText('Metric to compare');
  expect(
    (screen.getByRole('option', { name: /Sentry/ }) as HTMLOptionElement)
      .disabled,
  ).toBe(true);
  fireEvent.change(metric, { target: { value: 'onboarding' } });
  return screen.getByRole('button', { name: 'Confirm live and track' });
}
it('only records the confirmed task and selected metric and reloads the server reading', async () => {
  mount();
  const submit = await selectChange();
  expect(screen.getByText(/check again in 8 days/)).toBeTruthy();
  expect(
    screen.getByText('PostHog · Onboarding completion', { selector: 'b' }),
  ).toBeTruthy();
  expect(api.startOutcome).not.toHaveBeenCalled();
  api.getOutcomes.mockResolvedValue({
    ...report,
    eligible: [],
    outcomes: [outcome],
  });
  fireEvent.click(submit);
  await screen.findByText('Waiting for follow-up');
  expect(api.startOutcome).toHaveBeenCalledExactlyOnceWith({
    taskId: '4',
    metric: 'onboarding',
  });
  expect(screen.queryByText('Confirm live and track')).toBeNull();
  expect(screen.getByText(/Follow-up due .* MYT/)).toBeTruthy();
});
it('hides forgotten comparisons immediately, including when a refresh fails', async () => {
  api.getOutcomes.mockResolvedValue({
    ...report,
    eligible: [],
    outcomes: [
      {
        ...outcome,
        status: 'worsened',
        followup: '40.0%',
        measuredAt: outcome.dueAt,
      },
    ],
  });
  const update = mount();
  await screen.findByText('Worsened');
  expect(screen.getByText('40.0%')).toBeTruthy();
  api.getOutcomes.mockRejectedValue(new Error('private service info'));
  update({ ...example, lessons: [] });
  expect(screen.queryByText(base.title)).toBeNull();
  await screen.findByText('Couldn’t load comparisons.');
  expect(screen.queryByText('private service info')).toBeNull();
  api.getOutcomes.mockResolvedValue({ ...report, eligible: [] });
  fireEvent.click(screen.getByText('Retry comparisons'));
  await screen.findByText(/within 21 days/);
});
it('shows missing readings without implying improvement or recording a zero', async () => {
  api.getOutcomes.mockResolvedValue({
    ...report,
    enabled: false,
    eligible: [],
    outcomes: [
      {
        ...outcome,
        measuredAt: outcome.dueAt,
        status: 'inconclusive',
        detail: 'No complete reading.',
      },
    ],
  });
  mount({ ...example, learning: false });
  await screen.findByText('Inconclusive');
  expect(screen.getByText('No reliable reading')).toBeTruthy();
  expect(screen.getByText(/Comparisons are paused/)).toBeTruthy();
  expect(screen.queryByRole('form')).toBeNull();
});
it('offers no tracking if the readings are stale', async () => {
  api.getOutcomes.mockResolvedValue({
    ...report,
    metrics: report.metrics.map((m) => ({ ...m, baseline: null })),
  });
  mount();
  await screen.findByText(/Waiting for enough recent data/);
  expect(screen.queryByRole('form')).toBeNull();
});
it('does not retry a write or claim success when tracking cannot be confirmed', async () => {
  api.startOutcome.mockRejectedValue(new Error('private service info'));
  mount();
  fireEvent.click(await selectChange());
  await screen.findByText(/Couldn’t confirm tracking/);
  await waitFor(() => expect(api.getOutcomes).toHaveBeenCalledTimes(2));
  expect(api.startOutcome).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/Tracking started/)).toBeNull();
  expect(screen.queryByText('private service info')).toBeNull();
});

it('shows the current health of a previously flagged check without crediting the agent for a fix', async () => {
  mount(
    {
      ...example,
      jobs: [
        { ...base, source: 'monitor', decision: null, monitorId: 'mobile-ci' },
      ],
    },
    {
      available: true,
      enabled: true,
      checkedAt: at,
      checks: [
        {
          id: 'mobile-ci',
          label: 'Mobile checks',
          status: 'healthy',
          detail: 'Check passed.',
          desk: 'engineering',
          taskId: null,
          checkedAt: at,
        },
      ],
    },
  );
  await screen.findByText(/1 check · 0 repeated · 1 now healthy/);
  expect(
    screen.getByText(/Mobile checks · 1 review · Latest status healthy/),
  ).toBeTruthy();
  expect(
    screen.getByText(/healthy check alone cannot verify a fix/),
  ).toBeTruthy();
});
