import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Block } from '../js/block.js';
import { Game } from '../js/game.js';
import { CONFIG } from '../js/config.js';
import { ASSETS, assetLoader } from '../js/assets.js';
import { ParallaxBackground } from '../js/background.js';
import { StarManager } from '../js/stars.js';
import { Seagull } from '../js/hazards.js';
import { environment } from './helpers.js';

describe('visible contact and suspension', () => {
  let env;
  beforeEach(() => { env = environment(); });
  afterEach(() => env.restore());

  for (const level of [1, 2, 3]) {
    test(`Map ${level}: all width pairs touch the silhouette and retain natural artwork proportions`, () => {
      const src = ASSETS.BLOCKS[`map${level}`];
      const profile = ASSETS.SPRITE_BOUNDS[src];
      for (const a of CONFIG.LEVELS[level].blockVariations) for (const b of CONFIG.LEVELS[level].blockVariations) {
        const base = new Block(225 - a.width / 2, 650, a.width, Block.heightForAsset(a.width, src, a.height), a.color, true, src);
        const block = new Block(225, 0, b.width, Block.heightForAsset(b.width, src, b.height), b.color, false, src);
        assert.ok(Math.abs(block.width / block.height - profile.width / profile.height) < 1e-9);
        const contact = block.getLandingY(base);
        block.y = contact - 1; block.drop(); assert.equal(block.checkLanding(base), null);
        block.y = contact + 3; assert.equal(block.checkLanding(base).score, 10);
        assert.ok(Math.abs(block.y - block.getLandingY(base)) < 1e-6);
        // Move away from the computed contact: a real positive gap must remain.
        block.y -= 2; assert.ok(block.getLandingY(base) - block.y > 1.99);
      }
    });

    test(`Map ${level}: rendered rope ends at the attachment at exactly its physical length`, () => {
      const src = ASSETS.BLOCKS[`map${level}`];
      const block = new Block(225, -8, 120, Block.heightForAsset(120, src, 40), 'blue', false, src);
      block.setSuspension(620, 0);
      for (const time of [0, .2, .8, 1.4, 2]) {
        block.swingTimer = time; block.calculateArcPosition();
        const end = block.attachment;
        assert.ok(Math.abs(Math.hypot(end.x - block.pivotX, end.y - block.pivotY) - block.ropeLength) < 1e-7);
        env.calls.length = 0; block.render(env.ctx, { y: -40, isVisible: () => true });
        const line = env.calls.find(call => call[0] === 'lineTo');
        assert.ok(Math.abs(line[1] - end.x) < 1e-7);
        assert.ok(Math.abs(line[2] - (end.y + 40)) < 1e-7);
        assert.ok(block.x >= 0 && block.x + block.width <= CONFIG.CANVAS_WIDTH);
      }
    });
  }

  test('rope origin stays on the viewport edge across floors and camera motion', () => {
    const game = new Game(env.canvas); game.startLevel(1);
    assert.equal(game.currentBlock.pivotY - game.camera.y, CONFIG.ROPE_PIVOT_SCREEN_Y);
    for (const cameraY of [0, -40, -400, -900]) {
      game.camera.y = cameraY; game.update(1 / 60);
      const block = game.currentBlock;
      assert.ok(Math.abs(block.pivotY - game.camera.y - CONFIG.ROPE_PIVOT_SCREEN_Y) < 1e-7);
      game.spawnNextBlock();
      assert.equal(game.currentBlock.pivotY - game.camera.y, CONFIG.ROPE_PIVOT_SCREEN_Y);
    }
  });

  test('stars spawn once at their actual milestone, relative to the current tower', () => {
    const stars = new StarManager(); stars.setupLevel(CONFIG.LEVELS[3], 740);
    assert.equal(stars.stars.length, 0);
    stars.spawnForFloor(7, 200); assert.equal(stars.stars.length, 0);
    stars.spawnForFloor(8, 100); stars.spawnForFloor(8, 100);
    assert.equal(stars.stars.length, 1);
    assert.equal(stars.stars[0].y, 100 - CONFIG.DROP_GAP * .55);
    stars.spawnForFloor(18, -700); assert.equal(stars.stars.length, 2);
    assert.equal(stars.stars[1].y, -700 - CONFIG.DROP_GAP * .7);
    assert.equal(stars.stars[0].y, -700 - CONFIG.DROP_GAP * .55);
  });

  test('bird collider is centered on the same position used to draw the wings', () => {
    const bird = new Seagull(200); bird.x = 250;
    assert.equal((bird.bounds.left + bird.bounds.right) / 2, bird.x);
    assert.equal((bird.bounds.top + bird.bounds.bottom) / 2, bird.y);
    assert.ok(bird.bounds.left <= bird.x - 16 && bird.bounds.right >= bird.x + 16);
  });

  test('Map 3 moon surface is raised, tracks the camera and meets the foundation', () => {
    const img = assetLoader.getImage(ASSETS.BACKGROUNDS.map3);
    img.isLoaded = true; img.naturalWidth = 724; img.naturalHeight = 2172;
    new ParallaxBackground().render(env.ctx, { y: 0 }, 3, 0);
    const draw = env.calls.find(call => call[0] === 'drawImage');
    const groundScreenY = draw[3] + ASSETS.BACKGROUND_GROUND_Y.map3 * (draw[4] / img.naturalWidth);
    assert.ok(Math.abs(groundScreenY - 640) < 1e-6);
    const game=new Game(env.canvas);game.storage.unlockLevel(3);game.startLevel(3);
    const base=game.landedBlocks[0];
    assert.equal(base.y+base.height,680);assert.ok(base.y<640);
    env.calls.length=0;img.isLoaded=false;new ParallaxBackground().render(env.ctx,{y:-50},3,0);
    assert.ok(env.calls.some(call=>call[0]==='translate'&&call[2]===690));
    assert.ok(env.calls.filter(call=>call[0]==='ellipse').length>20);
  });

  test('Map 1 begins above the bottom edge with the lawn aligned to its foundation and follows the camera', () => {
    const game = new Game(env.canvas); game.startLevel(1);
    const base = game.landedBlocks[0];
    assert.equal(base.y + base.height, 680);
    assert.deepEqual(game.character.position, game.character.perch(base));
    const img = assetLoader.getImage(ASSETS.BACKGROUNDS.map1);
    img.isLoaded = true; img.naturalWidth = 724; img.naturalHeight = 2172;
    for (const cameraY of [0, -60]) {
      env.calls.length = 0;
      new ParallaxBackground().render(env.ctx, {y:cameraY}, 1, 0);
      const draw = env.calls.find(call => call[0] === 'drawImage');
      const grassY = draw[3] + ASSETS.BACKGROUND_GROUND_Y.map1 * (draw[4] / img.naturalWidth);
      assert.ok(Math.abs(grassY - (640 - cameraY)) < 1e-6);
      assert.ok(base.y < 640 && base.y + base.height > 640);
    }
    game.storage.unlockLevel(2); game.startLevel(2);
    assert.equal(game.landedBlocks[0].y + game.landedBlocks[0].height, 784);
  });
});
