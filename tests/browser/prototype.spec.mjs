import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Synthetic records only. Playwright creates a new, isolated context per test.
const snapshot = {
  version: 2,
  activeLanguage: 'cs',
  languages: {
    cs: {
      books: [{ id: 'synthetic-book', title: 'Testovací kniha', author: '', cover: '' }],
      cards: [{
        id: 'synthetic-card', word: 'kotce', lemma: 'kotec', gender: 'ten',
        partOfSpeech: 'podstatné jméno', translation: 'вольера',
        context: 'Pes vyšel z kotce.', book: 'Testovací kniha', image: '', note: '',
        known: 1, missed: 0,
        reviews: [{ time: '2026-01-01T12:00:00.000Z', remembered: true }]
      }]
    },
    en: { cards: [], books: [] }
  }
};

test.beforeEach(async ({ context }) => {
  await context.addInitScript(data => {
    // Do not reseed on reload: persistence must be tested too.
    if (!localStorage.getItem('moje-slovicka-v02')) {
      localStorage.setItem('moje-slovicka-v02', JSON.stringify(data));
    }
  }, snapshot);
});

test('edit and import preserve identity and history through reload', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#total')).toHaveText('1');
  await page.locator('[data-p="library"]').click();
  await expect(page.locator('#wordList strong')).toHaveText('ten kotec');
  await expect(page.locator('#wordList')).toContainText('В книге: kotce');
  await page.locator('[data-edit="synthetic-card"]').click();
  await page.locator('#eTranslation').fill('вольера — тест');
  await page.locator('#editForm button[type="submit"]').click();
  await expect(page.locator('#modalBg')).not.toHaveClass(/open/);
  await page.reload();
  await page.locator('[data-p="import"]').click();
  await page.locator('#importFile').setInputFiles({
    name: 'synthetic-import.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, cards: [{
      word: 'kotce', lemma: 'kotec', gender: 'ten', partOfSpeech: 'podstatné jméno',
      translation: 'вольера — импорт', context: 'Pes vyšel z kotce.',
      book: 'Testovací kniha', note: '', image: ''
    }] }))
  });
  await page.locator('[data-choice="0"]').selectOption('update:synthetic-card');
  await page.getByRole('button', { name: 'Подтвердить импорт', exact: true }).click();
  await expect(page.locator('#importPreview')).toContainText('Обновлено: 1');
  await page.reload();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('moje-slovicka-v02')));
  expect(stored.languages.cs.cards).toHaveLength(1);
  expect(stored.languages.cs.cards[0]).toMatchObject({
    id: 'synthetic-card', translation: 'вольера — импорт', known: 1, missed: 0,
    reviews: snapshot.languages.cs.cards[0].reviews
  });
  await page.locator('[data-p="study"]').click();
  await expect(page.locator('#studyFace h2')).toHaveText('kotce');
  await page.locator('#studyFace').click();
  await expect(page.locator('#studyFace h2')).toHaveText('вольера — импорт');
  expect(errors).toEqual([]);
});

test('five screens match the original prototype in both themes', async ({ page, context }, testInfo) => {
  const reference = await readFile(new URL('../../moje_slovicka_v04_18.html', import.meta.url), 'utf8');
  const baseline = await context.newPage();
  // Serve only the reference HTML inside this isolated test; never expose workspace files.
  await baseline.route('**/__baseline.html', route => route.fulfill({ contentType: 'text/html', body: reference }));
  await baseline.goto('/__baseline.html');
  await page.goto('/');
  await expect(page.locator('#total')).toHaveText('1');
  await expect(baseline.locator('#total')).toHaveText('1');

  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') {
      await page.locator('#themeBtn').click();
      await baseline.locator('#themeBtn').click();
    }
    for (const screen of ['home', 'library', 'import', 'study', 'help']) {
      await page.locator(`[data-p="${screen}"]`).click();
      await baseline.locator(`[data-p="${screen}"]`).click();
      await expect(page.locator(`#${screen}`)).toBeVisible();
      const actual = await page.screenshot({ fullPage: true, animations: 'disabled' });
      const expected = await baseline.screenshot({ fullPage: true, animations: 'disabled' });
      if (!actual.equals(expected)) {
        await testInfo.attach(`${theme}-${screen}-actual`, { body: actual, contentType: 'image/png' });
        await testInfo.attach(`${theme}-${screen}-baseline`, { body: expected, contentType: 'image/png' });
      }
      expect(actual.equals(expected), `${theme}/${screen} must match v0.4.18`).toBe(true);
    }
  }
  await baseline.close();
});
