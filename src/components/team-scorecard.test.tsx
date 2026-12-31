// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import {
  api,
  type Desk,
  type DeskScore,
  type TeamEvaluations,
} from '../lib/api';
import TeamScorecard from './team-scorecard';

vi.mock('../lib/api', () => ({ api: { evaluations: vi.fn() } }));

function row(desk: Desk, overrides: Partial<DeskScore> = {}): DeskScore {
  return {
    desk,
    reports: 0,
    reviewed: 0,
    blocked: 0,
    withheld: 0,
    approved: 0,
    rejected: 0,
    revised: 0,
    improved: 0,
    worsened: 0,
    needsNextStep: 0,
    ...overrides,
  };
}

const sample: TeamEvaluations = {
  enabled: true,
  weekStart: '2027-01-04',
  desks: [
    row('engineering', { reports: 3, reviewed: 3, withheld: 2, blocked: 1 }),
    row('chief', { reports: 2 }),
    row('marketing'),
  ],
  previousDesks: [
    row('engineering', { reports: 1, reviewed: 1 }),
    row('chief', { reports: 5 }),
    row('marketing'),
  ],
  lessons: [
    {
      desk: 'engineering',
      lesson: 'Check the source.',
      count: 2,
      kind: 'screening',
    },
  ],
  proposals: [
    {
      desk: 'chief',
      proposal: 'Try a separate review.',
      count: 3,
      kind: 'rework',
    },
  ],
};

function mount(report = sample) {
  const client = new QueryClient();
  vi.mocked(api.evaluations).mockResolvedValue(report);
  render(
    <QueryClientProvider client={client}>
      <TeamScorecard />
    </QueryClientProvider>,
  );
  return client;
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('compares rolling windows and filters both lessons and weekly proposals by desk', async () => {
  mount();
  await screen.findByText('Check the source.');
  expect(screen.getByText('Try a separate review.')).toBeTruthy();
  expect(screen.getByText(/28 Dec – 3 Jan MYT/)).toBeTruthy();
  const totals = within(screen.getByText('Final reports').parentElement!);
  expect(totals.getByText('5')).toBeTruthy();
  expect(totals.getByText('1 fewer')).toBeTruthy();
  const filter = screen.getByRole('combobox', {
    name: 'Filter scorecard by team member',
  });
  fireEvent.change(filter, { target: { value: 'engineering' } });
  expect(totals.getByText('3')).toBeTruthy();
  expect(totals.getByText('2 more')).toBeTruthy();
  expect(screen.queryByText('Try a separate review.')).toBeNull();
  expect(screen.getByText('Check the source.')).toBeTruthy();
  fireEvent.change(filter, { target: { value: 'marketing' } });
  expect(screen.queryByText('Check the source.')).toBeNull();
  expect(screen.getByText(/No advisory activity/)).toBeTruthy();
  expect(api.evaluations).toHaveBeenCalledTimes(1);
});

it('hides previous results and explains both settings when learning is off', async () => {
  const client = mount();
  await screen.findByText('Check the source.');
  vi.mocked(api.evaluations).mockResolvedValue({ ...sample, enabled: false });
  await client.invalidateQueries({ queryKey: ['purrse-evaluations'] });
  await screen.findByText(
    /Settings → Team controls and enable learning in Knowledge/,
  );
  expect(screen.queryByText('Check the source.')).toBeNull();
  expect(screen.queryByText('Try a separate review.')).toBeNull();
  expect(screen.queryByRole('combobox')).toBeNull();
});

it('withholds failed refresh data and supports a manual retry without provider errors', async () => {
  const client = mount();
  await screen.findByText('Check the source.');
  vi.mocked(api.evaluations).mockRejectedValueOnce(
    new Error('internal detail'),
  );
  await client.invalidateQueries({ queryKey: ['purrse-evaluations'] });
  await screen.findByRole('alert');
  expect(screen.queryByText('Check the source.')).toBeNull();
  expect(screen.queryByText(/internal detail/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Retry scorecard' }));
  await screen.findByText('Check the source.');
  expect(api.evaluations).toHaveBeenCalledTimes(3);
});
