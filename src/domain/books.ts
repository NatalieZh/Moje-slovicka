import { copy } from '../locales/index.js';
import { learningLanguageIds } from './learning-languages.js';
import type { Book, Card, LanguageData, VocabularySnapshot } from './snapshot.js';

export const normalizeBookTitle = (title?: string): string => (title || '').trim().toLocaleLowerCase();

function linkedBook(title: string, books: readonly Book[]): Book | undefined {
  const exact = books.find(book => book.title === title);
  if (exact || !title.trim()) return exact;
  const matches = books.filter(book => book.title.trim() === title.trim());
  return matches.length === 1 ? matches[0] : undefined;
}

export function cardBookTitle(card: Card, books: readonly Book[]): string {
  const title = card.book || '';
  return linkedBook(title, books)?.title ?? (title.trim() ? title : '');
}

export function groupCardsByBook(data: LanguageData, unfiledTitle: string): Map<string, Card[]> {
  const books = data.books ?? [];
  const groups = new Map<string, Card[]>();
  for (const card of data.cards) {
    const title = cardBookTitle(card, books) || unfiledTitle;
    const group = groups.get(title);
    if (group) group.push(card);
    else groups.set(title, [card]);
  }
  for (const book of books) if (!groups.has(book.title)) groups.set(book.title, []);
  return groups;
}

export function ensureBooks(snapshot: VocabularySnapshot, createId: () => string): void {
  for (const language of learningLanguageIds) {
    const data = snapshot.languages[language];
    const books = data.books ??= [];
    for (const card of data.cards) {
      const reference = card.book || '';
      const title = reference.trim();
      if (title && !linkedBook(reference, books)) books.push({ id: createId(), title, author: '', cover: '' });
    }
  }
}

export interface BookFields { old: string; title: string; author: string; cover: string | null }

export function deleteBook(data: LanguageData, id: Book['id']): void {
  const books = data.books ?? [];
  const book = books.find(book => book.id === id);
  if (!book) return;
  for (const card of data.cards) {
    if (linkedBook(card.book || '', books) === book) card.book = '';
  }
  data.books = books.filter(candidate => candidate !== book);
}

export function hasBookTitleConflict(books: readonly Book[], title: string, old: string): boolean {
  return books.some(book => book.title !== old && book.title.toLowerCase() === title.toLowerCase());
}

export function saveBook(data: LanguageData, fields: BookFields, createId: () => string): void {
  const books = data.books ??= [];
  const { old, title, author, cover } = fields;
  if (hasBookTitleConflict(books, title, old)) throw new Error(copy.bookTitleConflict);

  const existing = books.find(book => book.title === old);
  if (!existing) {
    books.push({ id: createId(), title, author, cover: cover || '' });
    return;
  }
  if (old !== title) {
    for (const card of data.cards) {
      if (linkedBook(card.book || '', books) === existing) card.book = title;
    }
  }
  existing.title = title;
  existing.author = author;
  if (cover) existing.cover = cover;
}
