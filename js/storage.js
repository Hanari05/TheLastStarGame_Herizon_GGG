import { CONFIG } from './config.js';

const LEVELS = Object.keys(CONFIG.LEVELS).map(Number);
const RANKS = ['-', 'C', 'B', 'A', 'S'];
const validLevel = level => Number.isInteger(level) && LEVELS.includes(level);

function normalize(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const levelList = value => Array.isArray(value)
    ? [...new Set(value.filter(validLevel))].sort((a, b) => a - b) : [];
  const unlockedLevels = [...new Set([1, ...levelList(source.unlockedLevels)])].sort((a, b) => a - b);
  const completedLevels = levelList(source.completedLevels);
  const bestScores = {};
  const bestRanks = {};
  for (const level of LEVELS) {
    const score = source.bestScores?.[level];
    bestScores[level] = Number.isFinite(score)
      ? Math.max(0, Math.min(CONFIG.LEVELS[level].targetBlocks * 10, score)) : 0;
    const rank = source.bestRanks?.[level];
    bestRanks[level] = RANKS.includes(rank) ? rank : '-';
    // Repair saves affected by the previous bestRanks overwrite bug.
    if (completedLevels.includes(level)) bestRanks[level] = 'S';
  }
  return { unlockedLevels, completedLevels, bestScores, bestRanks, introSeen: source.introSeen === true };
}

export class StorageManager {
  constructor() {
    this.STORAGE_KEY = 'THE_LAST_STAR_DATA_V2';
    this.data = this.load();
  }

  load() {
    let raw;
    try {
      raw = JSON.parse(localStorage.getItem(this.STORAGE_KEY));
    } catch (error) {
      console.warn('Không đọc được dữ liệu lưu, dùng dữ liệu mặc định.', error);
    }
    return normalize(raw);
  }

  save() {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.data));
      return true;
    } catch {
      return false; // The in-memory game remains playable when storage is unavailable.
    }
  }

  isLevelUnlocked(level) {
    return validLevel(level) && this.data.unlockedLevels.includes(level);
  }

  getContinueLevel() {
    return Math.max(...this.data.unlockedLevels);
  }

  unlockLevel(level) {
    if (!validLevel(level)) return false;
    if (!this.isLevelUnlocked(level)) {
      this.data.unlockedLevels.push(level);
      this.data.unlockedLevels.sort((a, b) => a - b);
      this.save();
    }
    return true;
  }

  recordMapResult(level, score, rank, starsGot) {
    if (!validLevel(level) || !Number.isFinite(score) || score < 0 ||
        !RANKS.slice(1).includes(rank) || !Number.isInteger(starsGot) || starsGot < 0 || starsGot > 3) {
      return false;
    }
    const maxScore = CONFIG.LEVELS[level].targetBlocks * 10;
    this.data.bestScores[level] = Math.max(this.data.bestScores[level], Math.min(score, maxScore));
    if (RANKS.indexOf(rank) > RANKS.indexOf(this.data.bestRanks[level])) {
      this.data.bestRanks[level] = rank;
    }
    if (starsGot === 3 && level < Math.max(...LEVELS)) this.unlockLevel(level + 1);
    if (rank === 'S' && !this.isMapCompleted(level)) this.data.completedLevels.push(level);
    return this.save();
  }

  isMapCompleted(level) {
    return validLevel(level) && this.data.completedLevels.includes(level);
  }

  markIntroSeen() {
    this.data.introSeen = true;
    this.save();
  }
}
