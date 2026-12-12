import { imageStatus } from '../domain/media.js';
import { copy } from '../locales/index.js';
import { escapeHtml } from './dom.js';

export function renderCardIllustration(image: string | undefined, thumbnail = false): string {
  if (imageStatus(image, 'card') !== 'supported') return '';
  const attributes = thumbnail ? 'class="word-thumbnail" loading="lazy"' : 'class="illustration"';
  return `<img ${attributes} src="${escapeHtml(image)}" alt="${copy.studyIllustration}">`;
}

export function hideBrokenIllustrations(container: HTMLElement): void {
  container.addEventListener('error', event => {
    if (event.target instanceof HTMLImageElement) event.target.remove();
  }, true);
}
