import {expect, test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {PDFDocument} from 'pdf-lib';

test('creates, previews and downloads a two-page visa draft @smoke', async ({page, request}) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  if (process.env.EXPECTED_RELEASE_SHA) {
    const response = await request.get(`./release.json?sha=${process.env.EXPECTED_RELEASE_SHA}`);
    expect(response.ok()).toBe(true);
    expect(await response.json()).toEqual({sha:process.env.EXPECTED_RELEASE_SHA});
  }
  await page.goto('./');
  await expect(page.getByRole('heading', {name:'Поездка', exact:true})).toBeVisible();
  await page.getByRole('combobox', {name:'Город подачи', exact:true}).click();
  await page.getByRole('option', {name:'Москва', exact:true}).click();
  await page.getByRole('tab', {name:'Подготовка документов'}).click();
  const item = page.getByRole('checkbox').first();
  await item.check();
  await page.getByRole('button', {name:'Личные сведения', exact:true}).click();
  await page.getByRole('textbox', {name:'Фамилия латиницей'}).fill('SMOKETEST');
  await page.getByRole('button', {name:'Далее', exact:true}).click();
  await expect(page.getByRole('heading', {name:'Проверка и результат'})).toBeVisible();
  await page.getByRole('button', {name:'Подготовить PDF и предпросмотр'}).click();
  const previews = page.getByRole('img', {name:/Предпросмотр заполненной визовой анкеты/});
  await expect(previews).toHaveCount(2);
  for (const preview of await previews.all()) {
    await expect.poll(() => preview.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  await expect(page.getByRole('heading', {name:/Черновик — есть незаполненные графы/})).toBeVisible();
  await page.getByText('Текстовые сведения для сверки', {exact:true}).click();
  await expect(page.getByText('SMOKETEST', {exact:true})).toBeVisible();
  await page.getByRole('checkbox', {name:/Я сверил/}).check();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', {name:'Скачать черновик PDF'}).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('japan-visa-application-DRAFT.pdf');
  expect((await PDFDocument.load(await readFile(await download.path()))).getPageCount()).toBe(2);
  await page.reload();
  await expect(page.getByRole('heading', {name:'Проверка и результат'})).toBeVisible();
  await expect(page.getByRole('button', {name:'Подготовить PDF и предпросмотр'})).toBeVisible();
  await page.getByRole('tab', {name:'Подготовка документов'}).click();
  await expect(item).toBeChecked();
  expect(errors).toEqual([]);
});

test('rejects invalid input and keeps checklist progress, not the applicant, after reload', async ({page}) => {
  await page.goto('./');
  await page.getByRole('combobox', {name:'Город подачи', exact:true}).click();
  await page.getByRole('option', {name:'Москва', exact:true}).click();
  await page.getByRole('tab', {name:'Подготовка документов'}).click();
  const item = page.getByRole('checkbox').first();
  await item.check();
  await page.getByRole('button', {name:'Личные сведения', exact:true}).click();
  const surname = page.getByRole('textbox', {name:'Фамилия латиницей'});
  await surname.fill('123');
  await page.getByRole('button', {name:'Далее', exact:true}).click();
  await expect(surname).toHaveAttribute('aria-invalid', 'true');
  await surname.fill('EPHEMERAL');
  await expect(item).toBeChecked();
  await page.reload();
  await expect(page).toHaveURL(/#\/documents$/);
  await expect(item).toBeChecked();
  await page.getByRole('button', {name:'Личные сведения', exact:true}).click();
  await expect(surname).toHaveValue('');
});

test('discards the old applicant snapshot and redacts persisted trip dates', async ({page}) => {
  await page.goto('./');
  await page.evaluate(() => {
    localStorage.setItem('visa-helper.application.demo', '{"surname":"SYNTHETIC"}');
    sessionStorage.setItem('visa-helper.demo-session', '{"profile":"demo"}');
    localStorage.setItem('visa-helper.trip', JSON.stringify({schemaVersion:3, country:'jp', submissionCity:'Москва',
      checked:[], startDate:'2030-01-01', endDate:'2030-01-10', appointmentDate:'2029-12-01'}));
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => ({
    applicant:localStorage.getItem('visa-helper.application.demo'),
    mockSession:sessionStorage.getItem('visa-helper.demo-session'),
    trip:JSON.parse(localStorage.getItem('visa-helper.trip')!),
  }))).toEqual({applicant:null, mockSession:null, trip:{schemaVersion:3, country:'jp', submissionCity:'Москва',
    checked:[], startDate:null, endDate:null, appointmentDate:null}});
});
