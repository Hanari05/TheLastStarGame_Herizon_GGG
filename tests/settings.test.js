import {test, describe, beforeEach, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {SettingsStore} from '../js/settings.js';
import {environment} from './helpers.js';
const V1='THE_LAST_STAR_SETTINGS_V1',V2='THE_LAST_STAR_SETTINGS_V2';
describe('independent audio preferences',()=>{
let env;beforeEach(()=>{env=environment();});afterEach(()=>env.restore());

test('legacy shared volume migrates to both channels; old mute migrates to two zero levels',()=>{
  env.data.set(V1,JSON.stringify({volume:.43,muted:false}));let settings=new SettingsStore();
  assert.equal(settings.musicVolume,.43);assert.equal(settings.sfxVolume,.43);
  env.data.set(V1,JSON.stringify({volume:.43,muted:true}));settings=new SettingsStore();
  assert.equal(settings.musicVolume,0);assert.equal(settings.sfxVolume,0);
});

test('new independent values override the old mute flag and survive reloading',()=>{
  env.data.set(V1,JSON.stringify({volume:.8,muted:true}));
  const settings=new SettingsStore();settings.musicVolume=.62;settings.sfxVolume=.19;settings.save();
  const reloaded=new SettingsStore();assert.equal(reloaded.musicVolume,.62);assert.equal(reloaded.sfxVolume,.19);
  assert.deepEqual(JSON.parse(env.data.get(V2)),{musicVolume:.62,sfxVolume:.19});
  assert.deepEqual(JSON.parse(env.data.get(V1)),{volume:.8,muted:true});
});

test('malformed settings fall back safely and each channel is clamped independently',()=>{
  for(const data of ['null','[]','42','{broken']){
    env.data.set(V2,data);const settings=new SettingsStore();
    assert.equal(settings.musicVolume,1);assert.equal(settings.sfxVolume,1);
  }
  env.data.set(V2,JSON.stringify({musicVolume:-3,sfxVolume:4}));
  const settings=new SettingsStore();assert.equal(settings.musicVolume,0);assert.equal(settings.sfxVolume,1);
});

test('a partial new save recovers the missing channel from legacy preferences',()=>{
  env.data.set(V1,JSON.stringify({volume:.38}));env.data.set(V2,JSON.stringify({musicVolume:.7,sfxVolume:'bad'}));
  const settings=new SettingsStore();assert.equal(settings.musicVolume,.7);assert.equal(settings.sfxVolume,.38);
});

test('blocked browser storage keeps both sliders usable for the session',()=>{
  globalThis.localStorage={getItem(){throw Error('denied');},setItem(){throw Error('denied');}};
  const settings=new SettingsStore();assert.equal(settings.musicVolume,1);assert.equal(settings.sfxVolume,1);
  settings.musicVolume=.2;settings.sfxVolume=.5;assert.doesNotThrow(()=>settings.save());
  assert.equal(settings.musicVolume,.2);assert.equal(settings.sfxVolume,.5);
});
});
