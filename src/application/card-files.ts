import type { LearningLanguage } from '../domain/snapshot.js';
import type { CardFields } from './vocabulary-commands.js';

const requiredFields = ['word', 'translation', 'context'] as const;
const optionalFields = ['lemma', 'gender', 'partOfSpeech', 'book', 'note', 'image'] as const;
export interface CardFile { cards: CardFields[]; language?: LearningLanguage }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Copy only editable content. Omission and an explicitly empty string remain distinct. */
export function parseCardFile(value: unknown): CardFile {
  let cards: unknown, language: LearningLanguage | undefined;
  if (Array.isArray(value)) cards = value;
  else {
    if (!record(value) || value.version !== 1) throw new Error('Нужен файл карточек версии 1 или массив карточек');
    cards = value.cards;
    if (Object.hasOwn(value, 'language')) {
      if (value.language !== 'cs' && value.language !== 'en') throw new Error('Неподдерживаемый язык файла: ожидается cs или en');
      language = value.language;
    }
  }
  if (!Array.isArray(cards)) throw new Error('Нужен массив cards');
  const parsed = cards.map((card: unknown, index): CardFields => {
    if (!record(card)) throw new Error(`Карточка ${index + 1}: нужен объект`);
    for (const key of requiredFields) {
      if (typeof card[key] !== 'string' || !card[key].trim()) throw new Error(`Карточка ${index + 1}: нужно непустое поле ${key}`);
    }
    const fields: CardFields = { word: card.word as string, translation: card.translation as string, context: card.context as string };
    for (const key of optionalFields) {
      if (!Object.hasOwn(card, key)) continue;
      if (typeof card[key] !== 'string') throw new Error(`Карточка ${index + 1}: поле ${key} должно быть строкой`);
      fields[key] = card[key];
    }
    return fields;
  });
  return { cards: parsed, ...(language ? { language } : {}) };
}
