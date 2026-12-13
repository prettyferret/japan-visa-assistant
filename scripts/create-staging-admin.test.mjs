import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createStagingAdmin} from './create-staging-admin.mjs';

const ref = 'abcdefghijklmnopqrst';
const uid = '00000000-0000-4000-8000-000000000001';
const env = {
  STAGING_PROJECT_REF:ref,
  STAGING_DB_URL:`postgresql://postgres.${ref}:fixture@mock.pooler.supabase.com:5432/postgres?sslmode=require`,
  STAGING_AUTH_SECRET:'sb_secret_fixture', STAGING_ADMIN_EMAIL:'fixture@example.invalid',
  STAGING_ADMIN_PASSWORD:'fixture-not-a-real-password',
};

function fixture({duplicate = false, dbStatuses = [0, 0]} = {}) {
  const calls = [];
  return {calls, tools:{
    run: (_bin, args, options) => {
      calls.push({type:'psql', args, input:options.input});
      assert.equal(options.env.STAGING_AUTH_SECRET, undefined);
      assert.equal(options.env.STAGING_ADMIN_PASSWORD, undefined);
      return {status:dbStatuses.shift()};
    },
    fetch: async (url, options) => {
      calls.push({type:'auth'});
      assert.equal(url, `https://${ref}.supabase.co/auth/v1/admin/users`);
      assert.equal(options.method, 'POST');
      assert.deepEqual(JSON.parse(options.body), {email:env.STAGING_ADMIN_EMAIL, password:env.STAGING_ADMIN_PASSWORD, email_confirm:true});
      return duplicate ? Response.json({error_code:'email_exists', msg:'Already exists'}, {status:422}) : Response.json({id:uid});
    },
  }};
}

test('creates a confirmed Auth user and grants only the returned UID', async () => {
  const {calls, tools} = fixture();
  await createStagingAdmin(env, tools);
  assert.deepEqual(calls.map(call => call.type), ['psql','auth','psql']);
  assert(calls[2].args.includes(`--set=admin_uid=${uid}`));
  assert.match(calls[2].input, /on conflict \(user_id\) do nothing/);
});

test('stops on an existing account instead of granting or changing it', async () => {
  const {calls, tools} = fixture({duplicate:true});
  await assert.rejects(createStagingAdmin(env, tools), /already exists/);
  assert.deepEqual(calls.map(call => call.type), ['psql','auth']);
});

test('will not create users if the database target mismatches or the schema preflight fails', async () => {
  const {calls, tools} = fixture({dbStatuses:[1]});
  await assert.rejects(createStagingAdmin({...env, STAGING_DB_URL:env.STAGING_DB_URL.replace(ref,'bcdefghijklmnopqrstu')}, tools), /same staging project/);
  assert.deepEqual(calls, []);
  await assert.rejects(createStagingAdmin(env, tools), /preflight failed/);
  assert.deepEqual(calls.map(call => call.type), ['psql']);
});

test('does not retry the Auth mutation if the user was created but the grant failed', async () => {
  const {calls, tools} = fixture({dbStatuses:[0,1]});
  await assert.rejects(createStagingAdmin(env, tools), /user created, but the grant/);
  assert.deepEqual(calls.map(call => call.type), ['psql','auth','psql']);
});
