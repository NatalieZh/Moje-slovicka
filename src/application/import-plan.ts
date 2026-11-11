import { normalizeBookTitle } from '../domain/books.js';
import type { Card, LearningLanguage, VocabularySnapshot } from '../domain/snapshot.js';
import { parseCardFile, type CardFile } from './card-files.js';
import type { CardFields } from './vocabulary-commands.js';

export interface ImportRow {
  fields: CardFields;
  candidates: Card[];
  exactId?: string;
  repeatOf?: number;
}
export interface ImportPreview {
  language: LearningLanguage;
  sourceSignature: string;
  rows: ImportRow[];
}
export interface ImportCounts { created: number; updated: number; skipped: number }
export type BulkChoice = 'update' | 'add' | 'skip';
const normalize = (value?: string): string => (value || '').trim().toLocaleLowerCase();
const identity = (card: CardFields): string => JSON.stringify([normalize(card.word), normalize(card.context), normalizeBookTitle(card.book)]);

function matches(cards: Card[], incoming: CardFields): { candidates: Card[]; exactId?: string } {
  const exact = cards.filter(card => normalize(card.word) === normalize(incoming.word) && normalize(card.context) === normalize(incoming.context) &&
    (incoming.book === undefined || normalizeBookTitle(card.book) === normalizeBookTitle(incoming.book)));
  const related = cards.filter(card => !exact.includes(card) && (normalize(card.word) === normalize(incoming.word) ||
    normalize(card.lemma || card.word) === normalize(incoming.lemma || incoming.word)));
  return { candidates: [...exact, ...related], ...(exact.length === 1 ? { exactId: exact[0].id } : {}) };
}

export function createImportPreview(file: CardFile, language: LearningLanguage, snapshot: VocabularySnapshot): ImportPreview {
  if (file.language && file.language !== language) throw new Error('Язык файла не совпадает с выбранным словарём. Выберите нужный словарь и загрузите файл снова.');
  const cards = snapshot.languages[language].cards, seen = new Map<string, number>();
  const rows = file.cards.map((fields, index): ImportRow => {
    const key = identity(fields), repeatOf = seen.get(key);
    if (repeatOf === undefined) seen.set(key, index);
    return { fields: structuredClone(fields), ...structuredClone(matches(cards, fields)), ...(repeatOf === undefined ? {} : { repeatOf }) };
  });
  return { language, sourceSignature: JSON.stringify(cards), rows };
}

export function defaultChoice(row: ImportRow): string {
  return row.candidates.length || row.repeatOf !== undefined ? 'skip' : 'add';
}

/** Prefer an exact match; otherwise select only one candidate in the specified book.
 * The explicit bulk action prepares row choices for review, without saving data.
 */
export function bulkChoices(preview: ImportPreview, choice: BulkChoice): string[] {
  const targets = new Set<string>();
  return preview.rows.map(row => {
    if (choice !== 'update') return choice;
    if (row.repeatOf !== undefined) return 'skip';
    const eligible = row.candidates.filter(card => row.fields.book === undefined || normalizeBookTitle(card.book) === normalizeBookTitle(row.fields.book));
    const id = row.exactId || (eligible.length === 1 ? eligible[0].id : undefined);
    if (id) {
      if (targets.has(id)) return 'skip';
      targets.add(id); return 'update:' + id;
    }
    return row.candidates.length ? 'skip' : 'add';
  });
}

/** Validate every decision against the preview before applying one atomic batch. */
export function applyImportPlan(snapshot: VocabularySnapshot, preview: ImportPreview, choices: readonly string[], createId: () => string): ImportCounts {
  const cards = snapshot.languages[preview.language].cards;
  if (JSON.stringify(cards) !== preview.sourceSignature) throw new Error('Словарь изменился после предпросмотра. Загрузите файл снова, чтобы проверить совпадения.');
  if (choices.length !== preview.rows.length) throw new Error('Не для всех карточек выбрано действие');
  // Revalidate at the application boundary; ignore IDs, counters and review data from files.
  const fields = parseCardFile(preview.rows.map(row => row.fields)).cards;
  const targets = new Set<string>();
  choices.forEach((choice, index) => {
    if (choice === 'add' || choice === 'skip') return;
    if (!choice.startsWith('update:')) throw new Error(`Карточка ${index + 1}: неизвестное действие`);
    const id = choice.slice(7), row = preview.rows[index];
    if (!row.candidates.some(card => card.id === id) || !cards.some(card => card.id === id)) throw new Error(`Карточка ${index + 1}: выбранное совпадение больше недоступно. Загрузите файл снова.`);
    if (targets.has(id)) throw new Error('Несколько строк обновляют одну карточку. Оставьте одно обновление, остальные пропустите или создайте как новые.');
    targets.add(id);
  });
  const counts: ImportCounts = { created: 0, updated: 0, skipped: 0 };
  fields.forEach((content, index) => {
    const choice = choices[index];
    if (choice === 'skip') { counts.skipped++; return; }
    if (choice === 'add') {
      cards.push({ ...content, id: createId(), known: 0, missed: 0, reviews: [] }); counts.created++;
    } else {
      Object.assign(cards.find(card => card.id === choice.slice(7))!, content); counts.updated++;
    }
  });
  return counts;
}
