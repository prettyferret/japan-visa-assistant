#!/usr/bin/env bash
set -euo pipefail

node --input-type=module <<'JS'
function fail(reason) {
  console.error(`Staging database configuration: ${reason}`);
  process.exit(1);
}
const ref = process.env.STAGING_PROJECT_REF ?? '';
if (!/^[a-z]{20}$/.test(ref)) fail('Set the SUPABASE_PROJECT_REF environment variable.');
let url;
try { url = new URL(process.env.STAGING_DB_URL ?? ''); }
catch { fail('SUPABASE_DB_URL is missing or is not a valid URL.'); }
if (url.protocol !== 'postgresql:' || !url.hostname.endsWith('.pooler.supabase.com') || url.port !== '5432')
  fail('Use the Supabase Session pooler URI on port 5432.');
if (url.username !== `postgres.${ref}`) fail('The Session pooler username does not match SUPABASE_PROJECT_REF.');
if (!url.password) fail('The Session pooler URI has no database password.');
if (url.pathname !== '/postgres') fail('The Session pooler URI must target /postgres.');
if (url.search !== '?sslmode=require' || url.hash) fail('The URI must end in /postgres?sslmode=require with no other parameters or fragment.');
JS
cli="$RUNNER_TEMP/supabase-cli/node_modules/.bin/supabase"
"$cli" db push --remote="$STAGING_DB_URL" --skip-vault --dry-run
"$cli" db push --remote="$STAGING_DB_URL" --skip-vault --yes
