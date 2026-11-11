import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';
import { dictionaryBase, dictionaryHead, isNoun } from '../dist/js/domain/card-display.js';

import { dictionarySubline } from '../dist/js/ui/screens/dictionary.js';

// Compare extracted rules with the immutable prototype, rather than duplicating them.
const html = await readFile(new URL('../moje_slovicka_v04_18.html', import.meta.url), 'utf8');
const rules = html.match(/function isNoun\(c\)[\s\S]*?(?=const czechSort=)/)?.[0];
assert.ok(rules, 'v0.4.18 dictionary rules must be present');
const baseline = vm.createContext({});
vm.runInContext(rules, baseline);

const cards = [
  { word: 'kotce', lemma: 'kotec', gender: 'ten', partOfSpeech: 'podstatné jméno' },
  { word: 'židli', lemma: 'židle', gender: 'ta' },
  { word: 'se nedal', lemma: 'nedat se', partOfSpeech: 'sloveso' },
  { word: 'kotce', partOfSpeech: 'podstatné jméno' },
  { word: 'kbelík', lemma: 'kbelík', gender: 'ten' },
  { word: '  Word  ', lemma: 'word' },
  { word: 'povzdechla si', lemma: 'povzdechnout si' },
  {}
];

for (const card of cards) {
  test(`display matches v0.4.18: ${card.word || 'empty'}`, () => {
    for (const [name, extracted] of Object.entries({ isNoun, dictionaryBase, dictionaryHead, dictionarySubline })) {
      assert.equal(extracted(card, 'cs'), baseline[name](card), name);
    }
  });
}
