// @vitest-environment jsdom
import { afterEach, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api, type GrowthView } from '../lib/api';
import Growth from './growth';
vi.mock('../lib/api', () => ({
  api: { growth: vi.fn(), changeGrowth: vi.fn() },
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const base: GrowthView = {
  scheduled: true,
  monitoring: true,
  learning: true,
  automatic: false,
  rules: [],
  goals: [],
};
function mount(data = base) {
  vi.mocked(api.growth).mockResolvedValue(data);
  vi.mocked(api.changeGrowth).mockResolvedValue(data);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Growth go={vi.fn()} />
    </QueryClientProvider>,
  );
}
it('creates percentage targets using actual measured metrics', async () => {
  const v = mount();
  fireEvent.change(await v.findByLabelText('Metric'), {
    target: { value: 'onboarding' },
  });
  const target = v.getByLabelText('Target (%)');
  expect(target.getAttribute('max')).toBe('100');
  fireEvent.change(target, { target: { value: '75' } });
  fireEvent.change(v.getByLabelText('Deadline (MYT)'), {
    target: { value: '2027-01-30' },
  });
  fireEvent.click(v.getByText('Set goal'));
  await waitFor(() =>
    expect(vi.mocked(api.changeGrowth).mock.calls[0]?.[0]).toEqual({
      path: '',
      body: { metric: 'onboarding', target: 75, deadline: '2027-01-30' },
    }),
  );
});
it('requires explicit confirmation before automatic replay', async () => {
  const v = mount();
  fireEvent.click(await v.findByText('Enable weekly checks'));
  expect(api.changeGrowth).not.toHaveBeenCalled();
  fireEvent.click(v.getByText('Confirm enable weekly checks'));
  await waitFor(() =>
    expect(vi.mocked(api.changeGrowth).mock.calls[0]?.[0]).toEqual({
      path: '/automatic/on',
    }),
  );
});
it('keeps missing observations distinct from zero and displays owner handoff', async () => {
  const v = mount({
    ...base,
    goals: [
      {
        id: 7,
        label: 'Weekly app openers',
        metric: 'activity',
        baseline: 0,
        current: null,
        status: 'No fresh data',
        deadline: '2027-01-30',
        target: 500,
        steps: [{ task: 1, desk: 'chief', state: 'approval' }],
      },
    ],
  });
  await v.findByText('No fresh data');
  expect(v.queryByRole('progressbar')).toBeNull();
  v.getByText(/Your review/);
  fireEvent.click(v.getByText('End goal'));
  fireEvent.click(v.getByText('Cancel'));
  expect(api.changeGrowth).not.toHaveBeenCalled();
});
