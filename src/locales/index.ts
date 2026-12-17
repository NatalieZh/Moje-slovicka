import * as ru from './ru.js';
import * as cs from './cs.js';
import * as uk from './uk.js';
import * as en from './en.js';
import { pageText as ruPage } from './ru-page.js';
import { pageText as csPage } from './cs-page.js';
import { pageText as ukPage } from './uk-page.js';
import { pageText as enPage } from './en-page.js';

export const defaultUiLocale = 'ru';
const catalogs = {
  ru: { copy: ru.copy, pageText: ruPage },
  cs: { copy: cs.copy, pageText: csPage },
  uk: { copy: uk.copy, pageText: ukPage },
  en: { copy: en.copy, pageText: enPage }
};
export type UiLocale = keyof typeof catalogs;
export let uiLocale: UiLocale = defaultUiLocale;
export let { copy, pageText } = catalogs[defaultUiLocale];

export function isUiLocale(value: unknown): value is UiLocale {
  return typeof value === 'string' && Object.hasOwn(catalogs, value);
}

export function setUiLocale(locale: UiLocale): void {
  uiLocale = locale;
  ({ copy, pageText } = catalogs[locale]);
}
