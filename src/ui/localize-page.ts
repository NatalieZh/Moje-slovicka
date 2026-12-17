import { pageText, uiLocale } from '../locales/index.js';

// The build fills these same strings in Russian for the initial HTML. Update
// the bound nodes in place so forms, focus and screen state survive a change.
export function localizePage(): void {
  document.documentElement.lang = uiLocale;
  document.title = pageText.title;
  for (const node of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    node.textContent = pageText[node.dataset.i18n as keyof typeof pageText];
  }
  for (const attribute of ['aria-label', 'placeholder']) {
    for (const node of document.querySelectorAll<HTMLElement>(`[data-i18n-${attribute}]`)) {
      const key = node.getAttribute(`data-i18n-${attribute}`) as keyof typeof pageText;
      node.setAttribute(attribute, pageText[key]);
    }
  }
}
