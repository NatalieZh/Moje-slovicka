import { groupCardsByBook } from '../../domain/books.js';
import { renderBookCover } from '../book-cover.js';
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
    element('langBtn').textContent = snapshot.activeLanguage === 'cs' ? '🇨🇿 Čeština ▾' : '🇬🇧 English ▾';
    element('total').textContent = String(cards.length);
    element('known').textContent = String(cards.filter(card => (card.known || 0) > 0).length);
    element('learning').textContent = String(cards.filter(card => (card.known || 0) === 0).length);
    const groups = groupCardsByBook(data);
    this.titles = [...groups.keys()];
    element('books').innerHTML = [...groups].map(([title, entries], index) => {
      const cover = data.books?.find(book => book.title === title)?.cover;
      const image = renderBookCover(cover, title);
      const known = entries.filter(card => (card.known || 0) > 0).length;
      return `<button type="button" class="book book-link" data-click="openBook" data-book-index="${index}" aria-label="Открыть слова из книги: ${escapeHtml(title)}"><div class="cover">${image}</div><div style="flex:1"><strong>${escapeHtml(title)}</strong><div class="count">${entries.length} слов · ${known} знакомых</div><div class="progress"><span style="width:${entries.length ? Math.round(known / entries.length * 100) : 0}%"></span></div></div></button>`;
    }).join('') || '<p class="muted">Здесь появятся добавленные книги.</p>';
    const previous = field('bookFilter').value;
    element('bookFilter').innerHTML = '<option value="">Все книги</option>' + this.titles.map(title => `<option value="${escapeHtml(title)}">${escapeHtml(title)}</option>`).join('');
    field('bookFilter').value = groups.has(previous) ? previous : '';
    element('bookSuggestions').innerHTML = this.titles.map(title => `<option value="${escapeHtml(title)}"></option>`).join('');
  }
}
