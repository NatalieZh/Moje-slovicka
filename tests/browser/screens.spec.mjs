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


test('legacy book links and unsupported media survive ordinary edits', async ({ page, context }) => {
  const snapshot = vocabulary();
  const card = snapshot.languages.cs.cards[0];
  const book = snapshot.languages.cs.books[0];
  card.book = '  ' + book.title + '  ';
  card.image = ' http://example.test/legacy.gif ';
  book.cover = 'data:image/gif;base64,R0lGODlh';
  book.catalogue = 'legacy metadata';
  await seed(context, snapshot);
  await page.goto('/');
  await expect(page.getByRole('img', { name: 'Неподдерживаемая обложка' })).toBeVisible();
  await page.getByRole('button', { name: 'Открыть слова из книги: ' + book.title, exact: true }).click();
  await expect(page.locator('#wordList strong')).toHaveText('ten kotec');
  await page.locator('[data-edit=card-1]').click();
  await expect(page.locator('#storedImageNotice')).toBeVisible();
  await page.locator('#eNote').fill('Updated note');
  await page.locator('#editForm button[type=submit]').click();
  await expect(page.locator('#modalBg')).not.toHaveClass(/open/);
  expect((await stored(page)).languages.cs.cards[0].image).toBe(card.image);
  await page.locator('[data-p=study]').click();
  await page.locator('#studyFace').click();
  await expect(page.locator('#studyFace')).toContainText('неподдерживаемый формат');
  await expect(page.locator('#studyFace img')).toHaveCount(0);
  await page.locator('[data-p=home]').click();
  await page.getByRole('button', { name: /Управление книгами/ }).click();
  await page.locator('[data-book-edit="0"]').click();
  await expect(page.locator('#bookCoverPreview')).toContainText('неподдерживаемый формат');
  await page.locator('#bookName').fill('Renamed book');
  await page.locator('#bookEditForm button[type=submit]').click();
  await expect(page.locator('#bookEditorList')).toContainText('Renamed book');
  const data = (await stored(page)).languages.cs;
  expect(data.books).toEqual([{ ...book, title: 'Renamed book' }]);
  expect(data.cards).toEqual([{ ...card, book: 'Renamed book', note: 'Updated note' }]);
});

test('card and cover uploads accept raster images and SVG is reserved for cards', async ({ page, context }) => {
  await seed(context);
  await page.goto('/');
  for (const mimeType of ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']) {
    const svg = mimeType === 'image/svg+xml';
    const dataUrl = svg ? '' : await page.evaluate(type => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 2;
      canvas.getContext('2d').fillRect(0, 0, 2, 2);
      return canvas.toDataURL(type);
    }, mimeType);
    const file = {
      name: svg ? 'image.svg' : 'image.' + mimeType.split('/')[1],
      mimeType,
      buffer: svg ? Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2"/></svg>') : Buffer.from(dataUrl.split(',')[1], 'base64')
    };
    await page.locator('[data-p=library]').click();
    await page.locator('[data-edit=card-1]').click();
    await page.locator('#imageUpload').setInputFiles(file);
    await page.locator('#editForm button[type=submit]').click();
    await expect(page.locator('#modalBg')).not.toHaveClass(/open/);
    await page.locator('[data-p=study]').click();
    await page.locator('#studyFace').click();
    const image = page.locator('#studyFace img');
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBe(2);
    expect((await stored(page)).languages.cs.cards[0].image).toContain('data:' + mimeType + ';base64,');
    await page.locator('[data-p=home]').click();
    await page.getByRole('button', { name: /Управление книгами/ }).click();
    await page.locator('[data-book-edit="0"]').click();
    await page.locator('#bookCoverFile').setInputFiles(file);
    if (svg) {
      const dialog = page.waitForEvent('dialog').then(async alert => {
        expect(alert.message()).toContain('PNG, JPG и WebP');
        await alert.accept();
      });
      await page.locator('#bookEditForm button[type=submit]').click();
      await dialog;
      expect((await stored(page)).languages.cs.books[0].cover).toContain('data:image/webp;base64,');
    } else {
      await page.locator('#bookEditForm button[type=submit]').click();
      await expect(page.locator('#bookEditorList img')).toHaveAttribute('src', dataUrl);
      expect((await stored(page)).languages.cs.books[0].cover).toBe(dataUrl);
    }
    await page.locator('#bookModalBg .smallbtn').click();
  }
});


test('dictionary language changes grammar and sorting independently of Russian UI and theme', async ({ page, context }) => {
  const snapshot = vocabulary();
  const czech = snapshot.languages.cs.cards[0];
  snapshot.languages.cs.cards.push(
    { ...czech, id: 'cs-chata', word: 'chatu', lemma: 'chata', gender: 'ta' },
    { ...czech, id: 'cs-hrad', word: 'hradu', lemma: 'hrad', gender: 'ten' }
  );
  snapshot.languages.en = {
    books: [{ id: 'book-en', title: 'English book', author: '', cover: '' }],
    cards: [
      { ...czech, id: 'en-hall', word: 'halls', lemma: 'hall', partOfSpeech: 'noun', gender: 'ten', book: 'English book' },
      { ...czech, id: 'en-chalet', word: 'chalets', lemma: 'chalet', partOfSpeech: 'noun', gender: 'ta', book: 'English book' }
    ]
  };
  await seed(context, snapshot);
  await page.goto('/');
  await page.locator('#themeBtn').click();
  await page.locator('[data-p=library]').click();
  await expect(page.locator('#wordList strong')).toHaveText(['ten hrad', 'ta chata', 'ten kotec']);
  const brand = page.locator('.brand');
  const brandColor = await brand.evaluate(node => getComputedStyle(node).color);

  await page.locator('#langBtn').click();
  await expect(page.locator('#langBtn')).toHaveText(/English/);
  await expect(page.locator('#wordList strong')).toHaveText(['chalet', 'hall']);
  await expect(page.locator('#wordList')).toContainText('В книге: halls');
  await expect(page.locator('#library h1')).toHaveText('Все слова');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('body')).toHaveClass(/dark/);
  expect(await brand.evaluate(node => getComputedStyle(node).color)).toBe(brandColor);
  expect(await stored(page)).toEqual({ ...snapshot, activeLanguage: 'en' });

  await page.reload();
  await expect(page.locator('#langBtn')).toHaveText(/English/);
  await expect(page.locator('body')).toHaveClass(/dark/);
  await page.locator('#langBtn').click();
  await page.locator('[data-p=library]').click();
  await expect(page.locator('#wordList strong')).toHaveText(['ten hrad', 'ta chata', 'ten kotec']);
  expect(await stored(page)).toEqual(snapshot);
});
