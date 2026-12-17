import type { VocabularySnapshot } from '../domain/snapshot.js';
import type { VocabularyCommands } from '../application/vocabulary-commands.js';
export type Page = 'home' | 'library' | 'import' | 'study' | 'help' | 'settings';
export interface UiContext {
  snapshot(): VocabularySnapshot;
  commands(): VocabularyCommands;
  commit(operation: () => Promise<VocabularySnapshot>): Promise<boolean>;
  navigate(page: Page): void;
  openCard(id: string): void;
}
