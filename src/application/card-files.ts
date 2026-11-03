import type { CardFields } from './vocabulary-commands.js';
const fields = ['word', 'lemma', 'translation', 'context', 'partOfSpeech', 'gender', 'book', 'note', 'image'] as const;
// Compatibility parser; matching and optional-field semantics are handled in issue #4.
export function parseCards(value: unknown): CardFields[] {
  const cards: unknown = Array.isArray(value) ? value : (value as { cards?: unknown } | null)?.cards;
  if (!Array.isArray(cards)) throw new Error('Нужен массив cards');
  return cards.map((card: unknown) => {
    if (!card || typeof card !== 'object') throw new Error('У каждой карточки нужны word, translation и context');
    const record = card as Record<string, unknown>;
    if (['word', 'translation', 'context'].some(key => typeof record[key] !== 'string' || !record[key].trim())) throw new Error('У каждой карточки нужны word, translation и context');
    return Object.fromEntries(fields.map(key => [key, typeof record[key] === 'string' ? record[key] : ''])) as unknown as CardFields;
  });
}
export function normalized(card: CardFields): string { return (card.word || '').trim().toLocaleLowerCase() + '\u0000' + (card.context || '').trim().toLocaleLowerCase(); }
export function importMatch<T extends CardFields>(cards: T[], incoming: CardFields): T | undefined {
  const exact = cards.find(card => normalized(card) === normalized(incoming));
  return exact || cards.find(card => (card.lemma || card.word).toLowerCase() === (incoming.lemma || incoming.word).toLowerCase() || card.word.toLowerCase() === incoming.word.toLowerCase());
}
