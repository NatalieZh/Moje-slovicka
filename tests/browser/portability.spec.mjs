import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { vocabulary } from '../fixtures/vocabulary.mjs';
import { seedVocabulary, selectDictionary, storedVocabulary } from './vocabulary-fixture.mjs';

async function restoreBackup(page, bytes, name = 'backup.json') {
  const confirmation = page.waitForEvent('dialog').then(async dialog => {
    const type = dialog.type();
    await dialog.accept();
    return type;
  });
  await page.locator('input[data-change=restoreBackup]').setInputFiles({
    name, mimeType: 'application/json', buffer: bytes
  });
  expect(await confirmation).toBe('confirm');
  await expect(page.getByRole('status')).toHaveCount(0);
}

test('a downloaded backup restores both Czech dictionaries, both directions, and hidden English data', async ({ page, context, browser, baseURL }) => {
  const snapshot = vocabulary();
  const card = snapshot.languages.cs.cards[0];
  card.note = 'Synthetic backup round-trip';
  card.partOfSpeech = '  legacy grammatical label  ';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"/>';
  card.image = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  card.reviews[0].remembered = false;
  card.reverseReview = { known: 1, reviews: [{ time: '2026-01-02T12:00:00.000Z', remembered: true }] };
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
  snapshot.languages['cs-uk'] = {
    books: [{ id: 'uk-book', title: 'Український словник', author: '', cover: '' }],
    cards: [{
      ...card, id: 'uk-card', translation: 'вольєра', book: 'Український словник',
      reverseReview: { missed: 1, reviews: [{ time: '2026-01-02T13:00:00.000Z', remembered: false }] }
    }]
  };
  await seedVocabulary(context, snapshot);
  await page.goto('/');
  await page.locator('[data-p=study]').click();
  await page.getByRole('button', { name: '× Пока не помню', exact: true }).click();
  await page.getByRole('button', { name: '✓ Помню', exact: true }).click();
  await page.locator('[data-p=home]').click();
  await selectDictionary(page, 'cs-uk');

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
  expect(exported.activeLanguage).toBe('cs-uk');
  expect(exported.languages.en).toEqual(snapshot.languages.en);
  expect(exported.languages['cs-uk']).toEqual(snapshot.languages['cs-uk']);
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
    await restoreBackup(restored, bytes, download.suggestedFilename());
    await expect.poll(() => storedVocabulary(restored)).toEqual(exported);
    await restored.reload();
    await expect(restored.locator('#total')).toHaveText('1');
    await expect(restored.locator('#dictionaryPair')).toHaveAttribute('aria-description', 'Чешский ↔ украинский');
    expect(await storedVocabulary(restored)).toEqual(exported);
  } finally {
    await destination.close();
  }
});

test('a legacy English selection falls back to Czech–Russian on startup and old backup restore', async ({ page, context }) => {
  const legacy = vocabulary();
  legacy.activeLanguage = 'en';
  const card = legacy.languages.cs.cards[0];
  card.reverseReview = { known: 2, reviews: [{ time: '2026-01-02T12:00:00.000Z', remembered: true }] };
  legacy.languages.en.cards.push({ ...card, id: 'en-card', word: 'kennel', book: '' });
  await seedVocabulary(context, legacy);
  await page.goto('/');
  await expect(page.locator('#total')).toHaveText('1');
  const pairs = page.locator('#dictionaryPair');
  await expect(pairs).toHaveAttribute('aria-description', 'Чешский ↔ русский');
  await expect(page.locator('#dictionaryOptions')).toBeHidden();
  expect(await storedVocabulary(page)).toEqual(legacy);

  await selectDictionary(page, 'cs-uk');
  await page.locator('[data-p=import]').click();
  await restoreBackup(page, Buffer.from(JSON.stringify(legacy)));
  await expect(pairs).toHaveAttribute('aria-description', 'Чешский ↔ русский');
  expect(await storedVocabulary(page)).toEqual({
    ...legacy,
    activeLanguage: 'cs',
    languages: { ...legacy.languages, 'cs-uk': { cards: [], books: [] } }
  });
  await page.locator('[data-p=library]').click();
  await expect(page.locator('#wordList')).toContainText('вольера');
  await expect(page.locator('#wordList')).not.toContainText('kennel');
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
  await page.getByRole('link', { name: /Скачать AI Skill v0\.8/ }).click();
  const download = await downloadEvent;
  const bundledArchive = 'moje_slovicka_AI_Skill_v0_8.zip';
  expect(download.suggestedFilename()).toBe(bundledArchive);
  expect(await readFile(await download.path())).toEqual(await readFile(new URL('../../' + bundledArchive, import.meta.url)));
  expect(externalRequests).toEqual([]);
});
