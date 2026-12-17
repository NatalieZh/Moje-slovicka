import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { vocabulary } from '../fixtures/vocabulary.mjs';
import { selectDictionary } from './vocabulary-fixture.mjs';

async function seed(context, snapshot = vocabulary()) {
  await context.addInitScript(data => {
    if (localStorage.getItem('moje-slovicka-v02') === null) localStorage.setItem('moje-slovicka-v02', JSON.stringify(data));
  }, snapshot);
}
async function stored(page) { return page.evaluate(() => JSON.parse(localStorage.getItem('moje-slovicka-v02'))); }

test('browser history follows section navigation and direct links', async ({ page }) => {
  await page.goto('/');
  for (const section of ['library', 'study', 'import']) {
    await page.locator(`[data-p=${section}]`).click();
    await expect(page.locator(`#${section}`)).toBeVisible();
  }
  for (const section of ['study', 'library', 'home']) {
    await page.goBack();
    await expect(page.locator(`#${section}`)).toBeVisible();
    await expect(page.locator(`[data-p=${section}]`)).toHaveClass('active');
  }
  await page.goForward();
  await expect(page.locator('#library')).toBeVisible();

  await page.goto('/?previous');
  await page.goto('/#/library');
  await expect(page.locator('#library')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\?previous$/);
  await expect(page.locator('#home')).toBeVisible();

  await page.goto('/#/library');
  await page.locator('[data-p=home]').click();
  await expect(page.locator('#home')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#library')).toBeVisible();

  await page.locator('.nav [data-p=import]').focus();
  await page.keyboard.press('Tab');
  const studyTab = page.locator('.nav [data-p=study]');
  await expect(studyTab).toBeFocused();
  await expect(studyTab).toHaveCSS('outline-style', 'none');
  expect(await studyTab.evaluate(button => getComputedStyle(button, '::after').borderBottomWidth)).toBe('2px');
});

test('book navigation, Czech sorting, filters, keyboard study and language switching retain behavior', async ({ page, context }) => {
  const snapshot = vocabulary();
  snapshot.languages.cs.cards[0].reviews[0].remembered = false;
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
  await page.locator('#search').fill('вольера');
  await page.locator('[data-p=home]').click();
  await page.locator('#home .sectionhead button').click();
  await expect(page.locator('#library')).toBeVisible();
  await expect(page.locator('#bookFilter')).toHaveValue('');
  await expect(page.locator('#search')).toHaveValue('');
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
  await selectDictionary(page, 'cs-uk'); await expect(page.locator('#studyLabel')).toHaveText('Пока нет слов для повторения');
  await selectDictionary(page, 'cs-ru'); await expect(face.locator('h2')).toHaveText('kotce');
  expect((await stored(page)).languages).toEqual({ ...snapshot.languages, 'cs-uk': { cards: [], books: [] } });
});

test('the themed book menu opens and selects a book with the keyboard', async ({ page, context }) => {
  await seed(context);
  await page.goto('/#/library');
  const books = page.locator('#bookFilter');
  await expect(books.locator('option')).toHaveCount(2);
  await expect(page.getByRole('status')).toHaveCount(0);
  await books.press('Space');
  await expect(books).toHaveJSProperty('value', '');
  await expect(page.locator('#bookFilter:open')).toBeVisible();
  expect(await books.evaluate(select => getComputedStyle(select, '::picker(select)').borderRadius)).toBe('12px');
  await expect(books.locator('option:checked')).toHaveCSS('background-color', 'rgb(229, 238, 230)');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(books).toHaveValue('Testovací kniha');
  await expect(page.locator('#bookFilter:open')).toHaveCount(0);

  await page.locator('#themeBtn').click();
  await books.click();
  await expect(books.locator('option:checked')).toHaveCSS('background-color', 'rgb(51, 60, 57)');
  await page.keyboard.press('Escape');
  await expect(page.locator('#bookFilter:open')).toHaveCount(0);
  await expect(books).toHaveValue('Testovací kniha');
});

test('study filters by book and removes remembered cards from the review queue', async ({ page, context }) => {
  const snapshot = vocabulary();
  const data = snapshot.languages.cs;
  const otherTitle = 'Další kniha';
  data.books.push(
    { id: 'book-2', title: otherTitle, author: '', cover: '' },
    { id: 'empty-book', title: 'Prázdná kniha', author: '', cover: '' }
  );
  data.cards.push(
    { id: 'card-2', word: 'les', translation: 'лес', context: 'Vidím les.', book: `  ${otherTitle}  ` },
    { id: 'unfiled', word: 'pes', translation: 'собака', context: 'Vidím psa.' },
    { id: 'card-3', word: 'strom', translation: 'дерево', context: 'Vidím strom.', book: otherTitle, known: 2,
      reviews: [{ time: '2026-01-02T12:00:00.000Z', remembered: false }] },
    { id: 'card-4', word: 'hory', translation: 'горы', context: 'Vidím hory.', book: otherTitle },
    { id: 'legacy-known', word: 'hora', translation: 'гора', context: 'To je hora.', book: otherTitle, known: 1 }
  );
  await seed(context, snapshot);
  await page.goto('/');
  await expect(page.locator('#homeKnownForward')).toHaveText('2 из 6');
  await expect(page.locator('#homeKnownReverse')).toHaveText('0 из 6');
  await page.locator('[data-p=study]').click();

  const filter = page.getByLabel('Книга для повторения');
  const headingBox = await page.getByRole('heading', { name: 'Карточки', exact: true }).boundingBox();
  const directionBox = await page.getByRole('button', { name: /CZ → RU/ }).boundingBox();
  const filterBox = await filter.boundingBox();
  expect(directionBox.y).toBeGreaterThan(headingBox.y + headingBox.height);
  if (page.viewportSize().width >= 700) {
    expect(filterBox.x).toBeGreaterThan(directionBox.x + directionBox.width);
    expect(filterBox.y).toBeCloseTo(directionBox.y, 0);
  } else {
    expect(filterBox.x).toBe(directionBox.x);
    expect(filterBox.y).toBeGreaterThan(directionBox.y + directionBox.height);
  }
  const position = page.locator('#studyLabel');
  const face = page.locator('#studyFace');
  await expect(filter).toHaveValue('');
  await expect(position).toHaveText('Карточка 1 из 4');
  await face.click();
  await filter.selectOption({ label: otherTitle });
  await expect(position).toHaveText('Карточка 1 из 3');
  await expect(face.locator('h2')).toHaveText('les');
  const remember = page.getByRole('button', { name: '✓ Помню', exact: true });
  await remember.click();
  await expect(position).toHaveText('Карточка 1 из 2');
  await expect(face.locator('h2')).toHaveText('strom');
  await page.getByRole('button', { name: '× Пока не помню', exact: true }).click();
  await expect(position).toHaveText('Карточка 2 из 2');
  await expect(face.locator('h2')).toHaveText('hory');
  await remember.click();
  await expect(face.locator('h2')).toHaveText('strom');

  const reviewed = (await stored(page)).languages.cs.cards;
  expect(reviewed.map(card => card.reviews?.length ?? 0)).toEqual([1, 1, 0, 2, 1, 0]);
  expect(reviewed[1]).toMatchObject({ known: 1 });
  expect(reviewed[3]).toMatchObject({ missed: 1 });
  await remember.click();
  await expect(position).toHaveText('Все слова из этой книги уже знакомы');
  await expect(face).toBeHidden();
  await filter.selectOption({ label: 'Prázdná kniha' });
  await expect(position).toHaveText('В этой книге пока нет слов для повторения');
  await expect(face).toBeHidden();
  await filter.selectOption('');
  await expect(position).toHaveText('Карточка 1 из 1');
  await expect(face.locator('h2')).toHaveText('pes');
  await remember.click();
  await expect(position).toHaveText('Все слова уже знакомы');
  await page.reload();
  await page.locator('[data-p=study]').click();
  await expect(position).toHaveText('Все слова уже знакомы');
});

test('Czech and Russian study directions keep independent queues and review history', async ({ page, context }) => {
  const snapshot = vocabulary();
  const original = snapshot.languages.cs.cards[0];
  snapshot.languages.cs.cards.push({ id: 'forest', word: 'les', translation: 'лес', context: 'Vidím les.' });
  await seed(context, snapshot);
  await page.goto('/#/study');

  const face = page.locator('#studyFace');
  const forward = page.getByRole('button', { name: /CZ → RU/ });
  const reverse = page.getByRole('button', { name: /RU → CZ/ });
  await expect(forward).toHaveText('CZ → RU К изучению: 1');
  await expect(reverse).toHaveText('RU → CZ К изучению: 2');
  await expect(face.locator('h2')).toHaveText('les');

  const book = page.getByLabel('Книга для повторения');
  await book.selectOption({ label: original.book });
  await expect(forward).toHaveText('CZ → RU К изучению: 0');
  await expect(reverse).toHaveText('RU → CZ К изучению: 1');
  await reverse.click();
  await expect(reverse).toHaveAttribute('aria-pressed', 'true');
  await expect(face.locator('h2')).toHaveText(original.translation);
  await expect(face).not.toContainText(original.word);
  await expect(face.locator('blockquote')).toHaveCount(0);
  await face.press('Enter');
  await expect(face.locator('h2')).toHaveText(original.word);
  await expect(face.getByText('Слово', { exact: true })).toHaveCount(0);
  await expect(face.locator('blockquote')).toHaveText(original.context);
  await page.getByRole('button', { name: '✓ Помню', exact: true }).click();
  await expect(reverse).toHaveText('RU → CZ К изучению: 0');
  const { reverseReview, ...forwardCard } = (await stored(page)).languages.cs.cards[0];
  expect(forwardCard).toEqual(original);
  expect(reverseReview).toMatchObject({ known: 1, reviews: [{ remembered: true }] });

  await page.reload();
  await expect(forward).toHaveAttribute('aria-pressed', 'true');
  await book.selectOption({ label: original.book });
  await forward.click();
  await page.getByRole('button', { name: 'Повторить знакомые', exact: true }).click();
  await expect(face.locator('h2')).toHaveText(original.word);
  await page.getByRole('button', { name: '× Пока не помню', exact: true }).click();
  await expect(forward).toHaveText('CZ → RU К изучению: 1');
  await expect(reverse).toHaveText('RU → CZ К изучению: 0');
  expect((await stored(page)).languages.cs.cards[0].reverseReview).toEqual(reverseReview);

  await reverse.click();
  await expect(face).toBeHidden();
  await page.getByRole('button', { name: 'Повторить знакомые', exact: true }).click();
  await expect(face.locator('h2')).toHaveText(original.translation);
  await selectDictionary(page, 'cs-uk');
  await expect(page.getByRole('button', { name: /UK → CZ/ })).toHaveText('UK → CZ К изучению: 0');
  await expect(page.getByRole('button', { name: /CZ → UK/ })).toHaveAttribute('aria-pressed', 'true');
});

test('home shows progress per direction and opens study for the selected book', async ({ page, context }) => {
  const snapshot = vocabulary();
  const data = snapshot.languages.cs;
  const title = 'Další kniha';
  data.books.push({ id: 'book-2', title }, { id: 'empty', title: 'Prázdná kniha' });
  data.cards.push({ id: 'forest', word: 'les', translation: 'лес', context: 'Vidím les.', book: title });
  await seed(context, snapshot);
  await page.goto('/');

  const study = page.getByRole('button', { name: `Карточки: ${title}`, exact: true });
  const face = page.locator('#studyFace');
  const home = page.locator('[data-p=home]');
  const filter = page.locator('#studyBookFilter');
  const row = page.locator('#books .book').filter({ has: study });
  const directionCounts = row.locator('.book-direction-progress .count');
  const directionFills = row.locator('.book-direction-progress .progress > span');
  const knownSummary = page.getByRole('group', { name: 'Знаю' });
  const homeForward = page.locator('#homeKnownForward');
  const homeReverse = page.locator('#homeKnownReverse');
  await expect(knownSummary).toBeVisible();
  await expect(homeForward).toHaveText('1 из 2');
  await expect(homeReverse).toHaveText('0 из 2');
  const totalBox = await page.locator('#total').boundingBox();
  expect((await homeForward.boundingBox()).y).toBeCloseTo(totalBox.y, 0);
  expect((await homeReverse.boundingBox()).y).toBeCloseTo(totalBox.y, 0);
  const wordTotal = row.getByText('Всего слов: 1', { exact: true });
  await expect(wordTotal).toBeVisible();
  if (page.viewportSize().width >= 700) {
    const titleBox = await row.getByText(title, { exact: true }).boundingBox();
    const wordTotalBox = await wordTotal.boundingBox();
    expect(wordTotalBox.x).toBeGreaterThan(titleBox.x + titleBox.width);
    expect(wordTotalBox.y).toBeLessThan(titleBox.y + titleBox.height);
  }
  await expect(directionCounts).toHaveText(['CZ → RU · 0 из 1', 'RU → CZ · 0 из 1']);
  await expect(page.getByRole('button', { name: 'Карточки: Prázdná kniha', exact: true })).toBeDisabled();
  const bookBox = await row.locator('.book-link').boundingBox();
  const studyBox = await study.boundingBox();
  const iconBox = await study.locator('svg').boundingBox();
  const captionBox = await study.locator('span').boundingBox();
  expect(studyBox.x).toBeGreaterThanOrEqual(bookBox.x + bookBox.width);
  expect(studyBox.width).toBe(studyBox.height);
  expect(iconBox.y + iconBox.height).toBeLessThan(captionBox.y);

  await study.click();
  await expect(filter).toHaveValue('book-2');
  await expect(face).toBeFocused();
  await expect(face.locator('h2')).toHaveText('les');
  await expect(page.locator('#studyLabel')).toHaveText('Карточка 1 из 1');
  await page.getByRole('button', { name: '✓ Помню', exact: true }).click();
  await home.click();
  await expect(directionCounts).toHaveText(['CZ → RU · 1 из 1', 'RU → CZ · 0 из 1']);
  await expect(homeForward).toHaveText('2 из 2');
  await expect(homeReverse).toHaveText('0 из 2');
  await expect(directionFills.first()).toHaveAttribute('style', 'width:100%');
  await expect(directionFills.last()).toHaveAttribute('style', 'width:0%');
  await study.click();
  await expect(filter).toHaveValue('book-2');
  await expect(filter).toBeFocused();
  await expect(page.locator('#studyLabel')).toHaveText('Все слова из этой книги уже знакомы');
  await page.getByRole('button', { name: /RU → CZ/ }).click();
  await expect(filter).toHaveValue('book-2');
  await expect(face.locator('h2')).toHaveText('лес');
  await page.getByRole('button', { name: '✓ Помню', exact: true }).click();
  await home.click();
  await expect(directionCounts).toHaveText(['CZ → RU · 1 из 1', 'RU → CZ · 1 из 1']);
  await expect(directionFills.last()).toHaveAttribute('style', 'width:100%');
  await expect(homeForward).toHaveText('2 из 2');
  await expect(homeReverse).toHaveText('1 из 2');

  await selectDictionary(page, 'cs-uk');
  await expect(knownSummary).toBeVisible();
  await expect(homeForward).toHaveText('0 из 0');
  await expect(homeReverse).toHaveText('0 из 0');
});

test('known review respects the book and returns forgotten cards to learning', async ({ page, context }) => {
  const snapshot = vocabulary();
  const data = snapshot.languages.cs;
  const title = 'Další kniha';
  const knownCard = data.cards[0];
  data.books.push({ id: 'book-2', title });
  data.cards.push(
    { ...knownCard, id: 'known-forest', word: 'les', translation: 'лес', context: 'Vidím les.', book: title },
    { ...knownCard, id: 'known-tree', word: 'strom', translation: 'дерево', context: 'Vidím strom.', book: title },
    { id: 'new-dog', word: 'pes', translation: 'собака', context: 'Vidím psa.', book: title }
  );
  await seed(context, snapshot);
  await page.goto('/');
  await page.locator('[data-p=study]').click();

  const filter = page.getByLabel('Книга для повторения');
  const status = page.locator('#studyLabel');
  const word = page.locator('#studyFace h2');
  const reviewKnown = page.getByRole('button', { name: 'Повторить знакомые', exact: true });
  const backToLearning = page.getByRole('button', { name: 'Вернуться к изучению', exact: true });
  await expect(word).toHaveText('pes');
  await reviewKnown.click();
  await expect(status).toHaveText('Знакомые слова · карточка 1 из 3');
  await expect(word).toHaveText('kotce');

  await filter.selectOption({ label: title });
  await expect(status).toHaveText('Знакомые слова · карточка 1 из 2');
  await expect(word).toHaveText('les');
  await page.getByRole('button', { name: '× Пока не помню', exact: true }).click();
  await expect(status).toHaveText('Знакомые слова · карточка 2 из 2');
  await expect(word).toHaveText('strom');
  await page.getByRole('button', { name: '✓ Помню', exact: true }).click();
  await expect(status).toHaveText('Знакомые слова повторены');
  await expect(word).toBeHidden();

  await backToLearning.click();
  await expect(filter).toHaveValue('book-2');
  await expect(status).toHaveText('Карточка 1 из 2');
  await expect(word).toHaveText('les');
  await reviewKnown.click();
  await expect(status).toHaveText('Знакомые слова · карточка 1 из 1');
  await expect(word).toHaveText('strom');
  const reviewed = (await stored(page)).languages.cs.cards;
  expect(reviewed.map(card => card.reviews?.length ?? 0)).toEqual([1, 2, 2, 0]);
  expect(reviewed[1].reviews.at(-1).remembered).toBe(false);
  expect(reviewed[2].reviews.at(-1).remembered).toBe(true);

  await page.reload();
  await page.locator('[data-p=study]').click();
  await expect(reviewKnown).toBeVisible();
  await expect(word).toHaveText('les');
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


test('deleting the coverless sample book requires confirmation and keeps its cards after reload', async ({ page, context }) => {
  const snapshot = vocabulary();
  const data = snapshot.languages.cs;
  const title = 'Примеры из чтения';
  data.books[0].title = title;
  data.cards[0].book = `  ${title}  `;
  const otherBook = { id: 'book-2', title: 'Gump – jsme dvojka', author: '', cover: '' };
  data.books.push(otherBook);
  await seed(context, snapshot);

  await page.goto('/');
  await page.getByRole('button', { name: /Управление книгами/ }).click();
  const remove = page.getByRole('button', { name: `Удалить книгу «${title}»`, exact: true });
  page.once('dialog', dialog => dialog.dismiss());
  await remove.click();
  await expect(remove).toBeVisible();
  expect(await stored(page)).toEqual(snapshot);

  const confirmation = page.waitForEvent('dialog').then(async dialog => {
    expect(dialog.message()).toContain(`Удалить книгу «${title}»?`);
    expect(dialog.message()).toContain('Без книги');
    await dialog.accept();
  });
  await remove.click();
  await confirmation;
  const expected = { books: [otherBook], cards: [{ ...data.cards[0], book: '' }] };
  await expect.poll(async () => (await stored(page)).languages.cs).toEqual(expected);
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(remove).toHaveCount(0);
  await expect(page.locator('#bookEditorList')).toContainText(otherBook.title);
  await page.reload();
  await expect(page.locator('#total')).toHaveText('1');
  await expect(page.locator('#books')).not.toContainText(title);
  await page.getByRole('button', { name: 'Открыть слова из книги: Без книги', exact: true }).click();
  await expect(page.locator('#wordList strong')).toHaveText('ten kotec');
  expect((await stored(page)).languages.cs).toEqual(expected);
});

test('legacy book links and unsupported media survive ordinary edits', async ({ page, context }) => {
  const snapshot = vocabulary();
  const card = snapshot.languages.cs.cards[0];
  const book = snapshot.languages.cs.books[0];
  card.reviews[0].remembered = false;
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
  const snapshot = vocabulary();
  snapshot.languages.cs.cards[0].reviews[0].remembered = false;
  await seed(context, snapshot);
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
    const thumbnail = page.locator('#wordList .word-thumbnail');
    await expect(thumbnail).toBeVisible();
    await expect.poll(() => thumbnail.evaluate(node => node.naturalWidth)).toBe(2);
    await page.locator('[data-p=study]').click();
    const image = page.locator('#studyFace img');
    await expect(page.locator('#studyFace h2')).toHaveText('kotce');
    await expect(page.locator('#studyFace blockquote')).toHaveText('Pes vyšel z kotce.');
    await expect(image).toHaveCount(0);
    await page.locator('#studyFace').click();
    await expect(page.locator('#studyFace h2')).toHaveText('вольера');
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBe(2);
    await page.locator('#studyFace').click();
    await expect(image).toHaveCount(0);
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


test('both Czech dictionaries use Czech grammar and sorting independently of Russian UI and theme', async ({ page, context }) => {
  const snapshot = vocabulary();
  const czech = snapshot.languages.cs.cards[0];
  snapshot.languages.cs.cards.push(
    { ...czech, id: 'cs-chata', word: 'chatu', lemma: 'chata', gender: 'ta' },
    { ...czech, id: 'cs-hrad', word: 'hradu', lemma: 'hrad', gender: 'ten' }
  );
  snapshot.languages['cs-uk'] = {
    books: [{ id: 'book-uk', title: 'Книга', author: '', cover: '' }],
    cards: [
      { ...czech, id: 'uk-hrad', word: 'hradu', lemma: 'hrad', gender: 'ten', translation: 'замку', book: 'Книга' },
      { ...czech, id: 'uk-chata', word: 'chatu', lemma: 'chata', gender: 'ta', translation: 'хатину', book: 'Книга' }
    ]
  };
  await seed(context, snapshot);
  await page.goto('/');
  await page.locator('#themeBtn').click();
  await page.locator('[data-p=library]').click();
  await expect(page.locator('#wordList strong')).toHaveText(['ten hrad', 'ta chata', 'ten kotec']);
  const brand = page.locator('.brand');
  const tagline = brand.locator('small');
  await expect(tagline).toHaveText('slova s příběhem');
  await expect(tagline).toHaveAttribute('lang', 'cs');
  const brandColor = await brand.evaluate(node => getComputedStyle(node).color);
  await selectDictionary(page, 'cs-uk');
  await expect(tagline).toHaveText('slova s příběhem');
  await expect(tagline).toHaveAttribute('lang', 'cs');
  await expect(page.locator('#wordList strong')).toHaveText(['ten hrad', 'ta chata']);
  await expect(page.locator('#wordList')).toContainText('В книге: hradu');
  await expect(page.locator('#library h1')).toHaveText('Все слова');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('body')).toHaveClass(/dark/);
  expect(await brand.evaluate(node => getComputedStyle(node).color)).toBe(brandColor);
  expect(await stored(page)).toEqual({ ...snapshot, activeLanguage: 'cs-uk' });

  await page.reload();
  await expect(page.locator('#dictionaryPair')).toHaveAttribute('aria-description', 'Чешский ↔ украинский');
  await expect(page.locator('body')).toHaveClass(/dark/);
  await selectDictionary(page, 'cs-ru');
  await expect(tagline).toHaveText('slova s příběhem');
  await page.locator('[data-p=library]').click();
  await expect(page.locator('#wordList strong')).toHaveText(['ten hrad', 'ta chata', 'ten kotec']);
  expect(await stored(page)).toEqual(snapshot);
});

test('dictionary picker supports keyboard, Escape, touch-sized options, and light/dark styles', async ({ page }) => {
  await page.goto('/');
  const trigger = page.locator('#dictionaryPair');
  await expect(trigger).toHaveAttribute('aria-label', 'Выбрать словарь');
  await expect(trigger).toHaveAttribute('aria-description', 'Чешский ↔ русский');
  await expect(trigger.locator('[data-language]')).toHaveCount(2);
  await expect(trigger).toBeEnabled();
  await trigger.press('ArrowDown');
  await expect(page.locator('#dictionaryOptions')).toBeVisible();
  await expect(page.locator('#pair-cs-ru')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#pair-cs-uk')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#pair-cs-ru')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#pair-cs-uk')).toBeFocused();
  await expect(page.locator('#dictionaryOptions')).toBeVisible();
  const uk = page.getByRole('option', { name: 'Чешский ↔ украинский', exact: true });
  await expect(uk.locator('[data-language]')).toHaveCount(2);
  await expect(uk.locator('[data-language=uk]')).toBeVisible();
  await expect(uk).toHaveAttribute('aria-selected', 'false');
  await page.locator('#pair-cs-uk').press('Escape');
  await expect(page.locator('#dictionaryOptions')).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-description', 'Чешский ↔ русский');
  for (const pair of ['cs-uk', 'cs-ru']) {
    await trigger.click();
    await expect(page.locator('#dictionaryOptions')).toBeVisible();
    const option = page.locator('#pair-' + pair);
    expect((await option.boundingBox()).height).toBeGreaterThanOrEqual(40);
    if (pair === 'cs-uk') await option.press('Enter');
    else await option.click();
    await expect(trigger).toHaveAttribute('aria-description', pair === 'cs-ru' ? 'Чешский ↔ русский' : 'Чешский ↔ украинский');
    await page.reload();
    await expect(trigger).toHaveAttribute('aria-description', pair === 'cs-ru' ? 'Чешский ↔ русский' : 'Чешский ↔ украинский');
    if (pair === 'cs-ru') await expect(trigger.locator('[data-language=ru]')).toBeVisible();
    else await expect(trigger.locator('[data-language=uk]')).toBeVisible();
  }
  const light = await trigger.evaluate(element => getComputedStyle(element).backgroundColor);
  await page.locator('#themeBtn').click();
  const dark = await trigger.evaluate(element => getComputedStyle(element).backgroundColor);
  expect(dark).not.toBe(light);
});
