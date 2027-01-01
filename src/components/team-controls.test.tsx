// @vitest-environment jsdom
import { afterEach, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api, type TeamControls as Controls } from '../lib/api';
import TeamControls from './team-controls';
vi.mock('../lib/api', () => ({
  api: { controls: vi.fn(), changeSwitch: vi.fn() },
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const empty: Controls = {
  switches: {
    tracing: false,
    conversation: false,
    knowledge: false,
    evaluation: false,
    escalation: false,
    investigations: false,
  },
  calls: [],
};
function mount(data: Controls, history = false) {
  vi.mocked(api.controls).mockResolvedValue(data);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <TeamControls history={history} />
    </QueryClientProvider>,
  );
}
it('does not enable messaging when navigating, requires confirmation and can switch back', async () => {
  const view = mount(empty);
  const toggle = await view.findByRole('switch', {
    name: 'Blocked task alerts',
  });
  expect(view.getByText(/Routine team checks stay in HQ/)).toBeTruthy();
  fireEvent.click(toggle);
  expect(api.changeSwitch).not.toHaveBeenCalled();
  fireEvent.click(view.getByText('Cancel'));
  expect(api.changeSwitch).not.toHaveBeenCalled();
  fireEvent.click(view.getByRole('switch', { name: 'Blocked task alerts' }));
  vi.mocked(api.changeSwitch)
    .mockResolvedValueOnce({
      ...empty,
      switches: { ...empty.switches, escalation: true },
    })
    .mockResolvedValueOnce(empty);
  fireEvent.click(view.getByText('Confirm'));
  const enabled = await view.findByRole('switch', {
    name: 'Blocked task alerts',
    checked: true,
  });
  expect(vi.mocked(api.changeSwitch).mock.calls[0][0]).toEqual({
    feature: 'escalation',
    enabled: true,
  });
  await waitFor(() =>
    expect((enabled as HTMLButtonElement).disabled).toBe(false),
  );
  fireEvent.click(enabled);
  await view.findByRole('switch', {
    name: 'Blocked task alerts',
    checked: false,
  });
  expect(api.changeSwitch).toHaveBeenCalledTimes(2);
});
it('identifies the role and task and never labels missing token counts as zero', async () => {
  const view = mount(
    {
      ...empty,
      switches: { ...empty.switches, tracing: true },
      calls: [
        {
          at: 1000,
          desk: 'chief',
          purpose: 'advice',
          task: '18',
          model: 'gpt-4.1-mini',
          success: false,
          ms: 1230,
          input: null,
          output: null,
        },
      ],
    },
    true,
  );
  expect(await view.findByText(/Chief of Staff · advice #18/)).toBeTruthy();
  expect(view.getByText(/— tokens in · — out/)).toBeTruthy();
  expect(view.getByText(/Failed · 1.23s/)).toBeTruthy();
});
