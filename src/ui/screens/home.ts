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
      const book = data.books?.find(book => book.title === title);
      const image = renderBookCover(book?.cover, title);
      const known = entries.filter(isRemembered).length;
      const complete = entries.length > 0 && known === entries.length;
      const action = complete ? copy.reviewBook : copy.learnBook;
      return `<div class="book">
        <button type="button" class="book-link" data-click="openBook" data-book-index="${index}" aria-label="${escapeHtml(copy.openBook(title))}">
          <span class="cover">${image}</span>
          <span class="book-details">
            <strong>${escapeHtml(title)}</strong>
            <span class="count">${copy.bookStats(entries.length, known)}</span>
            <span class="progress"><span style="width:${entries.length ? known / entries.length * 100 : 0}%"></span></span>
          </span>
        </button>
        ${book ? `<button type="button" class="btn book-study" data-click="studyBook" data-book-id="${escapeHtml(book.id)}"
          data-review-known="${complete}" aria-label="${escapeHtml(`${action}: ${title}`)}" ${entries.length ? '' : 'disabled'}>
          <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><use href="#study-icon" /></svg>
          <span>${action}</span>
        </button>` : ''}
      </div>`;
    }).join('') || `<p class="muted">${copy.noHomeBooks}</p>`;
    const previous = field('bookFilter').value;
    element('bookFilter').innerHTML = `<option value="">${copy.allBooks}</option>` + this.titles.map(title => `<option value="${escapeHtml(title)}">${escapeHtml(title)}</option>`).join('');
    field('bookFilter').value = groups.has(previous) ? previous : '';
    element('bookSuggestions').innerHTML = this.titles.map(title => `<option value="${escapeHtml(title)}"></option>`).join('');
  }
}
