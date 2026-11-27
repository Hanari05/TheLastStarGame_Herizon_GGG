import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SoundManager } from '../js/audio.js';

class Param {
  value=1; events=[];
  cancelAndHoldAtTime(time) { this.events.push(['hold',time]); }
  linearRampToValueAtTime(value,time) { this.value=value; this.events.push(['ramp',value,time]); }
}
class Context {
  currentTime=0; state='suspended'; destination={}; sources=[];
  createGain() { return {gain:new Param(),connect(){},disconnect(){}}; }
  createBufferSource() {
    const source={connect(){},disconnect(){}, start(time=0){this.startTime=time;},stop(time){this.stopTime=time;}};
    this.sources.push(source); return source;
  }
  decodeAudioData() { return Promise.resolve({duration:30}); }
  resume() { this.state='running'; return Promise.resolve(); }
  suspend() { this.state='suspended'; return Promise.resolve(); }
}
const flush = async () => { for(let i=0;i<30;i++) await Promise.resolve(); };
function setup(t) {
  const oldWindow=globalThis.window, oldFetch=globalThis.fetch;
  const requests=[];
  globalThis.window={AudioContext:Context};
  globalThis.fetch=async (src, options) => {requests.push({src,options});return {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)};};
  t.after(()=>{globalThis.window=oldWindow;globalThis.fetch=oldFetch;});
  const sound=new SoundManager({music:{menu:'menu.mp3',map1:'map1.mp3',map2:'map2.mp3'},sounds:{win:'win.mp3',lose:'lose.mp3',drop:'drop.mp3'}});
  return {sound,requests};
}

test('music waits for gesture, loops on audio clock and same-map replay never restarts it', async t=>{
  const {sound,requests}=setup(t);
  sound.setMusic('map1'); assert.equal(sound.ctx,null); assert.equal(requests.length,1);
  sound.unlock(); await flush();
  const source=sound.currentMusic.source;
  assert.equal(source.loop,true); assert.equal(source.loopEnd,30);
  sound.ctx.currentTime=29.99; sound.setMusic('map1'); sound.unlock(); await flush();
  assert.equal(sound.currentMusic.source,source);
  assert.equal(requests.filter(x=>x.src==='map1.mp3').length,1);
});

test('map changes overlap fade ramps, release previous music and video fades music out', async t=>{
  const {sound}=setup(t); sound.setMusic('menu'); sound.unlock(); await flush();
  const previous=sound.currentMusic;
  sound.ctx.currentTime=12; sound.setMusic('map2'); await flush();
  assert.equal(sound.currentMusic.key,'map2');
  assert.deepEqual(previous.gain.gain.events.at(-1),['ramp',0,12.2]);
  assert.equal(previous.source.stopTime,12.22);
  previous.source.onended(); assert.equal(sound.voices.has(previous),false);
  const current=sound.currentMusic; sound.setMusic(null);
  assert.equal(sound.currentMusic,null); assert.equal(current.source.stopTime,12.22);
});

test('old scene fades immediately while a cold track is still downloading', async t=>{
  const {sound}=setup(t); sound.setMusic('menu'); sound.unlock(); await flush();
  const old=sound.currentMusic;
  let resolveDownload;
  globalThis.fetch=()=>new Promise(resolve=>{resolveDownload=resolve;});
  sound.ctx.currentTime=5; sound.setMusic('map1');
  assert.equal(sound.currentMusic,null);
  assert.equal(old.source.stopTime,5.22);
  assert.deepEqual(old.gain.gain.events.at(-1),['ramp',0,5.2]);
  // Decode/download latency cannot extend the outgoing music.
  sound.ctx.currentTime=8;
  resolveDownload({ok:true,arrayBuffer:async()=>new ArrayBuffer(4)}); await flush();
  assert.equal(sound.currentMusic.key,'map1'); assert.equal(sound.currentMusic.startedAt,8);
  assert.equal(old.source.stopTime,5.22);
});

