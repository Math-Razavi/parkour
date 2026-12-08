export class HealthManager {
  constructor(maxHearts = 3) {
    this.maxHearts = maxHearts;
    this.hearts = maxHearts;
  }

  reset() {
    this.hearts = this.maxHearts;
  }

  loseHeart() {
    if (this.hearts > 0) {
      this.hearts -= 1;
    }
    return {
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      isDead: this.hearts <= 0,
    };
  }

  isAlive() {
    return this.hearts > 0;
  }

  getSnapshot() {
    return {
      hearts: this.hearts,
      maxHearts: this.maxHearts,
    };
  }
}
