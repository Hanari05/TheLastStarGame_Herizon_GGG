import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../js/game.js';
import { OutroSequence } from '../js/outro.js';
import { soundManager } from '../js/assets.js';
import { environment } from './helpers.js';

let env;
beforeEach(()=>{env=environment();});
afterEach(()=>env.restore());
function ready(stars=3,score=270){
  const game=new Game(env.canvas);game.storage.unlockLevel(3);game.startLevel(3);
  game.floor=30;game.score=score;game.stars.collectedCount=stars;game.handleLevelCompletion();
  return game;
}

test('settings stays hidden and unavailable throughout intro/story, then appears in menu and gameplay',()=>{
  const game=new Game(env.canvas);game.showIntro();
  for(const state of ['intro','story']){
    if(state==='story')game.ui.btnIntro.click();
    assert.equal(game.state,state);assert.equal(game.ui.btnSettings.classList.contains('hidden'),true);
    assert.equal(game.ui.btnSettings.disabled,true);game.openSettings();assert.equal(game.state,state);
  }
  game.ui.btnStorySkip.click();assert.equal(game.state,'start');
  assert.equal(game.ui.btnSettings.classList.contains('hidden'),false);assert.equal(game.ui.btnSettings.disabled,false);
  game.ui.btnSettings.click();assert.equal(game.state,'settings');game.closeSettings();
  game.startLevel(1);assert.equal(game.ui.btnSettings.classList.contains('hidden'),false);
  game.showMainMenu();game.ui.btnStoryReplay.click();assert.equal(game.ui.btnSettings.classList.contains('hidden'),true);
});

test('map 3 requires all three stars and a completed tower before entering outro',()=>{
  const game=ready(2);game.ui.btnNext.click();game.startOutro();assert.equal(game.state,'result');
  game.stars.collectedCount=3;game.floor=29;game.startOutro();assert.equal(game.state,'result');
  game.floor=30;game.startOutro();assert.equal(game.state,'outro');
  assert.equal(game.ui.endModal.classList.contains('hidden'),true);
  assert.equal(game.ui.hud.classList.contains('hidden'),true);
  assert.equal(game.ui.btnSettings.classList.contains('hidden'),true);
  game.ui.btnStartGame.click();game.openSettings();assert.equal(game.state,'outro');
});

test('manual Next traverses all five shots in order and finishes exactly once with saved scores intact',()=>{
  const game=ready();const saved=structuredClone(game.storage.data);
  let completed=0;const show=game.showVictoryScreen.bind(game);game.showVictoryScreen=()=>{completed++;show();};
  game.advanceLevel();
  for(let n=0;n<5;n++){
    assert.equal(game.state,'outro');assert.equal(game.ui.outroCounter.textContent,`${n+1} / 5`);
    assert.ok(game.ui.outroCaption.textContent.length>15);
    assert.equal(game.ui.btnNextOutro.textContent,n===4?'KẾT THÚC':'TIẾP');
    game.ui.btnNextOutro.click();
  }
  assert.equal(game.state,'memory');assert.equal(completed,0);
  assert.match(game.ui.memoryTitle.textContent,/KÝ ỨC 3/);
  assert.equal(game.ui.memoryModal.classList.contains('hidden'),false);
  assert.equal(game.ui.endModal.classList.contains('hidden'),true);
  assert.equal(game.ui.btnCloseMemory.textContent,'XEM TỔNG KẾT');
  game.ui.btnCloseMemory.click();assert.equal(game.state,'victory');assert.equal(completed,1);
  assert.equal(game.ui.memoryModal.classList.contains('hidden'),true);
  assert.doesNotMatch(game.ui.endHint.textContent,/KÝ ỨC 3/);
  assert.equal(game.ui.endScore.textContent,'Tổng điểm lượt chơi: 270/300');
  assert.deepEqual(game.storage.data,saved);assert.equal(game.outro.done,true);
  game.ui.btnSkipOutro.click();game.ui.btnNextOutro.click();game.update(100);assert.equal(completed,1);
});

for(const fps of [30,60,144])test(`auto outro reaches memory 3 at ${fps} FPS before results`,()=>{
  const game=ready();game.advanceLevel();
  for(let n=0;n<Math.ceil(game.outro.duration*fps)+1;n++)game.update(1/fps);
  assert.equal(game.state,'memory');assert.equal(game.outro.done,true);
  assert.equal(game.ui.outroScreen.classList.contains('hidden'),true);
  assert.equal(game.ui.endModal.classList.contains('hidden'),true);
  assert.equal(game.ui.memoryModal.classList.contains('hidden'),false);
  env.calls.length=0;game.render();assert.ok(env.calls.some(call=>call[0]==='fillRect'));
  game.ui.btnCloseMemory.click();assert.equal(game.state,'victory');
  assert.equal(game.ui.endModal.classList.contains('hidden'),false);
});

test('background tab freezes the outro timeline and resuming does not skip a shot',()=>{
  const game=ready();game.advanceLevel();game.update(2);const elapsed=game.outro.elapsed;
  env.document.hidden=true;env.document.dispatch('visibilitychange');game.update(100);
  assert.equal(game.outro.elapsed,elapsed);assert.equal(game.state,'outro');
  env.document.hidden=false;env.document.dispatch('visibilitychange');game.update(.1);
  assert.ok(Math.abs(game.outro.elapsed-elapsed-.1)<1e-8);
});

