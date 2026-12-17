import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCardFile } from '../dist/js/application/card-files.js';
import { createImportPreview, defaultChoice, bulkChoices, applyImportPlan } from '../dist/js/application/import-plan.js';
import { VocabularyApplication } from '../dist/js/application/vocabulary-application.js';
import { vocabulary } from './fixtures/vocabulary.mjs';
const incoming = overrides => ({ word: 'kotce', translation: 'новый перевод', context: 'Pes vyšel z kotce.', ...overrides });
const preview = (snapshot, cards, language = 'cs') => createImportPreview(parseCardFile({ version: 1, cards }), language, snapshot);

test('version 1 and legacy arrays preserve omission, empty values and whitespace without importing progress', () => {
  for (const wrap of [cards => ({ version: 1, cards }), cards => cards]) {
    const data = parseCardFile(wrap([incoming({ note: '', word: ' kotce ', id: 'foreign', known: 999, reviews: [] })])).cards[0];
    assert.equal(data.word, ' kotce '); assert.equal(data.note, '');
    for (const field of ['image', 'lemma', 'book', 'id', 'known', 'reviews']) assert.equal(Object.hasOwn(data, field), false);
  }
});

for (const [name, value] of [
  ['unsupported version', { version: 2, cards: [incoming()] }],
  ['missing version', { cards: [incoming()] }],
  ['string version', { version: '1', cards: [incoming()] }],
  ['missing cards', { version: 1 }],
  ['invalid language', { version: 1, language: 'de', cards: [incoming()] }],
  ['null root', null],
  ['array row', [[]]],
  ['invalid later row', [incoming(), incoming({ word: '' })]],
  ['wrong optional type', [incoming({ image: null })]],
  ['wrong optional number', [incoming({ note: 42 })]],
  ['missing required value', [incoming({ context: '   ' })]]
]) test(`invalid import is rejected in full: ${name}`, () => assert.throws(() => parseCardFile(value)));

test('partial updates retain all omitted content, identity, counters, history and extra fields', () => {
  const snapshot = vocabulary(), card = snapshot.languages.cs.cards[0];
  Object.assign(card, { image: 'https://example.test/image.webp', note: 'confirmed', custom: { keep: true } });
  const original = structuredClone(card), plan = preview(snapshot, [incoming()]);
  const counts = applyImportPlan(snapshot, plan, ['update:card-1'], () => 'unused');
  assert.deepEqual(counts, { created: 0, updated: 1, skipped: 0 });
  assert.deepEqual(card, { ...original, translation: 'новый перевод' });
  const clearing = preview(snapshot, [incoming({ image: '', note: '', lemma: '', book: '' })]);
  applyImportPlan(snapshot, clearing, ['update:card-1'], () => 'unused');
  assert.deepEqual(card, { ...original, translation: 'новый перевод', image: '', note: '', lemma: '', book: '' });
});

test('same lemma in different books and contexts requires explicit candidate selection', () => {
  const snapshot = vocabulary();
  snapshot.languages.cs.cards.push({ ...snapshot.languages.cs.cards[0], id: 'card-2', word: 'kotci', book: 'Other book', context: 'Pes je v kotci.' });
  const plan = preview(snapshot, [incoming({ word: 'kotcem', lemma: 'kotec', context: 'Šel za kotcem.', book: 'Third book' })]);
  assert.equal(plan.rows[0].exactId, undefined);
  assert.deepEqual(plan.rows[0].candidates.map(card => card.id), ['card-1', 'card-2']);
  assert.equal(defaultChoice(plan.rows[0]), 'skip'); assert.deepEqual(bulkChoices(plan, 'update'), ['skip']);
  const first = structuredClone(snapshot.languages.cs.cards[0]);
  applyImportPlan(snapshot, plan, ['update:card-2'], () => 'unused');
  assert.deepEqual(snapshot.languages.cs.cards[0], first);
  assert.equal(snapshot.languages.cs.cards[1].book, 'Third book');
});

test('exact matching uses book, and omitted book remains ambiguous across equal contexts', () => {
  const snapshot = vocabulary();
  snapshot.languages.cs.cards.push({ ...snapshot.languages.cs.cards[0], id: 'card-2', book: 'Other book' });
  const ambiguous = preview(snapshot, [incoming()]);
  assert.equal(ambiguous.rows[0].exactId, undefined); assert.deepEqual(bulkChoices(ambiguous, 'update'), ['skip']);
  const precise = preview(snapshot, [incoming({ book: 'Other book' })]);
  assert.equal(precise.rows[0].exactId, 'card-2'); assert.deepEqual(bulkChoices(precise, 'update'), ['update:card-2']);
  const wrongBook = preview(snapshot, [incoming({ book: 'Third book' })]);
  assert.equal(wrongBook.rows[0].exactId, undefined); assert.deepEqual(bulkChoices(wrongBook, 'update'), ['skip']);
});

