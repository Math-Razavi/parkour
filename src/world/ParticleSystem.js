import * as THREE from 'three';

const POOL_SIZE = 220;

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    const geo = new THREE.DodecahedronGeometry(0.14, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    this.mesh = new THREE.InstancedMesh(geo, mat, POOL_SIZE);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);

    this.particles = Array.from({ length: POOL_SIZE }, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
      size: 1,
      gravity: -9.8,
      color: new THREE.Color(0xffffff),
    }));

    this.cursor = 0;
    this._dummy = new THREE.Object3D();
    this.#hideAll();
  }

  #hideAll() {
    this._dummy.scale.set(0, 0, 0);
    this._dummy.updateMatrix();
    for (let i = 0; i < POOL_SIZE; i++) {
      this.mesh.setMatrixAt(i, this._dummy.matrix);
      this.mesh.setColorAt(i, this.particles[i].color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  emit({
    position,
    count = 8,
    color = 0xe8d0a9,
    speed = 2.5,
    spread = 1.2,
    upward = 2.2,
    size = 0.8,
    life = 0.5,
    gravity = -10,
  }) {
    for (let n = 0; n < count; n++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % POOL_SIZE;

      p.active = true;
      p.pos.copy(position);
      p.pos.x += (Math.random() - 0.5) * 0.3;
      p.pos.z += (Math.random() - 0.5) * 0.3;

      p.vel.set(
        (Math.random() - 0.5) * spread * speed,
        upward * (0.6 + Math.random() * 0.7),
        (Math.random() - 0.5) * spread * speed
      );
      p.life = life * (0.75 + Math.random() * 0.5);
      p.maxLife = p.life;
      p.size = size * (0.7 + Math.random() * 0.6);
      p.gravity = gravity;
      p.color.setHex(color);
      this.mesh.setColorAt(this.cursor === 0 ? POOL_SIZE - 1 : this.cursor - 1, p.color);
    }
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  emitDust(pos) {
    this.emit({
      position: pos,
      count: 3,
      color: 0xe6c896,
      speed: 1.4,
      spread: 1.1,
      upward: 1.2,
      size: 0.65,
      life: 0.38,
      gravity: -3.5,
    });
  }

  emitLand(pos) {
    this.emit({
      position: pos,
      count: 14,
      color: 0xd9f99d,
      speed: 3.4,
      spread: 1.6,
      upward: 2.8,
      size: 0.9,
      life: 0.55,
      gravity: -11,
    });
  }

  emitJumpSpark(pos) {
    this.emit({
      position: pos,
      count: 4,
      color: 0x5eead4,
      speed: 1.2,
      spread: 1.0,
      upward: 0.8,
      size: 0.65,
      life: 0.42,
      gravity: -2.0,
    });
  }

  emitSplash(pos) {
    this.emit({
      position: pos,
      count: 26,
      color: 0x99f6e4,
      speed: 4.5,
      spread: 1.7,
      upward: 6.2,
      size: 1.15,
      life: 0.75,
      gravity: -14,
    });
  }

  update(dt) {
    let dirty = false;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this._dummy.scale.set(0, 0, 0);
        this._dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this._dummy.matrix);
        dirty = true;
        continue;
      }

      p.vel.y += p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);

      const scale = p.size * (p.life / p.maxLife);
      this._dummy.position.copy(p.pos);
      this._dummy.scale.setScalar(scale);
      this._dummy.rotation.set(p.life * 4, p.life * 3, 0);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
      dirty = true;
    }

    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
