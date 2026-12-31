// @vitest-environment jsdom
import { render, screen, cleanup } from '@testing-library/react';
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { vi, it, expect, afterEach } from 'vitest';
import TeamMemory from './team-memory';
import { api } from '../lib/api';
vi.mock('../lib/api', () => ({ api: { projectMemory: vi.fn() } }));
afterEach(cleanup);
it('removes handoffs on pause and does not fetch while disabled', async () => {
  const client = new QueryClient();
  vi.mocked(api.projectMemory).mockResolvedValue({
    enabled: true,
    entries: [
      {
        desk: 'engineering',
        kind: 'milestone',
        title: 'Check date formatting',
        taskId: '2',
        summary: 'Checks passed',
        updatedAt: 12345,
      },
    ],
  });
  const view = (learning: boolean) => (
    <QueryClientProvider client={client}>
      <TeamMemory team={{ learning, jobs: [] }} />
    </QueryClientProvider>
  );
  const { rerender } = render(view(false));
  expect(api.projectMemory).not.toHaveBeenCalled();
  rerender(view(true));
  await screen.findByText('Check date formatting');
  rerender(view(false));
  expect(screen.queryByText('Check date formatting')).toBeNull();
  expect(api.projectMemory).toHaveBeenCalledTimes(1);
});
