const KEY = 'THE_LAST_STAR_SETTINGS_V2';
const LEGACY_KEY = 'THE_LAST_STAR_SETTINGS_V1';
const volume = (value, fallback) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
function read(key) {
  try { const value=JSON.parse(localStorage.getItem(key)); return value && typeof value==='object' && !Array.isArray(value) ? value : null; }
  catch { return null; }
}

export class SettingsStore {
  constructor() {
    const legacy = read(LEGACY_KEY);
    const shared = legacy?.muted === true ? 0 : volume(legacy?.volume,1);
    const saved = read(KEY);
    this.musicVolume = volume(saved?.musicVolume,shared);
    this.sfxVolume = volume(saved?.sfxVolume,shared);
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ musicVolume: this.musicVolume, sfxVolume: this.sfxVolume }));
    } catch { /* Keep settings for the current session. */ }
  }
}
