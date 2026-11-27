const KEY = 'THE_LAST_STAR_SETTINGS_V1';

export class SettingsStore {
  constructor() {
    this.muted = false;
    this.volume = 1;
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      this.muted = saved?.muted === true;
      if (Number.isFinite(saved?.volume)) this.volume = Math.max(0, Math.min(1, saved.volume));
    } catch { /* Default settings also work when browser storage is unavailable. */ }
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ muted: this.muted, volume: this.volume }));
    } catch { /* Keep settings for the current session. */ }
  }
}
