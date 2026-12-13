import {defineConfig} from '@playwright/test';

const publicUrl = process.env.SMOKE_URL;
const localUrl = 'http://127.0.0.1:4186/japan-visa-assistant/';
const loopbackFixture = process.env.AI_CONFIG_FIXTURE === 'local';
const configFixture = loopbackFixture || process.env.AI_CONFIG_FIXTURE === '1';
if (publicUrl && new URL(publicUrl).protocol !== 'https:') {
  throw new Error('SMOKE_URL must be an HTTPS URL');
}

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  use: {baseURL: publicUrl || localUrl},
  webServer: publicUrl ? undefined : {
    command: `pnpm exec vite${configFixture ? '' : ' preview'} --base /japan-visa-assistant/ --host 127.0.0.1 --port 4186 --strictPort`,
    url: localUrl,
    env: configFixture ? {VITE_SUPABASE_URL:loopbackFixture ? 'http://127.0.0.1:54321' : 'https://fixture.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY:loopbackFixture
      ? `fixture.${Buffer.from('{"role":"anon"}').toString('base64url')}.fixture`
      : 'sb_publishable_fixture'} : undefined,
  },
});
