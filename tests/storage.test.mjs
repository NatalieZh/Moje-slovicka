import assert from 'node:assert/strict';
import test from 'node:test';
import { LocalStorageRepository, VOCABULARY_KEY, LEGACY_KEY } from '../dist/js/infrastructure/local-storage-repository.js';
import { VocabularySession } from '../dist/js/application/vocabulary-session.js';
import { openSnapshot } from '../dist/js/domain/snapshot.js';
import { vocabulary } from './fixtures/vocabulary.mjs';

class MemoryStorage {
  values = new Map();
  writes = [];
  failRead = false;
  failWrite = false;
  getItem(key) {
    if (this.failRead) throw new Error('Storage access denied');
    return this.values.get(key) ?? null;
  }
  setItem(key, value) {
    if (this.failWrite) throw new Error('Quota exceeded');
    this.writes.push({ key, value });
    this.values.set(key, value);
  }
}

function setup() {
  const storage = new MemoryStorage();
  const samples = [{ word: 'test', translation: 'тест', context: 'A test.' }];
  let id = 0;
  const repository = new LocalStorageRepository(storage, samples, () => `generated-${++id}`);
  return { storage, repository };
}

test('valid load preserves IDs, extra fields and mismatched historical counts without writes', async () => {
  const { storage, repository } = setup();
  const original = vocabulary();
  original.custom = { preserved: true };
  original.languages.cs.cards[0].custom = 'keep';
  storage.values.set(VOCABULARY_KEY, JSON.stringify(original));
  assert.deepEqual(await repository.load(), original);
  assert.equal(storage.writes.length, 0);
});

test('opening a legacy English selection supplies an empty Czech–Ukrainian dictionary without modifying stored data', async () => {
  const { storage, repository } = setup();
  const legacy = vocabulary();
  legacy.activeLanguage = 'en';
  legacy.languages.en.cards.push({ ...legacy.languages.cs.cards[0], id: 'en-card', word: 'kennel' });
  storage.values.set(VOCABULARY_KEY, JSON.stringify(legacy));
  const opened = openSnapshot(await repository.load());
  assert.equal(opened.activeLanguage, 'cs');
  assert.deepEqual(opened.languages, { ...legacy.languages, 'cs-uk': { cards: [], books: [] } });
  assert.deepEqual(await repository.load(), legacy);
  assert.equal(storage.writes.length, 0);
});

const invalid = [
  ['broken JSON', '{broken'],
  ['null', 'null'],
  ['empty object', '{}'],
  ['unsupported version', JSON.stringify({ ...vocabulary(), version: 3 })],
  ['invalid active language', JSON.stringify({ ...vocabulary(), activeLanguage: 'de' })],
  ['selected Ukrainian dictionary is missing', JSON.stringify({ ...vocabulary(), activeLanguage: 'cs-uk' })],
  ['Ukrainian data is invalid', JSON.stringify({ ...vocabulary(), languages: { ...vocabulary().languages, 'cs-uk': null } })],
  ['cards are not an array', JSON.stringify({ ...vocabulary(), languages: { cs: { cards: {} }, en: { cards: [] } } })]
];
for (const [name, raw] of invalid) {
  test(`${name} is not replaced by legacy or sample data`, async () => {
    const { storage, repository } = setup();
    storage.values.set(VOCABULARY_KEY, raw);
    storage.values.set(LEGACY_KEY, JSON.stringify(vocabulary().languages.cs.cards));
    await assert.rejects(repository.load());
    assert.equal(storage.getItem(VOCABULARY_KEY), raw);
    assert.equal(repository.readOriginal(), raw);
    assert.equal(storage.writes.length, 0);
  });
}

test('a fresh store initializes samples once', async () => {
  const { storage, repository } = setup();
  const first = await repository.load();
  assert.equal(first.languages.cs.cards[0].id, 'generated-1');
  assert.deepEqual(await repository.load(), first);
  assert.equal(storage.writes.length, 1);
});

test('existing legacy compatibility preserves the old key and progress', async () => {
  const { storage, repository } = setup();
  const legacy = vocabulary().languages.cs.cards;
  legacy.push({ word: 'new', translation: 'новый', context: 'A new word.' });
  const raw = JSON.stringify(legacy);
  storage.values.set(LEGACY_KEY, raw);
  const result = await repository.load();
  assert.deepEqual(result.languages.cs.cards[0], legacy[0]);
  assert.equal(result.languages.cs.cards[1].id, 'generated-1');
  assert.equal(storage.getItem(LEGACY_KEY), raw);
});

