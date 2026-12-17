import { cardBookTitle } from '../../domain/books.js';
import { dictionaryBase, dictionaryDetail, dictionaryHead, type DisplayCard } from '../../domain/card-display.js';
import { dictionaryCollator, learningLanguages, type LearningLanguage } from '../../domain/learning-languages.js';
import { copy } from '../../locales/index.js';
import type { UiContext } from '../context.js';
import { hideBrokenIllustrations, renderCardIllustration } from '../card-illustration.js';
import { element, field, escapeHtml } from '../dom.js';

export function dictionarySubline(card: DisplayCard, language: LearningLanguage): string {
  const detail = dictionaryDetail(card, language);
  if (!detail) return '';
  const label = detail.kind === 'source' ? copy.sourceForm : copy.lemmaForm;
  return label + detail.value;
}

export class DictionaryScreen {
  constructor(private readonly ui: UiContext) { hideBrokenIllustrations(element('wordList')); }

  render(): void {
    const { activeLanguage, languages } = this.ui.snapshot();
    const { locale, translation } = learningLanguages[activeLanguage];
    const collator = dictionaryCollator(activeLanguage);
    const query = field('search').value.toLocaleLowerCase(locale);
    const bookFilter = element<HTMLSelectElement>('bookFilter');
    const descending = field('sortOrder').value === 'desc';
    const data = languages[activeLanguage];
    const cards = data.cards.map(card => ({
      card,
      bookTitle: cardBookTitle(card, data.books ?? []),
      head: dictionaryHead(card, activeLanguage),
      base: dictionaryBase(card, activeLanguage)
    })).filter(({ card, bookTitle, head }) => {
      if (bookFilter.selectedIndex > 0 && bookTitle !== bookFilter.value) return false;
      const searchable = [card.word, card.lemma, card.translation, card.book, head].join(' ');
      return searchable.toLocaleLowerCase(locale).includes(query);
    });
    cards.sort((a, b) => {
      const order = collator.compare(a.base, b.base);
      return (descending ? -order : order) || collator.compare(a.card.word || '', b.card.word || '');
    });
    element('wordList').innerHTML = cards.map(({ card, bookTitle, head }) => {
      const subline = dictionarySubline(card, activeLanguage);
      const detail = subline ? `<div class="count">${escapeHtml(subline)}</div>` : '';
      const illustration = renderCardIllustration(card.image, true);
      return `<div class="word">${illustration}<div class="word-text"><strong lang="${locale}">${escapeHtml(head)}</strong>${detail}<div class="muted" lang="${translation}">${escapeHtml(card.translation)}</div><div class="count">${escapeHtml(bookTitle || copy.noBook)}</div></div><button class="secondary" data-click="openCard" data-edit="${escapeHtml(card.id)}">${copy.edit}</button></div>`;
    }).join('') || `<p class="muted">${copy.noCards}</p>`;
  }
}
