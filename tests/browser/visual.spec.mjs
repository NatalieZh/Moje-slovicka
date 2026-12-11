import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { vocabulary } from '../fixtures/vocabulary.mjs';
import { seedVocabulary } from './vocabulary-fixture.mjs';

const referenceHtml = await readFile(new URL('../../moje_slovicka_v04_18.html', import.meta.url), 'utf8');

function visualVocabulary() {
  const snapshot = vocabulary();
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="12" cy="12" r="8" fill="#32735a"/></svg>';
  snapshot.languages.cs.cards.unshift({
    id: 'negated-example',
    word: 'se nedal',
    lemma: 'nedat se',
    partOfSpeech: 'sloveso',
    translation: 'не сдался',
    context: 'Ani potom se nedal.',
    book: 'Testovací kniha',
    image: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'),
    known: 0,
    missed: 0,
    reviews: []
  });
  return snapshot;
}

async function stableScreenshot(page) {
  // Compare idle views without transient hover styles from navigation.
  await page.mouse.move(0, 0);
  const options = { fullPage: true, animations: 'disabled', caret: 'hide' };
  let previous;
  let current;
  await expect.poll(async () => {
    current = await page.screenshot(options);
    const stable = previous?.equals(current) ?? false;
    previous = current;
    return stable;
  }, { message: 'Two successive screenshots should match' }).toBe(true);
  return current;
}

async function compare(page, reference, label, testInfo) {
  await test.step(label, async () => {
    const actual = await stableScreenshot(page);
    const expected = await stableScreenshot(reference);
    await testInfo.attach(label + ' (app)', { body: actual, contentType: 'image/png' });
    await testInfo.attach(label + ' (v0.4.18)', { body: expected, contentType: 'image/png' });
    expect.soft(actual.equals(expected), label + ' must match v0.4.18').toBe(true);
  });
}

for (const theme of ['light', 'dark']) {
  test(`${theme}: screens, study illustration, and editors match v0.4.18`, async ({ page, context, browser, baseURL }, testInfo) => {
    const snapshot = visualVocabulary();
    const referenceContext = await browser.newContext({ baseURL, viewport: page.viewportSize() });
    try {
      await seedVocabulary(context, snapshot);
      await seedVocabulary(referenceContext, snapshot);
      const reference = await referenceContext.newPage();
      await reference.route('**/*', route => {
        if (route.request().url() === new URL('/__baseline.html', baseURL).href) {
          return route.fulfill({ contentType: 'text/html', body: referenceHtml });
        }
        return route.abort();
      });
      await reference.goto('/__baseline.html');
      await page.goto('/');
      await expect(page.locator('#total')).toHaveText('2');
      await expect(reference.locator('#total')).toHaveText('2');
      await expect(page.getByRole('status')).toHaveCount(0);
      const pages = [page, reference];
      if (theme === 'dark') {
        for (const target of pages) await target.locator('#themeBtn').click();
      }

      for (const screen of ['home', 'library', 'import', 'study', 'help']) {
        for (const target of pages) await target.locator(`[data-p="${screen}"]`).click();
        await expect(page.locator('#' + screen)).toBeVisible();
        await compare(page, reference, screen, testInfo);

        if (screen === 'library') {
          await expect(page.locator('#wordList strong')).toHaveText(['ten kotec', 'se nedal']);
          await expect(page.locator('#wordList')).toContainText('Начальная форма: nedat se');
        }
        if (screen === 'study') {
          await expect(page.locator('#studyFace h2')).toHaveText('se nedal');
          for (const target of pages) {
            await target.locator('#studyFace').click();
            const image = target.locator('#studyFace img');
            await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBe(24);
          }
          await expect(page.locator('#studyFace h2')).toHaveText('не сдался');
          await compare(page, reference, 'study answer with illustration', testInfo);
        }
      }

      for (const target of pages) {
        await target.locator('[data-p=library]').click();
        await target.locator('[data-edit="card-1"]').click();
      }
      await compare(page, reference, 'card editor', testInfo);
      for (const target of pages) {
        await target.locator('#modalBg .smallbtn').click();
        await target.locator('[data-p=home]').click();
        await target.getByRole('button', { name: /Управление книгами/ }).click();
        await target.locator('[data-book-edit="0"]').click();
      }
      await compare(page, reference, 'book editor', testInfo);
    } finally {
      await referenceContext.close();
    }
  });
}
