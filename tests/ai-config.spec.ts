import {expect, test} from '@playwright/test';

const loopback = process.env.AI_CONFIG_FIXTURE === 'local';
const api = loopback ? 'http://127.0.0.1:54321' : 'https://fixture.supabase.co';
const model = 'Llama-3.2-1B-Instruct-q4f32_1-MLC';
const config = {model_id:model, intent_prompt:'', extraction_prompt:''};
test.skip((!loopback && process.env.AI_CONFIG_FIXTURE !== '1') || Boolean(process.env.SMOKE_URL), 'Uses a local Supabase HTTP fixture');

test('loads the published model without downloading it and falls back on a later outage', async ({page}) => {
  let available = true;
  const modelDownloads: string[] = [];
  await page.route(/https:\/\/(huggingface\.co|[^/]*\.huggingface\.co|raw\.githubusercontent\.com)\//, route => {
    modelDownloads.push(route.request().url());
    return route.abort();
  });
  await page.route(`${api}/rest/v1/visa_ai_config?*`, route => available ? route.fulfill({json:[config]}) : route.fulfill({status:503}));
  await page.goto('./');
  await page.getByText('Настройки модели', {exact:true}).click();
  await expect(page.getByRole('button', {name:new RegExp(`Загрузить ${model}`)})).toBeVisible();
  expect(modelDownloads).toEqual([]);
  available = false;
  await page.reload();
  await page.getByText('Настройки модели', {exact:true}).click();
  await expect(page.getByRole('button', {name:/Загрузить Qwen 2.5/})).toBeVisible();
});

test('previews an unpublished prompt and publishes it together with the selected model', async ({page}) => {
  const user = {id:'00000000-0000-4000-8000-000000000001', aud:'authenticated', role:'authenticated', email:'admin@example.invalid', app_metadata:{}, user_metadata:{}};
  const token = [Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),
    Buffer.from(JSON.stringify({sub:user.id, exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'), 'ZmFrZQ'].join('.');
  await page.route(`${api}/auth/v1/token?*`, route => route.fulfill({json:{user,access_token:token,refresh_token:'fixture-refresh',expires_in:3600,token_type:'bearer'}}));
  let isAdmin = true;
  await page.route(`${api}/auth/v1/user`, route => route.fulfill({json:user}));
  await page.route(`${api}/auth/v1/logout?*`, route => route.fulfill({status:204}));
  await page.route(`${api}/rest/v1/visa_ai_config_admins?*`, route => route.fulfill({json:isAdmin ? [{user_id:user.id}] : []}));
  const anotherModel = 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC';
  await page.route(`${api}/rest/v1/visa_model_metrics?*`, route => route.fulfill({json:[{
    model_id:anotherModel, weights_bytes:1210000000, weights_source:'https://example.invalid/fixture',
    parameters_billions:null, parameters_source:null, mmlu_pro_score:null, benchmark_source:null,
  }]}));
  const writes: unknown[] = [];
  await page.route(`${api}/rest/v1/visa_ai_config?*`, route => {
    if (route.request().method() === 'PATCH') {
      const payload = route.request().postDataJSON();
      writes.push(payload);
      return route.fulfill({json:payload});
    }
    return route.fulfill({json:{...config,stage_prompts:{}}});
  });
  await page.goto('./#/admin');
  await page.getByLabel('Почта администратора').fill(user.email);
  await page.getByLabel('Пароль', {exact:true}).fill('fixture-password-not-real');
  await page.getByRole('button', {name:'Войти', exact:true}).click();
  await page.getByLabel('Поиск модели').fill(anotherModel);
  await expect(page.getByRole('link', {name:'≈ 1.21 ГБ'})).toHaveAttribute('href','https://example.invalid/fixture');
  await page.getByRole('button', {name:`Выбрать ${anotherModel}`}).click();
  await page.getByText('Длительность поездки', {exact:true}).click();
  await page.getByLabel('Дополнительные инструкции · Длительность поездки').fill('Синтетическое уточнение.');
  await page.getByRole('button', {name:'Предпросмотр системного промпта',exact:true}).click();
  await expect(page.locator('pre').filter({hasText:'Синтетическое уточнение.'})).toBeVisible();
  expect(writes).toEqual([]);
  await page.getByRole('button', {name:'Опубликовать', exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Настройки опубликованы');
  expect(writes).toEqual([{...config, model_id:anotherModel, stage_prompts:{tripDuration:'Синтетическое уточнение.'}}]);
  await page.reload();
  await expect(page.getByRole('heading', {name:'Каталог WebLLM'})).toBeVisible();
  isAdmin = false;
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('У аккаунта нет доступа');
  await expect(page.getByRole('heading', {name:'Каталог WebLLM'})).toHaveCount(0);
  await expect(page.getByLabel('Почта администратора')).toBeVisible();
});
