// Music assets contain a three-second equal-power tail/head crossfade.
// AudioBufferSource.loop repeats decoded samples on the audio clock: no timers or
// HTML media ended events can introduce a gap at the seam.
export class SoundManager {
  constructor({ music = {}, sounds = {} } = {}) {
    this.music = music;
    this.sounds = sounds;
    this.ctx = null;
    this.masterGain = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.musicVolume = 1;
    this.sfxVolume = 1;
    this.volume = 1;
    this.isMuted = false;
    this.unlocked = false;
    this.hidden = false;
    this.desiredMusic = null;
    this.currentMusic = null;
    this.musicLoading = null;
    this.musicRequest = 0;
    this.musicLevel = .34;
    this.buffers = new Map(); // Small SFX use a separate cache from full tracks.
    this.musicData = new Map(); // Compressed bytes are small enough to reuse.
    this.musicBuffers = new Map(); // At most two fully decoded tracks.
    this.musicLoads = new Map();
    this.warmKey = null;
    this.voices = new Set();
    this.effectGeneration = 0;
  }

  setMuted(value) {
    const muted=value===true;
    if(muted&&!this.isMuted)this.stopEffects();
    this.isMuted=muted;this.updateVolume();
  }
  setMusicVolume(value) {
    if (Number.isFinite(value)) this.musicVolume = Math.max(0,Math.min(1,value));
    if (this.musicBus) this.ramp(this.musicBus.gain,this.musicVolume*this.musicLevel,.035);
  }
  setSfxVolume(value) {
    const previous=this.sfxVolume;
    if (Number.isFinite(value)) this.sfxVolume = Math.max(0,Math.min(1,value));
    if(previous>0&&this.sfxVolume===0)this.stopEffects();
    if (this.sfxBus) this.ramp(this.sfxBus.gain,this.sfxVolume,.035);
  }
  setVolume(value) {
    if (Number.isFinite(value)) this.volume = Math.max(0, Math.min(1, value));
    this.updateVolume();
  }
  updateVolume() {
    if (this.ctx && this.masterGain) this.ramp(this.masterGain.gain, this.isMuted ? 0 : this.volume, .035);
  }
  ramp(param, value, seconds) {
    const now = this.ctx.currentTime;
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else { param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); }
    param.linearRampToValueAtTime(value, now + seconds);
  }

  // Called from trusted pointer/key events, including the first intro/menu tap.
  unlock() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx({ sampleRate: 32000 });
        this.masterGain = this.ctx.createGain();
        this.musicBus = this.ctx.createGain();
        this.sfxBus = this.ctx.createGain();
        this.musicBus.gain.value = this.musicVolume*this.musicLevel;
        this.sfxBus.gain.value = this.sfxVolume;
        this.musicBus.connect(this.masterGain);
        this.sfxBus.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.masterGain.gain.value = this.isMuted ? 0 : this.volume;
      }
      this.unlocked = true;
      if (!this.hidden && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      for (const src of Object.values(this.sounds)) if (src) this.load(src).catch(() => {});
      void this.changeMusic();
      if (this.warmKey) this.prepareMusic(this.warmKey);
    } catch { /* A browser without audio must still run the game. */ }
  }

  setHidden(hidden) {
    const wasHidden=this.hidden;
    this.hidden = hidden===true;
    if(this.hidden&&!wasHidden)this.stopEffects({immediate:true});
    if (!this.ctx || !this.unlocked) return;
    const action = this.hidden ? this.ctx.suspend() : this.ctx.resume();
    action.catch(() => {});
  }

  setMusicLevel(level) {
    this.musicLevel = level;
    if (this.musicBus) this.ramp(this.musicBus.gain, this.musicVolume*level, .35);
  }

  setMusic(key, { preload = true } = {}) {
    key = this.music[key] ? key : null;
    if (this.desiredMusic !== key) {
      this.desiredMusic = key;
      this.musicRequest++;
      this.musicLoading = null;
      // Do this BEFORE awaiting the next download/decode. A cold/missing track
      // must never leave the old scene's music playing at full volume.
      this.fadeOut(this.currentMusic);
      this.currentMusic = null;
      if (key && preload) this.prepareMusic(key, { warm: false });
    }
    if (this.unlocked) void this.changeMusic();
  }

  async loadMusic(key) {
    if (this.musicBuffers.has(key)) {
      const buffer = this.musicBuffers.get(key);
      this.musicBuffers.delete(key); this.musicBuffers.set(key, buffer);
      return buffer;
    }
    if (this.musicLoads.has(key)) return this.musicLoads.get(key);
    if (!this.musicData.has(key)) {
      const request = (async () => {
        const response = await fetch(this.music[key]);
        if (!response.ok) throw new Error(`Music unavailable: ${key}`);
        return response.arrayBuffer();
      })();
      this.musicData.set(key, request);
      request.catch(() => { if (this.musicData.get(key) === request) this.musicData.delete(key); });
    }
    const request = (async () => {
      const data = await this.musicData.get(key);
      if (!this.ctx) return null; // Prefetch bytes before the first gesture.
      const buffer = await this.ctx.decodeAudioData(data.slice(0));
      // Ignore obsolete prefetches so rapid scene changes cannot fill the cache.
      if (key === this.desiredMusic || key === this.warmKey) {
        this.musicBuffers.set(key, buffer);
        this.trimMusicCache();
      }
      return buffer;
    })();
    this.musicLoads.set(key, request);
    try { return await request; }
    finally { if (this.musicLoads.get(key) === request) this.musicLoads.delete(key); }
  }

  trimMusicCache() {
    for (const key of this.musicBuffers.keys()) {
      if (this.musicBuffers.size <= 2) break;
      if (key !== this.desiredMusic && key !== this.warmKey) this.musicBuffers.delete(key);
    }
  }

  prepareMusic(key, { warm = true } = {}) {
    if (!this.music[key]) return;
    if (warm) this.warmKey = key;
    void this.loadMusic(key).catch(() => {}); // Playback reports failures; preload stays silent.
  }

  async load(src, { cache = true, signal } = {}) {
    if (cache && this.buffers.has(src)) return this.buffers.get(src);
    const request = (async () => {
      const response = await fetch(src, { signal });
      if (!response.ok) throw new Error(`Audio unavailable: ${src}`);
      return this.ctx.decodeAudioData(await response.arrayBuffer());
    })();
    if (cache) this.buffers.set(src, request);
    try { return await request; }
    catch (error) { if (cache) this.buffers.delete(src); throw error; }
  }

  fadeOut(voice) {
    if (!voice || voice.stopping) return;
    voice.stopping = true;
    this.ramp(voice.gain.gain, 0, .2);
    voice.sourceStopAt = this.ctx.currentTime + .22;
    voice.source.stop(voice.sourceStopAt);
  }

  async changeMusic() {
    const key = this.desiredMusic;
    if (!this.ctx) return;
    if (!key) {
      this.fadeOut(this.currentMusic);
      this.currentMusic = null;
      return;
    }
    if (this.currentMusic?.key === key || this.musicLoading === key) return;
    const token = this.musicRequest;
    this.musicLoading = key;
    try {
      // A prepared track starts synchronously, without waiting for network I/O.
      let buffer = this.musicBuffers.get(key) || await this.loadMusic(key);
      // A byte-only preload may finish as audio unlocks. Keep ownership of the
      // pending request while decoding, so another gesture cannot start a copy.
      if (!buffer && token === this.musicRequest) buffer = await this.loadMusic(key);
      if (!buffer || token !== this.musicRequest || this.currentMusic?.key === key) return;
      const source = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = buffer.duration;
      source.connect(gain);
      gain.connect(this.musicBus);
      gain.gain.value = 0;
      const voice = { key, source, gain, startedAt: this.ctx.currentTime };
      this.voices.add(voice);
      source.onended = () => { source.disconnect(); gain.disconnect(); this.voices.delete(voice); };
      source.start();
      this.ramp(gain.gain, 1, .22);
      this.currentMusic = voice;
      this.trimMusicCache();
    } catch (error) {
      if (token === this.musicRequest && error.name !== 'AbortError') console.warn('Không tải được nhạc nền:', key);
    } finally {
      if (token === this.musicRequest) this.musicLoading = null;
    }
  }

  async play(type) {
    if (this.isMuted || this.hidden || this.sfxVolume === 0) return;
    this.unlock();
    if (!this.ctx) return;
    const request = this.musicRequest;
    const generation = this.effectGeneration;
    const requestedAt = this.ctx.currentTime;
    if (this.sounds[type]) {
      try {
        const buffer = await this.load(this.sounds[type]);
        // Never play a late cue after leaving the scene or toggling mute.
        if (this.isMuted || this.hidden || this.sfxVolume === 0 || request !== this.musicRequest || generation !== this.effectGeneration || this.ctx.currentTime - requestedAt > .5) return;
        const source = this.ctx.createBufferSource();
        const gain = this.ctx.createGain();
        source.buffer = buffer;
        gain.gain.value = ['win', 'lose'].includes(type) ? .65 : .55;
        source.connect(gain); gain.connect(this.sfxBus);
        const voice = { source, gain, effect: true };
        this.voices.add(voice);
        source.onended = () => { source.disconnect(); gain.disconnect(); this.voices.delete(voice); };
        source.start();
        return;
      } catch {
        if (request !== this.musicRequest || generation !== this.effectGeneration) return;
        // Retain a short synthesized cue if loading fails.
      }
    }
    this.synthesize(type);
  }

  stopEffects({immediate=false} = {}) {
    this.effectGeneration++;
    for (const voice of this.voices) if (voice.effect) {
      this.ramp(voice.gain.gain, 0, immediate?0:.03);
      voice.source.stop(this.ctx.currentTime + (immediate?0:.04));
    }
  }

  synthesize(type) {
    const tones = {windWarning:[360,520,.14,.035,'sine'],seagullWarning:[820,1060,.12,.04,'sine'],meteorWarning:[420,560,.12,.035,'sine'],meteorImpact:[140,60,.22,.08,'triangle'],seagull:[760,510,.1,.07,'triangle'],whirlwind:[300,520,.18,.045,'sine'],click:[660,880,.065,.09,'sine'],drop:[400,200,.08,.15,'sine'],land:[320,120,.1,.25,'triangle'],star:[587,880,.3,.2,'sine'],miss:[160,70,.18,.15,'triangle'],win:[523,1046,.4,.2,'sine'],lose:[220,110,.4,.2,'triangle']};
    if (!tones[type] || this.isMuted || this.hidden || this.sfxVolume === 0) return;
    const [from,to,duration,level,shape] = tones[type];
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = shape;
    osc.frequency.setValueAtTime(from,now);
    osc.frequency.exponentialRampToValueAtTime(to,now+duration);
    const soft = ['click','seagullWarning','windWarning','seagull','whirlwind','meteorWarning','meteorImpact'].includes(type);
    gain.gain.setValueAtTime(soft ? 0 : level,now);
    if (soft) gain.gain.linearRampToValueAtTime(level,now+(type === 'click' ? .006 : .012));
    gain.gain.linearRampToValueAtTime(0,now+duration);
    osc.connect(gain); gain.connect(this.sfxBus);
    const voice={source:osc,gain,effect:true};this.voices.add(voice);
    osc.onended = () => { osc.disconnect(); gain.disconnect();this.voices.delete(voice); };
    osc.start(now); osc.stop(now+duration);
  }
}
