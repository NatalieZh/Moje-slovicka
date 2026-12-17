import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { vocabulary } from '../fixtures/vocabulary.mjs';
import { seedVocabulary, selectDictionary, storedVocabulary } from '../browser/vocabulary-fixture.mjs';

test('repository subpath loads the app, preserves edits on reload, and downloads the skill', async ({ page, context, baseURL }) => {
  await seedVocabulary(context, vocabulary());
  const failed = [];
  page.on('pageerror', error => failed.push(error.message));
  page.on('requestfailed', request => failed.push(request.url()));
  page.on('response', response => { if (!response.ok()) failed.push(response.url()); });
  await page.goto('./');
  await expect(page.locator('#total')).toHaveText('1');
  expect(await page.locator('.app').evaluate(node => getComputedStyle(node).maxWidth)).toBe('900px');
  for (const screen of ['library', 'import', 'study', 'help', 'home']) {
    await page.locator('[data-p=' + screen + ']').click();
    await expect(page.locator('#' + screen)).toBeVisible();
    await expect(page).toHaveURL(screen === 'home' ? baseURL : `${baseURL}#/${screen}`);
  }
  await page.locator('[data-p=library]').click();
  await page.locator('[data-edit=card-1]').click();
  await page.locator('#eNote').fill('Synthetic hosted edit');
  await page.locator('#editForm button[type=submit]').click();
  await expect(page.locator('#modalBg')).not.toHaveClass(/open/);
  const expected = vocabulary();
  expected.languages.cs.cards[0].note = 'Synthetic hosted edit';
  expected.languages['cs-uk'] = { cards: [], books: [] };
  expect(await storedVocabulary(page)).toEqual(expected);
  await page.reload();
  await expect(page.locator('#total')).toHaveText('1');
  expect(await storedVocabulary(page)).toEqual(expected);
  await selectDictionary(page, 'cs-uk');
  await expect(page.locator('#wordList')).toHaveText('Карточек пока нет.');
  await selectDictionary(page, 'cs-ru');
  await expect(page.locator('#wordList')).toContainText('ten kotec');
  expect(await storedVocabulary(page)).toEqual(expected);
  await page.locator('[data-p=help]').click();
  const downloaded = page.waitForEvent('download');
  const bundledArchive = 'moje_slovicka_AI_Skill_v0_8.zip';
  const link = page.getByRole('link', { name: /Скачать AI Skill v0\.8/ });
  await expect(link).toHaveAttribute('href', './ai-skills/' + bundledArchive);
  await link.click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe(bundledArchive);
  expect(await readFile(await file.path())).toEqual(await readFile(new URL('../../' + bundledArchive, import.meta.url)));
  expect(failed).toEqual([]);
});
