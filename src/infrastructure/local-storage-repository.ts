import { copy } from '../locales/index.js';
import { defaultLearningLanguage } from '../domain/learning-languages.js';
import { validateCardContent, validateSnapshot, type Card, type StoredVocabularySnapshot } from '../domain/snapshot.js';
import type { VocabularyRepository } from '../ports/vocabulary-repository.js';

export const VOCABULARY_KEY = 'moje-slovicka-v02';
export const LEGACY_KEY = 'moje-slovicka-prototype-v1';

type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;

export class LocalStorageRepository implements VocabularyRepository {
  constructor(
    private readonly storage: StoragePort,
    private readonly samples: readonly unknown[],
    private readonly createId: () => string
  ) {}

  async load(): Promise<StoredVocabularySnapshot> {
    const raw = this.storage.getItem(VOCABULARY_KEY);
    // Only a missing key allows initialization. Invalid, null or unreadable data
    // must never trigger fallback or a write over the original value.
    if (raw !== null) {
      const value: unknown = JSON.parse(raw);
      validateSnapshot(value);
      return value;
    }

    const previous = this.storage.getItem(LEGACY_KEY);
    const cards: unknown = previous === null ? this.samples : JSON.parse(previous);
    if (!Array.isArray(cards)) throw new Error(copy.invalidLegacy);
    const snapshot: StoredVocabularySnapshot = {
      version: 2,
      activeLanguage: defaultLearningLanguage,
      languages: {
        [defaultLearningLanguage]: {
          cards: cards.map((card, index) => {
            validateCardContent(card, `cards[${index}]`);
            return {
              ...card,
              id: card.id || this.createId(),
              known: card.known === undefined ? 0 : Number(card.known),
              missed: card.missed === undefined ? 0 : Number(card.missed),
              reviews: card.reviews === undefined ? [] : card.reviews
            } as Card;
          })
        },
        en: { cards: [] }
      }
    };
    // Preserve the prototype's existing old-key compatibility. Never change or
    // delete the old key; no new schema or database migration is introduced.
    await this.save(snapshot);
    return snapshot;
  }

  async save(snapshot: StoredVocabularySnapshot): Promise<void> {
    validateSnapshot(snapshot);
    this.storage.setItem(VOCABULARY_KEY, JSON.stringify(snapshot));
  }

  readOriginal(): string | null {
    return this.storage.getItem(VOCABULARY_KEY) ?? this.storage.getItem(LEGACY_KEY);
  }
}
