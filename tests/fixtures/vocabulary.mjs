export function vocabulary() {
  return {
    version: 2,
    activeLanguage: 'cs',
    languages: {
      cs: {
        books: [{ id: 'book-1', title: 'Testovací kniha', author: '', cover: '' }],
        cards: [{
          id: 'card-1', word: 'kotce', lemma: 'kotec', gender: 'ten',
          partOfSpeech: 'podstatné jméno', translation: 'вольера',
          context: 'Pes vyšel z kotce.', book: 'Testovací kniha', image: '', note: '',
          known: 4, missed: 2,
          reviews: [{ time: '2026-01-01T12:00:00.000Z', remembered: true }]
        }]
      },
      en: { cards: [], books: [] }
    }
  };
}
