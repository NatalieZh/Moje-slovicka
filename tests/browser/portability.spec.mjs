import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { vocabulary } from '../fixtures/vocabulary.mjs';
import { seedVocabulary, storedVocabulary } from './vocabulary-fixture.mjs';

test('a downloaded backup restores both dictionaries and every review in a fresh context', async ({ page, context, browser, baseURL }) => {
  const snapshot = vocabulary();
  const card = snapshot.languages.cs.cards[0];
  card.note = 'Synthetic backup round-trip';
  card.reviews[0].remembered = false;
  snapshot.languages.cs.books[0].author = 'Synthetic author';
  snapshot.languages.en = {
    books: [{ id: 'en-book', title: 'Practice book', author: '', cover: '' }],
    cards: [{
      ...card,
      id: 'en-card',
      word: 'houses',
      lemma: 'house',
      gender: '',
      partOfSpeech: 'noun',
      translation: 'дома',
      context: 'The houses were empty.',
      book: 'Practice book'
    }]
  };
  await seedVocabulary(context, snapshot);
  await page.goto('/');
  await page.locator('[data-p=study]').click();
  await page.getByRole('button', { name: '× Пока не помню', exact: true }).click();
  await page.getByRole('button', { name: '✓ Помню', exact: true }).click();
  await page.locator('[data-p=home]').click();

  const save = page.getByRole('button', { name: 'Сохранить слова и прогресс', exact: true });
  expect(await save.innerText()).toBe('Сохранить\nслова и прогресс');
  if (page.viewportSize().width >= 700) {
    const counters = await page.locator('#home .stats').boundingBox();
    const button = await save.boundingBox();
    expect(button.height).toBeCloseTo(counters.height, 0);
    expect(button.y).toBeCloseTo(counters.y, 0);
  }
  const downloadEvent = page.waitForEvent('download');
  await save.click();
  const download = await downloadEvent;
  const bytes = await readFile(await download.path());
  const exported = JSON.parse(bytes.toString('utf8'));
  expect(exported).toEqual(await storedVocabulary(page));
  expect(exported.languages.en).toEqual(snapshot.languages.en);
  expect(exported.languages.cs.books).toEqual(snapshot.languages.cs.books);
  expect(exported.languages.cs.cards).toEqual([{
    ...card,
    known: card.known + 1,
    missed: card.missed + 1,
    reviews: [
      ...card.reviews,
      { time: expect.any(String), remembered: false },
      { time: expect.any(String), remembered: true }
    ]
  }]);

  const destination = await browser.newContext({ baseURL, viewport: page.viewportSize() });
  try {
    await seedVocabulary(destination, {
      ...snapshot,
      activeLanguage: 'en',
      languages: { cs: { cards: [], books: [] }, en: { cards: [], books: [] } }
    });
    const restored = await destination.newPage();
    await restored.goto('/');
    await expect(restored.locator('#total')).toHaveText('0');
    await restored.locator('[data-p=import]').click();
    const confirmation = restored.waitForEvent('dialog').then(async dialog => {
      const type = dialog.type();
      await dialog.accept();
      return type;
    });
    await restored.locator('input[data-change=restoreBackup]').setInputFiles({
      name: download.suggestedFilename(),
      mimeType: 'application/json',
      buffer: bytes
    });
    expect(await confirmation).toBe('confirm');
    await expect.poll(() => storedVocabulary(restored)).toEqual(exported);
    await expect(restored.getByRole('status')).toHaveCount(0);
    await restored.reload();
    await expect(restored.locator('#total')).toHaveText('1');
    expect(await storedVocabulary(restored)).toEqual(exported);
  } finally {
    await destination.close();
  }
});

test('Help downloads the bundled AI Skill with internet requests blocked', async ({ page, context, baseURL }) => {
  await seedVocabulary(context, vocabulary());
  const origin = new URL(baseURL).origin;
  const externalRequests = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    externalRequests.push(url.href);
    return route.abort();
  });
  await page.goto('/');
  await page.locator('[data-p=help]').click();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('link', { name: /Скачать AI Skill v0.7/ }).click();
  const download = await downloadEvent;
  const bundledArchive = 'moje_slovicka_AI_Skill_v0_7.zip';
  expect(download.suggestedFilename()).toBe(bundledArchive);
  expect(await readFile(await download.path())).toEqual(await readFile(new URL('../../' + bundledArchive, import.meta.url)));
  expect(externalRequests).toEqual([]);
});
