import type { VocabularySnapshot } from '../domain/snapshot.js';

export interface VocabularyRepository {
  load(): Promise<VocabularySnapshot>;
  save(snapshot: VocabularySnapshot): Promise<void>;
}
