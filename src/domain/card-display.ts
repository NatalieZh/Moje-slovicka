export interface DisplayCard {
  word?: string;
  lemma?: string;
  gender?: string;
  partOfSpeech?: string;
}

export function isNoun(card: DisplayCard): boolean {
  const part = (card.partOfSpeech || '').trim().toLocaleLowerCase('cs');
  return /podstatn|substantiv|\bnoun\b/.test(part) ||
    (['ten', 'ta', 'to'].includes((card.gender || '').toLocaleLowerCase('cs')) &&
      !!(card.lemma || '').trim());
}

export function dictionaryBase(card: DisplayCard): string {
  return isNoun(card)
    ? (card.lemma || card.word || '').trim()
    : (card.word || '').trim();
}

export function dictionaryHead(card: DisplayCard): string {
  if (!isNoun(card)) return dictionaryBase(card);
  const gender = (card.gender || '').trim().toLocaleLowerCase('cs');
  return (['ten', 'ta', 'to'].includes(gender) ? gender + ' ' : '') + dictionaryBase(card);
}

export function dictionarySubline(card: DisplayCard): string {
  const word = (card.word || '').trim();
  const lemma = (card.lemma || '').trim();
  if (!lemma || word.toLocaleLowerCase('cs') === lemma.toLocaleLowerCase('cs')) return '';
  return isNoun(card) ? 'В книге: ' + word : 'Начальная форма: ' + lemma;
}