test('batch repeats default to skip; bulk add is explicit and books distinguish examples', () => {
  const snapshot = vocabulary(), novel = incoming({ word: 'new', context: 'New context.', book: 'A' });
  const plan = preview(snapshot, [novel, { ...novel, translation: 'another' }, { ...novel, book: 'B' }]);
  assert.deepEqual(plan.rows.map(defaultChoice), ['add', 'skip', 'add']);
  assert.equal(plan.rows[1].repeatOf, 0); assert.equal(plan.rows[2].repeatOf, undefined);
  assert.deepEqual(bulkChoices(plan, 'update'), ['add', 'skip', 'add']);
  assert.deepEqual(bulkChoices(plan, 'add'), ['add', 'add', 'add']);
  assert.deepEqual(bulkChoices(plan, 'skip'), ['skip', 'skip', 'skip']);
  let id = 0; const counts = applyImportPlan(snapshot, plan, ['add', 'skip', 'add'], () => `new-${++id}`);
  assert.deepEqual(counts, { created: 2, updated: 0, skipped: 1 });
  assert.equal(snapshot.languages.cs.cards.length, 3);
});

test('bulk update prevents two rows updating one target; explicit conflicting updates fail before applying', () => {
  const snapshot = vocabulary(), original = structuredClone(snapshot);
  const plan = preview(snapshot, [incoming(), incoming({ book: 'Testovací kniha', translation: 'different' })]);
  assert.deepEqual(bulkChoices(plan, 'update'), ['update:card-1', 'skip']);
  assert.throws(() => applyImportPlan(snapshot, plan, ['update:card-1', 'update:card-1'], () => 'unused'), /Несколько строк/);
  assert.deepEqual(snapshot, original);
});

test('missing or invalid choices and non-candidate IDs fail without creating fallback cards', () => {
  for (const choices of [[], ['unknown'], ['update:missing']]) {
    const snapshot = vocabulary(), original = structuredClone(snapshot), plan = preview(snapshot, [incoming()]);
    assert.throws(() => applyImportPlan(snapshot, plan, choices, () => 'unused'));
    assert.deepEqual(snapshot, original);
  }
});

test('a preview stays bound to its dictionary and rejects a mismatched file language', () => {
  const snapshot = vocabulary();
  assert.throws(() => createImportPreview(parseCardFile({ version: 1, language: 'en', cards: [incoming()] }), 'cs', snapshot), /Язык файла/);
  const plan = preview(snapshot, [incoming()]); snapshot.activeLanguage = 'en';
  applyImportPlan(snapshot, plan, ['update:card-1'], () => 'unused');
  assert.equal(snapshot.languages.cs.cards[0].translation, 'новый перевод'); assert.deepEqual(snapshot.languages.en.cards, []);
});

test('v0.8 batches from the same Czech input import only into the declared dictionary', () => {
  const snapshot = vocabulary();
  snapshot.languages['cs-uk'] = { cards: [], books: [] };
  const czechCards = [
    { word: 'kotce', lemma: 'kotec', gender: 'ten', partOfSpeech: 'podstatné jméno', context: 'Pes vyběhl z kotce.' },
    { word: 'štrádoval', lemma: 'štrádovat', partOfSpeech: 'sloveso', context: 'Pak štrádoval po zahradě.' }
  ];
  const cases = [
    { pair: 'cs-ru', destination: 'cs', other: 'cs-uk', noun: 'вольер', verb: 'шагал', note: 'Разговорное слово, передаёт бодрую, уверенную походку.' },
    { pair: 'cs-uk', destination: 'cs-uk', other: 'cs', noun: 'вольєр', verb: 'крокував', note: 'Розмовне слово, підкреслює бадьору, впевнену ходу.' }
  ];
  for (const { pair, destination, other, noun, verb, note } of cases) {
    const common = { book: 'Ukázková stránka', image: '' };
    const cards = [
      { ...czechCards[0], ...common, translation: noun },
      { ...czechCards[1], ...common, translation: verb, note }
    ];
    const file = parseCardFile({ version: 1, dictionaryPair: pair, cards });
    assert.throws(() => createImportPreview(file, other, snapshot), /Язык файла/);
    const plan = createImportPreview(file, destination, snapshot);
    const otherBefore = structuredClone(snapshot.languages[other]);
    let index = 0;
    assert.deepEqual(applyImportPlan(snapshot, plan, ['add', 'add'], () => pair + '-' + ++index), {
      created: 2, updated: 0, skipped: 0
    });
    assert.deepEqual(snapshot.languages[other], otherBefore);
    for (const [index, card] of cards.entries()) {
      const saved = snapshot.languages[destination].cards.find(saved => saved.id === pair + '-' + (index + 1));
      assert.ok(saved);
      for (const [field, value] of Object.entries(card)) assert.equal(saved[field], value);
    }
  }
});

