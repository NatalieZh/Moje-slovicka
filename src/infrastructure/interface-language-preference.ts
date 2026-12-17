import { defaultUiLocale, isUiLocale, type UiLocale } from '../locales/index.js';

export class InterfaceLanguagePreference {
  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {}

  load(): UiLocale {
    try {
      const saved = this.storage.getItem('slovicka-ui-locale');
      if (isUiLocale(saved)) return saved;
    } catch { /* The interface still loads when storage is inaccessible. */ }
    return defaultUiLocale;
  }

  save(locale: UiLocale): boolean {
    try {
      this.storage.setItem('slovicka-ui-locale', locale);
      return true;
    } catch {
      return false;
    }
  }
}
