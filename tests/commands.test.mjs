import assert from 'node:assert/strict';
import test from 'node:test';
import { VocabularyApplication } from '../dist/js/application/vocabulary-application.js';
import { vocabulary } from './fixtures/vocabulary.mjs';

function setup() {
  const repository = {
    data: vocabulary(), fail: false,
    async load() { return structuredClone(this.data); },
    async save(snapshot) { if (this.fail) throw new Error('Synthetic failure'); this.data = structuredClone(snapshot); },
    readOriginal() { return JSON.stringify(this.data); }
  };
  let id = 0;
  const app = new VocabularyApplication(repository, () => `new-${++id}`);
  return { app, repository };
}

test('card and book edits preserve identity, extra fields and independent counters/history', async () => {
  const { app, repository } = setup();
  repository.data.languages.cs.cards[0].custom = { preserved: true };
  repository.data.languages.cs.books[0].custom = 'book metadata';
  await app.load();
  const original = structuredClone(app.snapshot.languages.cs.cards[0]);
  const book = structuredClone(app.snapshot.languages.cs.books[0]);
  await app.commit(() => app.commands.saveCard('cs', original.id, {
    word: original.word, translation: 'changed', context: original.context
  }));
  await app.commit(() => app.commands.saveBook('cs', { old: book.title, title: 'Renamed', author: 'Author', cover: null }));
  assert.deepEqual(app.snapshot.languages.cs.cards[0], { ...original, translation: 'changed', book: 'Renamed' });
  assert.deepEqual(app.snapshot.languages.cs.books[0], { ...book, title: 'Renamed', author: 'Author' });
  await app.commit(() => app.commands.recordReview('cs', original.id, false));
  const reviewed = app.snapshot.languages.cs.cards[0];
  assert.equal(reviewed.known, original.known);
  assert.equal(reviewed.missed, original.missed + 1);
  assert.deepEqual(reviewed.reviews.slice(0, -1), original.reviews);
  assert.equal(reviewed.reviews.at(-1).remembered, false);
  assert.ok(Number.isFinite(Date.parse(reviewed.reviews.at(-1).time)));
});

test('failed commands keep committed state and later writes use the last successful data', async () => {
  const { app, repository } = setup(); await app.load();
  const stored = structuredClone(repository.data);
  const original = structuredClone(app.snapshot), card = original.languages.cs.cards[0];
  repository.fail = true;
  await assert.rejects(app.commit(() => app.commands.deleteCard('cs', card.id)), /Synthetic failure/);
  await assert.rejects(app.commit(() => app.commands.saveBook('cs', { old: card.book, title: 'Unsaved', author: '', cover: null })), /Synthetic failure/);
  await assert.rejects(app.commit(() => app.commands.recordReview('cs', card.id, true)), /Synthetic failure/);
  assert.deepEqual(app.snapshot, original); assert.deepEqual(repository.data, stored);
  repository.fail = false;
  await app.commit(() => app.commands.changeLanguage('en'));
  assert.deepEqual(app.snapshot, { ...original, activeLanguage: 'en' });
});

test('create, cover removal and delete affect only the requested records', async () => {
  const { app, repository } = setup();
  repository.data.languages.cs.books[0].cover = 'data:image/png;base64,test';
  await app.load(); const original = structuredClone(app.snapshot);
  await app.commit(() => app.commands.saveCard('en', '', { word: 'new', translation: 'новое', context: 'New card.' }));
  const created = app.snapshot.languages.en.cards[0];
  assert.equal(created.id, 'new-1'); assert.deepEqual(created.reviews, []); assert.equal(created.known, 0); assert.equal(created.missed, 0);
  await app.commit(() => app.commands.removeCover('cs', original.languages.cs.books[0].id));
  assert.equal(app.snapshot.languages.cs.books[0].cover, '');
  assert.deepEqual(app.snapshot.languages.cs.cards, original.languages.cs.cards);
  await app.commit(() => app.commands.deleteCard('en', created.id));
  assert.deepEqual(app.snapshot.languages.en.cards, []);
});
