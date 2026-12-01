import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Builds one self-contained index.html so the demo runs anywhere without a server.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  base: './',
});
