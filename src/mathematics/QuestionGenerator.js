import { calculateExactHypotenuse, toPersianDigits } from './PythagoreanEngine.js';

/**
 * Curated difficulty tiers with side lengths strictly in [1..10],
 * mixing integer triples and radical hypotenuses randomly every run.
 */
const LEVEL_RANGES = {
  1: { minSide: 1, maxSide: 5, allowDown: false },
  2: { minSide: 2, maxSide: 7, allowDown: true },
  3: { minSide: 2, maxSide: 9, allowDown: true },
  4: { minSide: 3, maxSide: 10, allowDown: true },
  5: { minSide: 1, maxSide: 10, allowDown: true },
};

function buildPairsForRange(minSide, maxSide) {
  const pairs = [];
  for (let a = minSide; a <= maxSide; a++) {
    for (let b = minSide; b <= maxSide; b++) {
      pairs.push([a, b]);
    }
  }
  return pairs;
}

export class QuestionGenerator {
  constructor() {
    this.recentKeys = [];
    this.previousRunOpeningKeys = [];
    this.currentRunKeys = [];
    this.questionIndex = 0;
  }

  /**
   * Reset for a new run while remembering the previous run's opening questions
   * so restarting the game never repeats the same sequence.
   */
  reset() {
    if (this.currentRunKeys.length > 0) {
      this.previousRunOpeningKeys = this.currentRunKeys.slice(0, 5);
    }
    this.currentRunKeys = [];
    // Keep the most recent questions across restarts so consecutive runs stay distinct
    this.recentKeys = this.recentKeys.slice(-6);
    this.questionIndex = 0;
  }

  /**
   * Compute difficulty level (1..5) from number of completed jumps.
   * @param {number} jumpsCompleted
   * @returns {number}
   */
  getLevelForProgress(jumpsCompleted) {
    if (jumpsCompleted < 2) return 1;
    if (jumpsCompleted < 5) return 2;
    if (jumpsCompleted < 8) return 3;
    if (jumpsCompleted < 12) return 4;
    return 5;
  }

  /**
   * Optional response timer in seconds for higher levels.
   * @param {number} level
   * @returns {number|null}
   */
  getTimeLimitForLevel(level) {
    if (level <= 3) return null;
    if (level === 4) return 40;
    return 30;
  }

  /**
   * Generate the next random, non-repeating Pythagorean question with sides in 1..10.
   * @param {number} jumpsCompleted
   */
  nextQuestion(jumpsCompleted = 0) {
    this.questionIndex += 1;
    const level = this.getLevelForProgress(jumpsCompleted);

    const cfg = LEVEL_RANGES[level] || LEVEL_RANGES[5];
    const allPairs = buildPairsForRange(cfg.minSide, cfg.maxSide);

    const isOpeningOfRun = this.questionIndex <= 5;
    const blockedOpening = isOpeningOfRun ? this.previousRunOpeningKeys : [];

    const candidates = [];
    for (const [a, b] of allPairs) {
      // Avoid duplicate (a, b) or swapped (b, a) recently or in previous run's opening
      const basePairKey = `${a}-${b}`;
      const mirrorPairKey = `${b}-${a}`;
      const usedRecently = this.recentKeys.some(
        (k) => k === basePairKey || k === mirrorPairKey
      );
      const usedInPrevOpening = blockedOpening.some(
        (k) => k === basePairKey || k === mirrorPairKey
      );
      if (!usedRecently && !usedInPrevOpening) {
        candidates.push([a, b]);
      }
    }

    const pool = candidates.length > 0 ? candidates : allPairs;
    const [a, b] = pool[Math.floor(Math.random() * pool.length)];
    const dir = cfg.allowDown && Math.random() < 0.42 ? 'down' : 'up';
    const pairKey = `${a}-${b}`;

    this.recentKeys.push(pairKey);
    if (this.recentKeys.length > 10) {
      this.recentKeys.shift();
    }
    this.currentRunKeys.push(pairKey);

    return this.#formatQuestion(level, a, b, dir);
  }

  #formatQuestion(level, a, b, direction) {
    const { c, sumSq, isExactInteger, displayText } = calculateExactHypotenuse(a, b);
    const signedB = direction === 'up' ? b : -b;
    const dirText = direction === 'up' ? 'بالاتر' : 'پایین‌تر';

    return {
      id: this.questionIndex,
      level,
      a,
      b,
      signedB,
      direction,
      c,
      sumSq,
      isExactInteger,
      displayAnswer: displayText,
      timeLimit: this.getTimeLimitForLevel(level),
      promptLines: {
        horizontal: `طول افقی: ${toPersianDigits(a)} متر`,
        vertical: `اختلاف ارتفاع (${dirText}): ${toPersianDigits(b)} متر`,
        question: 'طول پرش (وتر) چقدر است؟',
      },
    };
  }
}
