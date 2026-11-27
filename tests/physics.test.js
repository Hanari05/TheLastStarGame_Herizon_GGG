import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/config.js';
import { Block } from '../js/block.js';
import { Camera } from '../js/camera.js';
import { MemoryStar, StarManager } from '../js/stars.js';
import { ItemManager, FloatingItem } from '../js/items.js';
import { Whirlwind, StormSystem, HazardManager } from '../js/hazards.js';
import { ASSETS, assetLoader } from '../js/assets.js';
import { ParallaxBackground } from '../js/background.js';
import { environment } from './helpers.js';

describe('physics', () => {
let env;
beforeEach(() => { env = environment(); });
afterEach(() => env.restore());
function star(x, y) { const result = new MemoryStar(y, 1); result.x = x; result.pulse = 0; result.previousY = y; return result; }

test('every centered configured width pair can earn the full ten points', () => {
  for (const level of Object.values(CONFIG.LEVELS)) for (const a of level.blockVariations) for (const b of level.blockVariations) {
    const base = new Block(225 - a.width / 2, 500, a.width, a.height, a.color, true);
    const falling = new Block(225, 0, b.width, b.height, b.color);
    falling.x = 225 - b.width / 2;
    falling.y = 500 - b.height;
    falling.drop();
    const result = falling.checkLanding(base);
    assert.equal(result.score, 10, `${a.width} -> ${b.width}`);
    assert.equal(result.ratio, 1);
  }
});

test('normalized scoring preserves the minimum physical support requirement', () => {
  const base = new Block(215, 500, 20, 40, 'grey', true);
  const block = new Block(225, 0, 140, 40, 'blue');
  block.y = 460;
  block.drop();
  assert.equal(block.checkLanding(base).success, false);
});

test('poor alignment still receives fewer points and a complete miss fails', () => {
  const base = new Block(150, 500, 150, 40, 'grey', true);
  for (const [x, score] of [[157.5, 10], [180, 8], [210, 6], [240, 4], [262.5, 2], [270, 0]]) {
    const block = new Block(225, 0, 150, 40, 'blue');
    block.x = x; block.y = 460; block.drop();
    assert.equal(block.checkLanding(base).score, score, `x=${x}`);
  }
});

for (const dt of [1 / 144, 1 / 60, 1 / 30, 0.1]) {
  test(`stars are collected along the full falling path at dt=${dt}`, () => {
    const stars = new StarManager(); stars.stars = [star(225, 532)];
    const block = new Block(225, 0, 120, 40, 'blue');
    block.y = 460; block.drop();
    while (block.y < 700) {
      const previous = { x: block.x, y: block.y };
      stars.update(dt); block.update(dt); stars.checkCollision(block, previous);
    }
    assert.equal(stars.collectedCount, 1);
    assert.equal(stars.checkCollision(block), 0);
  });
}

test('one delayed frame can collect multiple stars without missing any', () => {
  const manager = new StarManager(); manager.stars = [star(225, 500), star(225, 520), star(225, 540)];
  const block = new Block(225, 0, 120, 40, 'blue'); block.y = 460; block.drop();
  const previous = { x: block.x, y: block.y }; block.update(.1);
  assert.equal(manager.checkCollision(block, previous), 3);
  assert.equal(manager.collectedCount, 3);
});

test('sweeping does not award stars outside a diagonal trajectory', () => {
  const manager = new StarManager(); manager.stars = [star(120, 10)];
  const block = { x: 100, y: 100, width: 10, height: 10 };
  assert.equal(manager.checkCollision(block, { x: 0, y: 0 }), 0);
});

test('the visible star radius and bobbing position are used for collision', () => {
  const manager = new StarManager(); const s = star(170, 530); s.pulse = Math.PI / 2; s.previousY = s.renderY; manager.stars = [s];
  assert.equal(manager.checkCollision({ x: 180, y: 530, width: 100, height: 40 }), 1);
});

test('background always repaints and covers the viewport at any camera position', () => {
  const img = assetLoader.getImage(ASSETS.BACKGROUNDS.map1); img.isLoaded = true;
  const background = new ParallaxBackground();
  for (const y of [300, 0, -300, -5000]) {
    env.calls.length = 0; background.render(env.ctx, { y }, 1, 10);
    assert.deepEqual(env.calls[0], ['fillRect', 0, 0, 450, 800]);
    const draw = env.calls.find(call => call[0] === 'drawImage');
    assert.ok(draw[3] <= 0);
    assert.ok(draw[3] + draw[5] >= 800);
    assert.ok(draw[4] >= 450);
  }
  img.isLoaded = false; env.calls.length = 0; background.render(env.ctx, { y: -300 }, 2, 10);
  assert.deepEqual(env.calls[0], ['fillRect', 0, 0, 450, 800]);
});

test('camera follows the same trajectory after one second at 30 and 144 FPS', () => {
  const a = new Camera(), b = new Camera();
  for (let n = 0; n < 30; n++) a.update(0, 1 / 30);
  for (let n = 0; n < 144; n++) b.update(0, 1 / 144);
  assert.ok(Math.abs(a.y - b.y) < 1e-8);
});

test('wind affects falling blocks and leaves swinging blocks on their arc', () => {
  const storm = new StormSystem(); storm.wind = 100; storm.windTarget = 100; storm.windTimer = 10;
  const block = new Block(225, 0, 120, 40, 'blue');
  const start = block.x; storm.update(1 / 60, block); assert.equal(block.x, start);
  block.drop(); storm.update(1 / 60, block); assert.ok(block.x > start);
});

test('whirlwind only pulls nearby falling blocks and storm state resets', () => {
  const wind = new Whirlwind(600); const block = new Block(225, 0, 120, 40, 'blue');
  block.x = 145; block.y = -10000; block.drop(); wind.applyForce(block, 1 / 60); assert.equal(block.x, 145);
  block.y = 580; wind.applyForce(block, 1 / 60); assert.ok(block.x > 145);
  const hazards = new HazardManager(); hazards.storm.wind = 123; hazards.setupLevel(3, 740);
  assert.equal(hazards.storm.wind, 0); assert.equal(hazards.storm.windTimer, 0);
});

test('changing item selection consumes only the item actually used', () => {
  const manager = new ItemManager(); manager.selectType('green'); manager.selectType('neon');
  assert.deepEqual(manager.inventory, { green: 1, neon: 1 });
  assert.equal(manager.consumeNextType(), 'neon');
  assert.deepEqual(manager.inventory, { green: 1, neon: 0 });
  assert.equal(manager.consumeNextType(), 'normal');
  manager.selectType('green'); manager.selectType('normal'); manager.consumeNextType();
  assert.equal(manager.inventory.green, 1);
});

test('item spawning is once per milestone and item pickup also uses swept collision', () => {
  const manager = new ItemManager(); manager.spawnItemIfEligible(3, 700); manager.spawnItemIfEligible(3, 700);
  assert.equal(manager.floatingItems.length, 1);
  const item = new FloatingItem(225, 532, 'green'); item.bobAngle = 0; item.previousY = 532;
  manager.floatingItems = [item];
  assert.equal(manager.checkBlockCollision({ x: 165, y: 558, width: 120, height: 40 }, { x: 165, y: 460 }), 'green');
  assert.equal(manager.inventory.green, 2);
  manager.reset(); manager.spawnItemIfEligible(3, 700); assert.equal(manager.floatingItems.length, 1);
});
});
