import type { StoredVocabularySnapshot, VocabularySnapshot } from '../domain/snapshot.js';

export interface VocabularyRepository {
  load(): Promise<StoredVocabularySnapshot>;
  save(snapshot: VocabularySnapshot): Promise<void>;
}
