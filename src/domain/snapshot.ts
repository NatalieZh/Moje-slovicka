import { copy } from '../locales/index.js';
import { isLearningLanguage, learningLanguageIds, type LearningLanguage } from './learning-languages.js';
export type { LearningLanguage } from './learning-languages.js';

export interface ReviewEvent {
  time: string;
  remembered: boolean;
  [field: string]: unknown;
}

export interface Card {
  id: string;
  word: string;
  translation: string;
  context: string;
  lemma?: string;
  gender?: string;
  partOfSpeech?: string;
  book?: string;
  note?: string;
  image?: string;
  known?: number;
  missed?: number;
  reviews?: ReviewEvent[];
  [field: string]: unknown;
}

export interface Book {
  id: string;
  title: string;
  author?: string;
  cover?: string;
  [field: string]: unknown;
}

export interface LanguageData {
  cards: Card[];
  books?: Book[];
  [field: string]: unknown;
}

export interface VocabularySnapshot {
  version: 2;
  activeLanguage: LearningLanguage;
  languages: Record<LearningLanguage, LanguageData> & Record<string, unknown>;
  [field: string]: unknown;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireValue(condition: unknown, path: string): asserts condition {
  if (!condition) throw new Error(copy.invalidData + path);
}

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function validateCardContent(value: unknown, path: string): asserts value is Record<string, unknown> {
  requireValue(record(value), path);
  for (const field of ['word', 'translation', 'context']) {
    requireValue(nonempty(value[field]), path + '.' + field);
  }
  for (const field of ['lemma', 'gender', 'partOfSpeech', 'book', 'note', 'image']) {
    requireValue(value[field] === undefined || typeof value[field] === 'string', path + '.' + field);
  }
}

// Validate without normalizing, stripping unknown fields or recomputing progress.
export function validateSnapshot(value: unknown): asserts value is VocabularySnapshot {
  requireValue(record(value), 'snapshot');
  requireValue(value.version === 2, copy.snapshotVersion);
  requireValue(isLearningLanguage(value.activeLanguage), 'activeLanguage');
  requireValue(record(value.languages), 'languages');
  for (const language of learningLanguageIds) {
    const data = value.languages[language];
    const path = 'languages.' + language;
    requireValue(record(data) && Array.isArray(data.cards), path + '.cards');
    const ids = new Set<string>();
    data.cards.forEach((card, index) => {
      const item = `${path}.cards[${index}]`;
      validateCardContent(card, item);
      requireValue(nonempty(card.id) && !ids.has(card.id), item + '.id');
      ids.add(card.id);
      for (const field of ['known', 'missed']) {
        const count = card[field];
        requireValue(count === undefined || (typeof count === 'number' && Number.isFinite(count) && count >= 0), item + '.' + field);
      }
      if (card.reviews !== undefined) {
        requireValue(Array.isArray(card.reviews), item + '.reviews');
        card.reviews.forEach((review, reviewIndex) => {
          requireValue(record(review) && typeof review.time === 'string' &&
            Number.isFinite(Date.parse(review.time)) && typeof review.remembered === 'boolean',
          `${item}.reviews[${reviewIndex}]`);
        });
      }
    });
    if (data.books !== undefined) {
      requireValue(Array.isArray(data.books), path + '.books');
      const bookIds = new Set<string>();
      data.books.forEach((book, index) => {
        const item = `${path}.books[${index}]`;
        requireValue(record(book) && nonempty(book.id) && !bookIds.has(book.id) && nonempty(book.title), item);
        bookIds.add(book.id);
        for (const field of ['author', 'cover']) {
          requireValue(book[field] === undefined || typeof book[field] === 'string', item + '.' + field);
        }
      });
    }
  }
}
