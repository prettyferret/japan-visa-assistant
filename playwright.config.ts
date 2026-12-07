import {defineConfig} from '@playwright/test';

const publicUrl = process.env.SMOKE_URL;
const localUrl = 'http://127.0.0.1:4186/japan-visa-assistant/';
if (publicUrl && new URL(publicUrl).protocol !== 'https:') {
  throw new Error('SMOKE_URL must be an HTTPS URL');
}

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  use: {baseURL: publicUrl || localUrl},
  webServer: publicUrl ? undefined : {
    command: 'pnpm exec vite preview --base /japan-visa-assistant/ --host 127.0.0.1 --port 4186 --strictPort',
    url: localUrl,
  },
});