test('invalid legacy data is not replaced by samples', async () => {
  for (const raw of ['null', '{}', '{broken', '[{"word":"test"}]']) {
    const { storage, repository } = setup();
    storage.values.set(LEGACY_KEY, raw);
    await assert.rejects(repository.load());
    assert.equal(storage.getItem(LEGACY_KEY), raw);
    assert.equal(storage.getItem(VOCABULARY_KEY), null);
    assert.equal(storage.writes.length, 0);
  }
});

test('inaccessible storage never triggers an initialization write', async () => {
  const { storage, repository } = setup();
  storage.failRead = true;
  await assert.rejects(repository.load(), /access denied/);
  assert.equal(storage.writes.length, 0);
});

test('invalid card, book and review structures cannot be saved over existing data', async () => {
  const corruptions = [
    data => { data.languages.cs.cards[0].word = ''; },
    data => { data.languages.cs.cards.push(structuredClone(data.languages.cs.cards[0])); },
    data => { data.languages.cs.cards[0].known = -1; },
    data => { data.languages.cs.cards[0].reviews = {}; },
    data => { data.languages.cs.cards[0].reviews[0].remembered = 'yes'; },
    data => { data.languages.cs.cards[0].reviews[0].time = 'not a date'; },
    data => { data.languages.cs.books[0].title = null; },
    data => { data.languages.cs.books = {}; }
  ];
  for (const corrupt of corruptions) {
    const { storage, repository } = setup();
    const raw = JSON.stringify(vocabulary());
    storage.values.set(VOCABULARY_KEY, raw);
    const next = vocabulary();
    corrupt(next);
    await assert.rejects(repository.save(next));
    assert.equal(storage.getItem(VOCABULARY_KEY), raw);
    assert.equal(storage.writes.length, 0);
  }
});

test('failed update is excluded from the next successful write', async () => {
  const { storage, repository } = setup();
  const original = vocabulary();
  storage.values.set(VOCABULARY_KEY, JSON.stringify(original));
  const session = new VocabularySession(repository, original);
  storage.failWrite = true;
  await assert.rejects(session.update(draft => { draft.languages.cs.cards[0].translation = 'unsaved'; }), /Quota/);
  storage.failWrite = false;
  const committed = await session.update(draft => { draft.activeLanguage = 'en'; });
  assert.equal(committed.languages.cs.cards[0].translation, original.languages.cs.cards[0].translation);
  assert.equal(JSON.parse(storage.getItem(VOCABULARY_KEY)).activeLanguage, 'en');
  assert.deepEqual(original, vocabulary());
});

test('queued updates derive from the last committed state, including after a failure', async () => {
  let call = 0;
  const saved = [];
  const repository = { async save(data) {
    await new Promise(resolve => setTimeout(resolve, 5));
    if (++call === 2) throw new Error('Second write failed');
    saved.push(structuredClone(data));
  } };
  const session = new VocabularySession(repository, vocabulary());
  const update = () => session.update(draft => { draft.languages.cs.cards[0].known++; });
  const results = await Promise.allSettled([update(), update(), update()]);
  assert.deepEqual(results.map(result => result.status), ['fulfilled', 'rejected', 'fulfilled']);
  assert.equal(saved.at(-1).languages.cs.cards[0].known, 6);
  assert.deepEqual(saved.at(-1).languages.cs.cards[0].reviews, vocabulary().languages.cs.cards[0].reviews);
});

test('failed restore does not leak into a later edit; successful restore retains exact content', async () => {
  const { storage, repository } = setup();
  const session = new VocabularySession(repository, vocabulary());
  const replacement = vocabulary();
  replacement.languages.cs.cards[0].id = 'restored-card';
  storage.failWrite = true;
  await assert.rejects(session.replace(replacement), /Quota/);
  storage.failWrite = false;
  const edited = await session.update(draft => { draft.activeLanguage = 'en'; });
  assert.equal(edited.languages.cs.cards[0].id, 'card-1');
  assert.deepEqual(await session.replace(replacement), replacement);
  assert.deepEqual(JSON.parse(storage.getItem(VOCABULARY_KEY)), replacement);
});
