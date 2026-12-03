import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Game } from '../js/game.js';
import { Block, BlockState } from '../js/block.js';
import { MemoryStar } from '../js/stars.js';
import { StorageManager } from '../js/storage.js';
import { CONFIG, rankSTarget } from '../js/config.js';
import { ASSETS } from '../js/assets.js';
import { soundManager } from '../js/assets.js';
import { SettingsStore } from '../js/settings.js';
import { StarClimber } from '../js/star-climber.js';
import { environment, Element } from './helpers.js';

describe('gameplay', () => {
let env;
let videos;
beforeEach(() => { env = environment(); videos = ASSETS.VIDEOS; ASSETS.VIDEOS = undefined; });
afterEach(() => { ASSETS.VIDEOS = videos; env.restore(); });
const create = () => new Game(env.canvas);
function finish(game, stars = 3, score = CONFIG.LEVELS[game.currentLevel].targetBlocks * 10) {
  game.floor = CONFIG.LEVELS[game.currentLevel].targetBlocks;
  game.stars.collectedCount = stars;
  game.score = score;
  game.handleLevelCompletion();
}
async function flush() { for (let n = 0; n < 8; n++) await Promise.resolve(); }
function enableVideoUI(game) {
  for (const key of ['video', 'videoOverlay', 'btnSkipVideo']) game.ui[key] ||= new Element(key);
}

test('valid completion opens memory then advances through both locked-map boundaries', () => {
  const game = create(); game.startJourney(1);
  for (const level of [1, 2]) {
    finish(game); assert.equal(game.ui.btnNext.disabled, false);
    assert.equal(game.storage.isLevelUnlocked(level + 1), true);
    game.ui.btnNext.click(); assert.equal(game.state, 'memory');
    assert.equal(game.ui.memoryModal.classList.contains('hidden'), false);
    assert.equal(game.ui.memoryImg.classList.contains('hidden'), true);
    assert.equal(game.ui.memoryFallback.classList.contains('hidden'), false);
    game.ui.btnCloseMemory.click(); assert.equal(game.currentLevel, level + 1);
    assert.equal(game.state, 'playing'); assert.equal(game.floor, 0);
  }
});

test('missing stars keep Next locked even after a perfect rank S score', () => {
  const game = create(); game.startJourney(1); finish(game, 2);
  assert.equal(game.ui.btnNext.disabled, true);
  game.advanceLevel(); assert.equal(game.currentLevel, 1); assert.equal(game.state, 'result');
  assert.equal(game.storage.isLevelUnlocked(2), false);
});

test('every map preview retains its original artwork while gameplay preloads the new backgrounds', () => {
  const game=create();game.storage.unlockLevel(2);game.storage.unlockLevel(3);
  for(const level of [1,2,3]){
    game.showMainMenu();game.selectMap(level);
    assert.equal(game.ui.menuBackground.style.backgroundImage,`url('assets/images/backgrounds/map_${level}.webp')`);
    assert.notEqual(ASSETS.MENU_BACKGROUNDS[`map${level}`],ASSETS.BACKGROUNDS[`map${level}`]);
    game.startLevel(level);assert.ok(game.currentBlock);assert.equal(game.currentLevel,level);
  }
});

test('non-S score plus three stars still unlocks the next map', () => {
  const game = create(); game.startJourney(1); finish(game, 3, 90);
  assert.equal(game.storage.isMapCompleted(1), false);
  game.ui.btnNext.click(); game.ui.btnCloseMemory.click(); assert.equal(game.currentLevel, 2);
});

test('locked and invalid maps cannot be started; release keyboard shortcuts are disabled', () => {
  const game = create();
  for (const key of ['1', '2', '3']) env.window.dispatch('keydown', { key });
  assert.equal(game.state, 'start');
  for (const level of [0, 2, 3, 4, NaN, '1']) assert.equal(game.startLevel(level), false);
  assert.equal(game.currentLevel, 1);
});

test('saved progress drives Continue and map selection', () => {
  const store = new StorageManager(); store.recordMapResult(1, 150, 'S', 3);
  const game = create();
  assert.equal(game.ui.btnStartGame.textContent, 'TIẾP TỤC MAP 2');
  assert.equal(env.elements.get('btn-level-2').disabled, false);
  assert.equal(env.elements.get('btn-level-3').disabled, true);
  game.ui.btnStartGame.click(); assert.equal(game.currentLevel, 2); assert.equal(game.state, 'playing');
});

test('input outside the canvas and repeating Space do not drop blocks', () => {
  const game = create(); game.startJourney(1);
  env.window.dispatch('pointerdown'); assert.equal(game.currentBlock.state, BlockState.SWINGING);
  env.window.dispatch('keydown', { code: 'Space', repeat: true }); assert.equal(game.currentBlock.state, BlockState.SWINGING);
  const event = env.canvas.dispatch('pointerdown'); assert.equal(event.defaultPrevented, true);
  assert.equal(game.currentBlock.state, BlockState.FALLING);
});

test('secondary fingers, pen buttons and right clicks cannot drop the next block', () => {
  const game=create();game.startLevel(1);
  for(const event of [{pointerType:'touch',isPrimary:false,button:0},{pointerType:'mouse',isPrimary:true,button:2},{pointerType:'pen',isPrimary:true,button:2}]){
    env.canvas.dispatch('pointerdown',event);assert.equal(game.currentBlock.state,BlockState.SWINGING);
  }
  env.canvas.dispatch('pointerdown',{pointerType:'touch',isPrimary:true,button:0});
  assert.equal(game.currentBlock.state,BlockState.FALLING);
  game.startLevel(1);env.canvas.dispatch('pointerdown',{pointerType:'mouse',isPrimary:true,button:0});
  assert.equal(game.currentBlock.state,BlockState.FALLING);
});

test('rotating the screen pauses the current block without losing progress or resuming on a second event', () => {
  const game=create();game.startLevel(1);game.floor=4;game.score=30;
  game.dropBlock();game.update(.05);
  const block=game.currentBlock,position={x:block.x,y:block.y};
  env.window.dispatch('orientationchange');
  assert.equal(game.state,'paused');assert.equal(game.lastTime,null);
  env.window.dispatch('orientationchange');game.update(1);
  assert.equal(game.state,'paused');assert.equal(game.currentBlock,block);
  assert.deepEqual({x:block.x,y:block.y},position);assert.equal(game.floor,4);assert.equal(game.score,30);
  game.togglePause();assert.equal(game.state,'playing');
});

test('orientation changes do not dismiss settings or results', () => {
  const game=create();game.startLevel(1);game.openSettings();
  env.window.dispatch('orientationchange');assert.equal(game.state,'settings');
  game.closeSettings();finish(game);
  env.window.dispatch('orientationchange');assert.equal(game.state,'result');
});

test('map 2 scenery freezes with settings and returns to the distant sea on replay', () => {
  const game=create();game.storage.unlockLevel(2);game.startLevel(2);
  game.floor=10;game.update(.1);const progress=game.bg.ascentProgress;
  assert.ok(progress>0);game.openSettings();game.update(5);
  assert.equal(game.bg.ascentProgress,progress);
  game.closeSettings();game.update(.1);assert.ok(game.bg.ascentProgress>progress);
  game.startLevel(2);assert.equal(game.bg.ascentProgress,0);
  game.startLevel(1);game.update(1);assert.equal(game.bg.ascentProgress,0);
});

test('keyboard focus returns to gameplay after settings, and Escape works on the focused pause button', () => {
  const game=create();game.startLevel(1);assert.equal(env.document.activeElement,game.canvas);
  game.openSettings();game.closeSettings();assert.equal(env.document.activeElement,game.canvas);
  env.window.dispatch('keydown',{code:'Escape',target:{closest:()=>true}});
  assert.equal(game.state,'paused');assert.equal(env.document.activeElement,game.ui.btnResume);
  env.window.dispatch('keydown',{code:'Tab'});assert.equal(env.document.activeElement,game.ui.btnResume);
  env.window.dispatch('keydown',{code:'Escape',target:{closest:()=>true}});
  assert.equal(game.state,'playing');assert.equal(env.document.activeElement,game.canvas);
});

test('memory art that finishes loading behind settings or quit is shown when returning', () => {
  for(const overlay of ['settings','quit']) {
    const game=create();game.startLevel(1);finish(game);game.advanceLevel();
    assert.equal(env.document.activeElement,game.ui.btnCloseMemory);
    game.openSettings();if(overlay==='quit')game.ui.btnExit.click();
    game.ui.memoryImg.onload();
    assert.equal(game.ui.memoryImg.classList.contains('hidden'),false);
    if(overlay==='quit')game.ui.btnCancelQuit.click();game.closeSettings();
    assert.equal(game.state,'memory');assert.equal(game.ui.memoryFallback.classList.contains('hidden'),true);
    game.showMainMenu();game.ui.memoryImg.onload();assert.equal(game.state,'start');
  }
});

test('result keyboard navigation skips locked Next and stays inside the result actions', () => {
  const game=create();game.startLevel(1);finish(game,2);
  assert.equal(env.document.activeElement,game.ui.btnReplay);
  env.window.dispatch('keydown',{code:'Tab'});assert.equal(env.document.activeElement,game.ui.btnResultHome);
  env.window.dispatch('keydown',{code:'Tab'});assert.equal(env.document.activeElement,game.ui.btnReplay);
});

test('opaque intro/story/menu screens do not spend frames drawing the hidden game', t => {
  const game=create();let draws=0;t.mock.method(game.bg,'render',()=>{draws++;});
  game.showIntro();game.render();game.showOpeningStory();game.render();game.completeOpening();game.render();
  game.openSettings();game.render();assert.equal(draws,0);
  game.closeSettings();game.startLevel(1);game.render();assert.equal(draws,1);
});

test('wind HUD follows current map 2 wind, freezes on pause, resets on replay and stays hidden on other maps', () => {
  const game=create();game.storage.unlockLevel(2);game.startLevel(2);
  assert.equal(game.ui.wind.textContent,'↔ GIÓ NHẸ');
  game.hazards.storm.wind=-136;game.hazards.storm.windTarget=-136;game.hazards.storm.windTimer=10;
  game.update(1/60);assert.equal(game.ui.wind.textContent,'← GIÓ MẠNH');
  assert.equal(game.ui.wind.attributes.get('aria-label'),'Gió mạnh thổi sang trái');
  game.openSettings();game.update(10);assert.equal(game.ui.wind.textContent,'← GIÓ MẠNH');
  game.startLevel(2);assert.equal(game.ui.wind.textContent,'↔ GIÓ NHẸ');
  assert.equal(game.ui.wind.classList.contains('hidden'),false);
  for (const level of [1,3]) {
    game.storage.unlockLevel(level);game.startLevel(level);
    assert.equal(game.ui.wind.classList.contains('hidden'),true);
  }
});

test('map 2 guide and hazard feedback pause with gameplay and reset when replaying', t => {
  const game=create();game.storage.unlockLevel(2);game.startLevel(2);
  assert.equal(game.ui.hazardHint.classList.contains('hidden'),false);
  const cues=[];t.mock.method(soundManager,'play',cue=>cues.push(cue));
  t.mock.method(game.hazards,'update',()=>['seagull','whirlwind']);
  game.update(.1);assert.deepEqual(cues,['seagull','whirlwind']);
  game.openSettings();const time=game.hazardHintTime;
  game.update(10);assert.equal(game.hazardHintTime,time);assert.equal(cues.length,2);
  game.closeSettings();game.hazardHintTime=.01;game.update(.02);
  assert.equal(game.ui.hazardHint.classList.contains('hidden'),true);
  game.startLevel(2);assert.equal(game.hazardHintTime,8);
  assert.equal(game.ui.hazardHint.classList.contains('hidden'),false);
  game.startLevel(1);assert.match(game.ui.hazardHint.textContent,/Thả khối qua sao/);
  assert.equal(game.ui.hazardHint.classList.contains('hidden'),false);
  game.storage.unlockLevel(3);game.startLevel(3);
  assert.match(game.ui.hazardHint.textContent,/Lực hút kéo về tâm/);
  assert.equal(game.ui.hazardHint.classList.contains('hidden'),false);
});

test('large meteor phases freeze in settings, sway the support and reset on replay/map change', () => {
  const game=create();game.storage.unlockLevel(3);game.startLevel(3);game.floor=6;
  game.hazards.impacts.untilNext=.01;game.update(.02);assert.equal(game.hazards.impacts.phase,'warning');
  game.openSettings();const remaining=game.hazards.impacts.untilNext;
  game.update(10);assert.equal(game.hazards.impacts.untilNext,remaining);assert.equal(game.hazards.impacts.phaseTime,0);
  game.closeSettings();game.update(1.81);game.update(1.01);game.update(.1);
  assert.ok(game.hazards.impacts.intensity>0);assert.ok(game.currentBlock.disturbance>0);
  assert.equal(game.hazards.impacts.impactCount,1);assert.notEqual(game.towerShift,0);
  const positions=game.landedBlocks.map(block=>[block.x,block.y]);game.render();
  assert.deepEqual(game.landedBlocks.map(block=>[block.x,block.y]),positions);
  game.openSettings();const frozen={shift:game.towerShift,count:game.hazards.impacts.impactCount,intensity:game.hazards.impacts.intensity};
  game.update(10);assert.deepEqual({shift:game.towerShift,count:game.hazards.impacts.impactCount,intensity:game.hazards.impacts.intensity},frozen);
  game.startLevel(3);assert.equal(game.hazards.impacts.phase,'idle');assert.equal(game.currentBlock.disturbance,0);
  assert.equal(game.towerShift,0);assert.equal(game.hazards.impacts.impactCount,0);assert.equal(game.landedBlocks[0].x,150);
  game.startLevel(1);game.floor=10;game.update(10);assert.equal(game.hazards.impacts.phase,'idle');
});

test('map 2 advance warnings freeze in settings, resume without extra cues and reset on replay',t=>{
  t.mock.method(Math,'random',()=>.01);
  const game=create(),cues=[];game.storage.unlockLevel(2);game.startLevel(2);
  game.floor=8; // Combined pressure is introduced only after the opening floors.
  t.mock.method(soundManager,'play',cue=>{cues.push(cue);});
  game.hazards.seagullTimer=0;Object.assign(game.hazards.storm,{wind:80,windTarget:80,windTimer:0});
  game.update(.01);assert.deepEqual(cues,['seagullWarning','windWarning']);
  const snapshot=()=>({bird:game.hazards.seagullWarning?.remaining,wind:game.hazards.storm.pendingWind?.remaining,force:game.hazards.storm.wind});
  const before=snapshot();game.openSettings();game.update(10);assert.deepEqual(snapshot(),before);
  game.closeSettings();game.update(.3);assert.ok(snapshot().bird<before.bird);assert.ok(snapshot().wind<before.wind);
  assert.deepEqual(cues,['seagullWarning','windWarning']);
  game.startLevel(2);assert.equal(game.hazards.seagullWarning,null);assert.equal(game.hazards.storm.pendingWind,null);
  assert.equal(game.hazards.storm.wind,0);assert.equal(game.hazards.seagullTimer,3);
});

test('meteor sway moves every tower contact and the character together, stays bounded and settles without drift', () => {
  const game=create();game.storage.unlockLevel(3);game.startLevel(3);
  const base=game.landedBlocks[0];
  for(let n=0;n<8;n++) {
    const below=game.landedBlocks.at(-1),block=new Block(below.x+3,below.y-40,120,40,'blue',true);
    block.y=block.getLandingY(below);game.landedBlocks.push(block);
  }
  game.character.reset(game.landedBlocks.at(-1));
  const positions=game.landedBlocks.map(b=>b.x),perch=game.character.position.x;
  const impact=game.hazards.impacts;
  Object.assign(impact,{phase:'shock',impactCount:50,phaseTime:.3,shakeRemaining:2.1});
  for(let frame=0;frame<150;frame++) {
    impact.update(1/60,0,base.y);impact.phaseTime+=1/60;game.applyTowerSway();
    assert.ok(Math.abs(game.towerShift)<=7.5);
    game.landedBlocks.forEach((b,n)=>{
      assert.ok(Math.abs(b.x-positions[n]-game.towerShift)<1e-9);
      if(n)assert.ok(Math.abs(b.y-b.getLandingY(game.landedBlocks[n-1]))<1e-9);
    });
    assert.ok(Math.abs(game.character.position.x-perch-game.towerShift)<1e-9);
  }
  assert.equal(game.towerShift,0);
  game.landedBlocks.forEach((b,n)=>assert.ok(Math.abs(b.x-positions[n])<1e-9));
  // The same moving contact must be used when reduced-motion is enabled.
  game.character.reducedMotion=true;
  Object.assign(impact,{phase:'shock',impactCount:7,phaseTime:.3,shakeRemaining:2.1});game.applyTowerSway();
  assert.notEqual(game.towerShift,0);
  game.storage.unlockLevel(2);game.startLevel(2);assert.equal(game.towerShift,0);assert.equal(game.hazards.impacts.impactCount,0);
});

test('button feedback covers nested labels and keyboard clicks, but excludes disabled controls and canvas', t => {
  const game=create(), cues=[];
  t.mock.method(soundManager,'play',type=>{cues.push(type);});
  const button={disabled:false,getAttribute:()=>null};
  const target={closest:selector=>selector==='button'?button:null};
  // Native click is shared by pointer and keyboard activation; pointerdown alone is silent.
  game.container.dispatch('pointerdown',{target});assert.deepEqual(cues,[]);
  game.container.dispatch('click',{target,detail:1});
  game.container.dispatch('click',{target,detail:0});assert.deepEqual(cues,['click','click']);
  button.disabled=true;game.container.dispatch('click',{target});
  button.disabled=false;button.getAttribute=()=> 'true';game.container.dispatch('click',{target});
  game.container.dispatch('click',{target:game.canvas});
  game.container.dispatch('click',{target:game.ui.sfxVolume});
  assert.deepEqual(cues,['click','click']);
});

test('pause, background tab and resume cannot advance or drop blocks', () => {
  const game = create(); game.startJourney(1);
  game.togglePause(); const y = game.currentBlock.y;
  game.dropBlock(); game.update(.1); assert.equal(game.currentBlock.y, y);
  assert.equal(game.currentBlock.state, BlockState.SWINGING);
  game.togglePause(); assert.equal(game.state, 'playing');
  env.document.hidden = true; env.document.dispatch('visibilitychange'); assert.equal(game.state, 'paused');
  game.togglePause(); assert.equal(game.state, 'paused');
  env.document.hidden = false; game.togglePause(); assert.equal(game.state, 'playing');
});

test('game over waits for the player and a hidden replay button cannot reset a new run', () => {
  const game = create(); game.startJourney(1); game.lives = 1; game.handleMiss('test');
  assert.equal(game.restartTimer, undefined);
  assert.equal(game.state, 'gameover');
  assert.equal(game.ui.loseModal.classList.contains('hidden'), false);
  game.update(10); assert.equal(game.state, 'gameover');
  game.startLevel(1); game.floor = 5;
  game.ui.btnLoseReplay.click(); assert.equal(game.floor, 5); assert.equal(game.state, 'playing');
  assert.equal(game.ui.loseModal.classList.contains('hidden'), true);
});

test('lose popup retries the current map only when requested and can return to menu', () => {
  const game = create(); game.storage.unlockLevel(2); game.startLevel(2);
  game.lives = 1; game.floor = 6; game.score = 40; game.handleMiss('test');
  assert.match(game.ui.loseScore.textContent, /40/);
  game.ui.btnLoseReplay.click(); assert.equal(game.lives, 3); assert.equal(game.state, 'playing');
  assert.equal(game.currentLevel, 2); assert.equal(game.floor, 0);
  game.lives = 1; game.handleMiss('test'); game.ui.btnLoseHome.click();
  assert.equal(game.state, 'start'); assert.equal(game.storage.isLevelUnlocked(2), true);
});

test('pickup path stops at the top surface instead of collecting through the tower', () => {
  const game = create(); game.startJourney(1);
  const base = game.landedBlocks[0];
  const block = new Block(225, 0, 120, 40, 'blue'); block.y = base.y - 50; block.drop(); game.currentBlock = block;
  const buried = new MemoryStar(base.y + 30, 1); buried.x = 225; buried.pulse = 0; buried.previousY = buried.renderY;
  game.stars.stars = [buried]; game.update(.1);
  assert.equal(game.floor, 1); assert.equal(game.stars.collectedCount, 0);
  assert.ok(Math.abs(game.landedBlocks[1].y - block.getLandingY(base)) < 1e-6);
});

test('legacy diagonal contact at floor 10 still resolves above the meteor after the hazard swap', t => {
  const game=create(); game.storage.unlockLevel(3); game.startLevel(3);
  const src=ASSETS.BLOCKS.map3;
  const top=new Block(170.29460095439467,27.874415935672417,135,Block.heightForAsset(135,src,42),'blue',true,src);
  const block=new Block(225,0,120,Block.heightForAsset(120,src,40),'blue',false,src);
  block.x=209.82689860156265; block.y=-39.12855453216384; block.drop();
  game.floor=10; game.landedBlocks=[top]; game.currentBlock=block;
  // Preserve the precise horizontal crossing that originally reproduced the bug.
  t.mock.method(game.hazards,'update',dt=>{block.applyDrift(65.34432042046438*dt);return [];});
  game.update(1/30);
  assert.equal(game.floor,11); assert.equal(block.state,BlockState.LANDED);
  assert.ok(Math.abs(block.y-block.getLandingY(top))<1e-7);
  assert.notEqual(game.currentBlock,block); assert.equal(game.state,'playing');
});

for(const level of [1,2,3])for(const fps of [30,60,144])test(`Map ${level} at ${fps} FPS: all floors resolve with wind, birds, celestial attraction and meteors enabled`,t=>{
  const random=Math.random;
  let seed=1;
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  t.after(()=>{Math.random=random;});
  const game=create();game.storage.unlockLevel(level);game.startLevel(level);
  // Extra test lives let every floor be exercised even when the autopilot misses.
  // Normal life loss/game-over is checked independently; hazards are never disabled.
  game.lives=100;
  let timestamp=0;
  for(let attempt=0;game.state==='playing'&&attempt<100;attempt++){
    const floor=game.floor,top=game.landedBlocks.at(-1);
    for(let n=0;n<fps*.5;n++){timestamp+=1000/fps;game.loop(timestamp);env.calls.length=0;}
    game.currentBlock.x=top.x+(top.width-game.currentBlock.width)/2;
    game.dropBlock();const falling=game.currentBlock;
    for(let n=0;n<fps*3&&game.currentBlock===falling&&game.state==='playing';n++){
      timestamp+=1000/fps;game.loop(timestamp);env.calls.length=0;
      assert.ok([falling.x,falling.y,game.camera.y].every(Number.isFinite));
    }
    assert.ok(game.currentBlock!==falling||['result','outro'].includes(game.state),`Map ${level} floor ${floor}: falling block stalled`);
  }
  assert.equal(game.floor,CONFIG.LEVELS[level].targetBlocks);assert.equal(game.state,level===3?'outro':'result');
  if(level===2){assert.notEqual(game.hazards.storm.wind,0);assert.equal(game.hazards.whirlwinds.length,0);}
  if(level===3){assert.equal(game.hazards.meteors.particles.length,CONFIG.METEOR_COUNT);assert.equal(game.hazards.storm.wind,0);assert.equal(game.hazards.whirlwinds.length,1);}
});

test('centered alternating-size runs earn rank S in all three maps', () => {
  const game = create();
  for (const [level, config] of Object.entries(CONFIG.LEVELS)) {
    const widths = config.blockVariations.map(v => v.width);
    let target = new Block(150, 740, 150, 45, 'grey', true);
    let score = 0;
    for (let n = 0; n < config.targetBlocks; n++) {
      const width = n % 2 ? Math.max(...widths) : Math.min(...widths);
      const block = new Block(225, 0, width, 40, 'blue'); block.y = target.y - 40; block.drop();
      score += block.checkLanding(target).score; target = block;
    }
    assert.equal(score, config.targetBlocks * 10, `Map ${level}`);
    assert.equal(game.evaluateRank(score, config.targetBlocks * 10), 'S');
  }
});

test('full physical playthrough collects stars, records 650 points and returns to map selection', () => {
  const game = create(); game.startJourney(1);
  game.hazards.update = () => {}; // Environmental forces have separate physics tests.
  for (const level of [1, 2, 3]) {
    for (const star of game.stars.stars) star.x = 225;
    const target = CONFIG.LEVELS[level].targetBlocks;
    for (let floor = 0; floor < target; floor++) {
      for (const star of game.stars.stars) star.x = 225;
      const top = game.landedBlocks.at(-1);
      game.currentBlock.x = top.x + (top.width - game.currentBlock.width) / 2;
      game.dropBlock();
      let frames = 0;
      while (game.floor === floor && game.state === 'playing' && ++frames < 100) game.update(1 / 60);
      assert.equal(game.floor, floor + 1, `Map ${level}, floor ${floor + 1}`);
    }
    assert.equal(game.score, target * 10);
    assert.equal(game.stars.collectedCount, 3);
    assert.equal(game.character.jumps, target, `One character hop per landed block on map ${level}`);
    assert.equal(game.state, level===3?'outro':'result');
    game.ui.btnNext.click();
    if (level < 3) game.ui.btnCloseMemory.click();
  }
  assert.equal(game.state, 'outro'); game.ui.btnSkipOutro.click();
  assert.equal(game.state,'memory');game.ui.btnCloseMemory.click();
  assert.equal(game.state, 'victory');
  assert.deepEqual(game.storage.data.completedLevels, [1, 2, 3]);
  assert.equal(game.ui.endScore.textContent, 'Tổng điểm lượt chơi: 650/650');
  game.ui.btnNext.click(); assert.equal(game.state, 'start');
  assert.equal(game.ui.startScreen.classList.contains('hidden'), false);
  assert.equal(env.elements.get('btn-level-3').disabled, false);
});

for(const level of [1,2,3])for(const fps of [30,144])test(`map ${level}: recover all missed memories after the target at ${fps} FPS without farming score or losing lives`,()=>{
  const game=create();game.storage.unlockLevel(level);game.startLevel(level);
  game.hazards.update=()=>[];
  const target=CONFIG.LEVELS[level].targetBlocks;
  const land=()=>{
    const top=game.landedBlocks.at(-1),block=game.currentBlock;
    block.x=top.x+(top.width-block.width)/2;game.dropBlock();
    for(let n=0;n<fps*3&&game.currentBlock===block&&game.state==='playing';n++)game.update(1/fps);
    assert.equal(block.state,BlockState.LANDED);
  };
  for(let n=0;n<target;n++){
    game.stars.stars.filter(s=>!s.collected).forEach(s=>{s.x=-1000;});
    land();
  }
  assert.equal(game.state,'playing');assert.equal(game.floor,target);
  assert.equal(game.score,target*10);assert.equal(game.stars.collectedCount,0);
  assert.equal(game.stars.stars.length,3);assert.match(game.ui.hazardHint.textContent,/ĐÃ ĐỦ TẦNG/);
  const identities=[...game.stars.stars];
  game.openSettings();game.update(1);assert.equal(game.state,'settings');game.closeSettings();
  game.stars.stars.slice(1).forEach(s=>{s.x=-1000;});land();
  assert.equal(game.stars.collectedCount,1);assert.equal(game.state,'playing');
  assert.equal(game.score,target*10);assert.equal(game.floor,target);
  land();
  assert.equal(game.state,level===3?'outro':'result');assert.equal(game.stars.collectedCount,3);
  assert.equal(game.floor,target);assert.equal(game.score,target*10);assert.equal(game.lives,3);
  assert.deepEqual(game.stars.stars,identities);assert.equal(game.stars.stars.length,3);
  assert.equal(game.storage.data.bestRanks[level],'S');
  if(level===3){game.finishOutro();game.ui.btnCloseMemory.click();}
  game.ui.btnReplay.click();assert.equal(game.stars.collectedCount,0);assert.equal(game.stars.stars.length,0);
});

test('replaying replaces a map result and victory does not falsely claim every map earned S', () => {
  const game = create(); game.startJourney(1); finish(game, 3, 120);
  game.ui.btnReplay.click(); finish(game, 3, 130);
  game.ui.btnNext.click(); game.ui.btnCloseMemory.click(); finish(game, 3, 160);
  game.ui.btnNext.click(); game.ui.btnCloseMemory.click(); finish(game, 3, 240);
  game.ui.btnNext.click();
  assert.equal(game.state, 'outro'); game.ui.btnSkipOutro.click();
  assert.equal(game.state,'memory');game.ui.btnCloseMemory.click();
  assert.equal(game.ui.endScore.textContent, 'Tổng điểm lượt chơi: 530/650');
  assert.equal(game.ui.endTitle.textContent, 'ĐÃ ĐI HẾT HÀNH TRÌNH!');
  game.ui.btnReplay.click(); finish(game, 3, 250); game.ui.btnNext.click(); game.ui.btnSkipOutro.click();game.ui.btnCloseMemory.click();
  assert.equal(game.state, 'victory');
  assert.equal(game.ui.btnNext.onclick, undefined);
  assert.equal(game.ui.endScore.textContent, 'Tổng điểm lượt chơi: 540/650');
});

test('optional missing video falls through exactly once', async () => {
  const game = create(); enableVideoUI(game); ASSETS.VIDEOS = { intro: 'assets/videos/intro.mp4' };
  let complete = 0; game.playStoryVideo('intro', () => complete++); await flush();
  assert.equal(complete, 1); assert.equal(game.ui.videoOverlay.classList.contains('hidden'), true);
  game.finishVideo(game.videoToken); assert.equal(complete, 1);
});

test('skipping video before HEAD resolves cannot replay it or call completion twice', async () => {
  const game = create(); enableVideoUI(game); ASSETS.VIDEOS = { intro: 'intro.mp4' };
  let resolve; globalThis.fetch = () => new Promise(done => { resolve = done; });
  let complete = 0; game.playStoryVideo('intro', () => complete++);
  game.finishVideo(game.videoToken); resolve({ ok: true }); await flush();
  assert.equal(complete, 1); assert.notEqual(game.ui.video.paused, false);
  assert.equal(game.ui.video.src, '');
});

test('starting a new level cancels outstanding video promises', async () => {
  const game = create(); enableVideoUI(game); ASSETS.VIDEOS = { intro: 'intro.mp4' };
  let resolve; globalThis.fetch = () => new Promise(done => { resolve = done; });
  let complete = 0; game.playStoryVideo('intro', () => complete++);
  game.startLevel(1); resolve({ ok: true }); await flush();
  assert.equal(complete, 0); assert.equal(game.state, 'playing'); assert.equal(game.currentLevel, 1);
});

test('playback completes normally and failed autoplay or a loading timeout cannot trap the game', async () => {
  const game = create(); enableVideoUI(game); ASSETS.VIDEOS = { outro: 'outro.mp4' };
  globalThis.fetch = () => Promise.resolve({ ok: true });
  let complete = 0; game.playStoryVideo('outro', () => complete++); await flush();
  assert.equal(game.ui.video.paused, false); game.ui.video.dispatch('ended'); assert.equal(complete, 1);
  game.ui.video.play = () => Promise.reject(new Error('autoplay blocked'));
  game.playStoryVideo('outro', () => complete++); await flush(); assert.equal(complete, 2);
  globalThis.fetch = () => new Promise(() => {});
  game.playStoryVideo('outro', () => complete++);
  env.timers.get(game.videoTimeout).fn(); assert.equal(complete, 3);
});

test('all configured non-optional assets and local module imports exist', () => {
  const visit = value => {
    if (typeof value === 'string' && value.startsWith('assets/')) {
      assert.ok(existsSync(new URL(`../${value}`, import.meta.url)), value);
    } else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  for (const key of ['BACKGROUNDS', 'BLOCKS', 'STORY_IMAGES', 'OPENING_PANELS', 'CHARACTER', 'UI', 'SOUNDS', 'MUSIC', 'OUTRO']) visit(ASSETS[key]);
  const source = readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  for (const [, file] of source.matchAll(/from ['"](\.[^'"]+)['"]/g)) {
    assert.ok(existsSync(new URL(`../js/${file}`, import.meta.url)), file);
  }
});

test('settings opens from the menu and restores it without starting gameplay', () => {
  const game = create(); game.ui.btnSettings.click();
  assert.equal(game.state, 'settings');
  assert.equal(game.ui.settingsModal.classList.contains('hidden'), false);
  assert.equal(env.document.activeElement, game.ui.sfxVolume);
  game.ui.btnCloseSettings.click();
  assert.equal(game.state, 'start');
  assert.equal(game.ui.settingsModal.classList.contains('hidden'), true);
  assert.equal(env.document.activeElement, game.ui.btnSettings);
});

test('settings freezes gameplay and closing restores playing or the existing pause', () => {
  const game = create(); game.startJourney(1);
  const y = game.currentBlock.y; game.openSettings(); game.dropBlock(); game.update(.1);
  assert.equal(game.currentBlock.y, y);
  assert.equal(game.currentBlock.state, BlockState.SWINGING);
  game.closeSettings(); assert.equal(game.state, 'playing');
  game.togglePause(); game.openSettings(); game.closeSettings(); assert.equal(game.state, 'paused');
  game.togglePause(); game.openSettings(); env.document.hidden = true; game.closeSettings();
  assert.equal(game.state, 'paused');
});

test('separate Sound and Music sliders persist independently; video follows Music only', () => {
  const game = create(); game.openSettings();
  game.ui.sfxVolume.value = '21'; game.ui.sfxVolume.dispatch('input');
  game.ui.musicVolume.value = '37'; game.ui.musicVolume.dispatch('input');
  assert.equal(soundManager.sfxVolume,.21); assert.equal(soundManager.musicVolume,.37);
  assert.equal(game.ui.video.muted,false); assert.equal(game.ui.video.volume,.37);
  const reloaded = create();
  assert.equal(reloaded.settings.sfxVolume,.21); assert.equal(reloaded.settings.musicVolume,.37);
  assert.equal(reloaded.ui.sfxVolumeValue.textContent,'21%'); assert.equal(reloaded.ui.musicVolumeValue.textContent,'37%');
  reloaded.ui.musicVolume.value='0';reloaded.ui.musicVolume.dispatch('input');
  assert.equal(reloaded.ui.video.muted,true);assert.equal(soundManager.sfxVolume,.21);
});

test('keyboard focus stays in settings and Escape closes even from a focused button', () => {
  const game = create(); game.openSettings();
  env.window.dispatch('keydown', { code: 'Tab' }); assert.equal(env.document.activeElement, game.ui.musicVolume);
  env.window.dispatch('keydown', { code: 'Tab' }); assert.equal(env.document.activeElement, game.ui.btnCloseSettings);
  env.window.dispatch('keydown', { code: 'Tab' }); assert.equal(env.document.activeElement, game.ui.sfxVolume);
  env.window.dispatch('keydown', { code: 'Tab', shiftKey: true }); assert.equal(env.document.activeElement, game.ui.btnCloseSettings);
  env.window.dispatch('keydown', { code: 'Escape', target: {closest: () => true} });
  assert.equal(game.state, 'start');
});

test('in-game settings offers Resume, Replay and Menu and restarting preserves saved progress and sound', () => {
  const game = create(); game.storage.recordMapResult(1, 150, 'S', 3); game.startLevel(2);
  game.floor = 7; game.score = 50; game.lives = 1; game.stars.collectedCount = 2;
  game.character.jumpTo(new Block(200, 400, 120, 80, 'blue', true));
  game.openSettings();
  assert.equal(game.ui.btnSupport.classList.contains('hidden'), true);
  assert.equal(game.ui.btnRestartSettings.classList.contains('hidden'), false);
  assert.equal(game.ui.helpContent.classList.contains('hidden'), true);
  game.ui.musicVolume.value = '37'; game.ui.musicVolume.dispatch('input');
  for (const control of [game.ui.musicVolume, game.ui.btnCloseSettings, game.ui.btnRestartSettings, game.ui.btnExit, game.ui.sfxVolume]) {
    env.window.dispatch('keydown', {code:'Tab'}); assert.equal(env.document.activeElement, control);
  }
  const priorBlock = game.currentBlock;
  game.ui.btnRestartSettings.click();
  assert.equal(game.currentLevel, 2); assert.equal(game.state, 'playing'); assert.notEqual(game.currentBlock, priorBlock);
  assert.equal(game.floor, 0); assert.equal(game.score, 0); assert.equal(game.lives, 3);
  assert.equal(game.stars.collectedCount, 0); assert.equal(game.character.jumps, 0);
  assert.equal(game.character.jumping, false); assert.equal(game.camera.y, 0);
  assert.equal(game.settings.musicVolume, .37); assert.equal(game.storage.data.bestScores[1], 150);
  assert.equal(game.storage.isLevelUnlocked(2), true);
  assert.equal(game.ui.settingsModal.classList.contains('hidden'), true);
  game.floor = 3; game.ui.btnRestartSettings.click(); assert.equal(game.floor, 3);
});

test('restart also works from an existing pause and is unavailable outside a run', () => {
  const game = create(); game.openSettings();
  assert.equal(game.ui.btnSupport.classList.contains('hidden'), true);
  assert.equal(game.ui.btnRestartSettings.classList.contains('hidden'), true);
  game.ui.btnRestartSettings.click(); assert.equal(game.state, 'settings');
  game.closeSettings(); game.startLevel(1); game.togglePause(); game.openSettings();
  game.ui.btnRestartSettings.click(); assert.equal(game.state, 'playing');
  assert.equal(game.ui.pauseOverlay.classList.contains('hidden'), true);
  game.showMainMenu(); game.openSettings();
  assert.equal(game.ui.btnSupport.classList.contains('hidden'), true);
  assert.equal(game.ui.btnExit.classList.contains('hidden'), true);
  game.ui.btnSupport.click(); assert.equal(game.ui.helpContent.classList.contains('hidden'), true);
  game.ui.btnExit.click(); assert.equal(game.state, 'settings');
  game.closeSettings(); game.startLevel(1); game.openSettings();
  assert.equal(game.ui.btnExit.classList.contains('hidden'), false);
});

test('settings cannot interrupt video, the lose popup or quit confirmation', () => {
  const game = create();
  for (const state of ['video', 'gameover', 'quit']) {
    game.setState(state); game.openSettings();
    assert.equal(game.state, state); assert.equal(game.ui.btnSettings.disabled, true);
  }
});

test('opening starts at the first comic panel and reaches menu before starting gameplay', () => {
  const game = create(); game.showIntro();
  assert.equal(game.state, 'intro'); assert.equal(game.ui.hud.classList.contains('hidden'), true);
  game.ui.btnStartGame.click(); assert.equal(game.state, 'intro');
  game.ui.btnIntro.click(); assert.equal(game.state, 'story');
  assert.match(game.ui.storyImage.src, /story-panel-1.webp$/);
  assert.equal(game.ui.btnStoryBack.disabled, true);
  for (let panel = 1; panel <= 5; panel++) {
    assert.equal(game.ui.storyCounter.textContent, `${panel} / 5`);
    assert.ok(existsSync(new URL(`../${game.ui.storyImage.src}`, import.meta.url)));
    game.ui.btnStoryNext.click();
  }
  assert.equal(game.state, 'start'); assert.equal(game.storage.data.introSeen, true);
  assert.equal(game.currentBlock, null);
  game.ui.btnStartGame.click(); assert.equal(game.state, 'playing');
  assert.equal(game.ui.hud.classList.contains('hidden'), false);
});

test('comic back, skip and replay preserve locked maps and always replay from panel one', () => {
  const game = create(); game.showIntro(); game.ui.btnIntro.click();
  game.ui.btnStoryNext.click(); game.ui.btnStoryBack.click();
  assert.equal(game.storyIndex, 0);
  game.ui.btnStorySkip.click(); assert.equal(game.state, 'start');
  assert.deepEqual(game.storage.data.unlockedLevels, [1]);
  game.ui.btnStoryReplay.click(); assert.equal(game.state, 'story'); assert.equal(game.storyIndex, 0);
  game.openSettings(); game.closeSettings(); assert.equal(game.state, 'story');
  game.ui.btnStorySkip.click(); game.showIntro(); game.ui.btnSkipIntro.click();
  assert.equal(game.state, 'start');
  assert.ok(existsSync(new URL(`../${ASSETS.OPENING_PANELS[4].src}`, import.meta.url)));
});

test('each opening panel uses a separate high-resolution WebP with matching intrinsic dimensions', () => {
  const game = create(); game.showIntro(); game.ui.btnIntro.click();
  assert.equal(ASSETS.OPENING_PANELS.length, 5);
  for (let panel = 0; panel < 5; panel++) {
    game.showStoryPanel(panel);
    const data = readFileSync(new URL(`../${game.ui.storyImage.src}`, import.meta.url));
    assert.equal(data.toString('ascii', 0, 4), 'RIFF');
    assert.equal(data.toString('ascii', 8, 12), 'WEBP');
    assert.equal(data.toString('ascii', 12, 16), 'VP8X');
    const width = 1 + data.readUIntLE(24, 3), height = 1 + data.readUIntLE(27, 3);
    assert.ok(width >= 1350, `Panel ${panel + 1} needs enough pixels for a 450px viewport at DPR 3`);
    assert.equal(game.ui.storyImage.width, width);
    assert.equal(game.ui.storyImage.height, height);
  }
});

test('map preview can show locked artwork but cannot start locked maps', () => {
  const game = create(); game.ui.btnNextMap.click();
  assert.equal(game.selectedLevel, 2); assert.equal(game.ui.btnStartGame.disabled, true);
  assert.equal(game.ui.menuBackground.classList.contains('map-locked'), true);
  game.ui.btnStartGame.click(); assert.equal(game.state, 'start');
  game.ui.btnPrevMap.click(); assert.equal(game.selectedLevel, 1);
  game.ui.btnStartGame.click(); assert.equal(game.state, 'playing');
});

test('quit cancellation keeps the run frozen, confirmation returns to menu and clears result overlays', () => {
  const game = create(); game.startJourney(1); game.floor = 4; game.score = 30;
  game.openSettings(); game.ui.btnExit.click(); assert.equal(game.state, 'quit');
  const y = game.currentBlock.y; game.update(1); assert.equal(game.currentBlock.y, y);
  game.ui.btnCancelQuit.click(); assert.equal(game.state, 'settings');
  game.ui.btnCloseSettings.click(); assert.equal(game.state, 'playing'); assert.equal(game.floor, 4);
  game.openSettings(); game.ui.btnExit.click(); game.ui.btnConfirmQuit.click();
  assert.equal(game.state, 'start'); assert.equal(game.ui.quitModal.classList.contains('hidden'), true);
  assert.equal(game.ui.settingsModal.classList.contains('hidden'), true);
  game.ui.btnStartGame.click(); finish(game); game.ui.btnResultHome.click();
  assert.equal(game.state, 'start'); assert.equal(game.ui.endModal.classList.contains('hidden'), true);
  assert.equal(game.storage.isLevelUnlocked(2), true);
});

test('leaving settings from a memory screen hides it and invalidates delayed image callbacks', () => {
  const game = create(); game.startJourney(1); finish(game);
  game.ui.btnNext.click(); assert.equal(game.state, 'memory');
  const onload = game.ui.memoryImg.onload;
  game.openSettings(); game.ui.btnExit.click();
  env.window.dispatch('keydown', {code:'Escape',target:{closest:()=>true}});
  assert.equal(game.state, 'settings');
  game.ui.btnExit.click(); game.ui.btnConfirmQuit.click(); onload();
  assert.equal(game.state, 'start');
  assert.equal(game.ui.memoryModal.classList.contains('hidden'), true);
  assert.equal(game.ui.memoryImg.classList.contains('hidden'), true);
  assert.equal(game.pendingNextLevel, null);
});

test('bad saved settings recover defaults and volume stays within bounds', () => {
  for (const saved of ['null', '{bad', '{"muted":"yes","volume":"loud"}']) {
    env.data.set('THE_LAST_STAR_SETTINGS_V1', saved);
    const settings = new SettingsStore(); assert.equal(settings.musicVolume, 1); assert.equal(settings.sfxVolume, 1);
  }
  env.data.set('THE_LAST_STAR_SETTINGS_V1', '{"muted":true,"volume":10}');
  assert.equal(new SettingsStore().musicVolume, 0); assert.equal(new SettingsStore().sfxVolume, 0);
});

test('master gain responds to mute and volume changes with a short click-free ramp', () => {
  env.window.AudioContext = class {
    currentTime = 0; state = 'running'; destination = {};
    createGain() { return {connect() {}, gain: {value:1, cancelAndHoldAtTime() {}, linearRampToValueAtTime(value) {this.value = value;}}}; }
  };
  soundManager.setMuted(false); soundManager.setVolume(.4); soundManager.unlock();
  const gain = soundManager.masterGain.gain;
  assert.equal(gain.value, .4); soundManager.setMuted(true); assert.equal(gain.value, 0);
  soundManager.setVolume(.2); assert.equal(gain.value, 0);
  soundManager.setMuted(false); assert.equal(gain.value, .2);
});

test('audio follows scenes, preserves same-map replay and only cues each result once', t => {
  const music = [], cues = [], levels = [], prepared = [];
  for (const [method, values] of [['setMusic', music], ['play', cues], ['setMusicLevel', levels], ['prepareMusic', prepared]]) {
    const original = soundManager[method];
    soundManager[method] = value => values.push(value);
    t.after(() => { soundManager[method] = original; });
  }
  const game = create();
  assert.equal(music.at(-1), 'menu');
  game.selectMap(1); assert.equal(prepared.at(-1),'map1');
  for (const level of [1,2,3]) {
    game.storage.unlockLevel(level); game.startLevel(level);
    assert.equal(music.at(-1), `map${level}`);
    assert.equal(prepared.at(-1),'menu');
    game.openSettings(); assert.equal(music.at(-1), `map${level}`); assert.equal(levels.at(-1), .15);
    game.closeSettings(); assert.equal(levels.at(-1), .34);
    finish(game); assert.equal(cues.at(-1), 'win');
    assert.equal(prepared.at(-1),level<3?`map${level+1}`:'menu');
    const count = cues.length; game.openSettings(); game.closeSettings(); assert.equal(cues.length,count);
  }
  game.startLevel(3); game.lives=1; game.handleMiss('test');
  assert.equal(cues.at(-1),'lose'); game.showMainMenu(); assert.equal(music.at(-1),'menu');
  game.setState('video'); assert.equal(music.at(-1),null);
});

for (const level of [1, 2, 3]) test(`Map ${level}: the character jumps once per successful block and lands on its visible surface`, () => {
  const game = create(); game.storage.unlockLevel(level); game.startLevel(level);
  game.hazards.update = () => {};
  const startY = game.character.position.y;
  const base = game.landedBlocks.at(-1);
  game.currentBlock.x = base.x + (base.width - game.currentBlock.width) / 2;
  game.dropBlock(); assert.equal(game.character.jumps, 0);
  for (let n = 0; n < 100 && game.floor === 0; n++) game.update(1 / 60);
  assert.equal(game.floor, 1); assert.equal(game.character.jumps, 1);
  assert.equal(game.character.jumping, true);
  for (let n = 0; n < 30; n++) game.update(1 / 60);
  const expected = game.character.perch(game.landedBlocks.at(-1));
  assert.deepEqual(game.character.position, expected);
  assert.ok(expected.y < startY); assert.equal(game.score, 10);
  assert.equal(game.character.jumping, false);
});

for (const [level, score, missing] of [[1, 142, 2], [1, 144, 0], [2, 188, 2], [2, 190, 0], [3, 284, 2], [3, 286, 0]]) {
  test(`Map ${level}: result at ${score} points displays the exact remaining S score`, () => {
    const game = create(); game.storage.unlockLevel(level); game.startLevel(level);
    finish(game, 3, score);
    if(level===3){assert.equal(game.state,'outro');game.finishOutro();game.ui.btnCloseMemory.click();}
    const target = rankSTarget(CONFIG.LEVELS[level].targetBlocks * 10);
    assert.ok(game.ui.endRankProgress.textContent.includes(`Mốc ${target}/`));
    assert.equal(game.ui.endRankProgress.classList.contains('hidden'), false);
    assert.equal(game.ui.endRankProgress.classList.contains('rank-achieved'), missing === 0);
    if (missing) assert.match(game.ui.endRankProgress.textContent, /Còn thiếu 2 điểm/);
    else assert.match(game.ui.endRankProgress.textContent, /Đã đạt hạng S/);
    if (level === 1 && score === 142) assert.match(game.ui.endScore.textContent, /94,7%/);
    assert.equal(game.evaluateRank(score, CONFIG.LEVELS[level].targetBlocks * 10), missing ? 'A' : 'S');
    assert.equal(game.ui.btnNext.disabled, false);
  });
}

test('the S score message preserves the three-star gate and restores normal map results after the final total', () => {
  const game = create(); game.startLevel(1); finish(game, 2, 150);
  assert.match(game.ui.endRankProgress.textContent, /^Đã đạt hạng S/);
  assert.equal(game.ui.btnNext.disabled, true);
  assert.equal(game.storage.isLevelUnlocked(2), false);
  game.storage.unlockLevel(3);game.startLevel(3);finish(game,3,284);game.finishOutro();game.ui.btnCloseMemory.click();
  assert.match(game.ui.endRankProgress.textContent,/Map 3 · Còn thiếu 2 điểm/);
  game.startLevel(1); finish(game, 3, 120);
  assert.match(game.ui.endRankProgress.textContent, /Còn thiếu 24 điểm/);
  assert.equal(game.ui.endRankProgress.classList.contains('hidden'), false);
});

test('the larger character keeps its feet, crop and jump destination on the same platform', () => {
  const game = create(); game.startLevel(1);
  const character = game.character, before = { ...character.position };
  env.calls.length = 0;
  character.render(env.ctx, game.camera);
  const draw = env.calls.find(call => call[0] === 'drawImage');
  assert.equal(character.width, 66);
  assert.deepEqual(draw.slice(2, 6), Object.values(ASSETS.CHARACTER.crop));
  assert.equal(draw[7] + draw[9], 0); // Bottom edge remains at the same foot anchor.
  assert.deepEqual(character.position, before);
  assert.deepEqual(character.target, character.perch(game.landedBlocks[0]));
});

test('narration survives early drops and scoring, freezes in settings and clears between maps', () => {
  const game=create();game.startLevel(1);game.hazards.update=()=>[];
  game.showNarration('Qua những mái nhà\n bầu trời mở ra.');
  const text=game.ui.narration.textContent,block=game.currentBlock;
  assert.equal(text,'Qua những mái nhà\nbầu trời mở ra.');
  const top=game.landedBlocks.at(-1);block.x=top.x+(top.width-block.width)/2;
  game.dropBlock();for(let i=0;i<35;i++)game.update(1/60);
  assert.equal(game.floor,1);assert.equal(game.score,10);
  assert.equal(game.ui.narration.textContent,text);assert.equal(game.ui.narration.classList.contains('show'),true);
  assert.match(game.ui.feedback.textContent,/HOÀN HẢO/);assert.equal(env.timers.get(game.feedbackTimer).ms,650);
  const time=game.narrationTime;game.openSettings();game.update(20);game.closeSettings();assert.equal(game.narrationTime,time);
  game.update(time+.01);assert.equal(game.ui.narration.classList.contains('show'),false);
  game.startLevel(1);assert.equal(game.narrationTime,3.4);game.showMainMenu();assert.equal(game.narrationTime,0);
  assert.equal(game.ui.narration.classList.contains('show'),false);
});

test('character animation freezes in settings, resumes and resets when changing maps or retrying', () => {
  const game = create(); game.startLevel(1);
  const top = game.landedBlocks.at(-1);
  const next = new Block(top.x, top.y - 80, top.width, 80, 'blue', true);
  game.character.jumpTo(next); game.update(.1);
  const frozen = { ...game.character.position };
  game.openSettings(); game.update(2); assert.deepEqual(game.character.position, frozen);
  game.closeSettings(); game.update(.1); assert.notDeepEqual(game.character.position, frozen);
  game.startLevel(1); assert.equal(game.character.jumping, false); assert.equal(game.character.jumps, 0);
  assert.deepEqual(game.character.position, game.character.perch(game.landedBlocks[0]));
});

test('a missed block does not move or advance the character', () => {
  const game = create(); game.startLevel(1);
  const position = { ...game.character.position };
  game.handleMiss('test'); game.update(.5);
  assert.deepEqual(game.character.position, position); assert.equal(game.character.jumps, 0);
  assert.equal(game.floor, 0);
});

test('rapid landings retarget smoothly and reach the newest platform at different frame rates', () => {
  const next = new Block(160, 500, 120, 80, 'blue', true);
  for (const fps of [30, 60, 144]) {
    const c = new StarClimber(); c.reset(new Block(150, 700, 150, 80, 'blue', true));
    c.jumpTo(new Block(180, 620, 120, 80, 'blue', true)); c.update(.1);
    const midway = { ...c.position }; c.jumpTo(next);
    assert.deepEqual(c.position, midway);
    for (let n = 0; n < fps; n++) c.update(1 / fps);
    assert.deepEqual(c.position, c.perch(next)); assert.equal(c.jumps, 2);
  }
});

test('reduced motion snaps to the platform and the final jump can finish behind results', () => {
  const c = new StarClimber({reducedMotion:true}); c.reset(new Block(150, 700, 150, 80, 'blue', true));
  const next = new Block(180, 620, 120, 80, 'blue', true); c.jumpTo(next);
  assert.equal(c.jumping, false); assert.deepEqual(c.position, c.perch(next));
  const game = create(); game.startLevel(1); game.character.jumpTo(next); game.setState('result');
  game.update(.5); assert.equal(game.character.jumping, false);
  assert.deepEqual(game.character.position, game.character.perch(next));
});

test('instability explanation waits for pickup guidance, freezes in settings and resets on replay',()=>{
  const game=create();game.startLevel(1);game.cumulativeInstability=.5;
  const speed=game.currentBlock.swingSpeed;game.updateHazardHint();
  assert.equal(game.instabilityHintShown,false);assert.match(game.ui.hazardHint.textContent,/Thả khối qua sao/);
  game.memoryHintTime=0;game.updateHazardHint();assert.equal(game.instabilityHintTime,6);
  assert.match(game.ui.hazardHint.textContent,/Xếp lệch làm dây lắc nhanh hơn/);
  game.openSettings();game.update(10);game.closeSettings();assert.equal(game.instabilityHintTime,6);
  game.update(.1);assert.equal(game.instabilityHintTime,5.9);assert.equal(game.currentBlock.swingSpeed,speed);
  game.instabilityHintTime=0;game.updateHazardHint();assert.equal(game.instabilityHintTime,0);
  game.startLevel(1);assert.equal(game.instabilityHintShown,false);assert.equal(game.instabilityHintTime,0);
});

test('recovery status stays visible after hint timers expire, counts missing stars and restores the floor display',()=>{
  const game=create();game.startLevel(1);game.floor=15;game.stars.collectedCount=1;
  game.memoryHintTime=0;game.hazardHintTime=0;game.updateHUD();game.updateHazardHint();
  assert.equal(game.ui.floorLabel.textContent,'ĐỦ TẦNG');assert.equal(game.ui.floorProgress.classList.contains('hidden'),true);
  assert.match(game.ui.hazardHint.textContent,/CÒN 2 SAO/);assert.match(game.ui.hazardHint.textContent,/Không cộng điểm/);
  assert.equal(game.ui.hazardHint.classList.contains('hidden'),false);
  game.stars.collectedCount=2;game.updateHUD();assert.match(game.ui.hazardHint.textContent,/CÒN 1 SAO/);
  game.startLevel(1);assert.equal(game.ui.floorLabel.textContent,'TẦNG');assert.equal(game.ui.floorProgress.classList.contains('hidden'),false);
});

test('finishing map 3 enters outro directly, records once and keeps all score details until after memory 3',t=>{
  const game=create();game.storage.unlockLevel(3);game.startJourney(3);
  const played=[],play=soundManager.play;soundManager.play=key=>played.push(key);t.after(()=>{soundManager.play=play;});
  let records=0;const record=game.storage.recordMapResult.bind(game.storage);
  game.storage.recordMapResult=(...args)=>{records++;return record(...args);};
  finish(game,3,284);assert.equal(game.state,'outro');assert.equal(records,1);
  assert.equal(played.filter(key=>key==='win').length,1);assert.equal(game.ui.endModal.classList.contains('hidden'),true);
  game.handleLevelCompletion();game.startOutro();assert.equal(records,1);
  game.finishOutro();assert.equal(game.state,'memory');assert.equal(game.ui.endModal.classList.contains('hidden'),true);
  game.ui.btnCloseMemory.click();assert.equal(game.state,'victory');assert.match(game.ui.endStars.innerHTML,/284\/300 ĐIỂM/);
  assert.match(game.ui.endRankProgress.textContent,/Map 3 · Còn thiếu 2 điểm/);
  assert.equal(game.ui.endScore.textContent,'Tổng điểm lượt chơi: 284/300');assert.match(game.ui.endRunScope.textContent,/1\/3 map: Map 3/);
  assert.equal(game.ui.btnResultHome.classList.contains('hidden'),true);
  game.startLevel(1);finish(game);assert.equal(game.ui.btnResultHome.classList.contains('hidden'),false);
  assert.equal(game.ui.endRunScope.classList.contains('hidden'),true);
});

test('partial journeys show only played maps and historic S records never inflate this run title',()=>{
  const game=create();for(const level of [1,2,3])game.storage.recordMapResult(level,CONFIG.LEVELS[level].targetBlocks*10,'S',3);
  game.startJourney(2);finish(game,3,190);game.advanceLevel();game.ui.btnCloseMemory.click();finish(game,3,286);
  game.finishOutro();game.ui.btnCloseMemory.click();
  assert.equal(game.ui.endScore.textContent,'Tổng điểm lượt chơi: 476/500');assert.match(game.ui.endRunScope.textContent,/2\/3 map: Map 2, Map 3/);
  assert.equal(game.ui.endTitle.textContent,'ĐÃ ĐI HẾT HÀNH TRÌNH!');
  assert.equal(Object.hasOwn(CONFIG,'ITEM_TYPES'),false);assert.equal(Object.hasOwn(CONFIG,'ITEM_SPAWN_INTERVAL_FLOORS'),false);
});

});
