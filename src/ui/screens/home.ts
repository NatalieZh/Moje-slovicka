import { copy } from '../../locales/index.js';
import { groupCardsByBook } from '../../domain/books.js';
import { isRemembered } from '../../domain/review-status.js';
import { renderBookCover } from '../book-cover.js';
import { renderLanguageButton, renderStudyDirection } from '../language-button.js';
import type { UiContext } from '../context.js';
import { element, field, escapeHtml } from '../dom.js';

function progressBar(known: number, total: number): string {
  return `<span class="progress" aria-hidden="true"><span style="width:${total ? known / total * 100 : 0}%"></span></span>`;
}

function directionProgress(reverse: boolean, known: number, total: number): string {
  const label = reverse ? copy.studyReverseDirection : copy.studyForwardDirection;
  return `<span class="book-direction-progress">
    <span class="count">${renderStudyDirection(reverse, label)} · ${copy.knownCount(known, total)}</span>
    ${progressBar(known, total)}
  </span>`;
}

export class HomeScreen {
  private titles: string[] = [];
  constructor(private readonly ui: UiContext) {}
  openBook(index: number): void {
    const title = this.titles[index];
    this.ui.navigate('library'); field('bookFilter').value = title; field('search').value = '';
  }
  render(): void {
    const snapshot = this.ui.snapshot(), data = snapshot.languages[snapshot.activeLanguage], cards = data.cards;
    const hasReverseStudy = snapshot.activeLanguage === 'cs';
    element('langBtn').innerHTML = renderLanguageButton(snapshot.activeLanguage);
    const tagline = element('brandTagline');
    tagline.textContent = copy.brandTaglines[snapshot.activeLanguage];
    tagline.lang = snapshot.activeLanguage;
    element('total').textContent = String(cards.length);
    const knownTotal = cards.filter(isRemembered).length;
    element('homeStats').classList.toggle('home-stats-by-direction', hasReverseStudy);
    if (hasReverseStudy) {
      const reverseKnownTotal = cards.filter(card => isRemembered(card.reverseReview)).length;
      element('homeKnownForward').textContent = copy.knownCount(knownTotal, cards.length);
      element('homeKnownReverse').textContent = copy.knownCount(reverseKnownTotal, cards.length);
    } else {
      element('known').textContent = String(knownTotal);
      element('learning').textContent = String(cards.length - knownTotal);
    }
    const groups = groupCardsByBook(data, copy.noBook);
    this.titles = [...groups.keys()];
    element('books').innerHTML = [...groups].map(([title, entries], index) => {
      const book = data.books?.find(book => book.title === title);
      const image = renderBookCover(book?.cover, title);
      const total = entries.length;
      const known = entries.filter(isRemembered).length;
      const reviewKnown = !hasReverseStudy && total > 0 && known === total;
      const action = hasReverseStudy ? copy.studyBook : reviewKnown ? copy.reviewBook : copy.learnBook;
      const progressId = `book-progress-${index}`;
      const heading = `<strong>${escapeHtml(title)}</strong>`;
      const bookHeading = hasReverseStudy
        ? `<span class="book-heading">${heading}<span class="count">${copy.bookWordTotal(total)}</span></span>`
        : heading;
      const progress = hasReverseStudy
        ? `${directionProgress(false, known, total)}
           ${directionProgress(true, entries.filter(card => isRemembered(card.reverseReview)).length, total)}`
        : `<span class="count">${copy.bookStats(total, known)}</span>${progressBar(known, total)}`;
      return `<div class="book">
        <button type="button" class="book-link" data-click="openBook" data-book-index="${index}" aria-label="${escapeHtml(copy.openBook(title))}" aria-describedby="${progressId}">
          <span class="cover">${image}</span>
          <span class="book-details">
            ${bookHeading}
            <span id="${progressId}">${progress}</span>
          </span>
        </button>
        ${book ? `<button type="button" class="btn book-study" data-click="studyBook" data-book-id="${escapeHtml(book.id)}"
          data-review-known="${reviewKnown}" aria-label="${escapeHtml(`${action}: ${title}`)}" ${total ? '' : 'disabled'}>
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
