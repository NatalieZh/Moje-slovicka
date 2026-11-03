import type { Book, Card, LearningLanguage, VocabularySnapshot } from '../domain/snapshot.js';
import { VocabularySession } from './vocabulary-session.js';

export type CardFields = Pick<Card, 'word' | 'translation' | 'context' | 'lemma' | 'gender' | 'partOfSpeech' | 'book' | 'note' | 'image'>;
export interface BookFields { old: string; title: string; author: string; cover: string | null }
export interface ImportCounts { created: number; updated: number; skipped: number }

export function ensureBooks(snapshot: VocabularySnapshot, createId: () => string): void {
  for (const language of ['cs', 'en'] as const) {
    const data = snapshot.languages[language];
    const books = data.books ??= [];
    for (const card of data.cards) {
      const title = (card.book || '').trim();
      if (title && !books.some(book => book.title === title)) books.push({ id: createId(), title, author: '', cover: '' });
    }
  }
}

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
    return this.update(draft => {
      const books = draft.languages[language].books ??= [];
      const { old, title, author, cover } = fields;
      if (books.some(book => book.title.toLowerCase() === title.toLowerCase() && book.title !== old)) {
        throw new Error('Книга с таким названием уже существует');
      }
      const existing = old ? books.find(book => book.title === old) : undefined;
      if (!existing) books.push({ id: this.createId(), title, author, cover: cover || '' });
      else {
        existing.title = title; existing.author = author;
        if (cover) existing.cover = cover;
        if (old !== title) draft.languages[language].cards.forEach(card => { if (card.book === old) card.book = title; });
      }
    });
  }

  removeCover(language: LearningLanguage, id: Book['id']): Promise<VocabularySnapshot> {
    return this.update(draft => { const book = draft.languages[language].books?.find(book => book.id === id); if (book) book.cover = ''; });
  }

  recordReview(language: LearningLanguage, id: string, remembered: boolean): Promise<VocabularySnapshot> {
    return this.update(draft => {
      const card = draft.languages[language].cards.find(card => card.id === id);
      if (!card) return;
      const counter = remembered ? 'known' : 'missed';
      card[counter] = (card[counter] || 0) + 1;
      (card.reviews ??= []).push({ time: new Date().toISOString(), remembered });
    });
  }

  changeLanguage(language: LearningLanguage): Promise<VocabularySnapshot> {
    return this.update(draft => { draft.activeLanguage = language; });
  }

  importCards(language: LearningLanguage, incoming: CardFields[], choices: string[], counts: ImportCounts): Promise<VocabularySnapshot> {
    return this.update(draft => {
      const cards = draft.languages[language].cards;
      incoming.forEach((fields, index) => {
        const choice = choices[index];
        if (choice === 'skip') { counts.skipped++; return; }
        if (choice.startsWith('update:')) {
          const match = cards.find(card => card.id === choice.slice(7));
          if (match) { Object.assign(match, fields); counts.updated++; return; }
        }
        cards.push({ ...fields, id: this.createId(), known: 0, missed: 0, reviews: [] }); counts.created++;
      });
    });
  }

  restore(snapshot: VocabularySnapshot): Promise<VocabularySnapshot> {
    const replacement = structuredClone(snapshot);
    ensureBooks(replacement, this.createId);
    return this.session.replace(replacement);
  }
}
