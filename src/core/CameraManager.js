import * as THREE from 'three';

export class CameraManager {
  constructor(domElement) {
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.2, 320);
    this.domElement = domElement;

    this.currentPos = new THREE.Vector3(-8, 10, -8);
    this.currentLook = new THREE.Vector3(0, 2, 0);

    // Isometric-inspired elevated 3rd-person offsets behind the character
    this.yawOffset = -0.26; // slight isometric 3/4 angle so depth & elevation are crystal clear
    this.pitchOffset = 0.0;
    this.zoom = 1.0;

    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.isDragging = false;
    this.lastPointer = { x: 0, y: 0 };

    this._desiredPos = new THREE.Vector3();
    this._desiredLook = new THREE.Vector3();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();

    this.#bindControls();
  }

  #bindControls() {
    this._onPointerDown = (e) => {
      if (e.target !== this.domElement) return;
      this.isDragging = true;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
    };

    this._onPointerMove = (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;

      this.yawOffset = THREE.MathUtils.clamp(this.yawOffset - dx * 0.0045, -1.05, 1.05);
      this.pitchOffset = THREE.MathUtils.clamp(this.pitchOffset + dy * 0.003, -0.25, 0.35);
    };

    this._onPointerUp = () => {
      this.isDragging = false;
    };

    this._onWheel = (e) => {
      this.zoom = THREE.MathUtils.clamp(this.zoom + e.deltaY * 0.0008, 0.72, 1.55);
    };

    this.domElement.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    this.domElement.addEventListener('wheel', this._onWheel, { passive: true });
  }

  addShake(intensity = 0.35, duration = 0.32) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  resetToBehind(playerPos, forwardDir) {
    const dir = forwardDir.clone().setY(0).normalize();
    const angle = Math.atan2(dir.x, dir.z) + this.yawOffset;
    const dist = 10.5 * this.zoom;
    const height = 7.4 * this.zoom;

    this.currentPos.set(
      playerPos.x - Math.sin(angle) * dist,
      playerPos.y + height,
      playerPos.z - Math.cos(angle) * dist
    );
    this.currentLook.set(
      playerPos.x + dir.x * 3.5,
      playerPos.y + 1.2,
      playerPos.z + dir.z * 3.5
    );
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  /**
   * Update third-person elevated camera with smooth damping and optional gap framing.
   */
  update(dt, playerPos, forwardDir, options = {}) {
    const { inQuestion = false, gapInfo = null, occluders = [] } = options;

    this._forward.copy(forwardDir).setY(0);
    if (this._forward.lengthSq() < 1e-4) this._forward.set(0, 0, 1);
    this._forward.normalize();

    // Gently relax user orbit slightly when running so camera naturally stays behind player
    if (!this.isDragging && !inQuestion) {
      this.yawOffset = THREE.MathUtils.lerp(this.yawOffset, -0.26, 1 - Math.exp(-1.5 * dt));
      this.pitchOffset = THREE.MathUtils.lerp(this.pitchOffset, 0.0, 1 - Math.exp(-1.5 * dt));
    }

    const baseAngle = Math.atan2(this._forward.x, this._forward.z) + this.yawOffset;

    let dist = 10.5 * this.zoom;
    let height = 7.2 * this.zoom + this.pitchOffset * 6;
    let lookAhead = 3.8;

    if (inQuestion && gapInfo) {
      // Pull back subtly based on gap size so the entire right triangle and landing pad are framed!
      const span = Math.max(4, gapInfo.worldHorizontal);
      const sideBias = gapInfo.worldVertical < 0 ? 1.15 : 1.0;
      dist = Math.max(11.5, 9.2 + span * 0.68) * this.zoom;
      height = Math.max(7.6, 6.2 + span * 0.42 * sideBias) * this.zoom + this.pitchOffset * 6;

      // Focus midway between player and landing platform
      this._desiredLook.lerpVectors(gapInfo.takeoffPoint, gapInfo.landingPoint, 0.45);
      this._desiredLook.y += 0.6;
    } else {
      this._desiredLook.set(
        playerPos.x + this._forward.x * lookAhead,
        playerPos.y + 1.25,
        playerPos.z + this._forward.z * lookAhead
      );
    }

    // Offset slightly to the side (isometric 3/4 feel) while keeping character's back clearly centered-left
    const sideAngle = baseAngle + (inQuestion ? 0.34 : 0.0);
    this._desiredPos.set(
      this._desiredLook.x - Math.sin(sideAngle) * dist - this._forward.x * 2.4,
      Math.max(playerPos.y + 3.2, this._desiredLook.y + height),
      this._desiredLook.z - Math.cos(sideAngle) * dist - this._forward.z * 2.4
    );

    // Basic collision avoidance against terrain/trees if provided
    if (occluders.length > 0) {
      const rayDir = this._desiredPos.clone().sub(this._desiredLook);
      const rayLen = rayDir.length();
      if (rayLen > 0.5) {
        rayDir.divideScalar(rayLen);
        const raycaster = new THREE.Raycaster(this._desiredLook, rayDir, 0.8, rayLen);
        const hits = raycaster.intersectObjects(occluders, false);
        if (hits.length > 0 && hits[0].distance < rayLen - 0.6) {
          this._desiredPos.copy(this._desiredLook).addScaledVector(rayDir, Math.max(2.5, hits[0].distance - 0.5));
        }
      }
    }

    const posSmooth = 1 - Math.exp(-(inQuestion ? 4.5 : 6.0) * dt);
    const lookSmooth = 1 - Math.exp(-(inQuestion ? 5.0 : 8.5) * dt);

    this.currentPos.lerp(this._desiredPos, posSmooth);
    this.currentLook.lerp(this._desiredLook, lookSmooth);

    this.camera.position.copy(this.currentPos);

    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const amp = this.shakeIntensity * Math.max(0, this.shakeTime / 0.32);
      this.camera.position.x += (Math.random() - 0.5) * amp;
      this.camera.position.y += (Math.random() - 0.5) * amp * 0.7;
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.lookAt(this.currentLook);
  }

  dispose() {
    this.domElement.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.domElement.removeEventListener('wheel', this._onWheel);
  }
}
