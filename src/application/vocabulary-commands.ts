import { deleteBook, ensureBooks, saveBook, type BookFields } from '../domain/books.js';
import type { StudyDirection } from '../domain/review-status.js';
import type { Book, Card, LearningLanguage, VocabularySnapshot } from '../domain/snapshot.js';
import { VocabularySession } from './vocabulary-session.js';
import { applyImportPlan, type ImportPreview, type ImportCounts } from './import-plan.js';

export type CardFields = Pick<Card, 'word' | 'translation' | 'context' | 'lemma' | 'gender' | 'partOfSpeech' | 'book' | 'note' | 'image'>;

/** All mutations share the session's atomic persistence boundary. */
export class VocabularyCommands {
  constructor(private readonly session: VocabularySession, private readonly createId: () => string) {}

  private update(change: (draft: VocabularySnapshot) => void): Promise<VocabularySnapshot> {
    return this.session.update(draft => { change(draft); ensureBooks(draft, this.createId); });
  }

  saveCard(language: LearningLanguage, id: string, fields: CardFields): Promise<VocabularySnapshot> {
    return this.update(draft => {
      const cards = draft.languages[language].cards;
      const existing = cards.find(card => card.id === id);
      if (existing) Object.assign(existing, fields);
      else cards.unshift({ ...fields, id: this.createId(), known: 0, missed: 0, reviews: [] });
    });
  }

  deleteCard(language: LearningLanguage, id: string): Promise<VocabularySnapshot> {
    return this.update(draft => { draft.languages[language].cards = draft.languages[language].cards.filter(card => card.id !== id); });
  }

  saveBook(language: LearningLanguage, fields: BookFields): Promise<VocabularySnapshot> {
    return this.update(draft => saveBook(draft.languages[language], fields, this.createId));
  }

  removeCover(language: LearningLanguage, id: Book['id']): Promise<VocabularySnapshot> {
    return this.update(draft => { const book = draft.languages[language].books?.find(book => book.id === id); if (book) book.cover = ''; });
  }

  deleteBook(language: LearningLanguage, id: Book['id']): Promise<VocabularySnapshot> {
    return this.update(draft => deleteBook(draft.languages[language], id));
  }

  recordReview(language: LearningLanguage, id: string, remembered: boolean, direction: StudyDirection = 'forward'): Promise<VocabularySnapshot> {
    return this.update(draft => {
      const card = draft.languages[language].cards.find(card => card.id === id);
      if (!card) return;
      const progress = direction === 'reverse' ? (card.reverseReview ??= {}) : card;
      const counter = remembered ? 'known' : 'missed';
      progress[counter] = (progress[counter] ?? 0) + 1;
      (progress.reviews ??= []).push({ time: new Date().toISOString(), remembered });
    });
  }

  changeLanguage(language: LearningLanguage): Promise<VocabularySnapshot> {
    return this.update(draft => { draft.activeLanguage = language; });
  }

  importCards(preview: ImportPreview, choices: string[], counts: ImportCounts): Promise<VocabularySnapshot> {
    // Capture the reviewed decisions before entering the queued save.
    const plan = structuredClone(preview), decisions = [...choices];
    return this.update(draft => { Object.assign(counts, applyImportPlan(draft, plan, decisions, this.createId)); });
  }

  restore(snapshot: VocabularySnapshot): Promise<VocabularySnapshot> {
    const replacement = structuredClone(snapshot);
    ensureBooks(replacement, this.createId);
    return this.session.replace(replacement);
  }
}
