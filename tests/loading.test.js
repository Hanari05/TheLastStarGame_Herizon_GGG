import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SafeAssetLoader } from '../js/asset-loader.js';
import { ASSETS, assetLoader, levelImages, soundManager } from '../js/assets.js';
import { Game } from '../js/game.js';
import { environment } from './helpers.js';

describe('asset preparation', () => {
  let env;
  beforeEach(() => { env = environment(); });
  afterEach(() => env.restore());
  function coldImages() {
    globalThis.Image = class { complete = false; naturalWidth = 804; naturalHeight = 4096; };
    assetLoader.images.clear(); assetLoader.pending.clear();
  }
  async function completeLevel(level) {
    for (const src of levelImages(level)) await assetLoader.getImage(src).onload();
  }

  test('download and decode are shared, and progress counts each image once', async () => {
    coldImages();
    const loader = new SafeAssetLoader(), progress = [];
    const image = loader.getImage('art.webp');
    assert.equal(loader.getImage('art.webp'), image);
    let decoded;
    image.decode = () => new Promise(resolve => { decoded = resolve; });
    const loading = loader.preload(['art.webp', 'art.webp'], { onProgress: (...values) => progress.push(values) });
    const onload = image.onload();
    assert.equal(loader.ready(['art.webp']), false);
    decoded(); await onload; await loading;
    assert.equal(loader.ready(['art.webp']), true);
    assert.deepEqual(progress, [[0, 1], [1, 1]]);
  });

  test('failed images can be retried without reloading successful images', async () => {
    coldImages();
    const loader = new SafeAssetLoader();
    const loading = loader.preload(['ok.webp', 'bad.webp']);
    const ok = loader.getImage('ok.webp'), bad = loader.getImage('bad.webp');
    await ok.onload(); bad.onerror();
    await assert.rejects(loading, /Image unavailable/);
    const retry = loader.preload(['ok.webp', 'bad.webp']);
    assert.equal(loader.getImage('ok.webp'), ok);
    assert.notEqual(loader.getImage('bad.webp'), bad);
    await loader.getImage('bad.webp').onload(); await retry;
  });

  test('a stalled download times out instead of leaving preparation pending forever', async () => {
    coldImages();
    const loader = new SafeAssetLoader();
    const loading = loader.preload(['slow.webp'], { timeout: 15 });
    const timer = [...env.timers.values()].find(timer => timer.ms === 15);
    timer.fn();
    await assert.rejects(loading, /Image unavailable/);
    assert.equal(env.timers.size, 0);
  });

  test('a cold map accepts no drops until all three essential images are ready', async () => {
    const game = new Game(env.canvas); coldImages();
    assert.equal(game.startLevel(1), true);
    assert.equal(game.state, 'loading');
    game.dropBlock(); game.update(1);
    assert.equal(game.floor, 0); assert.equal(game.currentBlock, null);
    await assetLoader.getImage(ASSETS.BACKGROUNDS.map1).onload();
    assert.equal(game.state, 'loading');
    await completeLevel(1); await game.levelLoading;
    assert.equal(game.state, 'playing'); assert.ok(game.currentBlock);
    assert.equal(game.floor, 0); assert.equal(game.lives, 3);
    assert.equal(game.ui.loadingScreen.classList.contains('hidden'), true);
  });

  test('returning to the menu cancels a pending map transition', async () => {
    const game = new Game(env.canvas); coldImages(); game.startLevel(1);
    const pending = game.levelLoading;
    game.ui.btnCancelLoad.click();
    await completeLevel(1); await pending;
    assert.equal(game.state, 'start'); assert.equal(game.currentBlock, null);
  });

  test('a slower earlier map cannot replace a newer selected map', async () => {
    const game = new Game(env.canvas); game.storage.unlockLevel(2); coldImages();
    game.startLevel(1); const first = game.levelLoading;
    game.startLevel(2); const second = game.levelLoading;
    await completeLevel(2); await second;
    await completeLevel(1); await first;
    assert.equal(game.currentLevel, 2); assert.equal(game.state, 'playing');
  });

  test('failed preparation offers retry and never starts incomplete gameplay', async () => {
    const game = new Game(env.canvas); coldImages(); game.startLevel(1);
    const failed = assetLoader.getImage(ASSETS.BACKGROUNDS.map1);
    failed.onerror(); await game.levelLoading;
    assert.equal(game.state, 'loading');
    assert.equal(game.ui.btnRetryLoad.classList.contains('hidden'), false);
    game.ui.btnRetryLoad.click();
    assert.notEqual(assetLoader.getImage(ASSETS.BACKGROUNDS.map1), failed);
    await completeLevel(1); await game.levelLoading;
    assert.equal(game.state, 'playing');
  });

  test('a map finishing preparation in a hidden tab starts paused', async () => {
    const game = new Game(env.canvas); coldImages(); game.startLevel(1);
    env.document.hidden = true;
    await completeLevel(1); await game.levelLoading;
    assert.equal(game.state, 'paused'); assert.equal(game.floor, 0);
  });

  test('the opening avoids starting map downloads before the first interaction', () => {
    const game = new Game(env.canvas, { initialScene: 'intro' });
    game.showIntro(); game.render();
    assert.equal(game.state, 'intro');
    assert.equal(assetLoader.images.has(ASSETS.BACKGROUNDS.map1), false);
    assert.equal(soundManager.musicData.size, 0);
  });

  test('runtime copies retain original dimensions and exact block contact profiles', () => {
    const records = JSON.parse(readFileSync(new URL('../tools/asset-sizes.json', import.meta.url)));
    for (const record of records) {
      const runtime = readFileSync(new URL(`../${record.runtime}`, import.meta.url));
      assert.ok(runtime.length < record.before);
      if (record.source) {
        const original = readFileSync(new URL(`../${record.source}`, import.meta.url));
        assert.equal(original.readUInt32BE(16), record.width);
        assert.equal(original.readUInt32BE(20), record.height);
      }
    }
    for (const src of Object.values(ASSETS.BLOCKS)) {
      assert.equal(ASSETS.SPRITE_BOUNDS[src], ASSETS.SPRITE_BOUNDS[src.replace(/\.webp$/, '.png')]);
      assert.equal(records.find(record => record.runtime === src).lossless, true);
    }
  });
});
