import { test, expect } from '@playwright/test';
import { vocabulary } from '../fixtures/vocabulary.mjs';
import { seedVocabulary, storedVocabulary } from './vocabulary-fixture.mjs';

async function openExisting(page) {
  await page.locator('[data-p=library]').click();
  await page.locator('[data-edit=card-1]').click();
}

async function save(page) {
  await page.locator('#editForm [type=submit]').click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

const currentCard = async page => (await storedVocabulary(page)).languages.cs.cards[0];

test('the part-of-speech menu supports keyboard selection, Escape, scrolling, and clearing', async ({ page, context }) => {
  await seedVocabulary(context, vocabulary());
  await page.goto('/');
  await page.locator('#home [data-click=newCard]').click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#eWord').fill('nové slovo');
  await dialog.locator('#eTranslation').fill('новое слово');
  await dialog.locator('#eContext').fill('To je nové slovo.');
  const trigger = dialog.getByRole('button', { name: /Часть речи/ });
  await expect(trigger).toHaveText(/Не указано/);
  await trigger.press('Enter');
  const menu = dialog.getByRole('listbox', { name: 'Часть речи' });
  await expect(menu.getByRole('option', { selected: true })).toHaveText(/Не указано/);
  expect((await menu.getByRole('option').allTextContents()).slice(1, 5))
    .toEqual(['podstatné jméno', 'přídavné jméno', 'sloveso', 'příslovce']);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const adjective = menu.getByRole('option', { name: 'přídavné jméno', exact: true });
  await expect(adjective).toBeFocused();
  expect(await adjective.evaluate(node => getComputedStyle(node).outlineStyle)).toBe('solid');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveText(/Не указано/);
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(trigger).toHaveText(/přídavné jméno/);
  await save(page);
  const added = await currentCard(page);
  expect(added.partOfSpeech).toBe('přídavné jméno');

  await page.reload();
  await page.locator('#themeBtn').click();
  await page.locator('[data-p=library]').click();
  await page.locator(`[data-edit="${added.id}"]`).click();
  await trigger.click();
  await expect(adjective).toHaveAttribute('aria-selected', 'true');
  await expect(adjective.locator('[aria-hidden=true]')).toHaveText('✓');
  const menuBox = await menu.boundingBox(), triggerBox = await trigger.boundingBox();
  expect(menuBox.x).toBeCloseTo(triggerBox.x, 0);
  expect(menuBox.width).toBeCloseTo(triggerBox.width, 0);
  expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(page.viewportSize().width);
  expect(await menu.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
  await page.keyboard.press('End');
  const expression = menu.getByRole('option', { name: 'Выражение', exact: true });
  await expect(expression).toBeFocused();
  await expression.click();
  await save(page);
  expect((await currentCard(page)).partOfSpeech).toBe('výraz');
  await page.locator(`[data-edit="${added.id}"]`).click();
  await trigger.click();
  await menu.getByRole('option', { name: 'Не указано', exact: true }).click();
  await save(page);
  expect((await currentCard(page)).partOfSpeech).toBe('');
});

test('saving an unrelated edit preserves a custom part of speech, identity and study history', async ({ page, context }) => {
  const snapshot = vocabulary();
  const card = snapshot.languages.cs.cards[0];
  card.partOfSpeech = '  старое <значение>  ';
  card.reverseReview = { known: 1, reviews: [{ time: '2026-01-02T12:00:00.000Z', remembered: true }] };
  await seedVocabulary(context, snapshot);
  await page.goto('/');
  await openExisting(page);
  const trigger = page.getByRole('button', { name: /Часть речи.*старое <значение>/ });
  await trigger.click();
  const menu = page.getByRole('listbox', { name: 'Часть речи' });
  await expect(menu.getByRole('option', { selected: true })).toHaveText(/старое <значение>/);
  await page.keyboard.press('Tab');
  await expect(menu).toBeHidden();
  await expect(page.locator('#eGender')).toBeFocused();
  await page.locator('#eNote').fill('Updated note');
  await save(page);
  expect(await currentCard(page)).toEqual({ ...card, note: 'Updated note' });
});

function illustration(name, color) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="13" fill="${color}"/></svg>`;
  return { name, mimeType: 'image/svg+xml', buffer: Buffer.from(svg) };
}

test('illustration selection, invalid replacement, removal, and editor cancellation preserve the right image', async ({ page, context }) => {
  const snapshot = vocabulary();
  const card = snapshot.languages.cs.cards[0];
  card.image = 'https://example.test/editor-illustration.svg';
  const first = illustration('first.svg', '#32735a');
  const second = illustration('replacement-with-a-very-long-image-file-name.svg', '#cb8152');
  await page.route(card.image, route => route.fulfill({ contentType: first.mimeType, body: first.buffer }));
  await seedVocabulary(context, snapshot);
  await page.goto('/');
  await openExisting(page);

  const upload = page.getByRole('button', { name: 'Загрузить с устройства' });
  const replace = page.getByRole('button', { name: 'Заменить' });
  const remove = page.locator('#cardImageRemove');
  const selectedFile = page.locator('#cardImageName');
  const thumbnail = page.locator('#cardImageThumbnail');
  const error = page.getByRole('alert');
  const nativeFile = page.locator('#imageUpload');
  const cancel = page.getByRole('button', { name: 'Отмена', exact: true });

  await expect(page.getByLabel(/URL картинки/)).toHaveValue(card.image);
  await save(page);
  expect((await currentCard(page)).image).toBe(card.image);
  await openExisting(page);
  await expect(page.getByText('До 350 КБ', { exact: true })).toBeVisible();
  await expect(nativeFile).toBeHidden();
  const chooser = page.waitForEvent('filechooser');
  await upload.click();
  await (await chooser).setFiles(first);
  await expect(upload).toBeHidden();
  await expect(selectedFile).toHaveText(first.name);
  await expect(page.locator('#cardImageSize')).toHaveText(`${first.buffer.length} Б`);
  await expect.poll(() => thumbnail.evaluate(img => img.naturalWidth)).toBe(32);
  const firstSrc = await thumbnail.getAttribute('src');

  const cancelledChooser = page.waitForEvent('filechooser');
  await replace.click();
  await (await cancelledChooser).setFiles([]);
  await expect(thumbnail).toHaveAttribute('src', firstSrc);
  for (const [file, message] of [
    [{ name: 'invalid.gif', mimeType: 'image/gif', buffer: Buffer.alloc(20) }, /PNG, JPG, WebP и SVG/],
    [{ ...second, buffer: Buffer.alloc(350_001) }, /350 КБ/]
  ]) {
    await nativeFile.setInputFiles(file);
    await expect(error).toContainText(message);
    await expect(error).toContainText('Попробуйте выбрать другой файл');
    await expect(thumbnail).toHaveAttribute('src', firstSrc);
  }

  const replacementChooser = page.waitForEvent('filechooser');
  await replace.click();
  await (await replacementChooser).setFiles(second);
  await expect(selectedFile).toHaveText(second.name);
  await expect(error).toBeEmpty();
  const secondSrc = 'data:image/svg+xml;base64,' + second.buffer.toString('base64');
  await expect(thumbnail).toHaveAttribute('src', secondSrc);
  expect(await page.locator('#modalBg').evaluate(dialog => dialog.scrollWidth)).toBe(page.viewportSize().width);
  await save(page);
  expect((await currentCard(page)).image).toBe(secondSrc);

  await page.reload();
  await openExisting(page);
  await expect(thumbnail).toHaveAttribute('src', secondSrc);
  await expect(selectedFile).toHaveText('Сохранённое изображение');
  await remove.click();
  await expect(upload).toBeFocused();
  await expect(replace).toBeHidden();
  await cancel.click();
  expect((await currentCard(page)).image).toBe(secondSrc);

  await openExisting(page);
  await remove.click();
  await save(page);
  expect((await currentCard(page)).image).toBe('');
});
