import { copy } from '../locales/index.js';
import { defaultLearningLanguage, isLearningLanguage, learningLanguageIds, selectableLearningLanguages, type LearningLanguage } from './learning-languages.js';
export type { LearningLanguage } from './learning-languages.js';

export interface ReviewEvent {
  time: string;
  remembered: boolean;
  [field: string]: unknown;
}

export interface ReviewProgress {
  known?: number;
  missed?: number;
  reviews?: ReviewEvent[];
}

export interface Card extends ReviewProgress {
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
  reverseReview?: ReviewProgress;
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

export interface StoredVocabularySnapshot {
  version: 2;
  activeLanguage: LearningLanguage;
  languages: Record<'cs' | 'en', LanguageData> & Partial<Record<'cs-uk', LanguageData>> & Record<string, unknown>;
  [field: string]: unknown;
}

export interface VocabularySnapshot extends StoredVocabularySnapshot {
  languages: Record<LearningLanguage, LanguageData> & Record<string, unknown>;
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

function validateReviewProgress(value: Record<string, unknown>, path: string): void {
  for (const field of ['known', 'missed']) {
    const count = value[field];
    requireValue(count === undefined || (typeof count === 'number' && Number.isFinite(count) && count >= 0), path + '.' + field);
  }
  if (value.reviews !== undefined) {
    requireValue(Array.isArray(value.reviews), path + '.reviews');
    value.reviews.forEach((review, index) => {
      requireValue(record(review) && typeof review.time === 'string' &&
        Number.isFinite(Date.parse(review.time)) && typeof review.remembered === 'boolean',
      `${path}.reviews[${index}]`);
    });
  }
}

// Validate without normalizing, stripping unknown fields or recomputing progress.
export function validateSnapshot(value: unknown): asserts value is StoredVocabularySnapshot {
  requireValue(record(value), 'snapshot');
  requireValue(value.version === 2, copy.snapshotVersion);
  requireValue(isLearningLanguage(value.activeLanguage), 'activeLanguage');
  requireValue(record(value.languages), 'languages');
  for (const language of learningLanguageIds) {
    if (language === 'cs-uk' && !Object.hasOwn(value.languages, language) && value.activeLanguage !== language) continue;
    const data = value.languages[language];
    const path = 'languages.' + language;
    requireValue(record(data) && Array.isArray(data.cards), path + '.cards');
    const ids = new Set<string>();
    data.cards.forEach((card, index) => {
      const item = `${path}.cards[${index}]`;
      validateCardContent(card, item);
      requireValue(nonempty(card.id) && !ids.has(card.id), item + '.id');
      ids.add(card.id);
      validateReviewProgress(card, item);
      if (card.reverseReview !== undefined) {
        const path = item + '.reverseReview';
        requireValue(record(card.reverseReview), path);
        validateReviewProgress(card.reverseReview, path);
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

// Open old data without rewriting storage, and keep the hidden English collection.
export function openSnapshot(value: StoredVocabularySnapshot): VocabularySnapshot {
  return {
    ...value,
    activeLanguage: selectableLearningLanguages.some(language => language === value.activeLanguage)
      ? value.activeLanguage : defaultLearningLanguage,
    languages: { ...value.languages, 'cs-uk': value.languages['cs-uk'] ?? { cards: [], books: [] } }
  };
}
