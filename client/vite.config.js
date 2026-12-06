import { defineConfig } from 'vite';

const proxy = { '/api': 'http://localhost:5080' };

export default defineConfig({
  server: { proxy, port: 5173, strictPort: true },
  preview: { proxy },
  build: { outDir: '../server/wwwroot', emptyOutDir: true },
});
