import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRAW_WORDS, normalizeGuess } from './drawWords';

test('guesses ignore accents, case, spacing and punctuation', () => {
  assert.equal(normalizeGuess(' Đèn  LỒNG! '), 'denlong');
  assert.equal(normalizeGuess('đèn lồng'.normalize('NFD')), 'denlong');
  assert.notEqual(normalizeGuess('con mèo'), normalizeGuess('con heo'));
});

test('every word is unique and guessable', () => {
  const keys = DRAW_WORDS.map(normalizeGuess);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.every(Boolean));
});
