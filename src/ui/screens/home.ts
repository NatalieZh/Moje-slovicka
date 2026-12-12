import { copy } from '../../locales/index.js';
import { groupCardsByBook } from '../../domain/books.js';
import { isRemembered } from '../../domain/review-status.js';
import { renderBookCover } from '../book-cover.js';
import { renderLanguageButton } from '../language-button.js';
import type { UiContext } from '../context.js';
import { element, field, escapeHtml } from '../dom.js';
export class HomeScreen {
  private titles: string[] = [];
  constructor(private readonly ui: UiContext) {}
  openBook(index: number): void {
    const title = this.titles[index];
    this.ui.navigate('library'); field('bookFilter').value = title; field('search').value = '';
  }
  render(): void {
    const snapshot = this.ui.snapshot(), data = snapshot.languages[snapshot.activeLanguage], cards = data.cards;
    element('langBtn').innerHTML = renderLanguageButton(snapshot.activeLanguage);
    const tagline = element('brandTagline');
    tagline.textContent = copy.brandTaglines[snapshot.activeLanguage];
    tagline.lang = snapshot.activeLanguage;
    element('total').textContent = String(cards.length);
    const knownTotal = cards.filter(isRemembered).length;
    element('known').textContent = String(knownTotal);
    element('learning').textContent = String(cards.length - knownTotal);
    const groups = groupCardsByBook(data, copy.noBook);
    this.titles = [...groups.keys()];
    element('books').innerHTML = [...groups].map(([title, entries], index) => {
      const cover = data.books?.find(book => book.title === title)?.cover;
      const image = renderBookCover(cover, title);
      const known = entries.filter(isRemembered).length;
      return `<button type="button" class="book book-link" data-click="openBook" data-book-index="${index}" aria-label="${escapeHtml(copy.openBook(title))}"><div class="cover">${image}</div><div style="flex:1"><strong>${escapeHtml(title)}</strong><div class="count">${copy.bookStats(entries.length, known)}</div><div class="progress"><span style="width:${entries.length ? Math.round(known / entries.length * 100) : 0}%"></span></div></div></button>`;
    }).join('') || `<p class="muted">${copy.noHomeBooks}</p>`;
    const previous = field('bookFilter').value;
    element('bookFilter').innerHTML = `<option value="">${copy.allBooks}</option>` + this.titles.map(title => `<option value="${escapeHtml(title)}">${escapeHtml(title)}</option>`).join('');
    field('bookFilter').value = groups.has(previous) ? previous : '';
    element('bookSuggestions').innerHTML = this.titles.map(title => `<option value="${escapeHtml(title)}"></option>`).join('');
  }
}
