import { validateSnapshot, type VocabularySnapshot } from '../domain/snapshot.js';
import type { VocabularyRepository } from '../ports/vocabulary-repository.js';

// Apply queued changes to the last successful snapshot. A rejected save cannot
// leak into the UI, the next write, or an exported backup.
export class VocabularySession {
  private queue: Promise<void> = Promise.resolve();
  private current: VocabularySnapshot;

  constructor(private readonly repository: VocabularyRepository, snapshot: VocabularySnapshot) {
    validateSnapshot(snapshot);
    this.current = structuredClone(snapshot);
  }

  update(change: (draft: VocabularySnapshot) => void): Promise<VocabularySnapshot> {
    const operation = this.queue.then(async () => {
      const draft = structuredClone(this.current);
      change(draft);
      validateSnapshot(draft);
      await this.repository.save(draft);
      this.current = structuredClone(draft);
      return structuredClone(this.current);
    });
    this.queue = operation.then(() => undefined, () => undefined);
    return operation;
  }

  replace(snapshot: VocabularySnapshot): Promise<VocabularySnapshot> {
    validateSnapshot(snapshot);
    const replacement = structuredClone(snapshot);
    return this.update(draft => {
      for (const key of Object.keys(draft)) delete draft[key];
      Object.assign(draft, replacement);
    });
  }
}
