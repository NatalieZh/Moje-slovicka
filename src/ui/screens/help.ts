import type { UiContext } from '../context.js';
import { download } from '../dom.js';
export class HelpScreen {
  constructor(private readonly ui: UiContext) {}
  showImportHelp(): void {
    this.ui.navigate('help');
    document.getElementById('importHelp')?.scrollIntoView({ block: 'start', behavior: 'auto' });
  }
  downloadExample(): void {
    download('moje_slovicka_priklad.json', { version: 1, cards: [{ word: 'kárkou', lemma: 'kárka', translation: 'тележкой', context: 'Šel tam se svojí kárkou.', gender: 'ta', partOfSpeech: 'podstatné jméno', book: 'Gump – jsme dvojka' }] });
  }
}
