import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { vocabulary } from '../fixtures/vocabulary.mjs';
import { selectDictionary } from './vocabulary-fixture.mjs';

const key = 'moje-slovicka-v02';

async function seed(context, value = JSON.stringify(vocabulary())) {
  await context.addInitScript(({ key, value }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, content) {
      if (name === key && window.__denyVocabularyWrites) {
        throw new DOMException('Synthetic quota failure', 'QuotaExceededError');
      }
      return write.call(this, name, content);
    };
  }, { key, value });
}

async function stored(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
}

function handleDialogs(page) {
  const dialogs = [];
  page.on('dialog', async dialog => {
    dialogs.push({ type: dialog.type(), message: dialog.message() });
    if (dialog.type() === 'confirm') await dialog.accept();
    else await dialog.dismiss();
  });
  return dialogs;
}

test('corrupt storage stays untouched and can be downloaded for recovery', async ({ page, context }) => {
  const raw = '{"version":2,broken';
  await seed(context, raw);
  await page.goto('/');
  const dialog=page.getByRole('dialog', { name: 'Не удалось загрузить словарь', exact: true });
  await expect(dialog).toBeVisible();
  await expect(page.locator('.app')).toBeVisible();
  expect(await dialog.evaluate(element=>element.matches(':modal'))).toBe(true);
  await expect(page.getByRole('button', { name: 'Повторить загрузку', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  for(let i=0;i<5;i++){
    await page.keyboard.press('Tab');
    expect(await page.evaluate(()=>!!document.activeElement.closest('#storageRecovery'))).toBe(true);
  }
  for(let i=0;i<5;i++){
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(()=>!!document.activeElement.closest('#storageRecovery'))).toBe(true);
  }
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(raw);
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Сохранить исходные данные', exact: true }).click();
  const file = await downloaded;
  expect(await readFile(await file.path(), 'utf8')).toBe(raw);
  await page.getByRole('button', { name: 'Повторить загрузку', exact: true }).click();
  await expect(page.locator('#storageRecovery')).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(raw);
});

test('storage access denial still shows recovery and retry works', async ({ page, context }) => {
  await seed(context);
  await context.addInitScript(() => {
    const read = Storage.prototype.getItem;
    window.__denyStorageReads = true;
    Storage.prototype.getItem = function (name) {
      if (window.__denyStorageReads) throw new DOMException('Synthetic access denial', 'SecurityError');
      return read.call(this, name);
    };
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#storageRecovery')).toBeVisible();
  await expect(page.locator('#storageRecovery')).toContainText('Хранилище браузера недоступно.');
  await page.evaluate(() => { window.__denyStorageReads = false; });
  await page.getByRole('button', { name: 'Повторить загрузку', exact: true }).click();
  await expect(page.locator('#storageRecovery')).toHaveCount(0);
  await expect(page.locator('#total')).toHaveText('1');
  await expect(page.locator('#dictionaryPair')).toBeFocused();
  expect(await stored(page)).toEqual(vocabulary());
  expect(errors).toEqual([]);
});

test('recovery rejects invalid backup before confirmation and restores a valid copy', async ({ page, context }) => {
  await seed(context, 'null');
  const dialogs = handleDialogs(page);
  await page.goto('/');
  const input = page.locator('#storageRecovery input[type="file"]');
  await expect(input).toBeEnabled();
  await input.setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{"version":2,"languages":{"cs":{"cards":{}},"en":{"cards":[]}}}') });
  await expect.poll(() => dialogs.length).toBe(1);
  expect(dialogs[0].type).toBe('alert');
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe('null');
  await input.setInputFiles({ name: 'valid.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(vocabulary())) });
  await expect(page.locator('#storageRecovery')).toHaveCount(0);
  await expect(page.locator('#total')).toHaveText('1');
  expect(dialogs.filter(dialog => dialog.type === 'confirm')).toHaveLength(1);
  expect((await stored(page)).languages).toEqual({ ...vocabulary().languages, 'cs-uk': { cards: [], books: [] } });
});

test('failed edit stays open and export contains only committed data', async ({ page, context }) => {
  await seed(context);
  const dialogs = handleDialogs(page);
  await page.goto('/');
  await page.locator('[data-p="library"]').click();
  await page.locator('[data-edit="card-1"]').click();
  await page.locator('#eTranslation').fill('unsaved translation');
  await page.evaluate(() => { window.__denyVocabularyWrites = true; });
  await page.locator('#editForm button[type="submit"]').click();
  await expect.poll(() => dialogs.length).toBe(1);
  await expect(page.locator('#modalBg')).toHaveClass(/open/);
  expect(await stored(page)).toEqual(vocabulary());
  await page.locator('#modalBg .smallbtn').click();
  await page.locator('[data-p="import"]').click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Сохранить данные в файл', exact: true }).click();
  const file = await downloaded;
  const expected = vocabulary();
  expected.languages['cs-uk'] = { cards: [], books: [] };
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toEqual(expected);
  await page.evaluate(() => { window.__denyVocabularyWrites = false; });
  await selectDictionary(page, 'cs-uk');
  const data = await stored(page);
  expect(data.languages.cs).toEqual(vocabulary().languages.cs);
});

test('failed import keeps the preview and retry does not duplicate cards', async ({ page, context }) => {
  await seed(context);
  const dialogs = handleDialogs(page);
  await page.goto('/');
  await page.locator('[data-p="import"]').click();
  await page.locator('#importFile').setInputFiles({
    name: 'words.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, cards: [{ word: 'nové', translation: 'новое', context: 'To je nové.' }] }))
  });
  await page.evaluate(() => { window.__denyVocabularyWrites = true; });
  await page.getByRole('button', { name: 'Подтвердить импорт', exact: true }).click();
  await expect.poll(() => dialogs.length).toBe(1);
  await expect(page.locator('#importPreview')).not.toContainText('Импорт завершён');
  await expect(page.locator('[data-choice="0"]')).toBeVisible();
  expect(await stored(page)).toEqual(vocabulary());
  await page.evaluate(() => { window.__denyVocabularyWrites = false; });
  await page.getByRole('button', { name: 'Подтвердить импорт', exact: true }).click();
  await expect(page.locator('#importPreview')).toContainText('Добавлено: 1');
  expect((await stored(page)).languages.cs.cards).toHaveLength(2);
  await page.reload();
  await expect(page.locator('#total')).toHaveText('2');
});

test('failed book edit, review and language switch leave committed state intact', async ({ page, context }) => {
  const original = vocabulary();
  original.languages.cs.cards[0].reviews[0].remembered = false;
  await seed(context, JSON.stringify(original));
  const dialogs = handleDialogs(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Управление книгами/ }).click();
  await page.locator('[data-book-edit="0"]').click();
  await page.locator('#bookName').fill('Unsaved book');
  await page.evaluate(() => { window.__denyVocabularyWrites = true; });
  await page.locator('#bookEditForm button[type="submit"]').click();
  await expect.poll(() => dialogs.length).toBe(1);
  await expect(page.locator('#bookName')).toHaveValue('Unsaved book');
  await expect(page.locator('#bookEditorList')).toContainText('Testovací kniha');
  await page.locator('#bookModalBg .smallbtn').click();
  await page.locator('[data-p="study"]').click();
  await page.getByRole('button', { name: '✓ Помню', exact: true }).click();
  await expect.poll(() => dialogs.length).toBe(2);
  await page.locator('#dictionaryPair').click();
  await page.getByRole('option', { name: 'Чешский ↔ украинский' }).click();
  await expect.poll(() => dialogs.length).toBe(3);
  await expect(page.locator('#dictionaryPair')).toHaveAttribute('aria-description', 'Чешский ↔ русский');
  expect(await stored(page)).toEqual(original);
  await page.evaluate(() => { window.__denyVocabularyWrites = false; });
  await page.getByRole('button', { name: '✓ Помню', exact: true }).click();
  await expect(page.locator('#studyLabel')).toHaveText('Все слова уже знакомы');
  await expect.poll(async () => (await stored(page)).languages.cs.cards[0].known).toBe(5);
  const card = (await stored(page)).languages.cs.cards[0];
  expect(card.reviews).toHaveLength(2);
  expect(card.book).toBe('Testovací kniha');
});

test('failed delete and restore cannot affect a later successful edit', async ({ page, context }) => {
  await seed(context);
  const dialogs = handleDialogs(page);
  await page.goto('/');
  await page.locator('[data-p="library"]').click();
  await page.locator('[data-edit="card-1"]').click();
  await page.evaluate(() => { window.__denyVocabularyWrites = true; });
  await page.locator('#deleteBtn').click();
  await expect.poll(() => dialogs.filter(dialog => dialog.type === 'alert').length).toBe(1);
  await expect(page.locator('#modalBg')).toHaveClass(/open/);
  await page.locator('#modalBg .smallbtn').click();
  await page.locator('[data-p="import"]').click();
  const replacement = vocabulary();
  replacement.languages.cs.cards[0].id = 'restored-id';
  await page.locator('#import label.file input').last().setInputFiles({ name: 'restore.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(replacement)) });
  await expect.poll(() => dialogs.filter(dialog => dialog.type === 'alert').length).toBe(2);
  expect(await stored(page)).toEqual(vocabulary());
  await page.evaluate(() => { window.__denyVocabularyWrites = false; });
  await page.locator('[data-p="library"]').click();
  await page.locator('[data-edit="card-1"]').click();
  await page.locator('#eTranslation').fill('сохранённый перевод');
  await page.locator('#editForm button[type="submit"]').click();
  await expect(page.locator('#modalBg')).not.toHaveClass(/open/);
  const card = (await stored(page)).languages.cs.cards[0];
  expect(card.id).toBe('card-1');
  expect(card.translation).toBe('сохранённый перевод');
  expect(card.reviews).toEqual(vocabulary().languages.cs.cards[0].reviews);
});

test('failed cover removal leaves the cover in memory and storage', async ({ page, context }) => {
  const original = vocabulary();
  original.languages.cs.books[0].cover = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aG1cAAAAASUVORK5CYII=';
  await seed(context, JSON.stringify(original));
  const dialogs = handleDialogs(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Управление книгами/ }).click();
  await page.locator('[data-book-edit="0"]').click();
  const removeCover = page.getByRole('button', { name: 'Убрать обложку', exact: true });
  await expect(removeCover).toHaveCSS('height', '40px');
  await page.evaluate(() => { window.__denyVocabularyWrites = true; });
  await removeCover.click();
  await expect.poll(() => dialogs.filter(dialog => dialog.type === 'alert').length).toBe(1);
  expect(await stored(page)).toEqual(original);
  await expect(page.locator('#bookEditorList img')).toHaveAttribute('src', original.languages.cs.books[0].cover);
  await page.evaluate(() => { window.__denyVocabularyWrites = false; });
  await removeCover.click();
  await expect(page.locator('#bookEditorList img')).toHaveCount(0);
  expect((await stored(page)).languages.cs.books[0].cover).toBe('');
});
