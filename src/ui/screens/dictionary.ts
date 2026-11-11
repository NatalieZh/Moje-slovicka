import { cardBookTitle } from '../../domain/books.js';
import { dictionaryBase, dictionaryHead, dictionarySubline } from '../../domain/card-display.js';
import type { UiContext } from '../context.js';
import { element, field, escapeHtml } from '../dom.js';
const czechSort = new Intl.Collator('cs', { sensitivity: 'base', numeric: true });
export class DictionaryScreen {
  constructor(private readonly ui: UiContext) {}
  render(): void {
    const snapshot = this.ui.snapshot(), query = field('search').value.toLocaleLowerCase('cs'), book = field('bookFilter').value;
    const descending = field('sortOrder').value === 'desc';
    const data = snapshot.languages[snapshot.activeLanguage];
    const cards = data.cards.filter(card => (!book || cardBookTitle(card, data.books ?? []) === book) &&
      [card.word, card.lemma, card.translation, card.book, dictionaryHead(card)].join(' ').toLocaleLowerCase('cs').includes(query));
    cards.sort((a, b) => {
      const order = czechSort.compare(dictionaryBase(a), dictionaryBase(b));
      return (descending ? -order : order) || czechSort.compare(a.word || '', b.word || '');
    });
    element('wordList').innerHTML = cards.map(card => `<div class="word"><div><strong>${escapeHtml(dictionaryHead(card))}</strong>${dictionarySubline(card) ? `<div class="count">${escapeHtml(dictionarySubline(card))}</div>` : ''}<div class="muted">${escapeHtml(card.translation)}</div><div class="count">${escapeHtml(cardBookTitle(card, data.books ?? []))}</div></div><button class="secondary" data-click="openCard" data-edit="${escapeHtml(card.id)}">Изменить</button></div>`).join('') || '<p class="muted">Карточек пока нет.</p>';
  }
}
