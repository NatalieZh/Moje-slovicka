import type { UiContext } from './context.js';
import { element, field, errorMessage, escapeHtml } from './dom.js';
import { renderBookCover } from './book-cover.js';
import { imageAccept, imageStatus } from '../domain/media.js';
import { hasBookTitleConflict } from '../domain/books.js';
import { readImage } from './image-upload.js';
export class BookEditor {
  constructor(private readonly ui: UiContext) {
    element<HTMLInputElement>('bookCoverFile').accept = imageAccept('cover');
  }
  private books() { const snapshot = this.ui.snapshot(); return snapshot.languages[snapshot.activeLanguage].books || []; }
  open(): void { this.reset(); this.render(); element('bookModalBg').classList.add('open'); }
  close(): void { element('bookModalBg').classList.remove('open'); }
  reset(): void { element<HTMLFormElement>('bookEditForm').reset(); field('oldBookName').value = ''; element('bookCoverPreview').textContent = ''; }
  edit(index: number): void {
    const book = this.books()[index]; if (!book) return;
    field('oldBookName').value = book.title; field('bookName').value = book.title;
    field('bookAuthor').value = book.author || ''; field('bookCoverFile').value = '';
    element('bookCoverPreview').textContent = imageStatus(book.cover, 'cover') === 'unsupported'
      ? 'Сохранённая обложка имеет неподдерживаемый формат. Новая заменит существующую.'
      : book.cover ? 'Обложка уже загружена. Новая заменит существующую.' : 'Обложки ещё нет.';
  }
  async removeCover(index: number): Promise<void> {
    const book = this.books()[index];
    if (!book?.cover || !confirm('Убрать обложку книги «' + book.title + '»?')) return;
    const language = this.ui.snapshot().activeLanguage;
    if (await this.ui.commit(() => this.ui.commands().removeCover(language, book.id))) this.render();
  }
  render(): void {
    element('bookEditorList').innerHTML = this.books().map((book, index) => `<div class="book-manage-row"><span class="book-cover-placeholder">${renderBookCover(book.cover, book.title, true)}</span><strong>${escapeHtml(book.title)}<br><small class="muted">${escapeHtml(book.author || '')}</small></strong><div class="book-editor-actions"><button class="secondary" type="button" data-click="editBook" data-book-edit="${index}">Изменить</button><button class="secondary danger" type="button" data-click="removeCover" data-book-cover-remove="${index}" title="Убрать обложку">×</button></div></div>`).join('') || '<p class="notice">Пока нет книг — можно добавить первую.</p>';
  }
  async save(): Promise<void> {
    const language = this.ui.snapshot().activeLanguage, title = field('bookName').value.trim(), old = field('oldBookName').value, author = field('bookAuthor').value.trim();
    if (!title) return;
    if (hasBookTitleConflict(this.books(), title, old)) { alert('Книга с таким названием уже существует'); return; }
    const file = element<HTMLInputElement>('bookCoverFile').files?.[0]; let cover: string | null = null;
    if (file) {
      try { cover = await readImage(file, 'cover'); } catch (error) { alert(errorMessage(error)); return; }
    }
    if (await this.ui.commit(() => this.ui.commands().saveBook(language, { title, old, author, cover }))) { this.reset(); this.render(); }
  }
}
