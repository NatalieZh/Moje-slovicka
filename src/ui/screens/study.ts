import { copy } from '../../locales/index.js';
import { cardBookTitle } from '../../domain/books.js';
import type { LearningLanguage } from '../../domain/learning-languages.js';
import { imageStatus } from '../../domain/media.js';
import type { UiContext } from '../context.js';
import { hideBrokenIllustrations, renderCardIllustration } from '../card-illustration.js';
import { element, escapeHtml } from '../dom.js';
export class StudyScreen {
  private index = 0;
  private flipped = false;
  private bookId = '';
  private language?: LearningLanguage;
  constructor(private readonly ui: UiContext) { hideBrokenIllustrations(element('studyFace')); }
  reset(): void { this.index = 0; this.flipped = false; }
  selectBook(id: string): void {
    this.bookId = id;
    this.reset();
    this.render();
  }
  private cards() {
    const snapshot = this.ui.snapshot();
    const { books = [], cards } = snapshot.languages[snapshot.activeLanguage];
    const book = this.bookId && books.find(book => book.id === this.bookId);
    return book ? cards.filter(card => cardBookTitle(card, books) === book.title) : cards;
  }
  flip(): void { this.flipped = !this.flipped; this.render(); }
  editCurrent(): void { const cards = this.cards(), card = cards[this.index % cards.length]; if (card) this.ui.openCard(card.id); }
  async rate(remembered: boolean): Promise<void> {
    const cards = this.cards(); if (!cards.length) return;
    const language = this.ui.snapshot().activeLanguage, id = cards[this.index % cards.length].id;
    if (await this.ui.commit(() => this.ui.commands().recordReview(language, id, remembered))) {
      this.index = (this.index + 1) % cards.length; this.flipped = false; this.render();
    }
  }
  render(): void {
    const { activeLanguage, languages } = this.ui.snapshot();
    const books = languages[activeLanguage].books ?? [];
    if (this.language !== activeLanguage || (this.bookId && !books.some(book => book.id === this.bookId))) {
      this.language = activeLanguage;
      this.bookId = '';
      this.reset();
    }

    const filter = element<HTMLSelectElement>('studyBookFilter');
    filter.replaceChildren(new Option(copy.allBooks, ''), ...books.map(book => new Option(book.title, book.id)));
    filter.value = this.bookId;

    const cards = this.cards();
    element('studyLabel').textContent = cards.length
      ? copy.studyPosition((this.index % cards.length) + 1, cards.length)
      : this.bookId ? copy.noStudyBookCards : copy.noStudyCards;
    element('studyArea').classList.toggle('hidden', !cards.length); if (!cards.length) return;
    const card = cards[this.index % cards.length];
    const illustration = renderCardIllustration(card.image);
    const unsupported = this.flipped && imageStatus(card.image, 'card') === 'unsupported'
      ? `<div class="notice">${copy.unsupportedImage}</div>` : '';
    element('studyFace').innerHTML = this.flipped
      ? `<div class="eyebrow">${copy.studyMeaning}</div>${illustration}${unsupported}<h2>${escapeHtml(card.translation)}</h2><div>${escapeHtml(card.gender || '')} ${escapeHtml(card.lemma || '')}</div><div class="muted">${escapeHtml(card.note || '')}</div><small class="muted">${copy.studyFlipWord}</small>`
      : `<div class="eyebrow">${copy.studyWordMeaning}</div>${illustration}<h2>${escapeHtml(card.word)}</h2><blockquote>${escapeHtml(card.context)}</blockquote><small class="muted">${copy.studyFlipTranslation}</small>`;
  }
}
