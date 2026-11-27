import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { StorageManager } from '../js/storage.js';
import { environment } from './helpers.js';

describe('storage', () => {
let env;
beforeEach(() => { env = environment(); });
afterEach(() => env.restore());

test('only three stars unlock the next valid map, independently of rank', () => {
  const store = new StorageManager();
  assert.equal(store.isLevelUnlocked(2), false);
  store.recordMapResult(1, 150, 'S', 2);
  assert.equal(store.isMapCompleted(1), true);
  assert.equal(store.isLevelUnlocked(2), false);
  store.recordMapResult(1, 70, 'C', 3);
  assert.equal(store.isLevelUnlocked(2), true);
  assert.equal(store.isLevelUnlocked(4), false);
  assert.equal(store.unlockLevel(0), false);
  assert.equal(store.unlockLevel(4), false);
  assert.equal(store.isLevelUnlocked('2'), false);
});

test('a weaker replay never replaces the best score or rank', () => {
  const store = new StorageManager();
  store.recordMapResult(1, 150, 'S', 3);
  store.recordMapResult(1, 100, 'B', 3);
  const reloaded = new StorageManager();
  assert.equal(reloaded.data.bestScores[1], 150);
  assert.equal(reloaded.data.bestRanks[1], 'S');
  assert.deepEqual(reloaded.data.completedLevels, [1]);
  assert.equal(reloaded.getContinueLevel(), 2);
});

for (const value of ['null', '{}', '[]', '42', '{invalid', '{"unlockedLevels":null,"bestScores":[],"bestRanks":false}']) {
  test(`malformed/partial save recovers: ${value}`, () => {
    env.data.set('THE_LAST_STAR_DATA_V2', value);
    const store = new StorageManager();
    assert.deepEqual(store.data.unlockedLevels, [1]);
    assert.equal(store.recordMapResult(1, 100, 'B', 3), true);
    assert.equal(new StorageManager().isLevelUnlocked(2), true);
  });
}

test('legacy completed maps repair an overwritten rank and invalid IDs are filtered', () => {
  env.data.set('THE_LAST_STAR_DATA_V2', JSON.stringify({
    unlockedLevels: [1, 2, 2, 0, 4, '3'], completedLevels: [1, 99],
    bestScores: { 1: 150, 2: -10, 3: 'invalid' }, bestRanks: { 1: 'B', 2: 'invalid' }, introSeen: true
  }));
  const store = new StorageManager();
  assert.deepEqual(store.data.unlockedLevels, [1, 2]);
  assert.equal(store.data.bestRanks[1], 'S');
  assert.equal(store.data.bestRanks[2], '-');
  assert.equal(store.data.bestScores[2], 0);
  assert.equal(store.data.introSeen, true);
});

test('storage denied by the browser still permits in-memory progression', () => {
  globalThis.localStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const store = new StorageManager();
  assert.equal(store.recordMapResult(1, 150, 'S', 3), false);
  assert.equal(store.isLevelUnlocked(2), true);
  assert.equal(store.isMapCompleted(1), true);
});

test('invalid results cannot corrupt progress', () => {
  const store = new StorageManager();
  for (const result of [[4, 100, 'S', 3], [1, NaN, 'S', 3], [1, -1, 'S', 3], [1, 100, '?', 3], [1, 100, 'S', 4]]) {
    assert.equal(store.recordMapResult(...result), false);
  }
  assert.deepEqual(store.data.unlockedLevels, [1]);
  assert.equal(store.data.bestScores[1], 0);
});
});
