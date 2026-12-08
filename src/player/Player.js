import * as THREE from 'three';

export class Player {
  constructor(scene, contactShadowTex = null) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'PlayerRoot';

    this.bones = {};
    this.#buildProceduralCharacter();
    this.scene.add(this.root);

    this.contactShadow = null;
    if (contactShadowTex) {
      const geo = new THREE.PlaneGeometry(1.35, 1.35);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      });
      this.contactShadow = new THREE.Mesh(geo, mat);
      this.scene.add(this.contactShadow);
    }
  }

  #buildProceduralCharacter() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4c49c, roughness: 0.7 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.75 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x4b2e1b, roughness: 0.85 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 0.8 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.65 });

    // Pelvis / hip pivot
    const pelvis = new THREE.Group();
    pelvis.name = 'pelvis';
    pelvis.position.set(0, 0.78, 0);
    this.root.add(pelvis);

    const hipMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.28), pantsMat);
    hipMesh.castShadow = true;
    pelvis.add(hipMesh);

    // Torso
    const torso = new THREE.Group();
    torso.name = 'torso';
    torso.position.set(0, 0.12, 0);
    pelvis.add(torso);

    const chestMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.3), jacketMat);
    chestMesh.position.set(0, 0.26, 0);
    chestMesh.castShadow = true;
    torso.add(chestMesh);

    // Explorer backpack (visible clearly from behind!)
    const packMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.4, 0.18), packMat);
    packMesh.position.set(0, 0.26, -0.22);
    packMesh.castShadow = true;
    torso.add(packMesh);

    // Scarf collar + trailing scarf tail
    const collarMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.1, 10), scarfMat);
    collarMesh.position.set(0, 0.54, 0);
    torso.add(collarMesh);

    const scarf = new THREE.Group();
    scarf.name = 'scarf';
    scarf.position.set(0, 0.52, -0.14);
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.42), scarfMat);
    scarfTail.position.set(0, -0.02, -0.2);
    scarfTail.castShadow = true;
    scarf.add(scarfTail);
    torso.add(scarf);

    // Head
    const head = new THREE.Group();
    head.name = 'head';
    head.position.set(0, 0.58, 0);
    torso.add(head);

    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.34), skinMat);
    headMesh.position.set(0, 0.18, 0);
    headMesh.castShadow = true;
    head.add(headMesh);

    const hairMesh = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.16, 0.37), hairMat);
    hairMesh.position.set(0, 0.31, -0.01);
    hairMesh.castShadow = true;
    head.add(hairMesh);

    const headbandMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.36), scarfMat);
    headbandMesh.position.set(0, 0.24, 0);
    head.add(headbandMesh);

    // Arms
    const buildArm = (side, name) => {
      const arm = new THREE.Group();
      arm.name = name;
      arm.position.set(side * 0.31, 0.46, 0);
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.28, 0.16), jacketMat);
      sleeve.position.set(0, -0.14, 0);
      sleeve.castShadow = true;
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.24, 0.14), skinMat);
      forearm.position.set(0, -0.38, 0);
      forearm.castShadow = true;
      arm.add(sleeve, forearm);
      torso.add(arm);
      return arm;
    };

    const armL = buildArm(1, 'armL');
    const armR = buildArm(-1, 'armR');

    // Legs
    const buildLeg = (side, name) => {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(side * 0.12, -0.04, 0);
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.38, 0.18), pantsMat);
      thigh.position.set(0, -0.19, 0);
      thigh.castShadow = true;
      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.18), skinMat);
      shin.position.set(0, -0.48, 0);
      shin.castShadow = true;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.26), bootMat);
      boot.position.set(0, -0.66, 0.04);
      boot.castShadow = true;
      leg.add(thigh, shin, boot);
      pelvis.add(leg);
      return leg;
    };

    const legL = buildLeg(1, 'legL');
    const legR = buildLeg(-1, 'legR');

    this.bones = { pelvis, torso, head, armL, armR, legL, legR, scarf };
  }

  /**
   * Drop-in hook for replacing procedural mesh with an external GLB character later.
   */
  swapModel(gltfScene) {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.root.add(gltfScene);
  }

  setPositionAndYaw(pos, yaw) {
    this.root.position.copy(pos);
    this.root.rotation.y = yaw;
  }

  updateContactShadow(groundY, heightAboveGround = 0) {
    if (!this.contactShadow) return;
    if (groundY == null || heightAboveGround > 7) {
      this.contactShadow.visible = false;
      return;
    }
    this.contactShadow.visible = true;
    this.contactShadow.position.set(this.root.position.x, groundY + 0.03, this.root.position.z);
    const s = Math.max(0.45, 1.0 - heightAboveGround * 0.11);
    this.contactShadow.scale.setScalar(s);
    this.contactShadow.material.opacity = Math.max(0.14, 0.72 - heightAboveGround * 0.1);
  }

  dispose() {
    if (this.contactShadow) {
      this.scene.remove(this.contactShadow);
      this.contactShadow.geometry.dispose();
      this.contactShadow.material.dispose();
    }
    this.scene.remove(this.root);
    this.root.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose();
        obj.material?.dispose();
      }
    });
  }
}
