import { test, expect } from '@playwright/test';
import { vocabulary } from '../fixtures/vocabulary.mjs';

test.beforeEach(async ({ context }) => {
  await context.addInitScript(snapshot => {
    localStorage.setItem('moje-slovicka-v02', JSON.stringify(snapshot));
  }, vocabulary());
});

async function holdWrites(page) {
  await page.evaluate(async () => {
    const { LocalStorageRepository } = await import('/js/infrastructure/local-storage-repository.js');
    const save = LocalStorageRepository.prototype.save;
    window.__writeCount = 0;
    LocalStorageRepository.prototype.save = async function (snapshot) {
      window.__writeCount++;
      await new Promise(resolve => { window.__releaseSave = resolve; });
      if (window.__failSave) throw new DOMException('Synthetic quota failure', 'QuotaExceededError');
      return save.call(this, snapshot);
    };
  });
}

test('initial load shows status and keeps navigation disabled until ready', async ({ page }) => {
  await page.route('**/js/main.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { LocalStorageRepository } from './infrastructure/local-storage-repository.js';
      const load = LocalStorageRepository.prototype.load;
      LocalStorageRepository.prototype.load = async function () {
        await new Promise(resolve => { window.__releaseLoad = resolve; });
        return load.call(this);
      };
      await import('./main.js?held-load');
    `
  }));
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('Загружаем словарь…');
  await expect(page.locator('[data-p="library"]')).toBeDisabled();
  await expect(page.locator('#total')).toHaveText('0');
  await expect.poll(() => page.evaluate(() => typeof window.__releaseLoad)).toBe('function');
  await page.evaluate(() => window.__releaseLoad());
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.locator('#total')).toHaveText('1');
  await expect(page.locator('[data-p="library"]')).toBeEnabled();
});

test('file reading stays visible until the file is available and restores its input', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-p="import"]').click();
  await page.evaluate(() => {
    const read = File.prototype.text;
    File.prototype.text = function () {
      if (this.name !== 'slow.json') return read.call(this);
      window.__inputStayedConnected = !!document.getElementById('importFile')?.isConnected;
      return new Promise(resolve => { window.__finishFileRead = resolve; });
    };
  });
  await page.locator('#importFile').setInputFiles({ name: 'slow.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByRole('status')).toHaveText('Читаем файл…');
  await expect(page.locator('#import label.file').first()).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#importFile')).toBeAttached();
  await expect.poll(() => page.evaluate(() => window.__inputStayedConnected)).toBe(true);
  await expect(page.locator('[data-p="study"]')).toBeDisabled();
  await page.evaluate(() => window.__finishFileRead(JSON.stringify({ version: 1, cards: [{ word: 'nové', translation: 'новое', context: 'To je nové.' }] })));
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.locator('#importFile')).toBeAttached();
  await expect(page.locator('#importPreview')).toContainText('nové');
  await expect(page.locator('[data-p="study"]')).toBeEnabled();
});

test('a held import shows progress and repeated calls produce only one save', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-p="import"]').click();
  await page.locator('#importFile').setInputFiles({ name: 'words.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, cards: [{ word: 'nové', translation: 'новое', context: 'To je nové.' }] })) });
  await expect(page.locator('#importPreview')).toContainText('nové');
  await expect(page.getByRole('status')).toHaveCount(0);
  await holdWrites(page);
  await page.evaluate(() => { const button = document.querySelector('[data-click=commitImport]'); button.dispatchEvent(new MouseEvent('click', { bubbles: true })); button.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await expect(page.getByRole('status')).toHaveText('Импортируем карточки…');
  const button = page.locator('#importPreview button.btn');
  await expect(button).toHaveText('Импортируем карточки…');
  await expect(button).toBeDisabled();
  await expect.poll(() => page.evaluate(() => window.__writeCount)).toBe(1);
  await page.evaluate(() => window.__releaseSave());
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.locator('#importPreview')).toContainText('Добавлено: 1');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('moje-slovicka-v02')).languages.cs.cards.length)).toBe(2);
  expect(await page.evaluate(() => window.__writeCount)).toBe(1);
});

test('a small real file shows perceptible progress without delaying file reading', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-p="import"]').click();
  await page.locator('#importFile').setInputFiles({
    name: 'small.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, cards: [{ word: 'nové', translation: 'новое', context: 'To je nové.' }] }))
  });
  await expect(page.getByRole('status')).toBeVisible();
  // Ordinary file reading is not held by a test promise. The preview can finish
  // while the perceptible activity state is still displayed.
  await expect(page.locator('#importPreview')).toContainText('nové');
  await expect(page.getByRole('status')).toBeVisible();
  await expect(page.locator('#import label.file').first()).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByRole('button', { name: 'Подтвердить импорт', exact: true })).toBeDisabled();
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.locator('#import label.file').first()).not.toHaveAttribute('aria-busy', 'true');
  await expect(page.getByRole('button', { name: 'Подтвердить импорт', exact: true })).toBeEnabled();
});

test('a failed held save clears status and allows retry without losing input', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-p="library"]').click();
  await page.locator('[data-edit="card-1"]').click();
  await page.locator('#eTranslation').fill('новый перевод');
  await holdWrites(page);
  await page.evaluate(() => { window.__failSave = true; });
  page.on('dialog', dialog => dialog.dismiss());
  const button = page.locator('#editForm button[type="submit"]');
  await button.click();
  await expect(button).toHaveText('Сохраняем карточку…');
  await expect(page.getByRole('status')).toHaveText('Сохраняем карточку…');
  await expect.poll(() => page.evaluate(() => typeof window.__releaseSave)).toBe('function');
  await page.evaluate(() => window.__releaseSave());
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(button).toHaveText('Сохранить');
  await expect(button).toBeEnabled();
  await expect(page.locator('#eTranslation')).toHaveValue('новый перевод');
  await page.evaluate(() => { window.__failSave = false; window.__releaseSave = null; });
  await button.click();
  await expect.poll(() => page.evaluate(() => typeof window.__releaseSave)).toBe('function');
  await page.evaluate(() => window.__releaseSave());
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.locator('#modalBg')).not.toHaveClass(/open/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('moje-slovicka-v02')).languages.cs.cards[0].translation)).toBe('новый перевод');
});

test('restore reads first, stops activity for confirmation and starts writing only after approval', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-p="import"]').click();
  await holdWrites(page);
  await page.evaluate(() => {
    File.prototype.text = function () {
      return new Promise(resolve => { window.__finishBackupRead = resolve; });
    };
    const confirm = window.confirm;
    window.confirm = message => {
      window.__confirmationState = {
        hasStatus: !!document.querySelector('[role="status"]'),
        hasBusyControl: !!document.querySelector('[aria-busy="true"]'),
        writes: window.__writeCount
      };
      return confirm(message);
    };
  });
  page.on('dialog', dialog => dialog.accept());
  const input = page.locator('#import label.file input').last();
  await input.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByRole('status')).toHaveText('Читаем резервную копию…');
  await expect(input).toBeAttached();
  await expect.poll(() => page.evaluate(() => typeof window.__finishBackupRead)).toBe('function');
  expect(await page.evaluate(() => window.__writeCount)).toBe(0);
  const replacement = vocabulary();
  replacement.languages.cs.cards[0].translation = 'восстановленный перевод';
  await page.evaluate(json => window.__finishBackupRead(json), JSON.stringify(replacement));
  await expect(page.getByRole('status')).toHaveText('Восстанавливаем данные…');
  await expect.poll(() => page.evaluate(() => window.__writeCount)).toBe(1);
  expect(await page.evaluate(() => window.__confirmationState)).toEqual({ hasStatus: false, hasBusyControl: false, writes: 0 });
  await page.evaluate(() => window.__releaseSave());
  await expect(page.getByRole('status')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('moje-slovicka-v02')).languages.cs.cards[0].translation)).toBe('восстановленный перевод');
});

test('canceling restore leaves data untouched and no spinner remains', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-p="import"]').click();
  let confirmations = 0;
  page.on('dialog', dialog => { confirmations++; return dialog.dismiss(); });
  const replacement = vocabulary();
  replacement.languages.cs.cards[0].translation = 'must not be saved';
  await page.locator('#import label.file input').last().setInputFiles({
    name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(replacement))
  });
  await expect.poll(() => confirmations).toBe(1);
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.locator('#import label.file').last()).not.toHaveAttribute('aria-busy', 'true');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('moje-slovicka-v02')))).toEqual(vocabulary());
});