test('cinematic uses real frame time while gameplay keeps its physics cap; returning to tab resets the clock',()=>{
  const game=ready();game.advanceLevel();game.lastTime=0;game.loop(500);
  assert.equal(game.outro.elapsed,.5);
  env.document.hidden=true;env.document.dispatch('visibilitychange');game.loop(10000);
  assert.equal(game.outro.elapsed,.5);
  env.document.hidden=false;env.document.dispatch('visibilitychange');game.loop(25000);
  assert.equal(game.outro.elapsed,.5);game.loop(25500);assert.equal(game.outro.elapsed,1);
  game.finishOutro();assert.equal(game.ui.hud.classList.contains('hidden'),true);
  game.startLevel(3);let step;game.update=dt=>{step=dt;};game.lastTime=0;game.loop(500);
  assert.equal(step,.1);
});

test('Skip and Escape finish once; subsequent replay resets the timeline and cannot accept stale controls',()=>{
  const game=ready();game.advanceLevel();
  env.window.dispatch('keydown',{code:'Escape'});assert.equal(game.state,'memory');
  game.ui.btnCloseMemory.click();assert.equal(game.state,'victory');
  game.ui.btnReplay.click();assert.equal(game.state,'playing');assert.equal(game.floor,0);
  assert.equal(game.outro.done,false);assert.equal(game.outro.active,false);
  game.ui.btnSkipOutro.click();game.ui.btnNextOutro.click();assert.equal(game.state,'playing');
  game.floor=30;game.stars.collectedCount=3;game.handleLevelCompletion();game.advanceLevel();
  assert.equal(game.outro.elapsed,0);game.ui.btnSkipOutro.click();assert.equal(game.state,'memory');
  game.ui.btnCloseMemory.click();assert.equal(game.state,'victory');
  game.ui.btnNext.click();assert.equal(game.state,'start');assert.equal(game.ui.btnSettings.disabled,false);
});

test('returning to menu cancels the sequence and late advances cannot reopen victory',()=>{
  const game=ready();game.advanceLevel();game.update(3);game.showMainMenu();
  game.update(100);game.finishOutro();game.nextOutro();
  assert.equal(game.state,'start');assert.equal(game.outro.active,false);
  assert.equal(game.ui.endModal.classList.contains('hidden'),true);
});

test('memory 3 keeps its image under settings and cannot reopen after leaving to menu',()=>{
  const game=ready();game.advanceLevel();game.finishOutro();
  assert.equal(game.state,'memory');assert.match(game.ui.memoryImg.src,/memory-sky-v1\.webp$/);
  assert.ok(game.ui.memoryImg.alt.length>20);assert.equal(game.pendingNextLevel,null);
  assert.equal(env.document.activeElement,game.ui.btnCloseMemory);
  const loaded=game.ui.memoryImg.onload;game.openSettings();loaded();game.closeSettings();
  assert.equal(game.state,'memory');assert.equal(game.ui.memoryImg.classList.contains('hidden'),false);
  assert.equal(game.outro.done,true);
  game.showMainMenu();loaded();game.ui.btnCloseMemory.click();game.finishOutro();
  assert.equal(game.state,'start');assert.equal(game.ui.endModal.classList.contains('hidden'),true);
});

test('memory 1 and 2 keep their journey button after returning from the final memory',()=>{
  const game=ready();game.advanceLevel();game.finishOutro();
  game.startLevel(1);game.floor=15;game.stars.collectedCount=3;game.handleLevelCompletion();game.advanceLevel();
  assert.equal(game.ui.btnCloseMemory.textContent,'TIẾP TỤC HÀNH TRÌNH');
  game.ui.btnCloseMemory.click();assert.equal(game.currentLevel,2);assert.equal(game.state,'playing');
});

test('outro retains map 3 music and inherits mute/volume without starting a new soundtrack',t=>{
  const tracks=[],original=soundManager.setMusic;
  soundManager.setMusic=key=>tracks.push(key);t.after(()=>{soundManager.setMusic=original;});
  const game=ready();game.settings.musicVolume=0;game.settings.sfxVolume=.27;game.applyAudioSettings();game.advanceLevel();
  assert.equal(tracks.at(-1),'map3');assert.equal(soundManager.musicLevel,.28);
  assert.equal(soundManager.musicVolume,0);assert.equal(soundManager.sfxVolume,.27);
  game.ui.btnSkipOutro.click();assert.equal(tracks.at(-1),'map3');assert.equal(soundManager.musicLevel,.15);
});

test('outro keyboard focus stays on Skip/Next and Space advances one shot',()=>{
  const game=ready();game.advanceLevel();assert.equal(env.document.activeElement,game.ui.btnSkipOutro);
  env.window.dispatch('keydown',{code:'Tab'});assert.equal(env.document.activeElement,game.ui.btnNextOutro);
  env.window.dispatch('keydown',{code:'Tab'});assert.equal(env.document.activeElement,game.ui.btnSkipOutro);
  env.window.dispatch('keydown',{code:'Space'});assert.equal(game.outro.phase.index,1);
});

test('the star rises and shrinks toward the sky; reduced-motion keeps each pose still',()=>{
  const sequence=new OutroSequence();
  assert.ok(sequence.heroPose(2,.8).y<sequence.heroPose(2,.2).y);
  assert.ok(sequence.heroPose(2,.8).size<sequence.heroPose(2,.2).size);
  const still=new OutroSequence({reducedMotion:true});
  assert.deepEqual(still.heroPose(0,.1),still.heroPose(0,.8));
  assert.deepEqual(still.heroPose(2,.1),still.heroPose(2,.8));
  still.start();still.update(4);assert.equal(still.captionOpacity,1);
});
