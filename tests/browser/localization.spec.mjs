import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { vocabulary } from '../fixtures/vocabulary.mjs';
import { seedVocabulary } from './vocabulary-fixture.mjs';

const localeKey = 'slovicka-ui-locale';
const vocabularyKey = 'moje-slovicka-v02';
const words = {
  ru: { settings: 'Настройки', language: 'Язык интерфейса', dictionary: 'Выбрать словарь', pair: 'Чешский ↔ украинский', study: 'Карточки', due: 'К изучению: 1', editor: 'Редактировать карточку', part: 'Существительное', upload: 'Загрузить с устройства', help: 'Помощь', export: 'Сохранить данные в файл' },
  cs: { settings: 'Nastavení', language: 'Jazyk rozhraní', dictionary: 'Vybrat slovník', pair: 'Čeština ↔ ukrajinština', study: 'Kartičky', due: 'K učení: 1', editor: 'Upravit kartičku', part: 'Podstatné jméno', upload: 'Nahrát ze zařízení', help: 'Nápověda', export: 'Uložit data do souboru' },
  uk: { settings: 'Налаштування', language: 'Мова інтерфейсу', dictionary: 'Вибрати словник', pair: 'Чеська ↔ українська', study: 'Картки', due: 'До вивчення: 1', editor: 'Редагувати картку', part: 'Іменник', upload: 'Завантажити з пристрою', help: 'Довідка', export: 'Зберегти дані у файл' },
  en: { settings: 'Settings', language: 'Interface language', dictionary: 'Choose a dictionary', pair: 'Czech ↔ Ukrainian', study: 'Flashcards', due: 'To learn: 1', editor: 'Edit card', part: 'Noun', upload: 'Upload from device', help: 'Help', export: 'Save data to a file' }
};

const nav = (page, screen) => page.locator(`nav [data-p="${screen}"]`);
const chooseLocale = async (page, locale) => {
  await nav(page, 'settings').click();
  await page.locator('#interfaceLanguage').selectOption(locale);
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
};
const noPageOverflow = async page => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize().width);
};
const jsonFile = text => ({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(text) });

test.use({ locale: 'de-DE' });

test('all four interface languages update the actual screens while preserving the active dictionary and both review histories', async ({ page, context }, testInfo) => {
  if (testInfo.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 740 });
  const snapshot = vocabulary();
  const czech = structuredClone(snapshot.languages.cs);
  czech.cards[0].translation = 'вольєр';
  czech.cards[0].known = 0;
  czech.cards[0].reviews[0].remembered = false;
  czech.cards[0].reverseReview = { known: 0, missed: 1, reviews: [{ time: '2026-01-03T12:00:00.000Z', remembered: false }] };
  snapshot.languages['cs-uk'] = czech;
  snapshot.activeLanguage = 'cs-uk';
  await seedVocabulary(context, snapshot);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  expect(await page.evaluate(key => localStorage.getItem(key), localeKey)).toBeNull();
  await page.locator('#themeBtn').click();
  await expect(page.locator('body')).toHaveClass(/dark/);

  const settings = page.getByRole('button', { name: words.ru.settings, exact: true });
  await settings.focus();
  await page.keyboard.press('Enter');
  const selector = page.getByRole('combobox', { name: words.ru.language });
  await expect(selector).toBeFocused();
  await page.keyboard.press('c');
  await expect(page.getByRole('combobox', { name: words.cs.language })).toHaveValue('cs');
  await expect(page.getByRole('combobox', { name: words.cs.language })).toBeFocused();

  for (const [locale, text] of Object.entries(words)) {
    await chooseLocale(page, locale);
    await expect(page.getByRole('heading', { name: text.settings, exact: true })).toBeVisible();
    await expect(page.getByRole('combobox', { name: text.language })).toHaveValue(locale);
    await expect(nav(page, 'settings')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('button', { name: text.dictionary })).toHaveAttribute('aria-description', text.pair);
    await page.locator('#dictionaryPair').click();
    await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(2);
    await expect(page.getByRole('option', { name: text.pair })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#dictionaryOptions [data-pair=en-ru]')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await noPageOverflow(page);

    await nav(page, 'study').click();
    await expect(page.getByRole('heading', { name: text.study })).toBeVisible();
    await expect(page.locator('#studyForwardDue')).toHaveText(text.due);
    await expect(page.locator('#studyFace h2')).toHaveText('kotce');
    await page.locator('#studyFace').press('Enter');
    await expect(page.locator('#studyFace h2')).toHaveText('вольєр');
    await page.locator('[data-study-direction=reverse]').click();
    await expect(page.locator('#studyReverseDue')).toHaveText(text.due);
    await expect(page.locator('#studyFace h2')).toHaveText('вольєр');
    await noPageOverflow(page);

    await page.locator('[data-click=editCurrent]').click();
    const editor = page.getByRole('dialog', { name: text.editor });
    await expect(editor.getByRole('button', { name: text.upload })).toBeVisible();
    await expect(editor.locator('#ePart')).toHaveText(text.part + '▾');
    await expect(editor.locator('#eWord')).toHaveAttribute('lang', 'cs');
    await expect(editor.locator('#eTranslation')).toHaveAttribute('lang', 'uk');
    await page.locator('#modalBg .smallbtn').click();
    await nav(page, 'import').click();
    await expect(page.getByRole('button', { name: text.export })).toBeVisible();
    await noPageOverflow(page);
    await nav(page, 'help').click();
    await expect(page.getByRole('heading', { name: text.help, exact: true })).toBeVisible();
    await noPageOverflow(page);
  }

  await nav(page, 'settings').click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('body')).toHaveClass(/dark/);
  await expect(page.getByRole('combobox', { name: 'Interface language' })).toHaveValue('en');
  expect(await page.evaluate(key => localStorage.getItem(key), vocabularyKey)).toBe(JSON.stringify(snapshot));
  expect(await page.evaluate(key => localStorage.getItem(key), localeKey)).toBe('en');
  await nav(page, 'import').click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: words.en.export }).click();
  expect(JSON.parse(await readFile(await (await download).path(), 'utf8'))).toEqual(snapshot);
});

