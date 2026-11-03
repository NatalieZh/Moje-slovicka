import type { Card } from '../../domain/snapshot.js';
import type { UiContext } from '../context.js';
import { element, field, escapeHtml } from '../dom.js';
export function bookPlaceholder(): string { return `<svg viewBox="0 0 48 64" width="30" height="40" aria-hidden="true"><rect x="8" y="6" width="30" height="50" rx="5" fill="none" stroke="#34473e" stroke-width="2.4"/><path d="M14 18h18M14 26h16M14 34h18M14 42h12" stroke="#34473e" stroke-width="2.4" stroke-linecap="round" opacity=".85"/><path d="M8 10c-2 0-3 1.5-3 3.5v35C5 51 6 52 8 52" fill="none" stroke="#34473e" stroke-width="2.4" stroke-linecap="round"/></svg>`; }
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
    const groups: Record<string, Card[]> = {};
    cards.forEach(card => (groups[card.book || 'Без книги'] ??= []).push(card));
    data.books?.forEach(book => { if (!groups[book.title]) groups[book.title] = []; });
    this.titles = Object.keys(groups);
    element('books').innerHTML = Object.entries(groups).map(([title, entries], index) => {
      const cover = data.books?.find(book => book.title === title)?.cover || '';
      const image = cover && /^data:image\/(png|jpeg|webp);base64,/i.test(cover) ? `<img src="${escapeHtml(cover)}" alt="Обложка ${escapeHtml(title)}">` : bookPlaceholder();
      const known = entries.filter(card => (card.known || 0) > 0).length;
      return `<button type="button" class="book book-link" data-click="openBook" data-book-index="${index}" aria-label="Открыть слова из книги: ${escapeHtml(title)}"><div class="cover">${image}</div><div style="flex:1"><strong>${escapeHtml(title)}</strong><div class="count">${entries.length} слов · ${known} знакомых</div><div class="progress"><span style="width:${entries.length ? Math.round(known / entries.length * 100) : 0}%"></span></div></div></button>`;
    }).join('') || '<p class="muted">Здесь появятся добавленные книги.</p>';
    const previous = field('bookFilter').value;
    element('bookFilter').innerHTML = '<option value="">Все книги</option>' + this.titles.map(title => `<option value="${escapeHtml(title)}">${escapeHtml(title)}</option>`).join('');
    field('bookFilter').value = Object.hasOwn(groups, previous) ? previous : '';
    element('bookSuggestions').innerHTML = this.titles.map(title => `<option value="${escapeHtml(title)}"></option>`).join('');
  }
}