test('prepared tracks switch in the same call, reuse downloads and bound decoded cache to two', async t=>{
  const {sound,requests}=setup(t); sound.setMusic('menu'); sound.unlock(); await flush();
  sound.prepareMusic('map1'); await flush();
  sound.ctx.currentTime=4; sound.setMusic('map1');
  assert.equal(sound.currentMusic.key,'map1'); assert.equal(sound.currentMusic.startedAt,4);
  sound.prepareMusic('menu'); await flush(); sound.setMusic('menu');
  assert.equal(sound.currentMusic.key,'menu');
  assert.equal(requests.filter(x=>x.src==='menu.mp3').length,1);
  sound.prepareMusic('map2'); await flush(); sound.setMusic('map2');
  sound.prepareMusic('menu'); await flush();
  assert.ok(sound.musicBuffers.size<=2);
  assert.ok(sound.musicBuffers.has('map2')); assert.ok(sound.musicBuffers.has('menu'));
  const source=sound.currentMusic.source; sound.setMusic('map2'); assert.equal(sound.currentMusic.source,source);
  sound.setMusic('map1'); await flush(); assert.equal(sound.currentMusic.key,'map1');
  assert.equal(requests.filter(x=>x.src==='map1.mp3').length,1); // Re-decode from compressed bytes, no extra download.
});

test('rapid A-B-C-A transitions leave every outgoing voice with a short stop deadline', async t=>{
  const {sound}=setup(t); sound.setMusic('menu'); sound.unlock(); await flush();
  for (const key of ['map1','map2','menu']) {
    const previous=sound.currentMusic;
    sound.ctx.currentTime+=.05; const changedAt=sound.ctx.currentTime;
    sound.setMusic(key); assert.equal(previous.source.stopTime,changedAt+.22);
    await flush(); assert.equal(sound.currentMusic.key,key);
  }
});

test('slow earlier map requests cannot replace the latest scene', async t=>{
  const {sound}=setup(t); const deferred={};
  globalThis.fetch=src=>new Promise(resolve=>{deferred[src]=()=>resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(4)});});
  sound.setMusic('menu'); sound.unlock(); sound.setMusic('map1'); sound.setMusic('map2');
  deferred['map2.mp3'](); await flush(); assert.equal(sound.currentMusic.key,'map2');
  deferred['menu.mp3'](); deferred['map1.mp3'](); await flush();
  assert.equal(sound.currentMusic.key,'map2'); assert.equal(sound.ctx.sources.length,1);
});

test('mute, volume, ducking and background suspend apply to the shared audio graph', async t=>{
  const {sound}=setup(t); sound.setMusic('menu'); sound.unlock(); await flush();
  sound.setVolume(.3); sound.setMuted(true); assert.equal(sound.masterGain.gain.value,0);
  sound.setVolume(.1); sound.setMuted(false); assert.equal(sound.masterGain.gain.value,.1);
  sound.setMusicLevel(.15); assert.equal(sound.musicBus.gain.value,.15);
  const source=sound.currentMusic.source;
  sound.setHidden(true); assert.equal(sound.ctx.state,'suspended');
  sound.setHidden(false); assert.equal(sound.ctx.state,'running'); assert.equal(sound.currentMusic.source,source);
  const count=sound.ctx.sources.length; sound.setMuted(true); await sound.play('drop'); assert.equal(sound.ctx.sources.length,count);
});

test('result cues play once and pending cues are cancelled by replay or mute', async t=>{
  const {sound}=setup(t); sound.setMusic('map1'); sound.unlock(); await flush();
  await sound.play('win'); assert.equal(sound.ctx.sources.length,2);
  assert.equal(sound.ctx.sources.at(-1).loop,undefined);
  sound.stopEffects(); assert.equal(sound.ctx.sources.at(-1).stopTime,.04);
  const cue=sound.play('lose'); sound.stopEffects(); await cue;
  assert.equal(sound.ctx.sources.length,2);
  const muted=sound.play('drop'); sound.setMuted(true); await muted;
  assert.equal(sound.ctx.sources.length,2);
});

test('audio download failure keeps gameplay safe and can retry on next gesture', async t=>{
  const {sound}=setup(t); const warn=console.warn; console.warn=()=>{}; t.after(()=>{console.warn=warn;});
  globalThis.fetch=async()=>({ok:false}); sound.setMusic('menu'); sound.unlock(); await flush();
  assert.equal(sound.currentMusic,null); assert.equal(sound.musicLoading,null);
  globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(4)});
  sound.unlock(); await flush(); assert.equal(sound.currentMusic.key,'menu');
});
