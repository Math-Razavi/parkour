export class CollisionManager {
  constructor() {
    this.waterFallTriggered = false;
    this.landedTargetId = null;
    this.obstacleHit = false;
  }

  resetFrameFlags() {
    this.waterFallTriggered = false;
    this.landedTargetId = null;
    this.obstacleHit = false;
  }

  handleCollisionEvent = (meta1, meta2, started) => {
    if (!started || !meta1 || !meta2) return;

    const isPlayer1 = meta1.type === 'player';
    const isPlayer2 = meta2.type === 'player';
    if (!isPlayer1 && !isPlayer2) return;

    const other = isPlayer1 ? meta2 : meta1;
    if (other.type === 'water_hazard') {
      this.waterFallTriggered = true;
    } else if (other.type === 'target_pad') {
      this.landedTargetId = other.gapId;
    } else if (other.type === 'obstacle') {
      this.obstacleHit = true;
    }
  };
}
