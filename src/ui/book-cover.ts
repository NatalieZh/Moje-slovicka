import { copy } from '../locales/index.js';
import { imageStatus } from '../domain/media.js';
import { escapeHtml } from './dom.js';

function bookPlaceholder(): string { return `<svg viewBox="0 0 48 64" width="30" height="40" aria-hidden="true"><rect x="8" y="6" width="30" height="50" rx="5" fill="none" stroke="#34473e" stroke-width="2.4"/><path d="M14 18h18M14 26h16M14 34h18M14 42h12" stroke="#34473e" stroke-width="2.4" stroke-linecap="round" opacity=".85"/><path d="M8 10c-2 0-3 1.5-3 3.5v35C5 51 6 52 8 52" fill="none" stroke="#34473e" stroke-width="2.4" stroke-linecap="round"/></svg>`; }

export function renderBookCover(cover: string | undefined, title: string, small = false): string {
  const status = imageStatus(cover, 'cover');
  if (status === 'supported') {
    return small
      ? `<img class="book-cover-small" src="${escapeHtml(cover)}" alt="">`
      : `<img src="${escapeHtml(cover)}" alt="${escapeHtml(copy.coverAlt(title))}">`;
  }
  if (status === 'unsupported') {
    return `<span role="img" aria-label="${escapeHtml(copy.unsupportedCover)}" title="${escapeHtml(copy.unsupportedCover)}">!</span>`;
  }
  return bookPlaceholder();
}
