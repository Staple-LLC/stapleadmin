// @vitest-environment jsdom
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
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
