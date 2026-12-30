import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  // Keep Vercel's public Auth configuration paired with the Staple OS release.
  // Only the browser-safe publishable key belongs here.
  define:
    process.env.VERCEL === '1'
      ? {
          'import.meta.env.VITE_SUPABASE_AUTH_URL': JSON.stringify(
            'https://jjzeyylcnlfectwaqoxs.supabase.co',
          ),
          'import.meta.env.VITE_SUPABASE_AUTH_PUBLISHABLE_KEY': JSON.stringify(
            'sb_publishable_053_agyd_44LQVKOwXjJoA_BxRqa_vw',
          ),
        }
      : {},
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('/@supabase/')) return 'supabase';
          if (
            id.includes('/recharts/') ||
            id.includes('/d3-') ||
            id.includes('/victory-vendor/')
          )
            return 'charts';
        },
      },
    },
  },
  server: {
    proxy: { '/api': { target: 'http://localhost:8080', changeOrigin: true } },
  },
});
