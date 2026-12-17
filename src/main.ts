import { LocalStorageRepository } from './infrastructure/local-storage-repository.js';
import { InterfaceLanguagePreference } from './infrastructure/interface-language-preference.js';
import { LocalThemePreference } from './infrastructure/theme-preference.js';
import { VocabularyApplication } from './application/vocabulary-application.js';
import { mountApp } from './ui/app.js';

const sample = [{word:'rozpačitě',lemma:'rozpačitý',translation:'смущённо, неловко',context:'Zůstala stát a rozpačitě se usmála.',partOfSpeech:'příslovce',book:'Примеры из чтения',note:'Наречие от rozpačitý.'},{word:'na židli',lemma:'židle',gender:'ta',translation:'на стул',context:'Posadila se na starou židli u okna.',partOfSpeech:'podstatné jméno',book:'Примеры из чтения'},{word:'povzdechla si',lemma:'povzdechnout si',translation:'вздохнула',context:'Tiše si povzdechla a zavřela knihu.',book:'Примеры из чтения'}];
const createId = (): string => globalThis.crypto?.randomUUID?.() || ('card-' + Date.now() + '-' + Math.random().toString(36).slice(2));
// Browser storage is connected only at the composition root.
const storage = {
  getItem: (key: string): string | null => localStorage.getItem(key),
  setItem: (key: string, value: string): void => localStorage.setItem(key, value)
};
mountApp(
  new VocabularyApplication(new LocalStorageRepository(storage, sample, createId), createId),
  new LocalThemePreference(storage),
  new InterfaceLanguagePreference(storage)
);
