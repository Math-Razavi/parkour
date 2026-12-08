import * as THREE from 'three';

const LEAF_COUNT = 54;
const LEAF_PALETTE = [0x65d44a, 0x84cc16, 0x4ade80, 0xfacc15, 0xfbbf24];

/**
 * Instanced 3D falling leaves inspired by 3d-falling-leaves:
 * bent midrib silhouette, coupled tumble & lateral slip, and camera-anchored recycling.
 */
export class LeafSystem {
  constructor(scene) {
    this.scene = scene;
    this.time = 0;

    // Build a lightly folded 2-triangle leaf diamond with midrib crease
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array([
      0.0, 0.0, -0.14,   // stem tip
      -0.08, 0.025, 0.0, // left wing
      0.0, 0.0, 0.16,    // leaf apex
      0.0, 0.0, -0.14,
      0.0, 0.0, 0.16,
      0.08, 0.025, 0.0,  // right wing
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, LEAF_COUNT);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);

    this._dummy = new THREE.Object3D();
    const col = new THREE.Color();

    this.leaves = Array.from({ length: LEAF_COUNT }, (_, i) => {
      col.setHex(LEAF_PALETTE[i % LEAF_PALETTE.length]);
      this.mesh.setColorAt(i, col);
      return {
        offsetX: (Math.random() - 0.5) * 26,
        offsetZ: (Math.random() - 0.5) * 26,
        y: 2 + Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
        omega: 1.4 + Math.random() * 1.8,
        rollRate: 0.9 + Math.random() * 1.4,
        fallSpeed: 0.8 + Math.random() * 0.75,
        slip: 0.9 + Math.random() * 0.8,
        scale: 0.85 + Math.random() * 0.65,
        driftAngle: Math.random() * Math.PI * 2,
      };
    });
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt, anchorPos) {
    this.time += dt;
    const minY = Math.max(0.4, anchorPos.y - 3.5);
    const maxY = anchorPos.y + 12.5;

    for (let i = 0; i < LEAF_COUNT; i++) {
      const lf = this.leaves[i];
      lf.y -= lf.fallSpeed * dt;
      if (lf.y < minY) {
        lf.y = maxY;
        lf.offsetX = (Math.random() - 0.5) * 26;
        lf.offsetZ = (Math.random() - 0.5) * 26;
      }

      const angle = lf.phase + lf.omega * this.time;
      const sideOffset = -(lf.slip / lf.omega) * Math.cos(angle);
      const windX = Math.sin(this.time * 0.35 + lf.phase) * 1.1;
      const windZ = Math.cos(this.time * 0.28 + lf.phase) * 1.1;

      this._dummy.position.set(
        anchorPos.x + lf.offsetX + Math.cos(lf.driftAngle) * sideOffset + windX,
        lf.y,
        anchorPos.z + lf.offsetZ + Math.sin(lf.driftAngle) * sideOffset + windZ
      );
      this._dummy.rotation.set(
        angle,
        lf.driftAngle + this.time * 0.4,
        lf.phase + lf.rollRate * this.time
      );
      this._dummy.scale.setScalar(lf.scale);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
