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
import { api, type WhatsAppAlerts } from '../lib/api';
import TeamNotifications from './team-notifications';

vi.mock('../lib/api', () => ({
  api: { getWhatsAppAlerts: vi.fn(), updateWhatsAppAlerts: vi.fn() },
}));

const defaults = {
  enabled: false,
  morning: true,
  urgent: true,
  approvals: true,
  evening: true,
  weekly: true,
};
const initial: WhatsAppAlerts = {
  ...defaults,
  available: true,
  templateReady: false,
  windowOpen: true,
  attemptsToday: 2,
  alertsToday: 0,
  history: [],
};
function mount(overrides: Partial<WhatsAppAlerts> = {}, scheduled = true) {
  const client = new QueryClient();
  vi.mocked(api.getWhatsAppAlerts).mockResolvedValue({
    ...initial,
    ...overrides,
  });
  render(
    <QueryClientProvider client={client}>
      <TeamNotifications scheduled={scheduled} />
    </QueryClientProvider>,
  );
  return client;
}

const button = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement;
const toggle = (name: RegExp) =>
  fireEvent.click(screen.getByRole('checkbox', { name }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('requires explicit consent before enabling paid alerts to the linked owner', async () => {
  mount();
  await screen.findByText('Off');
  expect(screen.getByText(/2 of 10 outgoing attempts today/)).toBeTruthy();
  expect(screen.getByText(/0 of 6 alert attempts/)).toBeTruthy();
  fireEvent.click(button('Set up alerts'));
  expect(
    screen.getByText(/a separate count of recent team checks/),
  ).toBeTruthy();
  expect(screen.getByText(/Only the linked owner/)).toBeTruthy();
  expect(screen.getByText(/Twilio and applicable Meta fees/)).toBeTruthy();
  expect(screen.getByText(/within 24 hours/)).toBeTruthy();
  expect(button('Turn on paid alerts').disabled).toBe(true);
  fireEvent.submit(screen.getByRole('form'));
  expect(api.updateWhatsAppAlerts).not.toHaveBeenCalled();
  toggle(/I agree/);
  fireEvent.click(button('Cancel'));
  fireEvent.click(button('Set up alerts'));
  expect(button('Turn on paid alerts').disabled).toBe(true);
  toggle(/Morning briefing/);
  toggle(/Weekly summary/);
  toggle(/I agree/);
  const selection = {
    ...defaults,
    enabled: true,
    morning: false,
    weekly: false,
  };
  vi.mocked(api.updateWhatsAppAlerts).mockResolvedValue({
    ...initial,
    ...selection,
  });
  fireEvent.click(button('Turn on paid alerts'));
  await screen.findByText('On');
  expect(api.updateWhatsAppAlerts).toHaveBeenCalledExactlyOnceWith(selection);
  expect(screen.getByText('STOP ALERTS')).toBeTruthy();
  expect(
    screen.getByText('Urgent alerts · Review requests · Evening recap'),
  ).toBeTruthy();
});

it('rejects an empty selection and locks the editor while saving', async () => {
  mount({
    enabled: true,
    morning: false,
    approvals: false,
    evening: false,
    weekly: false,
  });
  vi.mocked(api.updateWhatsAppAlerts).mockReturnValue(new Promise(() => {}));
  await screen.findByText('On');
  fireEvent.click(button('Edit alerts'));
  toggle(/Urgent alerts/);
  toggle(/I agree/);
  expect(button('Save changes').disabled).toBe(true);
  fireEvent.submit(screen.getByRole('form'));
  expect(api.updateWhatsAppAlerts).not.toHaveBeenCalled();
  toggle(/Review requests/);
  fireEvent.click(button('Save changes'));
  await screen.findByText('Saving…');
  expect(button('Saving…').disabled).toBe(true);
  expect(button('Cancel').disabled).toBe(true);
  fireEvent.submit(screen.getByRole('form'));
  expect(api.updateWhatsAppAlerts).toHaveBeenCalledOnce();
});

it.each([
  [{ available: false }, true, /sending is unavailable/],
  [{ windowOpen: false }, true, /open a 24-hour reply window/],
  [{ attemptsToday: 10 }, true, /Daily limit reached/],
  [{ attemptsToday: 7, alertsToday: 6 }, true, /Daily limit reached/],
  [{}, false, /team schedule is paused/],
] as const)(
  'explains paused delivery and allows immediate opt out for %o',
  async (overrides, scheduled, warning) => {
    mount({ enabled: true, ...overrides }, scheduled);
    await screen.findByText('Paused');
    expect(screen.getByText(warning)).toBeTruthy();
    vi.mocked(api.updateWhatsAppAlerts).mockResolvedValue(initial);
    fireEvent.click(button('Turn off alerts'));
    await screen.findByText('Off');
    expect(api.updateWhatsAppAlerts).toHaveBeenCalledExactlyOnceWith(defaults);
  },
);

it('shows attempt history in MYT without implying delivery and permits templates outside a reply window', async () => {
  const at = Date.UTC(2026, 11, 31, 1);
  mount({
    enabled: true,
    windowOpen: false,
    templateReady: true,
    history: [
      { kind: 'morning', status: 'sent', at },
      { kind: 'urgent', status: 'failed', at: at + 60000 },
      { kind: 'approvals', status: 'reserved', at: at + 120000 },
    ],
  });
  await screen.findByText('On');
  fireEvent.click(screen.getByText('Recent alert attempts (3)'));
  expect(screen.getByText('31 Dec, 09:00 MYT')).toBeTruthy();
  expect(screen.getByText('Accepted by Twilio')).toBeTruthy();
  expect(screen.getByText('Failed')).toBeTruthy();
  expect(screen.getByText('Reserved')).toBeTruthy();
  expect(screen.queryByText(/delivered/i)).toBeNull();
});

it('resets consent if the owner stops alerts externally during an edit', async () => {
  const client = mount({ enabled: true });
  await screen.findByText('On');
  fireEvent.click(button('Edit alerts'));
  toggle(/I agree/);
  vi.mocked(api.getWhatsAppAlerts).mockResolvedValue(initial);
  await client.invalidateQueries();
  await screen.findByText('Off');
  expect(button('Turn on paid alerts').disabled).toBe(true);
  expect(api.updateWhatsAppAlerts).not.toHaveBeenCalled();
});

it('discards a settings poll still in flight when the owner turns alerts off', async () => {
  const client = mount({ enabled: true });
  await screen.findByText('On');
  vi.mocked(api.getWhatsAppAlerts).mockReturnValueOnce(new Promise(() => {}));
  const poll = client.invalidateQueries();
  const signal = vi.mocked(api.getWhatsAppAlerts).mock.calls[1][0];
  expect(signal.aborted).toBe(false);
  vi.mocked(api.updateWhatsAppAlerts).mockResolvedValue(initial);
  fireEvent.click(button('Turn off alerts'));
  await screen.findByText('Off');
  expect(signal.aborted).toBe(true);
  await poll;
});

it('hides stale controls on a failed read and retries only the read after a failed update', async () => {
  const client = mount({ enabled: true });
  await screen.findByText('On');
  vi.mocked(api.getWhatsAppAlerts).mockRejectedValueOnce(
    new Error('raw details'),
  );
  await client.invalidateQueries();
  await screen.findByText(/Couldn’t load/);
  expect(screen.queryByText('Turn off alerts')).toBeNull();
  fireEvent.click(button('Try again'));
  await screen.findByText('On');
  vi.mocked(api.updateWhatsAppAlerts).mockRejectedValue(
    new Error('raw details'),
  );
  vi.mocked(api.getWhatsAppAlerts).mockResolvedValue(initial);
  fireEvent.click(button('Turn off alerts'));
  await screen.findByText(/Couldn’t confirm/);
  await waitFor(() => expect(screen.getByText('Off')).toBeTruthy());
  expect(screen.queryByText(/raw details/)).toBeNull();
  expect(api.updateWhatsAppAlerts).toHaveBeenCalledOnce();
});
