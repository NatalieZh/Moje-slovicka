interface LanguageConfiguration {
  name: string;
  flag: string;
  locale: string;
  nounPart: RegExp;
  nounArticles: readonly string[];
}

export const learningLanguages = {
  cs: {
    name: 'Čeština',
    flag: '🇨🇿',
    locale: 'cs',
    nounPart: /podstatn|substantiv|\bnoun\b/,
    nounArticles: ['ten', 'ta', 'to']
  },
  en: {
    name: 'English',
    flag: '🇬🇧',
    locale: 'en',
    nounPart: /\bnoun\b/,
    nounArticles: [] as readonly string[]
  }
} satisfies Record<string, LanguageConfiguration>;

export type LearningLanguage = keyof typeof learningLanguages;
export const defaultLearningLanguage = 'cs' satisfies LearningLanguage;
export const learningLanguageIds = Object.keys(learningLanguages) as LearningLanguage[];

export function isLearningLanguage(value: unknown): value is LearningLanguage {
  return typeof value === 'string' && Object.hasOwn(learningLanguages, value);
}

export function nextLearningLanguage(current: LearningLanguage): LearningLanguage {
  const index = learningLanguageIds.indexOf(current);
  return learningLanguageIds[(index + 1) % learningLanguageIds.length];
}

export function dictionaryLabel(language: LearningLanguage): string {
  const { flag, name } = learningLanguages[language];
  return `${flag} ${name} ▾`;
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
