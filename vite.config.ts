import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version?: string;
};

const APP_VERSION = pkg.version ?? '1.1.0';
const APK_VERSION_NAME = '1.1';
const APK_VERSION_CODE = 2;

// lets the multi-threaded engine run (SharedArrayBuffer)
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

export default defineConfig({
  server: { headers },
  preview: { headers },
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __APP_APK_VERSION_NAME__: JSON.stringify(APK_VERSION_NAME),
    __APP_APK_VERSION_CODE__: JSON.stringify(APK_VERSION_CODE),
  },
});
