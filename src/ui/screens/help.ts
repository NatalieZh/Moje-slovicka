import { learningLanguages } from '../../domain/learning-languages.js';
import type { UiContext } from '../context.js';
import { download } from '../dom.js';
export class HelpScreen {
  constructor(private readonly ui: UiContext) {}
  showImportHelp(): void {
    this.ui.navigate('help');
    document.getElementById('importHelp')?.scrollIntoView({ block: 'start', behavior: 'auto' });
  }
  downloadExample(): void {
    const { pair, translation } = learningLanguages[this.ui.snapshot().activeLanguage];
    download('moje_slovicka_priklad.json', { version: 1, dictionaryPair: pair, cards: [{ word: 'kárkou', lemma: 'kárka', translation: translation === 'uk' ? 'візком' : 'тележкой', context: 'Šel tam se svojí kárkou.', gender: 'ta', partOfSpeech: 'podstatné jméno', book: 'Gump – jsme dvojka' }] });
  }
}
