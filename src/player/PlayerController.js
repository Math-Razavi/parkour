import * as THREE from 'three';

export class PlayerController {
  constructor(physicsWorld, player, animation, jumpController, particles, audio) {
    this.physics = physicsWorld;
    this.player = player;
    this.animation = animation;
    this.jumpController = jumpController;
    this.particles = particles;
    this.audio = audio;

    this.body = null;
    this.collider = null;
    this.footOffset = 0.79;

    this.position = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, 1);
    this.yaw = 0;

    this.waypoints = [];
    this.waypointIndex = 0;
    this.runSpeed = 5.4;

    this.jumpPlan = null;
    this.jumpElapsed = 0;
    this.sparkTimer = 0;

    this.animation.onFootstep = () => {
      this.audio.play('footstep');
      this.particles.emitDust(this.position);
    };
  }

  despawn() {
    if (this.collider) {
      this.physics.colliderMeta.delete(this.collider.handle);
      this.collider = null;
    }
    if (this.body) {
      this.physics.removeBody(this.body);
      this.body = null;
    }
  }

  spawnAt(pos, forwardDir) {
    this.despawn();
    this.position.copy(pos);
    this.forward.copy(forwardDir).setY(0).normalize();
    this.yaw = Math.atan2(this.forward.x, this.forward.z);

    const created = this.physics.createPlayerBody(pos);
    this.body = created.body;
    this.collider = created.collider;
    this.footOffset = created.footOffset;

    this.player.setPositionAndYaw(this.position, this.yaw);
    this.animation.play('Idle');
  }

  teleportTo(pos, forwardDir) {
    this.position.copy(pos);
    if (forwardDir) {
      this.forward.copy(forwardDir).setY(0).normalize();
      this.yaw = Math.atan2(this.forward.x, this.forward.z);
    }
    if (this.body) {
      this.body.setTranslation({ x: pos.x, y: pos.y + this.footOffset + 0.05, z: pos.z }, true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
    this.player.setPositionAndYaw(this.position, this.yaw);
  }

  setWaypoints(points) {
    this.waypoints = points.map((p) => p.clone());
    this.waypointIndex = 0;
  }

  stopHorizontal() {
    if (!this.body) return;
    const v = this.body.linvel();
    this.body.setLinvel({ x: 0, y: Math.min(0, v.y), z: 0 }, true);
  }

  /**
   * Follow path waypoints along the platform/bridge.
   * Returns { reachedEnd: boolean, remainingDistance: number }.
   */
  updateRun(dt, speedMultiplier = 1.0) {
    if (!this.body || this.waypointIndex >= this.waypoints.length) {
      this.stopHorizontal();
      this.animation.play('Idle');
      return { reachedEnd: true, remainingDistance: 0 };
    }

    this.animation.play('Run');
    const target = this.waypoints[this.waypointIndex];
    const t = this.body.translation();
    this.position.set(t.x, t.y - this.footOffset, t.z);

    const toTarget = new THREE.Vector3(target.x - this.position.x, 0, target.z - this.position.z);
    const dist = toTarget.length();

    if (dist < 0.25) {
      this.waypointIndex += 1;
      if (this.waypointIndex >= this.waypoints.length) {
        this.stopHorizontal();
        return { reachedEnd: true, remainingDistance: 0 };
      }
      let remaining = this.position.distanceTo(this.waypoints[this.waypointIndex]);
      for (let i = this.waypointIndex; i < this.waypoints.length - 1; i++) {
        remaining += this.waypoints[i].distanceTo(this.waypoints[i + 1]);
      }
      return { reachedEnd: false, remainingDistance: remaining };
    }

    toTarget.divideScalar(dist);
    this.forward.lerp(toTarget, 1 - Math.exp(-12 * dt)).normalize();
    this.yaw = Math.atan2(this.forward.x, this.forward.z);

    const speed = this.runSpeed * speedMultiplier;
    const curVel = this.body.linvel();

    // Smooth stair climb support via ground raycast
    const groundHit = this.physics.castGroundRay(this.position, this.collider.handle, 1.5);
    let vy = curVel.y;
    if (groundHit && groundHit.distance < 0.45 && vy < 0) {
      vy = 0;
    }
    // Gentle climb assist when stepping onto stone stairs
    if (target.y > this.position.y + 0.08 && dist < 2.2) {
      vy = Math.max(vy, 3.2);
    }

    this.body.setLinvel({ x: toTarget.x * speed, y: vy, z: toTarget.z * speed }, true);
    this.syncVisualFromPhysics();

    // Remaining distance to final waypoint
    let remaining = dist;
    for (let i = this.waypointIndex; i < this.waypoints.length - 1; i++) {
      remaining += this.waypoints[i].distanceTo(this.waypoints[i + 1]);
    }
    return { reachedEnd: false, remainingDistance: remaining };
  }

  startJump(gap, enteredC) {
    const plan = this.jumpController.computeJumpPlan({
      takeoffPoint: gap.takeoffPoint,
      landingPoint: gap.landingPoint,
      question: gap.question,
      enteredC,
    });

    this.jumpPlan = plan;
    this.jumpElapsed = 0;
    this.sparkTimer = 0;

    // Position cleanly at takeoffPoint and apply exact Rapier impulse/velocity
    this.teleportTo(gap.takeoffPoint, plan.direction);
    this.body.setLinvel(
      { x: plan.velocity.x, y: plan.velocity.y, z: plan.velocity.z },
      true
    );
    this.animation.play('Jump', 0.08);
    this.audio.play('jump');
    return plan;
  }

  /**
   * Update airborne jump state using Rapier physics + ground/water checks.
   * Returns 'AIRBORNE' | 'LANDED' | 'FELL'.
   */
  updateJump(dt, gap, waterTriggeredFromSensor) {
    if (!this.body || !this.jumpPlan) return 'AIRBORNE';

    this.jumpElapsed += dt;
    this.sparkTimer += dt;
    if (this.sparkTimer > 0.055) {
      this.sparkTimer = 0;
      this.particles.emitJumpSpark(this.position);
    }

    this.syncVisualFromPhysics();
    const vel = this.body.linvel();
    if (vel.y < -3.5) {
      this.animation.play('Fall', 0.14);
    }

    // Check water / canyon fall
    if (waterTriggeredFromSensor || this.position.y < 0.35) {
      this.particles.emitSplash(new THREE.Vector3(this.position.x, 0.2, this.position.z));
      this.audio.play('splash');
      this.stopHorizontal();
      return 'FELL';
    }

    // Check landing onto Target Pad when answer was correct
    if (this.jumpPlan.isCorrect && this.jumpElapsed > this.jumpPlan.flightTime * 0.72 && vel.y <= 0.6) {
      const horizErr = Math.hypot(
        this.position.x - gap.landingPoint.x,
        this.position.z - gap.landingPoint.z
      );
      const yDiff = Math.abs(this.position.y - gap.landingPoint.y);

      const groundHit = this.physics.castGroundRay(this.position, this.collider.handle, 0.7);
      if ((groundHit && groundHit.meta?.type === 'target_pad' && groundHit.distance < 0.55) || (horizErr < 0.95 && yDiff < 0.45 && this.jumpElapsed >= this.jumpPlan.flightTime * 0.96)) {
        this.teleportTo(gap.landingPoint, this.jumpPlan.direction);
        this.animation.play('Land', 0.06);
        this.audio.play('land');
        this.particles.emitLand(gap.landingPoint);
        return 'LANDED';
      }
    }

    // Safety fallback if jump runs past expected flight time without hitting target
    if (!this.jumpPlan.isCorrect && this.jumpElapsed > this.jumpPlan.flightTime + 1.2) {
      this.particles.emitSplash(new THREE.Vector3(this.position.x, 0.2, this.position.z));
      this.audio.play('splash');
      return 'FELL';
    }

    return 'AIRBORNE';
  }

  syncVisualFromPhysics() {
    if (!this.body) return;
    const t = this.body.translation();
    this.position.set(t.x, t.y - this.footOffset, t.z);
    this.player.setPositionAndYaw(this.position, this.yaw);

    const hit = this.physics.castGroundRay(this.position, this.collider.handle, 7.5);
    if (hit) {
      this.player.updateContactShadow(hit.y, Math.max(0, this.position.y - hit.y));
    } else {
      this.player.updateContactShadow(null, 99);
    }
  }
}