test('pair metadata accepts legacy aliases, rejects conflicts, and scopes matching and updates', () => {
  const cards = [incoming({ translation: 'вольєра' })];
  const snapshot = vocabulary();
  const original = structuredClone(snapshot.languages.cs);
  snapshot.languages['cs-uk'] = { cards: [{ ...original.cards[0], id: 'uk-1' }] };
  assert.equal(parseCardFile({ version: 1, cards, language: 'cs', dictionaryPair: 'cs-ru' }).dictionaryPair, 'cs-ru');
  assert.equal(parseCardFile({ version: 1, cards, language: 'en' }).dictionaryPair, 'en-ru');
  assert.throws(() => parseCardFile({ version: 1, cards, language: 'cs', dictionaryPair: 'cs-uk' }), /разные словари/);
  assert.throws(() => parseCardFile({ version: 1, cards, dictionaryPair: 'uk-cs' }), /dictionaryPair/);
  assert.throws(() => createImportPreview(parseCardFile(cards), 'cs-uk', snapshot), /dictionaryPair/);

  const file = parseCardFile({ version: 1, cards, dictionaryPair: 'cs-uk' });
  assert.throws(() => createImportPreview(file, 'cs', snapshot), /Чешский ↔ украинский/);
  const plan = createImportPreview(file, 'cs-uk', snapshot);
  assert.deepEqual(plan.rows[0].candidates.map(card => card.id), ['uk-1']);
  assert.throws(() => applyImportPlan(snapshot, plan, ['update:card-1'], () => 'unused'), /совпадение больше недоступно/);
  applyImportPlan(snapshot, plan, ['update:uk-1'], () => 'unused');
  assert.deepEqual(snapshot.languages.cs, original);
  assert.deepEqual(snapshot.languages['cs-uk'].cards[0], { ...original.cards[0], id: 'uk-1', translation: 'вольєра' });
});

test('a stale preview cannot overwrite edited/deleted/restored cards', () => {
  for (const change of [
    snapshot => { snapshot.languages.cs.cards[0].note = 'edited'; },
    snapshot => { snapshot.languages.cs.cards = []; },
    snapshot => { snapshot.languages.cs.cards[0].id = 'restored'; }
  ]) {
    const snapshot = vocabulary(), plan = preview(snapshot, [incoming()]); change(snapshot);
    const original = structuredClone(snapshot);
    assert.throws(() => applyImportPlan(snapshot, plan, ['update:card-1'], () => 'unused'), /Словарь изменился/);
    assert.deepEqual(snapshot, original);
  }
});

test('failed batch persistence keeps the preview reusable and excludes all changes until retry', async () => {
  const repository = {
    data: vocabulary(), fail: true,
    async load() { return structuredClone(this.data); },
    async save(snapshot) { if (this.fail) throw new Error('Quota failure'); this.data = structuredClone(snapshot); },
    readOriginal() { return JSON.stringify(this.data); }
  };
  const app = new VocabularyApplication(repository, () => 'created'); await app.load();
  const stored = structuredClone(repository.data);
  const original = structuredClone(app.snapshot), plan = preview(app.snapshot, [incoming(), incoming({ word: 'new', context: 'New.' })]);
  const choices = ['update:card-1', 'add'], counts = { created: 0, updated: 0, skipped: 0 };
  await assert.rejects(app.commit(() => app.commands.importCards(plan, choices, counts)), /Quota failure/);
  assert.deepEqual(app.snapshot, original); assert.deepEqual(repository.data, stored);
  repository.fail = false;
  await app.commit(() => app.commands.importCards(plan, choices, counts));
  assert.deepEqual(counts, { created: 1, updated: 1, skipped: 0 });
  assert.equal(app.snapshot.languages.cs.cards.length, 2);
  assert.deepEqual(app.snapshot.languages.cs.cards[0].reviews, original.languages.cs.cards[0].reviews);
});


test('explicit bulk update chooses a unique related card but respects book boundaries', () => {
  const snapshot = vocabulary();
  for (const book of [undefined, 'Testovací kniha']) {
    const fields = incoming({ word: 'kotci', lemma: 'kotec', context: 'Pes je v kotci.' });
    if (book !== undefined) fields.book = book;
    const plan = preview(snapshot, [fields]);
    assert.deepEqual(bulkChoices(plan, 'update'), ['update:card-1']);
    assert.equal(defaultChoice(plan.rows[0]), 'skip');
  }
  const foreign = preview(snapshot, [incoming({ lemma: 'kotec', context: 'Another example.', book: 'Other book' })]);
  assert.deepEqual(bulkChoices(foreign, 'update'), ['skip']);
});
