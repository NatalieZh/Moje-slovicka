import { copy } from '../../locales/index.js';
import { imageStatus } from '../../domain/media.js';
import type { UiContext } from '../context.js';
import { element, escapeHtml } from '../dom.js';
export class StudyScreen {
  private index = 0;
  private flipped = false;
  constructor(private readonly ui: UiContext) {}
  reset(): void { this.index = 0; this.flipped = false; }
  private cards() { const snapshot = this.ui.snapshot(); return snapshot.languages[snapshot.activeLanguage].cards; }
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
    const cards = this.cards();
    element('studyLabel').textContent = cards.length ? copy.studyPosition((this.index % cards.length) + 1, cards.length) : copy.noStudyCards;
    element('studyArea').classList.toggle('hidden', !cards.length); if (!cards.length) return;
    const card = cards[this.index % cards.length], image = card.image || '';
    const status = imageStatus(image, 'card');
    const illustration = status === 'supported' ? `<img class="illustration" src="${escapeHtml(image)}" alt="${copy.studyIllustration}">`
      : status === 'unsupported' ? `<div class="notice">${copy.unsupportedImage}</div>` : '';
    element('studyFace').innerHTML = this.flipped ? `<div class="eyebrow">${copy.studyMeaning}</div>${illustration}<h2>${escapeHtml(card.translation)}</h2><div>${escapeHtml(card.gender || '')} ${escapeHtml(card.lemma || '')}</div><div class="muted">${escapeHtml(card.note || '')}</div><small class="muted">${copy.studyFlipWord}</small>` : `<div class="eyebrow">${copy.studyWordMeaning}</div><h2>${escapeHtml(card.word)}</h2><blockquote>${escapeHtml(card.context)}</blockquote><small class="muted">${copy.studyFlipTranslation}</small>`;
    element('studyFace').querySelector('img')?.addEventListener('error', event => (event.currentTarget as HTMLImageElement).remove());
  }
}
