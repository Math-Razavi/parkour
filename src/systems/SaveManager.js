const STORAGE_KEY = 'pythagoras_parkour_save_v1';

const DEFAULT_SAVE = {
  highScore: 0,
  bestCombo: 0,
  bestJumps: 0,
  totalGamesPlayed: 0,
  recentRuns: [],
  settings: {
    quality: 'AUTO', // AUTO | LOW | MEDIUM | HIGH
    soundEnabled: true,
    musicEnabled: true,
    volume: 0.75,
  },
};

export class SaveManager {
  constructor() {
    this.data = this.#load();
  }

  #load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_SAVE),
        ...parsed,
        settings: {
          ...DEFAULT_SAVE.settings,
          ...(parsed.settings || {}),
        },
        recentRuns: Array.isArray(parsed.recentRuns) ? parsed.recentRuns.slice(0, 8) : [],
      };
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  #persist() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota / private mode failures cleanly
    }
  }

  getHighScore() {
    return this.data.highScore || 0;
  }

  getStats() {
    return {
      highScore: this.data.highScore || 0,
      bestCombo: this.data.bestCombo || 0,
      bestJumps: this.data.bestJumps || 0,
      totalGamesPlayed: this.data.totalGamesPlayed || 0,
      recentRuns: [...(this.data.recentRuns || [])],
    };
  }

  getSettings() {
    return { ...this.data.settings };
  }

  updateSettings(partial) {
    this.data.settings = {
      ...this.data.settings,
      ...partial,
    };
    this.#persist();
    return this.getSettings();
  }

  recordRun({ score, jumps, maxCombo, level }) {
    this.data.totalGamesPlayed = (this.data.totalGamesPlayed || 0) + 1;
    const isNewRecord = score > (this.data.highScore || 0);
    if (isNewRecord) {
      this.data.highScore = score;
    }
    if (maxCombo > (this.data.bestCombo || 0)) {
      this.data.bestCombo = maxCombo;
    }
    if (jumps > (this.data.bestJumps || 0)) {
      this.data.bestJumps = jumps;
    }

    this.data.recentRuns.unshift({
      score,
      jumps,
      maxCombo,
      level,
      date: new Date().toISOString(),
    });
    this.data.recentRuns = this.data.recentRuns.slice(0, 8);
    this.#persist();
    return { isNewRecord, highScore: this.data.highScore };
  }
}
