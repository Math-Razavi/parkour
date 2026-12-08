import * as THREE from 'three';
import { GRAVITY_Y, WORLD_SCALE } from '../core/Constants.js';

export class JumpController {
  /**
   * Compute ballistic launch velocity for Rapier3D from takeoffPoint to target
   * determined by the player's entered Pythagorean distance `enteredC`.
   *
   * @param {{
   *   takeoffPoint: THREE.Vector3,
   *   landingPoint: THREE.Vector3,
   *   question: { a: number, b: number, c: number },
   *   enteredC: number
   * }} params
   */
  computeJumpPlan({ takeoffPoint, landingPoint, question, enteredC }) {
    const horizVec = new THREE.Vector3(
      landingPoint.x - takeoffPoint.x,
      0,
      landingPoint.z - takeoffPoint.z
    );
    const L_true = horizVec.length();
    const dir = horizVec.clone().normalize();
    const dY_true = landingPoint.y - takeoffPoint.y;

    const tolerance = question.isExactInteger ? 1e-4 : 0.025;
    const isCorrect = Math.abs(enteredC - question.c) <= tolerance;
    const gAbs = Math.abs(GRAVITY_Y);

    let targetHorizDist;
    let targetEndY;

    if (isCorrect) {
      targetHorizDist = L_true;
      targetEndY = landingPoint.y;
    } else if (enteredC < question.c) {
      // Short jump: visibly drops into the canyon gap before the Target Pad front lip
      const ratio = enteredC / question.c;
      const maxSafeShort = Math.max(0.45, L_true - 0.72);
      targetHorizDist = Math.min(maxSafeShort, Math.max(0.42, L_true * ratio * 0.7));
      targetEndY = Math.min(takeoffPoint.y, landingPoint.y) - 1.5;
    } else {
      // Overshoot jump: vaults past the back edge of the Target Pad into the river beyond
      const extraDist = Math.min(10.0, Math.max(1.55, (enteredC - question.c) * WORLD_SCALE));
      targetHorizDist = L_true + extraDist;
      targetEndY = landingPoint.y - 1.5;
    }

    const dY = targetEndY - takeoffPoint.y;
    const desiredApexAboveStart = Math.max(1.5, Math.max(0, dY) + 1.55 + Math.min(2.1, targetHorizDist * 0.14));

    const tUp = Math.sqrt((2 * desiredApexAboveStart) / gAbs);
    const dropFromApex = Math.max(0.45, desiredApexAboveStart - dY);
    const tDown = Math.sqrt((2 * dropFromApex) / gAbs);
    const flightTime = Math.max(0.72, tUp + tDown);

    const horizSpeed = targetHorizDist / flightTime;
    const vx = dir.x * horizSpeed;
    const vz = dir.z * horizSpeed;
    const vy = (dY - 0.5 * GRAVITY_Y * flightTime * flightTime) / flightTime;

    return {
      isCorrect,
      flightTime,
      velocity: new THREE.Vector3(vx, vy, vz),
      direction: dir,
      expectedLanding: takeoffPoint.clone().addScaledVector(dir, targetHorizDist).setY(targetEndY),
    };
  }
}
