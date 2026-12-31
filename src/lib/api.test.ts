// @vitest-environment jsdom.s
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

const mock = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock('./supabase', () => ({
  authClient: () => ({ auth: { getSession: mock.getSession } }),
}));
beforeEach(() => {
  mock.getSession.mockResolvedValue({
    data: { session: { access_token: 'current-supabase-token' } },
    error: null,
  });
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockImplementation(
        async () =>
          new Response(JSON.stringify({ id: 'shared-id' }), { status: 200 }),
      ),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('Spring API client', () => {
  it('sends the SDK-managed token to Spring Boot', async () => {
    await api.me();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/auth/me'),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer current-supabase-token',
        }),
      }),
    );
  });
  it('uses a refreshed token on subsequent requests', async () => {
    await api.me();
    mock.getSession.mockResolvedValue({
      data: { session: { access_token: 'refreshed' } },
      error: null,
    });
    await api.me();
    expect(fetch).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer refreshed' }),
      }),
    );
  });
  it('makes no business request without a session', async () => {
    mock.getSession.mockResolvedValue({ data: { session: null }, error: null });
    await expect(api.dashboard()).rejects.toMatchObject({ status: 401 });
    expect(fetch).not.toHaveBeenCalled();
  });
});

it('uploads PDFs as multipart data with the current token and lets the browser set the boundary', async () => {
  const file = new File(['pdf'], 'invoice.pdf', { type: 'application/pdf' });
  await api.documents.upload(file, 'INVOICE', {
    type: 'invoices',
    id: 'invoice-id',
  });
  const [, options] = vi.mocked(fetch).mock.lastCall!;
  const headers = options?.headers as Record<string, string>;
  expect(headers.Authorization).toBe('Bearer current-supabase-token');
  expect(headers['Content-Type']).toBeUndefined();
  const form = options?.body as FormData;
  expect(form.get('file')).toBe(file);
  expect(form.get('targetType')).toBe('invoices');
  expect(form.get('targetId')).toBe('invoice-id');
});
it('downloads PDFs through the authenticated backend rather than a public URL', async () => {
  await api.documents.download('document-id');
  expect(fetch).toHaveBeenCalledWith(
    expect.stringContaining('/api/v1/documents/document-id/file'),
    expect.objectContaining({
      headers: expect.objectContaining({
        Authorization: 'Bearer current-supabase-token',
      }),
    }),
  );
});

it('requests a server-side source refresh with the current session and no provider credentials', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 204 }));
  await expect(api.refreshSources()).resolves.toBeUndefined();
  expect(fetch).toHaveBeenCalledWith(
    expect.stringContaining('/api/v1/purrse/sources/refresh'),
    {
      method: 'POST',
      headers: { Authorization: 'Bearer current-supabase-token' },
    },
  );
});

it('reads both private HQ panels with the current session and bypasses caches', async () => {
  const { signal } = new AbortController();
  await api.getWhatsAppAlerts(signal);
  await api.getOutcomes(signal);
  for (const path of ['whatsapp/alerts', 'outcomes']) {
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/purrse/' + path),
      expect.objectContaining({
        signal,
        cache: 'no-store',
        headers: { Authorization: 'Bearer current-supabase-token' },
      }),
    );
  }
});

it('writes only alert options and records an outcome using the task ID and metric', async () => {
  const settings = {
    enabled: true,
    morning: true,
    urgent: true,
    approvals: false,
    evening: false,
    weekly: false,
  };
  const measurement = { taskId: '12', metric: 'onboarding' };
  await api.updateWhatsAppAlerts(settings);
  vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 204 }));
  await expect(api.startOutcome(measurement)).resolves.toBeUndefined();
  expect(fetch).toHaveBeenNthCalledWith(
    1,
    expect.stringContaining('/api/v1/purrse/whatsapp/alerts'),
    expect.objectContaining({ method: 'PUT', body: JSON.stringify(settings) }),
  );
  expect(fetch).toHaveBeenNthCalledWith(
    2,
    expect.stringContaining('/api/v1/purrse/outcomes'),
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify(measurement),
    }),
  );
});
