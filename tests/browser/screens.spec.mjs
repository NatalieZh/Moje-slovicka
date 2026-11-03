import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { vocabulary } from '../fixtures/vocabulary.mjs';

async function seed(context, snapshot = vocabulary()) {
  await context.addInitScript(data => {
    if (localStorage.getItem('moje-slovicka-v02') === null) localStorage.setItem('moje-slovicka-v02', JSON.stringify(data));
  }, snapshot);
}
async function stored(page) { return page.evaluate(() => JSON.parse(localStorage.getItem('moje-slovicka-v02'))); }

test('both editors match the reference in both themes', async ({ page, context }, testInfo) => {
  await seed(context);
  const reference = await readFile(new URL('../../moje_slovicka_v04_18.html', import.meta.url), 'utf8');
  const baseline = await context.newPage();
  await baseline.route('**/__baseline.html', route => route.fulfill({ contentType: 'text/html', body: reference }));
  await baseline.goto('/__baseline.html'); await page.goto('/');
  await expect(page.getByRole('status')).toHaveCount(0);
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') for (const target of [page, baseline]) await target.locator('#themeBtn').click();
    for (const editor of ['card', 'book']) {
      for (const target of [page, baseline]) {
        if (editor === 'card') {
          await target.locator('[data-p=library]').click(); await target.locator('[data-edit=card-1]').click();
        } else {
          await target.locator('[data-p=home]').click();
          await target.getByRole('button', { name: /Управление книгами/ }).click();
          await target.locator('[data-book-edit="0"]').click();
        }
      }
      const actual = await page.screenshot({ fullPage: true, animations: 'disabled' });
      const expected = await baseline.screenshot({ fullPage: true, animations: 'disabled' });
      if (!actual.equals(expected)) {
        await testInfo.attach(`${theme}-${editor}-actual`, { body: actual, contentType: 'image/png' });
        await testInfo.attach(`${theme}-${editor}-baseline`, { body: expected, contentType: 'image/png' });
      }
      expect(actual.equals(expected), `${theme}/${editor} editor must match v0.4.18`).toBe(true);
      for (const target of [page, baseline]) await target.locator(editor === 'card' ? '#modalBg .smallbtn' : '#bookModalBg .smallbtn').click();
    }
  }
  await baseline.close();
});

test('book navigation, Czech sorting, filters, keyboard study and language switching retain behavior', async ({ page, context }) => {
  const snapshot = vocabulary();
  snapshot.languages.cs.cards.push({
    id: 'card-2', word: 'se nedal', lemma: 'dát se', translation: 'не поддался', context: 'On se nedal.',
    book: 'Další kniha', known: 0, missed: 0, reviews: []
  });
  snapshot.languages.cs.books.push({ id: 'book-2', title: 'Další kniha', author: '', cover: '' });
  await seed(context, snapshot); await page.goto('/');
  await page.getByRole('button', { name: 'Открыть слова из книги: Testovací kniha', exact: true }).click();
  await expect(page.locator('#library')).toBeVisible();
  await expect(page.locator('#bookFilter')).toHaveValue('Testovací kniha');
  await expect(page.locator('#wordList strong')).toHaveText('ten kotec');
  await page.locator('#bookFilter').selectOption('');
  await expect(page.locator('#wordList strong')).toHaveText(['ten kotec', 'se nedal']);
  await page.locator('#sortOrder').selectOption('desc');
  await expect(page.locator('#wordList strong')).toHaveText(['se nedal', 'ten kotec']);
  await page.locator('#search').fill('вольера');
  await expect(page.locator('#wordList strong')).toHaveText('ten kotec');
  await page.locator('[data-p=study]').click();
  const face = page.locator('#studyFace');
  await face.focus(); await face.press('Enter');
  await expect(face.locator('h2')).toHaveText('вольера');
  await face.press('Space'); await expect(face.locator('h2')).toHaveText('kotce');
  await page.locator('#langBtn').click(); await expect(page.locator('#studyLabel')).toHaveText('Пока нет слов для повторения');
  await page.locator('#langBtn').click(); await expect(face.locator('h2')).toHaveText('kotce');
  expect((await stored(page)).languages).toEqual(snapshot.languages);
});

test('create, rename, review, export and delete preserve the existing dictionary', async ({ page, context }) => {
  const snapshot = vocabulary(); await seed(context, snapshot);
  page.on('dialog', dialog => dialog.accept()); await page.goto('/');
  await page.getByRole('button', { name: '＋ Добавить слово', exact: true }).click();
  await page.locator('#eWord').fill('židli'); await page.locator('#eTranslation').fill('стул');
  await page.locator('#eContext').fill('Vidím židli.'); await page.locator('#eBook').fill('Testovací kniha');
  await page.locator('#editForm button[type=submit]').click(); await expect(page.locator('#modalBg')).not.toHaveClass(/open/);
  const created = (await stored(page)).languages.cs.cards[0];
  expect(created.id).not.toBe('card-1'); expect(created.reviews).toEqual([]);
  await page.getByRole('button', { name: /Управление книгами/ }).click();
  await page.locator('[data-book-edit="0"]').click(); await page.locator('#bookName').fill('Новое название');
  await page.locator('#bookEditForm button[type=submit]').click();
  await expect(page.locator('#bookEditorList')).toContainText('Новое название');
  await page.locator('#bookModalBg .smallbtn').click();
  await page.locator('[data-p=study]').click(); await page.getByRole('button', { name: '✓ Помню', exact: true }).click();
  await expect(page.getByRole('status')).toHaveCount(0);
  let data = await stored(page);
  expect(data.languages.cs.cards[0]).toMatchObject({ id: created.id, book: 'Новое название', known: 1 });
  expect(data.languages.cs.cards[1]).toEqual({ ...snapshot.languages.cs.cards[0], book: 'Новое название' });
  expect(data.languages.cs.books[0].id).toBe('book-1');
  await page.locator('[data-p=import]').click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Сохранить данные в файл', exact: true }).click();
  const file = await downloadPromise; expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toEqual(data);
  await page.locator('[data-p=library]').click(); await page.locator(`[data-edit="${created.id}"]`).click();
  await page.locator('#deleteBtn').click(); await expect(page.locator('#modalBg')).not.toHaveClass(/open/);
  await page.reload(); await expect(page.locator('#total')).toHaveText('1');
  data = await stored(page); expect(data.languages.cs.cards).toEqual([{ ...snapshot.languages.cs.cards[0], book: 'Новое название' }]);
});
