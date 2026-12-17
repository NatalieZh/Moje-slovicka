import { copy } from '../locales/index.js';
import { ensureBooks } from '../domain/books.js';
import { openSnapshot, type VocabularySnapshot } from '../domain/snapshot.js';
import type { VocabularyRepository } from '../ports/vocabulary-repository.js';
import { VocabularySession } from './vocabulary-session.js';
import { VocabularyCommands } from './vocabulary-commands.js';
export interface RecoveryRepository extends VocabularyRepository { readOriginal(): string | null }
export class VocabularyApplication {
  private current?: VocabularySnapshot;
  private actions?: VocabularyCommands;
  constructor(private readonly repository: RecoveryRepository, private readonly createId: () => string) {}
  get snapshot(): VocabularySnapshot {
    if (!this.current) throw new Error(copy.dictionaryNotLoaded);
    return this.current;
  }
  get commands(): VocabularyCommands {
    if (!this.actions) throw new Error(copy.dictionaryNotLoaded);
    return this.actions;
  }
  async load(): Promise<void> {
    const snapshot = openSnapshot(await this.repository.load());
    ensureBooks(snapshot, this.createId);
    this.actions = new VocabularyCommands(new VocabularySession(this.repository, snapshot), this.createId);
    this.current = snapshot;
  }
  async commit(operation: () => Promise<VocabularySnapshot>): Promise<void> { this.current = await operation(); }
  async restore(snapshot: VocabularySnapshot): Promise<void> {
    if (this.actions) this.current = await this.actions.restore(snapshot);
    else {
      const replacement = structuredClone(snapshot); ensureBooks(replacement, this.createId);
      await this.repository.save(replacement); await this.load();
    }
  }
  readOriginal(): string | null { return this.repository.readOriginal(); }
}
