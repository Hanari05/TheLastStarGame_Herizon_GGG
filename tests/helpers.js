import { readFileSync } from 'node:fs';
import { ASSETS, assetLoader, soundManager } from '../js/assets.js';
import { SoundManager } from '../js/audio.js';

export class Element {
  constructor(id, classes = '') {
    this.id = id;
    this.classes = new Set(classes.split(/\s+/));
    this.classList = {
      add: value => this.classes.add(value),
      remove: value => this.classes.delete(value),
      contains: value => this.classes.has(value)
    };
    this.listeners = new Map();
    this.attributes = new Map();
    this.style = {};
    this.dataset = {};
    this.textContent = '';
    this.innerHTML = '';
    this.disabled = false;
    this.offsetWidth = 450;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  dispatch(type, values = {}) {
    const event = { target: this, defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; }, ...values };
    for (const listener of this.listeners.get(type) || []) listener(event);
    return event;
  }
  click() { if (!this.disabled) this.dispatch('click'); }
  setAttribute(name, value) { this.attributes.set(name, value); }
  removeAttribute(name) { this.attributes.delete(name); if (name === 'src') this.src = ''; }
  closest() { return null; }
  focus() { globalThis.document.activeElement = this; }
  pause() { this.paused = true; }
  play() { this.paused = false; return Promise.resolve(); }
}

export function environment() {
  const names = ['document', 'window', 'localStorage', 'Image', 'requestAnimationFrame', 'setTimeout', 'clearTimeout', 'fetch'];
  const originals = Object.fromEntries(names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const elements = new Map([...html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)].map(match =>
    [match[1], new Element(match[1], match[0].match(/class="([^"]*)"/)?.[1] || '')]));
  const window = new Element('window');
  const document = new Element('document');
  document.hidden = false;
  document.getElementById = id => elements.get(id) || null;
  const calls = [];
  const ctx = new Proxy({}, {
    get(object, key) { return object[key] ?? ((...args) => {
      calls.push([key, ...args]);
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return { addColorStop() {} };
    }); },
    set(object, key, value) { object[key] = value; return true; }
  });
  const canvas = elements.get('gameCanvas');
  canvas.getContext = () => ctx;
  const data = new Map();
  const timers = new Map();
  let timerId = 0;
  Object.assign(globalThis, {
    document, window,
    localStorage: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) },
    Image: class { complete = true; naturalWidth = 804; naturalHeight = 4096; },
    requestAnimationFrame: () => 0,
    setTimeout: (fn, ms) => { timers.set(++timerId, { fn, ms }); return timerId; },
    clearTimeout: id => timers.delete(id),
    fetch: () => Promise.resolve({ ok: false })
  });
  assetLoader.images.clear();
  Object.assign(soundManager, new SoundManager({ music: ASSETS.MUSIC, sounds: ASSETS.SOUNDS }));
  return {
    canvas, elements, window, document, calls, ctx, data, timers,
    restore() {
      for (const name of names) {
        if (originals[name]) Object.defineProperty(globalThis, name, originals[name]);
        else delete globalThis[name];
      }
    }
  };
}
