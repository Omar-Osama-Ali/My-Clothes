import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const build = (process.env.GITHUB_SHA || 'local').slice(0, 7);
// build.json lets an open or cached page notice that a newer version is live.
const buildFile = { name: 'build-file', generateBundle() { this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify({ build }) }); } };

export default defineConfig({
  base: './', // relative paths work under /My-Clothes/ and anywhere else
  define: { __BUILD__: JSON.stringify(build) },
  plugins: [buildFile, react()],
});