test('unsupported saved locale and denied locale storage leave the dictionary usable', async ({ page, context }) => {
  const snapshot = vocabulary();
  await seedVocabulary(context, snapshot);
  await context.addInitScript(key => {
    localStorage.setItem(key, 'unsupported');
    const read = Storage.prototype.getItem, write = Storage.prototype.setItem;
    Storage.prototype.getItem = function (name) {
      if (name === key && window.location.hash === '#/settings') throw new DOMException('Denied', 'SecurityError');
      return read.call(this, name);
    };
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Denied', 'QuotaExceededError');
      return write.call(this, name, value);
    };
  }, localeKey);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await chooseLocale(page, 'uk');
  await expect(page.locator('#languagePreferenceStatus')).toContainText('Пристрій не зміг зберегти ваш вибір');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await nav(page, 'library').click();
  await expect(page.locator('#wordList')).toContainText('ten kotec');
  expect(await page.evaluate(key => localStorage.getItem(key), vocabularyKey)).toBe(JSON.stringify(snapshot));
  expect(errors).toEqual([]);
});

test('import preview keeps its choices and attachments on language change and errors use the selected language', async ({ page, context }) => {
  await seedVocabulary(context, vocabulary());
  await page.goto('/');
  await nav(page, 'import').click();
  await page.locator('#importFile').setInputFiles(jsonFile(JSON.stringify([
    { word: 'nové slovo', translation: 'новое слово', context: 'To je nové slovo.' },
    { word: 'druhé slovo', translation: 'второе слово', context: 'To je druhé slovo.' }
  ])));
  await expect(page.locator('#importPreview')).toBeVisible();
  await page.locator('#import-choice-0').selectOption('skip');
  await page.locator('#import-image-file-1').setInputFiles({
    name: 'synthetic.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>')
  });
  await expect(page.locator('#import-image-1 img')).toBeVisible();
  await chooseLocale(page, 'en');
  await nav(page, 'import').click();
  await expect(page.getByRole('heading', { name: 'Import preview (2)' })).toBeVisible();
  await expect(page.locator('#import-choice-0')).toHaveValue('skip');
  await expect(page.getByRole('img', { name: 'Selected image' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page.locator('#importPreview')).toContainText('Added: 1 · Updated: 0 · Skipped: 1');
  await chooseLocale(page, 'cs');
  await nav(page, 'import').click();
  await expect(page.locator('#importPreview')).toContainText('Přidáno: 1 · Aktualizováno: 0 · Přeskočeno: 1');

  const dialogs = [];
  page.on('dialog', async dialog => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });
  await page.locator('#importFile').setInputFiles(jsonFile('{bad'));
  await expect.poll(() => dialogs[0]).toContain('Soubor nebo uložená data nejsou v platném formátu JSON.');
  await page.locator('#import input[data-change=restoreBackup]').setInputFiles(jsonFile('{"version":0}'));
  await expect.poll(() => dialogs[1]).toContain('Zálohu se nepodařilo obnovit: Neplatná data: version');
  await page.locator('#import [data-click=newCard]').click();
  await page.locator('#editForm [type=submit]').click();
  await expect(page.getByRole('alert').filter({ hasText: 'Vyplňte toto pole.' })).toBeVisible();
  await expect(page.getByLabel('Slovo z knihy *', { exact: true })).toBeFocused();
  await page.locator('#imageUpload').setInputFiles({ name: 'invalid.gif', mimeType: 'image/gif', buffer: Buffer.alloc(20) });
  await expect(page.locator('#cardImageError')).toContainText('Použijte obrázek ve formátu PNG, JPG, WebP nebo SVG');
});
