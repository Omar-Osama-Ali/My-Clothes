import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  base: './', // relative paths work under /My-Clothes/ and anywhere else
  define: { __BUILD__: JSON.stringify((process.env.GITHUB_SHA || 'local').slice(0, 7)) },
  plugins: [react()],
});
