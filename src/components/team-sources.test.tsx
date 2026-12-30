// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { api, type OfficeSource } from '../lib/api';
import TeamSources from './team-sources';
import PurrseOffice from './purrse-office';

vi.mock('../lib/api', () => ({
  api: { office: vi.fn(), refreshSources: vi.fn() },
  ApiError: class extends Error {},
}));
const now = Date.UTC(2026, 11, 31, 1);
const source: OfficeSource = {
  id: 'posthog',
  status: 'ready',
  checkedAt: now - 600000,
  updatedAt: now - 600000,
  facts: ['<strong>App opens</strong>'],
};
const refresh = vi.fn().mockResolvedValue(undefined);
function mount(...sources: OfficeSource[]) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <TeamSources now={now} sources={sources} refresh={refresh} />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it('shows only verified snapshots as escaped text and reports last checks in MYT', () => {
  const { container } = mount(
    source,
    { ...source, id: 'mobile', status: 'stale', facts: ['old code'] },
    { ...source, id: 'backend', status: 'denied', facts: ['hidden data'] },
    { ...source, id: 'sentry', status: 'limited', facts: ['old issues'] },
  );
  expect(screen.getByText('1 of 4 verified')).toBeTruthy();
  expect(screen.getByText('Verified')).toBeTruthy();
  expect(screen.getByText('Outdated')).toBeTruthy();
  expect(screen.getByText('Access denied')).toBeTruthy();
  expect(screen.getByText('Rate limited')).toBeTruthy();
  expect(screen.getAllByText('Checked 31 Dec, 08:50 MYT')).toHaveLength(4);
  expect(screen.getByText('<strong>App opens</strong>')).toBeTruthy();
  expect(container.querySelector('strong')).toBeNull();
  expect(screen.queryByText(/old code|hidden data|old issues/)).toBeNull();
  expect(api.refreshSources).not.toHaveBeenCalled();
});

it('disables refresh when sources are disconnected or within cooldown', () => {
  mount(
    {
      ...source,
      id: 'mobile',
      status: 'disconnected',
      checkedAt: null,
      updatedAt: null,
    },
    { ...source, id: 'sentry', status: 'error', checkedAt: now - 299999 },
  );
  expect(screen.getByText('Not connected')).toBeTruthy();
  expect(screen.getByText('Unavailable')).toBeTruthy();
  const button = screen.getByRole('button', {
    name: 'Refresh sources',
  }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  fireEvent.click(button);
  expect(api.refreshSources).not.toHaveBeenCalled();
});
it('prevents duplicate checks while an update is running', () => {
  mount(source, { ...source, id: 'mobile', status: 'refreshing' });
  expect(
    (screen.getByRole('button', { name: 'Checking…' }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});
it('requests a refresh on demand and then updates the office feed', async () => {
  mount({ ...source, status: 'pending', checkedAt: null, updatedAt: null });
  expect(screen.getByText('Pending')).toBeTruthy();
  expect(api.refreshSources).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh sources' }));
  await screen.findByText(/Refresh requested/);
  expect(api.refreshSources).toHaveBeenCalledOnce();
  expect(refresh).toHaveBeenCalledOnce();
});
it('does not expose a private error or retry failed refresh requests', async () => {
  vi.mocked(api.refreshSources).mockRejectedValueOnce(
    new Error('private error'),
  );
  mount(source);
  fireEvent.click(screen.getByRole('button', { name: 'Refresh sources' }));
  const warning = await screen.findByRole('alert');
  expect(warning.textContent).not.toContain('private error');
  expect(api.refreshSources).toHaveBeenCalledOnce();
  expect(refresh).toHaveBeenCalledOnce();
});

it('keeps snapshots out of room messages, supports older feeds and clears sources on disconnect', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const legacy = {
    now,
    runs: [],
    tasks: ['Sample task'],
    preferences: [],
    workforce: {
      available: true,
      enabled: true,
      jobs: [],
      schedule: [],
      budget: {
        used: 0,
        limit: 3000,
        automatedUsed: 0,
        automatedLimit: 2400,
        todayUsed: 0,
        todayLimit: 80,
        desks: {},
      },
    },
  };
  const client = new QueryClient();
  vi.mocked(api.office).mockResolvedValue(legacy);
  const { container } = render(
    <QueryClientProvider client={client}>
      <PurrseOffice />
    </QueryClientProvider>,
  );
  const frame = container.querySelector('iframe')!;
  const messages = vi.spyOn(frame.contentWindow!, 'postMessage');
  const doc = frame.contentDocument!;
  doc.open();
  doc.write('<body><div id="workforce"></div></body>');
  doc.close();
  fireEvent.load(frame);
  await waitFor(() => expect(doc.body.textContent).toContain('Team schedule'));
  expect(doc.body.textContent).not.toContain('Agent sources');
  expect(doc.body.textContent).not.toContain('Automatic monitoring');
  vi.mocked(api.office).mockResolvedValue({
    ...legacy,
    sources: [source],
    monitoring: {
      available: true,
      enabled: false,
      checkedAt: null,
      checks: [],
    },
  });
  await client.refetchQueries();
  await waitFor(() => expect(doc.body.textContent).toContain('Agent sources'));
  expect(doc.body.textContent).toContain('Turn on monitoring');
  expect(messages).toHaveBeenLastCalledWith(
    {
      type: 'office',
      feed: { now, runs: [], tasks: ['Sample task'], preferences: [] },
    },
    window.location.origin,
  );
  vi.mocked(api.office).mockRejectedValueOnce(new Error('lost access'));
  await client.refetchQueries();
  await waitFor(() =>
    expect(doc.body.textContent).not.toContain('Agent sources'),
  );
  expect(doc.body.textContent).not.toContain('Automatic monitoring');
  expect(messages).toHaveBeenLastCalledWith(
    { type: 'office', feed: null },
    window.location.origin,
  );
});
