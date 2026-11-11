import { defaultLearningLanguage, learningLanguages, type LearningLanguage } from './learning-languages.js';

export interface DisplayCard {
  word?: string;
  lemma?: string;
  gender?: string;
  partOfSpeech?: string;
}

export function isNoun(card: DisplayCard, language: LearningLanguage = defaultLearningLanguage): boolean {
  const { locale, nounPart, nounArticles } = learningLanguages[language];
  const part = (card.partOfSpeech || '').trim().toLocaleLowerCase(locale);
  return nounPart.test(part) ||
    (nounArticles.includes((card.gender || '').toLocaleLowerCase(locale)) && !!(card.lemma || '').trim());
}

export function dictionaryBase(card: DisplayCard, language: LearningLanguage = defaultLearningLanguage): string {
  return isNoun(card, language)
    ? (card.lemma || card.word || '').trim()
    : (card.word || '').trim();
}

export function dictionaryHead(card: DisplayCard, language: LearningLanguage = defaultLearningLanguage): string {
  const base = dictionaryBase(card, language);
  if (!isNoun(card, language)) return base;
  const { locale, nounArticles } = learningLanguages[language];
  const gender = (card.gender || '').trim().toLocaleLowerCase(locale);
  return nounArticles.includes(gender) ? gender + ' ' + base : base;
}

export function dictionaryDetail(card: DisplayCard, language: LearningLanguage = defaultLearningLanguage): { kind: 'source' | 'lemma'; value: string } | undefined {
  const word = (card.word || '').trim();
  const lemma = (card.lemma || '').trim();
  const { locale } = learningLanguages[language];
  if (!lemma || word.toLocaleLowerCase(locale) === lemma.toLocaleLowerCase(locale)) return;
  return isNoun(card, language) ? { kind: 'source', value: word } : { kind: 'lemma', value: lemma };
}
