import { copy } from '../../locales/index.js';
import { cardBookTitle } from '../../domain/books.js';
import { hasReverseStudy, learningLanguages, type LearningLanguage } from '../../domain/learning-languages.js';
import { imageStatus } from '../../domain/media.js';
import { isRemembered, type StudyDirection } from '../../domain/review-status.js';
import type { UiContext } from '../context.js';
import { hideBrokenIllustrations, renderCardIllustration } from '../card-illustration.js';
import { renderStudyDirection } from '../study-direction.js';
import { element, escapeHtml } from '../dom.js';
export class StudyScreen {
  private index = 0;
  private flipped = false;
  private bookId = '';
  private language?: LearningLanguage;
  private direction: StudyDirection = 'forward';
  private reviewingKnown = false;
  private readonly reviewedKnown = new Set<string>();
  constructor(private readonly ui: UiContext) { hideBrokenIllustrations(element('studyFace')); }
  reset(book?: { id: string; reviewKnown: boolean }): void {
    if (book) this.bookId = book.id;
    this.direction = 'forward';
    this.reviewingKnown = book?.reviewKnown ?? false;
    this.restartQueue();
  }
  private restartQueue(): void {
    this.index = 0;
    this.flipped = false;
    this.reviewedKnown.clear();
  }
  selectBook(id: string): void {
    this.bookId = id;
    this.restartQueue();
    this.render();
  }
  selectDirection(direction: StudyDirection): void {
    if (!this.language || !hasReverseStudy(this.language) || this.direction === direction) return;
    this.direction = direction;
    this.reviewingKnown = false;
    this.restartQueue();
    this.render();
  }
  toggleReviewMode(): void {
    this.reviewingKnown = !this.reviewingKnown;
    this.restartQueue();
    this.render();
  }
  private cardsInScope() {
    const snapshot = this.ui.snapshot();
    const { books = [], cards } = snapshot.languages[snapshot.activeLanguage];
    const book = this.bookId && books.find(book => book.id === this.bookId);
    return book ? cards.filter(card => (cardBookTitle(card, books) || copy.noBook) === book.title) : cards;
  }
  private cardsToReview(cards = this.cardsInScope()) {
    return cards.filter(card => {
      const progress = this.direction === 'reverse' ? card.reverseReview : card;
      const remembered = isRemembered(progress);
      return this.reviewingKnown ? remembered && !this.reviewedKnown.has(card.id) : !remembered;
    });
  }
  flip(): void { this.flipped = !this.flipped; this.render(); }
  editCurrent(): void { const cards = this.cardsToReview(), card = cards[this.index % cards.length]; if (card) this.ui.openCard(card.id); }
  async rate(remembered: boolean): Promise<void> {
    const cards = this.cardsToReview(); if (!cards.length) return;
    const position = this.index % cards.length;
    const { activeLanguage } = this.ui.snapshot();
    const { id } = cards[position];
    const direction = this.direction;
    if (await this.ui.commit(() => this.ui.commands().recordReview(activeLanguage, id, remembered, direction))) {
      if (this.reviewingKnown) this.reviewedKnown.add(id);
      // When the reviewed card leaves the queue, its successor moves into the same position.
      this.index = remembered || this.reviewingKnown ? position : position + 1;
      this.flipped = false;
      this.render();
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
    element('studyModeBtn').textContent = this.reviewingKnown ? copy.backToLearning : copy.reviewKnownWords;

    const inScope = this.cardsInScope();
    const directions = element<HTMLFieldSetElement>('studyDirections');
    const bidirectional = hasReverseStudy(activeLanguage);
    directions.classList.toggle('hidden', !bidirectional);
    if (bidirectional) {
      element('studyForwardLabel').innerHTML = renderStudyDirection(activeLanguage, false);
      element('studyReverseLabel').innerHTML = renderStudyDirection(activeLanguage, true);
      element('studyForwardDue').textContent = copy.studyDue(inScope.filter(card => !isRemembered(card)).length);
      element('studyReverseDue').textContent = copy.studyDue(inScope.filter(card => !isRemembered(card.reverseReview)).length);
      for (const button of directions.querySelectorAll<HTMLButtonElement>('[data-study-direction]')) {
        button.setAttribute('aria-pressed', String(button.dataset.studyDirection === this.direction));
      }
    }
    const cards = this.cardsToReview(inScope);
    const label = element('studyLabel');
    element('studyArea').classList.toggle('hidden', !cards.length);
    if (!cards.length) {
      if (this.reviewingKnown) {
        label.textContent = this.reviewedKnown.size ? copy.knownStudyComplete : copy.noKnownStudyCards;
      } else {
        label.textContent = inScope.length
          ? (this.bookId ? copy.studyBookComplete : copy.studyComplete)
          : (this.bookId ? copy.noStudyBookCards : copy.noStudyCards);
      }
      this.index = 0;
      this.flipped = false;
      return;
    }

    this.index %= cards.length;
    label.textContent = this.reviewingKnown
      ? copy.knownStudyPosition(this.reviewedKnown.size + 1, this.reviewedKnown.size + cards.length)
      : copy.studyPosition(this.index + 1, cards.length);
    const card = cards[this.index];
    const illustration = this.flipped ? renderCardIllustration(card.image) : '';
    const unsupported = this.flipped && imageStatus(card.image, 'card') === 'unsupported'
      ? `<div class="notice">${copy.unsupportedImage}</div>` : '';
    const reverse = this.direction === 'reverse';
    const showWord = reverse === this.flipped;
    const answerDetails = this.flipped
      ? `<div>${escapeHtml(card.gender || '')} ${escapeHtml(card.lemma || '')}</div><div class="muted">${escapeHtml(card.note || '')}</div>` : '';
    const prompt = showWord ? card.word : card.translation;
    const { locale, translation } = learningLanguages[activeLanguage];
    const context = showWord ? `<blockquote lang="${locale}">${escapeHtml(card.context)}</blockquote>` : '';
    const hint = reverse
      ? (this.flipped ? copy.studyBackToTranslation : copy.studyRevealWord)
      : (this.flipped ? copy.studyFlipWord : copy.studyFlipTranslation);
    const face = element('studyFace');
    face.classList.toggle('studyface-answer', this.flipped);
    face.innerHTML = `${illustration}${unsupported}<h2 lang="${showWord ? locale : translation}">${escapeHtml(prompt)}</h2>${context}${answerDetails}<small class="muted">${hint}</small>`;
  }
}
