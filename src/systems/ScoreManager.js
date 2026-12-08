export class ScoreManager {
  constructor(saveManager) {
    this.saveManager = saveManager;
    this.reset();
  }

  reset() {
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.jumps = 0;
    this.level = 1;
    this.highScore = this.saveManager.getHighScore();
  }

  /**
   * Award points for a successful Pythagorean jump.
   * @param {number} level
   * @returns {{ pointsEarned: number, breakdown: object, sectionBonus: number }}
   */
  recordSuccess(level) {
    this.jumps += 1;
    this.combo += 1;
    this.level = level;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }

    const base = 10;
    const comboBonus = Math.min(25, (this.combo - 1) * 3);
    const levelBonus = (level - 1) * 4;
    const sectionBonus = this.jumps % 5 === 0 ? 15 : 0;

    const pointsEarned = base + comboBonus + levelBonus + sectionBonus;
    this.score += pointsEarned;

    if (this.score > this.highScore) {
      this.highScore = this.score;
    }

    return {
      pointsEarned,
      sectionBonus,
      breakdown: { base, comboBonus, levelBonus, sectionBonus },
    };
  }

  recordFailure() {
    this.combo = 0;
  }

  getSnapshot() {
    return {
      score: this.score,
      highScore: this.highScore,
      combo: this.combo,
      maxCombo: this.maxCombo,
      jumps: this.jumps,
      level: this.level,
    };
  }
}
