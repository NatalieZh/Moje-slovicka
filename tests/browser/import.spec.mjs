import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { vocabulary } from '../fixtures/vocabulary.mjs';
import { selectDictionary } from './vocabulary-fixture.mjs';
const content = changes => ({ word: 'kotce', translation: 'новый перевод', context: 'Pes vyšel z kotce.', ...changes });
async function seed(context, data = vocabulary()) {
  await context.addInitScript(snapshot => {
    if (localStorage.getItem('moje-slovicka-v02') === null) localStorage.setItem('moje-slovicka-v02', JSON.stringify(snapshot));
  }, data);
}
async function stored(page) { return page.evaluate(() => JSON.parse(localStorage.getItem('moje-slovicka-v02'))); }
async function upload(page, value) {
  const input = page.locator('#importFile');
  await expect(input).toBeEnabled();
  await input.setInputFiles({ name: 'cards.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)) });
  await expect(page.getByRole('status')).toHaveCount(0);
}
async function bulk(page, value) {
  await page.locator('#bulkChoice').selectOption(value);
  await page.getByRole('button', { name: 'Применить ко всем', exact: true }).click();
}
async function commit(page) {
  await page.getByRole('button', { name: 'Подтвердить импорт', exact: true }).click();
  await expect(page.getByRole('status')).toHaveCount(0);
}

test('partial updates retain omitted content and empty strings explicitly clear fields through reload', async ({ page, context }) => {
  const snapshot = vocabulary(); Object.assign(snapshot.languages.cs.cards[0], { image: 'https://example.test/confirmed.webp', note: 'confirmed note' });
  await seed(context, snapshot); await page.goto('/'); await page.locator('[data-p=import]').click();
  await upload(page, { version: 1, cards: [content()] }); await bulk(page, 'update');
  await expect(page.locator('[data-choice="0"]')).toHaveValue('update:card-1');
  await commit(page); await expect(page.locator('#importPreview')).toContainText('Обновлено: 1');
  await page.reload();
  expect((await stored(page)).languages.cs.cards[0]).toEqual({ ...snapshot.languages.cs.cards[0], translation: 'новый перевод' });
  await page.locator('[data-p=import]').click();
  await upload(page, [content({ image: '', note: '', lemma: '', book: '', id: 'foreign', known: 999, reviews: [] })]);
  await page.locator('[data-choice="0"]').selectOption('update:card-1'); await commit(page);
  expect((await stored(page)).languages.cs.cards[0]).toEqual({ ...snapshot.languages.cs.cards[0], translation: 'новый перевод', image: '', note: '', lemma: '', book: '' });
});

test('ambiguous lemmas require a visible book/context choice and bulk update skips them', async ({ page, context }, testInfo) => {
  const snapshot = vocabulary();
  snapshot.languages.cs.cards.push({ ...snapshot.languages.cs.cards[0], id: 'card-2', word: 'kotci', book: 'Other book', context: 'Pes je v kotci. Tento příklad má delší kontext, aby šlo oba příklady bezpečně rozlišit i na telefonu.' });
  snapshot.languages.cs.books.push({ id: 'book-2', title: 'Other book', author: '', cover: '' });
  await seed(context, snapshot); await page.goto('/'); await page.locator('[data-p=import]').click();
  await upload(page, { version: 1, cards: [content({ word: 'kotcem', lemma: 'kotec', context: 'Šel za kotcem.' })] });
  const select = page.locator('[data-choice="0"]'); await expect(select).toHaveValue('skip');
  await expect(select.locator('option[value="update:card-1"]')).toHaveText('Обновить карточку №1');
  await expect(select.locator('option[value="update:card-2"]')).toHaveText('Обновить карточку №2');
  await bulk(page, 'update'); await expect(select).toHaveValue('skip');
  // Candidate controls must fit mobile widths even with book/context labels.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await testInfo.attach('import-candidates-light', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
  await page.locator('#themeBtn').click();
  await testInfo.attach('import-candidates-dark', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
  await select.selectOption('update:card-2');
  await expect(page.locator('#import-match-0')).toContainText(snapshot.languages.cs.cards[1].context);
  await page.evaluate(() => {
    const row = document.querySelector('.import-entry');
    window.scrollTo(0, row.getBoundingClientRect().top + window.scrollY - 100);
  });
  await page.locator('.import-entry').screenshot({ path: testInfo.outputPath('selected-target.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await commit(page);
  const cards = (await stored(page)).languages.cs.cards;
  expect(cards[0]).toEqual(snapshot.languages.cs.cards[0]);
  expect(cards[1]).toEqual({ ...snapshot.languages.cs.cards[1], word: 'kotcem', lemma: 'kotec', translation: 'новый перевод', context: 'Šel za kotcem.' });
});

test('batch repeats, bulk actions and row overrides have explicit outcomes', async ({ page, context }) => {
  await seed(context); await page.goto('/'); await page.locator('[data-p=import]').click();
  const novel = content({ word: 'new', context: 'New context.' });
  await upload(page, { version: 1, cards: [content(), novel, novel] });
  await expect(page.locator('[data-choice="2"]')).toHaveValue('skip');
  await expect(page.locator('#importPreview')).toContainText('Повтор внутри файла');
  await bulk(page, 'skip');
  for (let index = 0; index < 3; index++) await expect(page.locator(`[data-choice="${index}"]`)).toHaveValue('skip');
  await bulk(page, 'add');
  for (let index = 0; index < 3; index++) await expect(page.locator(`[data-choice="${index}"]`)).toHaveValue('add');
  await bulk(page, 'update');
  await expect(page.locator('[data-choice="0"]')).toHaveValue('update:card-1');
  await expect(page.locator('[data-choice="1"]')).toHaveValue('add');
  await expect(page.locator('[data-choice="2"]')).toHaveValue('skip');
  await page.locator('[data-choice="0"]').selectOption('skip'); await commit(page);
  await expect(page.locator('#importPreview')).toContainText('Добавлено: 1 · Обновлено: 0 · Пропущено: 2');
  const cards = (await stored(page)).languages.cs.cards;
  expect(cards).toHaveLength(2); expect(cards[0]).toEqual(vocabulary().languages.cs.cards[0]); expect(cards[1].word).toBe('new');
});

test('language switching cannot redirect a preview and returning retains row decisions', async ({ page, context }) => {
  await seed(context); const alerts = []; page.on('dialog', dialog => { alerts.push(dialog.message()); return dialog.accept(); });
  await page.goto('/'); await page.locator('[data-p=import]').click();
  await upload(page, { version: 1, cards: [content()] }); await page.locator('[data-choice="0"]').selectOption('update:card-1');
  await selectDictionary(page, 'cs-uk');
  await expect(page.locator('#importTargetWarning')).toContainText('Чешский ↔ русский'); await commit(page);
  expect(alerts).toHaveLength(1);
  expect((await stored(page)).languages).toEqual({ ...vocabulary().languages, 'cs-uk': { cards: [], books: [] } });
  await selectDictionary(page, 'cs-ru'); await expect(page.locator('#importTargetWarning')).toBeHidden();
  await expect(page.locator('[data-choice="0"]')).toHaveValue('update:card-1'); await commit(page);
  expect((await stored(page)).languages.cs.cards[0].translation).toBe('новый перевод');
  expect((await stored(page)).languages.en.cards).toEqual([]);
});

test('a reviewed Czech–Ukrainian book import only creates and updates Ukrainian cards', async ({ page, context }) => {
  const file = JSON.parse(await readFile(new URL('../fixtures/gump-cs-uk.json', import.meta.url), 'utf8'));
  const snapshot = vocabulary();
  const { book, word, context: example } = file.cards[0];
  Object.assign(snapshot.languages.cs.cards[0], { book, word, context: example, translation: 'тележкой' });
  snapshot.languages.cs.books[0].title = book;
  await seed(context, snapshot);
  const alerts = [];
  page.on('dialog', dialog => { alerts.push(dialog.message()); return dialog.accept(); });
  await page.goto('/#/import');
  await expect(page.locator('#importDictionary')).toHaveText('Импорт в словарь «Чешский ↔ русский»');
  await upload(page, file);
  await expect(page.locator('#importPreview')).toBeEmpty();
  await expect.poll(() => alerts.at(-1)).toContain('В файле: Чешский ↔ украинский');
  expect(await stored(page)).toEqual(snapshot);

  await selectDictionary(page, 'cs-uk');
  await expect(page.locator('#importDictionary')).toHaveText('Импорт в словарь «Чешский ↔ украинский»');
  await upload(page, file.cards);
  await expect(page.locator('#importPreview')).toBeEmpty();
  await expect.poll(() => alerts.at(-1)).toContain('"dictionaryPair": "cs-uk"');
  await upload(page, file);
  await expect(page.locator('#importPreview')).toContainText('Словарь: Чешский ↔ украинский');
  await expect(page.locator('#importPreview')).toContainText('Найдено совпадений: 0');
  await commit(page);
  await expect(page.locator('#importPreview')).toContainText('Добавлено: 3');
  const imported = (await stored(page)).languages['cs-uk'];
  expect(imported.cards.map(card => card.translation)).toEqual(['візком', 'до притулку', 'відро']);
  expect(imported.books).toMatchObject([{ title: book }]);

  await page.locator('[data-p=home]').click();
  await expect(page.locator('#total')).toHaveText('3');
  await page.locator('[data-book-id="' + imported.books[0].id + '"]').click();
  await expect(page.getByLabel('Книга для повторения')).toHaveValue(imported.books[0].id);
  const face = page.locator('#studyFace h2');
  const forward = page.getByRole('button', { name: /CZ → UK/ });
  const reverse = page.getByRole('button', { name: /UK → CZ/ });
  await expect(face).toHaveText('kárkou');
  await expect(face).toHaveAttribute('lang', 'cs');
  await page.getByRole('button', { name: '✓ Помню', exact: true }).click();
  await expect(forward).toContainText('К изучению: 2');
  await expect(reverse).toContainText('К изучению: 3');
  await reverse.click();
  await expect(face).toHaveText('візком');
  await expect(face).toHaveAttribute('lang', 'uk');
  await page.getByRole('button', { name: '× Пока не помню', exact: true }).click();
  await expect(reverse).toContainText('К изучению: 3');
  await page.locator('[data-p=home]').click();
  await expect(page.locator('#homeKnownForward')).toHaveText('1 из 3');
  await expect(page.locator('#homeKnownReverse')).toHaveText('0 из 3');
  const reviewed = (await stored(page)).languages['cs-uk'].cards[0];
  expect(reviewed).toMatchObject({
    id: imported.cards[0].id, known: 1, missed: 0, reviews: [{ remembered: true }],
    reverseReview: { missed: 1, reviews: [{ remembered: false }] }
  });

  await page.locator('[data-p=import]').click();
  const note = 'Орудний відмінок';
  await upload(page, { ...file, cards: [{ ...file.cards[0], note }] });
  await bulk(page, 'update');
  await expect(page.locator('[data-choice="0"]')).toHaveValue('update:' + reviewed.id);
  await selectDictionary(page, 'cs-ru');
  await expect(page.locator('#importTargetWarning')).toContainText('Чешский ↔ украинский');
  await commit(page);
  await expect.poll(() => alerts.at(-1)).toContain('Предпросмотр относится к словарю Чешский ↔ украинский');
  expect((await stored(page)).languages.cs).toEqual(snapshot.languages.cs);
  await selectDictionary(page, 'cs-uk');
  await commit(page);
  await expect(page.locator('#importPreview')).toContainText('Обновлено: 1');
  await page.reload();
  await expect(page.locator('#dictionaryPair')).toHaveAttribute('aria-description', 'Чешский ↔ украинский');
  const { cs, 'cs-uk': ukrainian } = (await stored(page)).languages;
  expect(cs).toEqual(snapshot.languages.cs);
  expect(ukrainian.cards[0]).toEqual({ ...reviewed, note });
  expect(ukrainian.books).toEqual(imported.books);

  await page.locator('[data-p=library]').click();
  await page.locator('[data-edit="' + reviewed.id + '"]').click();
  await expect(page.locator('#eTranslation')).toHaveValue('візком');
  await page.locator('#eNote').fill('Нотатка');
  await page.locator('#editForm button[type=submit]').click();
  await expect(page.locator('#modalBg')).not.toHaveClass(/open/);
  const saved = (await stored(page)).languages;
  expect(saved.cs).toEqual(snapshot.languages.cs);
  expect(saved['cs-uk'].cards[0]).toEqual({ ...reviewed, note: 'Нотатка' });
});

test('invalid files and file language mismatch cannot leave a usable or partially applied preview', async ({ page, context }) => {
  await seed(context); const alerts = []; page.on('dialog', dialog => { alerts.push(dialog.message()); return dialog.accept(); });
  await page.goto('/'); await page.locator('[data-p=import]').click();
  for (const value of [
    { version: 2, cards: [content()] },
    { version: 1, cards: [content(), content({ image: 42 })] },
    { version: 1, language: 'en', cards: [content()] },
    { version: 1, language: 'de', cards: [content()] }
  ]) {
    await upload(page, { version: 1, cards: [content()] }); await upload(page, value);
    await expect(page.locator('#importPreview')).toBeEmpty();
    expect(await stored(page)).toEqual(vocabulary());
  }
  expect(alerts).toHaveLength(4);
});

test('editing after preview prevents stale import and leaves the saved edit intact', async ({ page, context }) => {
  await seed(context); const alerts = []; page.on('dialog', dialog => { alerts.push(dialog.message()); return dialog.accept(); });
  await page.goto('/'); await page.locator('[data-p=import]').click();
  await upload(page, { version: 1, cards: [content()] }); await page.locator('[data-choice="0"]').selectOption('update:card-1');
  await page.locator('[data-p=library]').click(); await page.locator('[data-edit=card-1]').click();
  await page.locator('#eNote').fill('new confirmed note'); await page.locator('#editForm button[type=submit]').click();
  await expect(page.locator('#modalBg')).not.toHaveClass(/open/);
  await page.locator('[data-p=import]').click(); await commit(page);
  expect(alerts).toHaveLength(1); expect(alerts[0]).toContain('Словарь изменился');
  await expect(page.locator('[data-choice="0"]')).toBeVisible();
  expect((await stored(page)).languages.cs.cards[0]).toEqual({ ...vocabulary().languages.cs.cards[0], note: 'new confirmed note' });
});


test('bulk update visibly selects a unique similar card and reports prepared actions', async ({ page, context }) => {
  await seed(context); await page.goto('/'); await page.locator('[data-p=import]').click();
  await upload(page, { version: 1, cards: [content({ word: 'kotci', lemma: 'kotec', context: 'Pes je v kotci.' })] });
  await expect(page.locator('[data-choice="0"]')).toHaveValue('skip');
  await expect(page.locator('#import-match-0')).toContainText('Testovací kniha');
  await expect(page.locator('[data-choice="0"] option[value="update:card-1"]')).toHaveText('Обновить карточку');
  await bulk(page, 'update');
  await expect(page.locator('[data-choice="0"]')).toHaveValue('update:card-1');
  await expect(page.locator('#importBulkResult')).toContainText('обновить 1 · добавить 0 · пропустить 0');
  await expect(page.locator('#import-match-0')).toContainText('Будет обновлена карточка');
  expect(await stored(page)).toEqual(vocabulary());
  await commit(page);
  expect((await stored(page)).languages.cs.cards[0]).toEqual({ ...vocabulary().languages.cs.cards[0], word: 'kotci', translation: 'новый перевод', lemma: 'kotec', context: 'Pes je v kotci.' });
});


test('preview attachments can be replaced or removed and are saved only for selected actions', async ({ page, context }) => {
  const snapshot = vocabulary();
  const original = 'https://example.test/cover.png';
  snapshot.languages.cs.cards[0].image = original;
  await seed(context, snapshot);
  await page.goto('/');
  await page.locator('[data-p=import]').click();
  await upload(page, { version: 1, cards: [
    content({ translation: 'updated' }),
    content({ word: 'nové', context: 'Nové slovo.' }),
    content({ word: 'jiné', context: 'Jiné slovo.' })
  ] });
  const image = color => ({
    name: color + '.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><circle cx="6" cy="6" r="5" fill="' + color + '"/></svg>')
  });
  const red = image('red'), blue = image('blue');
  const data = file => 'data:image/svg+xml;base64,' + file.buffer.toString('base64');
  const attach = async (row, file) => {
    const controls = page.locator('#import-image-' + row);
    const chooser = page.waitForEvent('filechooser');
    await controls.getByRole('button', { name: /Добавить картинку|Заменить/ }).click();
    await (await chooser).setFiles(file);
    await expect(controls.locator('img')).toHaveAttribute('src', data(file));
    await expect(page.getByRole('status')).toHaveCount(0);
  };
  await attach(0, blue);
  await page.locator('#import-image-0').getByRole('button', { name: 'Убрать' }).click();
  await expect(page.locator('#import-image-0 img')).toHaveCount(0);
  await attach(1, red);
  await attach(1, blue);
  await attach(2, red);
  await page.locator('[data-choice="0"]').selectOption('update:card-1');
  await page.locator('[data-choice="2"]').selectOption('skip');
  await commit(page);
  let cards = (await stored(page)).languages.cs.cards;
  expect(cards).toHaveLength(2);
  expect(cards[0]).toMatchObject({ id: 'card-1', image: original, translation: 'updated' });
  expect(cards[1]).toMatchObject({ word: 'nové', image: data(blue) });

  await upload(page, { version: 1, cards: [content({ translation: 'updated again' })] });
  await attach(0, red);
  await page.locator('[data-choice="0"]').selectOption('update:card-1');
  await commit(page);
  cards = (await stored(page)).languages.cs.cards;
  expect(cards[0]).toMatchObject({ id: 'card-1', image: data(red), reviews: snapshot.languages.cs.cards[0].reviews });
});
