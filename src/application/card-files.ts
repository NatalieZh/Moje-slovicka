import { copy } from '../locales/index.js';
import { dictionaryLanguageForPair, learningLanguages, type DictionaryPair } from '../domain/learning-languages.js';
import type { CardFields } from './vocabulary-commands.js';

const requiredFields = ['word', 'translation', 'context'] as const;
const optionalFields = ['lemma', 'gender', 'partOfSpeech', 'book', 'note', 'image'] as const;
export interface CardFile { cards: CardFields[]; dictionaryPair?: DictionaryPair }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Copy only editable content. Omission and an explicitly empty string remain distinct. */
export function parseCardFile(value: unknown): CardFile {
  let cards: unknown, dictionaryPair: DictionaryPair | undefined;
  if (Array.isArray(value)) cards = value;
  else {
    if (!record(value) || value.version !== 1) throw new Error(copy.expectedCardFile);
    cards = value.cards;
    if (Object.hasOwn(value, 'language')) {
      if (value.language !== 'cs' && value.language !== 'en') throw new Error(copy.unsupportedFileLanguage);
      dictionaryPair = learningLanguages[value.language].pair;
    }
    if (Object.hasOwn(value, 'dictionaryPair')) {
      const language = dictionaryLanguageForPair(value.dictionaryPair);
      if (language === undefined) throw new Error(copy.unsupportedFilePair);
      const pair = learningLanguages[language].pair;
      if (dictionaryPair && dictionaryPair !== pair) throw new Error(copy.conflictingFilePair);
      dictionaryPair = pair;
    }
  }
  if (!Array.isArray(cards)) throw new Error(copy.expectedCards);
  const parsed = cards.map((card: unknown, index): CardFields => {
    if (!record(card)) throw new Error(copy.expectedCardObject(index + 1));
    for (const key of requiredFields) {
      if (typeof card[key] !== 'string' || !card[key].trim()) throw new Error(copy.expectedRequiredField(index + 1, key));
    }
    const fields: CardFields = { word: card.word as string, translation: card.translation as string, context: card.context as string };
    for (const key of optionalFields) {
      if (!Object.hasOwn(card, key)) continue;
      if (typeof card[key] !== 'string') throw new Error(copy.expectedTextField(index + 1, key));
      fields[key] = card[key];
    }
    return fields;
  });
  return { cards: parsed, ...(dictionaryPair ? { dictionaryPair } : {}) };
}
