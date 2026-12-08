import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d';
import { GRAVITY_Y } from '../core/Constants.js';

export { GRAVITY_Y };

export class PhysicsWorld {
  constructor() {
    this.RAPIER = RAPIER;
    this.world = new RAPIER.World({ x: 0.0, y: GRAVITY_Y, z: 0.0 });
    this.eventQueue = new RAPIER.EventQueue(true);
    this.colliderMeta = new Map();
    this.staticBodies = [];
    this.accumulator = 0;
    this.fixedDt = 1 / 60;
  }

  reset() {
    for (const entry of [...this.staticBodies]) {
      if (entry.body && this.world.getRigidBody(entry.body.handle)) {
        this.world.removeRigidBody(entry.body);
      }
    }
    this.eventQueue.drainCollisionEvents(() => {});
    this.colliderMeta.clear();
    this.staticBodies = [];
    this.accumulator = 0;
  }

  removeBody(body) {
    if (!body) return;
    if (this.world.getRigidBody(body.handle)) {
      this.world.removeRigidBody(body);
    }
  }

  /**
   * Add a static box collider (platform, bridge plank, stair step, or sensor).
   */
  addStaticBox({ x, y, z }, { hx, hy, hz }, { rotationX = 0, rotationY = 0, isSensor = false, meta = null } = {}) {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    if (rotationX !== 0 || rotationY !== 0) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotationX, rotationY, 0, 'YXZ'));
      bodyDesc.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setFriction(0.0)
      .setRestitution(0.0)
      .setSensor(isSensor)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);

    const collider = this.world.createCollider(colDesc, body);
    if (meta) {
      this.colliderMeta.set(collider.handle, meta);
    }
    this.staticBodies.push({ body, collider });
    return { body, collider };
  }

  removeStaticBody(entry) {
    if (!entry) return;
    if (entry.collider) {
      this.colliderMeta.delete(entry.collider.handle);
    }
    if (entry.body && this.world.getRigidBody(entry.body.handle)) {
      this.world.removeRigidBody(entry.body);
    }
    const idx = this.staticBodies.indexOf(entry);
    if (idx !== -1) this.staticBodies.splice(idx, 1);
  }

  createPlayerBody(pos, { radius = 0.34, halfHeight = 0.45 } = {}) {
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y + halfHeight + radius + 0.05, pos.z)
      .lockRotations()
      .setLinearDamping(0.0)
      .setCcdEnabled(true);

    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.capsule(halfHeight, radius)
      .setFriction(0.0)
      .setRestitution(0.0)
      .setMass(1.0)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);

    const collider = this.world.createCollider(colDesc, body);
    this.colliderMeta.set(collider.handle, { type: 'player' });
    return { body, collider, footOffset: halfHeight + radius };
  }

  /**
   * Raycast straight downward from the player's center to detect ground below.
   */
  castGroundRay(pos, playerColliderHandle, maxDistance = 1.35) {
    const ray = new RAPIER.Ray({ x: pos.x, y: pos.y + 0.25, z: pos.z }, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(
      ray,
      maxDistance,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (col) => col.handle !== playerColliderHandle && !col.isSensor()
    );
    if (!hit) return null;
    const meta = this.colliderMeta.get(hit.collider.handle) || null;
    return {
      distance: hit.timeOfImpact,
      y: pos.y + 0.25 - hit.timeOfImpact,
      meta,
    };
  }

  step(dt, onCollisionEvent) {
    const clampedDt = Math.min(dt, 0.05);
    this.accumulator += clampedDt;
    while (this.accumulator >= this.fixedDt) {
      this.world.step(this.eventQueue);
      if (onCollisionEvent) {
        this.eventQueue.drainCollisionEvents((handle1, handle2, started) => {
          const meta1 = this.colliderMeta.get(handle1) || null;
          const meta2 = this.colliderMeta.get(handle2) || null;
          onCollisionEvent(meta1, meta2, started);
        });
      } else {
        this.eventQueue.drainCollisionEvents(() => {});
      }
      this.accumulator -= this.fixedDt;
    }
  }
}
