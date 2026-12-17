import { expect } from '@playwright/test';

export async function seedVocabulary(context, snapshot) {
  await context.addInitScript(data => {
    const key = 'moje-slovicka-v02';
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(data));
  }, snapshot);
}

export async function storedVocabulary(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('moje-slovicka-v02')));
}

export async function selectDictionary(page, pair) {
  const selector = page.locator('#dictionaryPair');
  await selector.click();
  const option = page.getByRole('option', { name: pair === 'cs-ru' ? 'Чешский ↔ русский' : 'Чешский ↔ украинский', exact: true });
  await expect(option).toBeVisible();
  await option.click();
  await expect(selector).toHaveAttribute('aria-description', pair === 'cs-ru' ? 'Чешский ↔ русский' : 'Чешский ↔ украинский');
}
