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
import { api, type Handoff, type KnowledgeView } from '../lib/api';
import TeamKnowledge from './team-knowledge';

vi.mock('../lib/api', () => ({
  api: { knowledge: vi.fn(), addHandoff: vi.fn(), forgetKnowledge: vi.fn() },
}));

const imported: Handoff = {
  topic: 'Receipt scanning',
  summary: 'Retake replaces the previous photo.',
  stage: 'tested',
  reference: 'ios-34',
};
const initial: KnowledgeView = {
  enabled: true,
  entries: [
    {
      ...imported,
      id: '4',
      source: 'development',
      updatedAt: 100,
      conflict: false,
    },
    {
      topic: 'Credit cards',
      summary: 'Card linking is unavailable.',
      source: 'owner',
      stage: 'reported',
      reference: '',
      updatedAt: 200,
      id: '8',
      conflict: true,
    },
  ],
};
function mount(view: KnowledgeView = initial) {
  vi.mocked(api.knowledge).mockResolvedValue(view);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TeamKnowledge />
    </QueryClientProvider>,
  );
}
const button = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement;
const selectFile = (payload: unknown) =>
  fireEvent.change(screen.getByLabelText(/Fill in from a local file/), {
    target: {
      files: [
        new File([JSON.stringify(payload)], 'purrse.json', {
          type: 'application/json',
        }),
      ],
    },
  });

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('filters by status, build, conflict and topic, and confirms removal separately', async () => {
  mount();
  vi.mocked(api.forgetKnowledge).mockResolvedValue({
    ...initial,
    entries: [initial.entries[0]],
  });
  await screen.findByText(imported.summary);
  expect(screen.getByText(/Conflicting reports/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Search product notes'), {
    target: { value: 'ios-34 receipt' },
  });
  expect(screen.queryByText('Credit cards')).toBeNull();
  fireEvent.change(screen.getByLabelText('Search product notes'), {
    target: { value: '' },
  });
  fireEvent.change(screen.getByLabelText('Filter product notes'), {
    target: { value: 'conflicts' },
  });
  expect(screen.queryByText(imported.summary)).toBeNull();
  fireEvent.click(button('Forget Credit cards'));
  expect(api.forgetKnowledge).not.toHaveBeenCalled();
  fireEvent.click(button('Confirm forget'));
  await screen.findByText('Product note forgotten.');
  expect(api.forgetKnowledge).toHaveBeenCalledWith('8');
  expect(screen.queryByText('Credit cards')).toBeNull();
});

it('local import is editable and requires explicit confirmation after every edit', async () => {
  mount({ ...initial, entries: [] });
  vi.mocked(api.addHandoff).mockResolvedValue(initial);
  fireEvent.click(await screen.findByRole('button', { name: 'Add handoff' }));
  selectFile(imported);
  await screen.findByDisplayValue(imported.topic);
  expect(api.addHandoff).not.toHaveBeenCalled();
  expect(button('Save handoff').disabled).toBe(true);
  const consent = screen.getByRole('checkbox') as HTMLInputElement;
  await waitFor(() => expect(consent.disabled).toBe(false));
  fireEvent.click(consent);
  fireEvent.change(screen.getByLabelText('Reported stage'), {
    target: { value: 'local' },
  });
  expect(consent.checked).toBe(false);
  expect(button('Save handoff').disabled).toBe(true);
  fireEvent.click(consent);
  fireEvent.click(button('Save handoff'));
  await screen.findByText('Handoff saved.');
  expect(api.addHandoff).toHaveBeenCalledWith({ ...imported, stage: 'local' });
});

it('rejects unrecognised imported fields before making a request', async () => {
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Add handoff' }));
  selectFile({ ...imported, hidden: 'extra' });
  await screen.findByRole('alert');
  expect(button('Save handoff').disabled).toBe(true);
  expect(screen.queryByDisplayValue(imported.topic)).toBeNull();
  expect(api.addHandoff).not.toHaveBeenCalled();
});

it('learning off pauses entry creation and preserves access to forget', async () => {
  mount({ ...initial, enabled: false });
  await screen.findByText(/Product learning is paused/);
  expect(screen.queryByRole('button', { name: 'Add handoff' })).toBeNull();
  expect(button('Forget Credit cards').disabled).toBe(false);
});

it('identifies source snapshots independently of a released build', async () => {
  mount({
    enabled: true,
    entries: [
      {
        ...initial.entries[0],
        source: 'github',
        stage: 'merged',
        reference: '7abc123',
      },
    ],
  });
  await screen.findByText('GitHub main · 7abc123');
  fireEvent.change(screen.getByLabelText('Search product notes'), {
    target: { value: 'GitHub receipt' },
  });
  expect(screen.getByText(imported.summary)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Filter product notes'), {
    target: { value: 'released' },
  });
  expect(screen.queryByText(imported.summary)).toBeNull();
});

it('never accepts a stage outside the product status list', async () => {
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Add handoff' }));
  selectFile({ ...imported, stage: 'prototype' });
  await screen.findByRole('alert');
  expect(button('Save handoff').disabled).toBe(true);
  expect(screen.queryByDisplayValue(imported.topic)).toBeNull();
  expect(api.addHandoff).not.toHaveBeenCalled();
});
