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
import { api, type TeamJob, type Workforce } from '../lib/api';
import PurrseOffice from './purrse-office';

vi.mock('../lib/api', () => ({
  api: {
    office: vi.fn(),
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
async function mount() {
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
    workforce: team,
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
    get('workforce').getByRole('button', { name: /Back to overview/ }),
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
it('keeps unsent task text through switches, shows QA flags and never opts into alerts', async () => {
  const { root, get, nav, doc } = await mount();
  fireEvent.click(get('hq-action').getByText('New task'));
  const input = doc.querySelector<HTMLInputElement>('.queue form input')!;
  fireEvent.change(input, { target: { value: 'Review the budget' } });
  fireEvent.click(nav.getByText('Settings'));
  fireEvent.click(get('hq-menu').getByText('WhatsApp alerts'));
  expect(root.dataset.view).toBe('alerts');
  fireEvent.click(nav.getByText('Overview'));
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
  fireEvent.click(nav.getByText('Overview'));
  expect(follow).toHaveBeenCalledOnce();
  vi.mocked(api.office).mockRejectedValue(new Error('unavailable'));
  await client.refetchQueries({ queryKey: ['purrse-office'] });
  await waitFor(() => expect(root.dataset.view).toBe('loading'));
  expect(root.textContent).not.toContain('Draft launch plan');
  expect(root.textContent).toContain('Retry now');
});
