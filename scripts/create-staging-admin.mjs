import {spawnSync} from 'node:child_process';
import {createClient} from '@supabase/supabase-js';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const grantSql = `insert into public.visa_ai_config_admins (user_id)
values (:'admin_uid'::uuid) on conflict (user_id) do nothing;`;

export async function createStagingAdmin(env, {fetch, run = spawnSync} = {}) {
  const {STAGING_PROJECT_REF:ref, STAGING_DB_URL:dsn, STAGING_AUTH_SECRET:key,
    STAGING_ADMIN_EMAIL:email, STAGING_ADMIN_PASSWORD:password} = env;
  if (!/^[a-z]{20}$/.test(ref ?? '')) throw new Error('Set the staging SUPABASE_PROJECT_REF.');
  if (!key?.startsWith('sb_secret_')) throw new Error('SUPABASE_AUTH_SECRET must be a staging sb_secret_ key.');
  if (!email?.trim()) throw new Error('Set the staging SUPABASE_ADMIN_EMAIL.');
  if (!password || password.length < 16) throw new Error('SUPABASE_ADMIN_PASSWORD must be at least 16 characters.');
  let db;
  try { db = new URL(dsn); } catch { throw new Error('Set the staging Session pooler URI.'); }
  if (db.protocol !== 'postgresql:' || !db.hostname.endsWith('.pooler.supabase.com') ||
      db.port !== '5432' || db.username !== `postgres.${ref}` || !db.password ||
      db.pathname !== '/postgres' || db.search !== '?sslmode=require' || db.hash) {
    throw new Error('The database URI must be the TLS Session pooler URI for the same staging project.');
  }
  const psql = (input, ...args) => run('psql', ['--no-psqlrc', '--no-password', '--set=ON_ERROR_STOP=1', ...args, dsn], {
    input, stdio: ['pipe', 'ignore', 'ignore'], timeout: 15000,
    env: {PATH: env.PATH, PGCONNECT_TIMEOUT: '8'},
  }).status === 0;
  if (!psql('select 1 from public.visa_ai_config_admins limit 0;')) {
    throw new Error('Staging database preflight failed. Check migrations and database access. No Auth request was made.');
  }
  const client = createClient(`https://${ref}.supabase.co`, key, {
    auth: {autoRefreshToken:false, persistSession:false, detectSessionInUrl:false},
    ...(fetch ? {global:{fetch}} : {}),
  });
  let result;
  try {
    result = await client.auth.admin.createUser({email:email.trim(), password, email_confirm:true});
  } catch {
    throw new Error('Auth creation could not be verified. Check Auth Users before retrying. No grant was attempted.');
  }
  if (['email_exists', 'user_already_exists'].includes(result.error?.code)) {
    throw new Error('That Auth account already exists. Its password and permissions were not changed.');
  }
  const uid = result.data?.user?.id;
  if (result.error || !uuid.test(uid ?? '')) {
    throw new Error('Auth creation could not be verified. Check Auth Users before retrying. No grant was attempted.');
  }
  if (!psql(grantSql, `--set=admin_uid=${uid}`)) {
    throw new Error('Auth user created, but the grant could not be verified. Check its UID in Auth Users and use the existing-UID staging workflow.');
  }
}

if (import.meta.main) {
  try {
    await createStagingAdmin(process.env);
    console.log('Created the staging Auth user and granted admin access.');
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Staging bootstrap failed.');
    process.exitCode = 1;
  }
}
