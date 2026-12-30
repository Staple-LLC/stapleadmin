// @vitest-environment jsdom
import { it, expect, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';

vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => ({})) }));
it('isolates the Staple OS session from the previous shared login', async () => {
  vi.stubEnv('VITE_SUPABASE_AUTH_URL', 'https://admin.example.test');
  vi.stubEnv('VITE_SUPABASE_AUTH_PUBLISHABLE_KEY', 'sb_publishable_test');
  try {
    await import('./supabase');
    expect(createClient).toHaveBeenCalledWith(
      'https://admin.example.test',
      'sb_publishable_test',
      expect.objectContaining({
        auth: expect.objectContaining({
          storageKey: 'staple-os-auth:admin.example.test',
          flowType: 'pkce',
        }),
      }),
    );
  } finally {
    vi.unstubAllEnvs();
  }
});
