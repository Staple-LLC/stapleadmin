// @vitest-environment jsdom
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import type { UsageReport } from '../lib/api';
import AiUsage, { Report } from './ai-usage';

const mock = vi.hoisted(() => ({ changeAiBudget: vi.fn(), aiUsage: vi.fn() }));
vi.mock('../lib/api', () => ({ api: mock }));
const day = {
  day: '2026-12-01',
  spent: 3990000000,
  held: 10000000,
  inputs: 1200,
  cached: 500,
  outputs: 100,
  attempts: 4,
  accepted: 2,
  rejected: 1,
  scans: 20,
  assisted: 5,
};
const example: UsageReport = {
  today: day.day,
  budgetCents: 500,
  ceilingCents: 500,
  version: 4,
  model: 'gpt-5.4-nano',
  configured: true,
  days: [{ ...day, day: '2026-11-01' }, day],
};
function display(report: UsageReport) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Report report={report} />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it('uses current month only, includes holds in threshold and separates scan telemetry', () => {
  display(example);
  expect(screen.getByRole('alert').textContent).toContain('80%');
  expect(screen.getByText(/remaining/).textContent).toContain(
    '$1.00 remaining',
  );
  expect(screen.getByText('75.0%')).toBeTruthy();
  expect(screen.getByText('66.7%')).toBeTruthy();
});
it.each([50, 100])('shows %i percent budget alert', (n) => {
  display({ ...example, days: [{ ...day, held: 0, spent: n * 50000000 }] });
  expect(screen.getByRole('alert').textContent).toContain(n + '%');
});
it('submits cents with the version that was opened', async () => {
  mock.changeAiBudget.mockResolvedValue(undefined);
  display(example);
  fireEvent.click(screen.getByText('Edit budget'));
  fireEvent.change(screen.getByRole('spinbutton'), {
    target: { value: '2.50' },
  });
  fireEvent.click(screen.getByText('Save limit'));
  await waitFor(() =>
    expect(mock.changeAiBudget.mock.calls[0]?.[0]).toEqual({
      cents: 250,
      version: 4,
    }),
  );
});
it('distinguishes missing connection from zero usage', async () => {
  mock.aiUsage.mockRejectedValue(new Error());
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AiUsage />
    </QueryClientProvider>,
  );
  expect((await screen.findByRole('alert')).textContent).toContain(
    'unavailable',
  );
  expect(screen.queryByText('Edit budget')).toBeNull();
});

const empty = {
  unchanged: 0,
  corrected: 0,
  totalOnly: 0,
  failed: 0,
  abandoned: 0,
  durationMs: 0,
  durationSamples: 0,
};
const reportedDay = {
  ...day,
  onDevice: {
    ...empty,
    unchanged: 7,
    corrected: 1,
    failed: 2,
    abandoned: 1,
    durationMs: 6000,
    durationSamples: 6,
  },
  withAi: {
    ...empty,
    unchanged: 1,
    corrected: 1,
    totalOnly: 1,
    abandoned: 1,
    durationMs: 12000,
    durationSamples: 2,
  },
};
const outcomes = () =>
  within(screen.getByRole('region', { name: 'Scan outcomes' }));

it('uses itemized reviews for edits, measured scans for timing, and never infers outcomes from legacy volume', () => {
  display({
    ...example,
    today: '2026-12-02',
    days: [
      { ...reportedDay, day: '2026-11-30' },
      reportedDay,
      { ...day, day: '2026-12-02' },
    ],
  });
  const panel = outcomes();
  expect(panel.getByText('15 of 40 opt-in scans with an outcome')).toBeTruthy();
  expect(panel.getByText('2 of 10 itemized reviews')).toBeTruthy();
  expect(panel.getByText('20.0%')).toBeTruthy();
  expect(panel.getByText('2.25 s')).toBeTruthy();
  expect(panel.getByText('8 timed scans')).toBeTruthy();
  const labels = within(panel.getByRole('list'));
  expect(labels.getByText('Failed').textContent).toContain('2');
  expect(labels.getByText('Abandoned').textContent).toContain('2');
  expect(labels.getByText('Total only').textContent).toContain('1');
  fireEvent.click(panel.getByText('Compare on-device and AI requests'));
  const table = within(panel.getByRole('table'));
  expect(
    table.getByRole('row', { name: 'Amounts edited 1 (12.5%) 1 (50.0%)' }),
  ).toBeTruthy();
  expect(
    table.getByRole('row', { name: 'Average time 1.00 s 6.00 s' }),
  ).toBeTruthy();
  expect(panel.getByText(/fell back to the phone/)).toBeTruthy();
});

it('keeps outcomes unavailable for old clients, null proxies and impossible counts', () => {
  display({
    ...example,
    today: '2026-12-02',
    days: [
      day,
      {
        ...day,
        day: '2026-12-02',
        onDevice: null,
        withAi: { ...empty, corrected: 6 },
      },
    ],
  });
  expect(outcomes().getByText(/unavailable for these scans/)).toBeTruthy();
  expect(outcomes().queryByText('Amount correction rate')).toBeNull();
  expect(screen.getByText('75.0%')).toBeTruthy();
});

it('distinguishes an empty month from failures without timed or itemized reviews', () => {
  display({
    ...example,
    days: [{ ...day, scans: 0, assisted: 0, onDevice: empty, withAi: empty }],
  });
  expect(outcomes().getByText(/No opt-in receipt scans/)).toBeTruthy();
  cleanup();
  display({
    ...example,
    days: [
      {
        ...day,
        scans: 1,
        assisted: 1,
        onDevice: empty,
        withAi: { ...empty, failed: 1 },
      },
    ],
  });
  const panel = outcomes();
  expect(panel.getAllByText('—').length).toBeGreaterThanOrEqual(2);
  expect(panel.queryByText('0.0%')).toBeNull();
  expect(panel.getByText('No outcomes reported')).toBeTruthy();
  expect(
    within(panel.getByRole('list')).getByText('Failed').textContent,
  ).toContain('1');
});

it('distinguishes the photo reservation from text and preserves the $5 ceiling', () => {
  display({ ...example, days: [{ ...day, spent: 4990000000, held: 0 }] });
  expect(screen.getByText('Text requests only')).toBeTruthy();
  expect(screen.getByText(/reserves \$0.02/)).toBeTruthy();
  fireEvent.click(screen.getByText('Edit budget'));
  expect(screen.getByRole('spinbutton').getAttribute('max')).toBe('5');
});
