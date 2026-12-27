import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Two pages: the public Mini App and the admin dashboard (opened from the admin bot). CSS is split so they do not mix.
  build: { target: 'es2019', chunkSizeWarningLimit: 300, rollupOptions: { input: { main: 'index.html', admin: 'admin.html' } } },
  server: { port: 5173, proxy: { '/api': 'http://localhost:3000' } },
});
