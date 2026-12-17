interface LanguageConfiguration {
  pair: string;
  locale: 'cs' | 'en';
  translation: 'ru' | 'uk';
  nounPart: RegExp;
  nounArticles: readonly string[];
}

const czech = {
  locale: 'cs',
  nounPart: /podstatn|substantiv|\bnoun\b/,
  nounArticles: ['ten', 'ta', 'to'] as readonly string[]
} as const;

// Keys identify stored collections. Pair IDs identify the dictionary in files and UI.
export const learningLanguages = {
  cs: { ...czech, pair: 'cs-ru', translation: 'ru' },
  'cs-uk': { ...czech, pair: 'cs-uk', translation: 'uk' },
  en: {
    pair: 'en-ru',
    locale: 'en',
    translation: 'ru',
    nounPart: /\bnoun\b/,
    nounArticles: [] as readonly string[]
  }
} as const satisfies Record<string, LanguageConfiguration>;

export type LearningLanguage = keyof typeof learningLanguages;
export type DictionaryPair = (typeof learningLanguages)[LearningLanguage]['pair'];
export const defaultLearningLanguage = 'cs' satisfies LearningLanguage;
export const learningLanguageIds = Object.keys(learningLanguages) as LearningLanguage[];
export const selectableLearningLanguages = ['cs', 'cs-uk'] as const satisfies readonly LearningLanguage[];

export function isLearningLanguage(value: unknown): value is LearningLanguage {
  return typeof value === 'string' && Object.hasOwn(learningLanguages, value);
}

export function dictionaryLanguageForPair(pair: unknown): LearningLanguage | undefined {
  return learningLanguageIds.find(language => learningLanguages[language].pair === pair);
}

export function hasReverseStudy(language: LearningLanguage): boolean {
  return learningLanguages[language].locale === 'cs';
}

const collators = new Map<LearningLanguage, Intl.Collator>();

export function dictionaryCollator(language: LearningLanguage): Intl.Collator {
  let collator = collators.get(language);
  if (!collator) {
    collator = new Intl.Collator(learningLanguages[language].locale, { sensitivity: 'base', numeric: true });
    collators.set(language, collator);
  }
  return collator;
}
