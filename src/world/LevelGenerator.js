import * as THREE from 'three';
import { WATER_LEVEL } from './Environment.js';
import { WORLD_SCALE } from '../core/Constants.js';

export { WORLD_SCALE };

const TREE_CANOPY_COLORS = [0x45b649, 0x5ecc4e, 0x3b9d42, 0x72d44a];
const FLOWER_COLORS = [0xfacc15, 0xfb7185, 0xf8fafc, 0xfb923c];

export class LevelGenerator {
  constructor(scene, physicsWorld, assetManager, questionGenerator, environment) {
    this.scene = scene;
    this.physics = physicsWorld;
    this.assets = assetManager;
    this.questionGenerator = questionGenerator;
    this.environment = environment;

    this.segments = [];
    this.nextStartPos = new THREE.Vector3(0, 5.2, 0);
    this.nextYaw = 0;
    this.segmentCounter = 0;
    this.occluderMeshes = [];
  }

  reset() {
    for (const seg of this.segments) {
      this.#disposeSegment(seg);
    }
    this.segments = [];
    this.occluderMeshes = [];
    const startY = 4.8 + Math.random() * 2.4;
    const startYaw = (Math.random() - 0.5) * 0.65;
    this.nextStartPos.set(0, startY, 0);
    this.nextYaw = startYaw;
    this.segmentCounter = 0;
  }

  getStartPosition() {
    const seg0 = this.getSegment(0);
    if (seg0) {
      return seg0.startPos.clone().addScaledVector(seg0.dir, 0.8);
    }
    return new THREE.Vector3(0, 5.2, 0.8);
  }

  getStartForward() {
    const seg0 = this.getSegment(0);
    if (seg0) {
      return seg0.dir.clone();
    }
    return new THREE.Vector3(0, 0, 1);
  }

  /**
   * Ensure at least `aheadCount` segments exist ahead of `currentSegmentIndex`.
   */
  ensureAhead(currentSegmentIndex, aheadCount = 3, jumpsCompleted = 0) {
    while (this.segmentCounter <= currentSegmentIndex + aheadCount) {
      const approxJumps = jumpsCompleted + (this.segmentCounter - currentSegmentIndex);
      this.spawnNextSegment(Math.max(0, approxJumps));
    }

    // Dispose old segments well behind the player
    while (this.segments.length > 0 && this.segments[0].index < currentSegmentIndex - 1) {
      const old = this.segments.shift();
      this.#disposeSegment(old);
    }
  }

  getSegment(index) {
    return this.segments.find((s) => s.index === index) || null;
  }

  spawnNextSegment(jumpsCompletedForDifficulty) {
    const idx = this.segmentCounter++;
    const group = new THREE.Group();
    const colliders = [];
    const localGeometries = [];
    const localMaterials = [];
    const segOccluders = [];

    const startPos = this.nextStartPos.clone();
    const yaw = this.nextYaw;
    const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
    const right = new THREE.Vector3(dir.z, 0, -dir.x).normalize();

    const hasStairs = idx > 0 ? Math.random() < 0.5 : Math.random() < 0.35;
    const runwayLength = hasStairs
      ? 8.4 + Math.random() * 2.0
      : 6.8 + Math.random() * 2.4;
    const runwayWidth = 4.0 + Math.random() * 0.7;
    const stepCount = hasStairs ? 3 + Math.floor(Math.random() * 3) : 0; // 3..5 steps
    const stairClimb = hasStairs ? 0.65 + Math.random() * 0.55 : 0;

    // 1. Build grassy island runway platform
    const runwayCenter = startPos.clone().addScaledVector(dir, runwayLength * 0.5);
    const baseHeight = startPos.y + 4.0;
    this.#createIslandBlock(
      group,
      colliders,
      localGeometries,
      segOccluders,
      {
        centerX: runwayCenter.x,
        topY: startPos.y,
        centerZ: runwayCenter.z,
        width: runwayWidth,
        length: runwayLength,
        depth: baseHeight,
        yaw,
        hasDirtTrail: true,
      }
    );

    // Optional stone stairs rising on the second half of the runway
    if (hasStairs) {
      const stepLen = 0.62;
      const stepRise = stairClimb / stepCount;
      const stairStart = startPos.clone().addScaledVector(dir, runwayLength * 0.46);

      for (let s = 0; s < stepCount; s++) {
        const sPos = stairStart.clone().addScaledVector(dir, s * stepLen + stepLen * 0.5);
        const topY = startPos.y + (s + 1) * stepRise;
        const stepGeo = new THREE.BoxGeometry(2.1, stepRise * (s + 1) + 0.2, stepLen + 0.06);
        localGeometries.push(stepGeo);
        const stepMesh = new THREE.Mesh(stepGeo, this.assets.materials.stone);
        stepMesh.position.set(sPos.x, topY - (stepRise * (s + 1) + 0.2) * 0.5, sPos.z);
        stepMesh.rotation.y = yaw;
        stepMesh.castShadow = true;
        stepMesh.receiveShadow = true;
        group.add(stepMesh);
      }

      // Smooth invisible sloped ramp collider over the stone stairs so the capsule climbs cleanly
      const stairTotalLen = stepCount * stepLen;
      const slopeLen = Math.hypot(stairTotalLen, stairClimb);
      const slopeAngle = Math.atan2(stairClimb, stairTotalLen);
      const stairMid = stairStart.clone().addScaledVector(dir, stairTotalLen * 0.5);
      colliders.push(
        this.physics.addStaticBox(
          { x: stairMid.x, y: startPos.y + stairClimb * 0.5 - 0.12, z: stairMid.z },
          { hx: 1.08, hy: 0.12, hz: slopeLen * 0.52 },
          { rotationX: -slopeAngle, rotationY: yaw, meta: { type: 'ground', segmentIndex: idx } }
        )
      );

      // Upper terrace after stairs up to takeoff
      const upperLen = runwayLength * 0.34;
      const upperCenter = stairStart.clone().addScaledVector(dir, stepCount * stepLen + upperLen * 0.5);
      this.#createIslandBlock(
        group,
        colliders,
        localGeometries,
        segOccluders,
        {
          centerX: upperCenter.x,
          topY: startPos.y + stairClimb,
          centerZ: upperCenter.z,
          width: runwayWidth - 0.2,
          length: upperLen,
          depth: startPos.y + stairClimb + 3.0,
          yaw,
          hasDirtTrail: true,
        }
      );
    }

    // Compute exact takeoff point at the end of the runway
    const totalRunwayAdvance = hasStairs
      ? runwayLength * 0.46 + stepCount * 0.62 + runwayLength * 0.34
      : runwayLength;

    const takeoffY = startPos.y + stairClimb;
    const takeoffPoint = startPos
      .clone()
      .addScaledVector(dir, totalRunwayAdvance - 0.16);
    takeoffPoint.y = takeoffY;

    // Add ancient stone archway randomly along runways
    if (Math.random() < 0.45) {
      const archPos = startPos.clone().addScaledVector(dir, 1.8 + Math.random() * 1.4);
      archPos.y = startPos.y;
      this.#createStoneArch(group, localGeometries, archPos, yaw);
    }

    // Carved stone takeoff curb + twin glowing beacon posts
    const curbGeo = new THREE.BoxGeometry(2.3, 0.16, 0.34);
    const postGeo = new THREE.BoxGeometry(0.22, 0.72, 0.22);
    const crystalGeo = new THREE.OctahedronGeometry(0.16, 0);
    localGeometries.push(curbGeo, postGeo, crystalGeo);

    const curbMesh = new THREE.Mesh(curbGeo, this.assets.materials.ancientSandstone);
    curbMesh.position.set(takeoffPoint.x, takeoffY + 0.04, takeoffPoint.z);
    curbMesh.rotation.y = yaw;
    curbMesh.receiveShadow = true;
    group.add(curbMesh);

    for (const side of [-1, 1]) {
      const beaconPos = takeoffPoint.clone().addScaledVector(right, side * 1.32);
      const post = new THREE.Mesh(postGeo, this.assets.materials.stone);
      post.position.set(beaconPos.x, takeoffY + 0.36, beaconPos.z);
      post.rotation.y = yaw;
      post.castShadow = true;
      const crystal = new THREE.Mesh(crystalGeo, this.assets.materials.beaconGlow);
      crystal.position.set(beaconPos.x, takeoffY + 0.88, beaconPos.z);
      group.add(post, crystal);
    }

    // 2. Generate Pythagorean Question & synchronize landing platform geometry 1:1
    const question = this.questionGenerator.nextQuestion(jumpsCompletedForDifficulty);

    // Hard elevation safety guard: NEVER allow landingPoint to sink near or below water!
    const minSafeY = 4.2;
    const maxScenicY = 20.0;
    const canGoDownSafely = takeoffY - question.b * WORLD_SCALE >= minSafeY;

    if (question.direction === 'down' && !canGoDownSafely) {
      question.direction = 'up';
      question.signedB = question.b;
      question.promptLines.vertical = question.promptLines.vertical.replace('پایین‌تر', 'بالاتر');
    } else if (
      question.direction === 'up' &&
      takeoffY + question.b * WORLD_SCALE > maxScenicY &&
      canGoDownSafely &&
      jumpsCompletedForDifficulty >= 2
    ) {
      question.direction = 'down';
      question.signedB = -question.b;
      question.promptLines.vertical = question.promptLines.vertical.replace('بالاتر', 'پایین‌تر');
    }

    const worldHorizontal = question.a * WORLD_SCALE;
    const worldVertical = question.signedB * WORLD_SCALE;

    const landingPoint = takeoffPoint
      .clone()
      .addScaledVector(dir, worldHorizontal);
    landingPoint.y = Math.max(minSafeY, takeoffY + worldVertical);

    // 3. Build detached Target Stone Island Pad at exact landingPoint
    const padLen = 1.05;
    const padWidth = 2.4;
    this.#createIslandBlock(
      group,
      colliders,
      localGeometries,
      segOccluders,
      {
        centerX: landingPoint.x,
        topY: landingPoint.y,
        centerZ: landingPoint.z,
        width: padWidth,
        length: padLen,
        depth: landingPoint.y + 4.0,
        yaw,
        hasDirtTrail: false,
        isTargetPad: true,
        gapId: idx,
      }
    );

    // Glowing Target Ring on top of Landing Pad
    const ringGeo = new THREE.RingGeometry(0.45, 0.72, 24);
    ringGeo.rotateX(-Math.PI / 2);
    localGeometries.push(ringGeo);
    const ringMesh = new THREE.Mesh(ringGeo, this.assets.materials.targetPad);
    ringMesh.position.set(landingPoint.x, landingPoint.y + 0.04, landingPoint.z);
    group.add(ringMesh);

    // 4. Water hazard sensor plane spanning the gap and beyond Target Pad
    const hazardCenter = takeoffPoint.clone().lerp(landingPoint, 0.65);
    colliders.push(
      this.physics.addStaticBox(
        { x: hazardCenter.x, y: WATER_LEVEL - 0.35, z: hazardCenter.z },
        { hx: Math.max(14, worldHorizontal + 12), hy: 0.45, hz: Math.max(14, worldHorizontal + 12) },
        { isSensor: true, meta: { type: 'water_hazard', segmentIndex: idx } }
      )
    );

    // 5. Turn & Wooden Plank Bridge connecting Target Pad side to next island
    // Randomize turn direction/angle while bounding yaw in [-1.25, +1.25] so course always advances forward (+Z)
    let turnSign = Math.random() < 0.5 ? 1 : -1;
    if (yaw > 0.72) turnSign = -1;
    else if (yaw < -0.72) turnSign = 1;
    const turnAngle = turnSign * (0.68 + Math.random() * 0.42);
    const nextYaw = THREE.MathUtils.clamp(yaw + turnAngle, -1.25, 1.25);
    const nextDir = new THREE.Vector3(Math.sin(nextYaw), 0, Math.cos(nextYaw)).normalize();

    const bridgeLength = 3.8 + Math.random() * 1.4;
    const bridgeStart = landingPoint.clone().addScaledVector(nextDir, 0.68);
    const bridgeCenter = bridgeStart.clone().addScaledVector(nextDir, bridgeLength * 0.5);
    this.#createWoodenBridge(
      group,
      colliders,
      localGeometries,
      {
        center: bridgeCenter,
        y: landingPoint.y,
        length: bridgeLength,
        width: 2.0,
        yaw: nextYaw,
        segmentIndex: idx,
      }
    );

    const nextStart = bridgeStart.clone().addScaledVector(nextDir, bridgeLength);
    nextStart.y = landingPoint.y;

    // 6. Decorate flanking scenery: instanced trees, palms, lily pads, rocks, flowers, waterfall & islets
    this.#populateScenery(
      group,
      localGeometries,
      localMaterials,
      segOccluders,
      {
        runwayCenter,
        runwayLength,
        baseY: startPos.y,
        stairClimb,
        takeoffPoint,
        landingPoint,
        dir,
        right,
        yaw,
      }
    );

    this.scene.add(group);
    group.traverse((obj) => {
      if (obj !== ringMesh && obj.isMesh) {
        obj.matrixAutoUpdate = false;
        obj.updateMatrix();
      }
    });
    this.occluderMeshes.push(...segOccluders);

    // Build navigation waypoints for the segment
    const runwayWaypoints = [];
    if (hasStairs) {
      const stairTop = startPos.clone().addScaledVector(dir, runwayLength * 0.46 + stepCount * 0.62 + 0.25);
      stairTop.y = takeoffY;
      runwayWaypoints.push(
        startPos.clone().addScaledVector(dir, 1.0),
        startPos.clone().addScaledVector(dir, runwayLength * 0.43),
        stairTop,
        takeoffPoint.clone()
      );
    } else {
      runwayWaypoints.push(
        startPos.clone().addScaledVector(dir, 1.2),
        takeoffPoint.clone()
      );
    }

    const postLandWaypoints = [
      landingPoint.clone(),
      bridgeStart.clone(),
      nextStart.clone(),
    ];

    const segment = {
      index: idx,
      group,
      colliders,
      geometries: localGeometries,
      materials: localMaterials,
      occluders: segOccluders,
      startPos,
      yaw,
      dir,
      nextYaw,
      nextDir,
      takeoffPoint,
      landingPoint,
      worldHorizontal,
      worldVertical,
      question,
      runwayWaypoints,
      postLandWaypoints,
      ringMesh,
    };

    this.segments.push(segment);
    this.nextStartPos.copy(nextStart);
    this.nextYaw = nextYaw;

    return segment;
  }

  #createIslandBlock(
    group,
    colliders,
    localGeometries,
    segOccluders,
    { centerX, topY, centerZ, width, length, depth, yaw, hasDirtTrail, isTargetPad = false, gapId = 0 }
  ) {
    // Brown cliff base
    const cliffH = Math.max(2.5, depth - 0.35);
    const cliffGeo = new THREE.BoxGeometry(width - 0.25, cliffH, length - 0.2);
    localGeometries.push(cliffGeo);
    const cliffMesh = new THREE.Mesh(cliffGeo, this.assets.materials.cliff);
    cliffMesh.position.set(centerX, topY - 0.35 - cliffH * 0.5, centerZ);
    cliffMesh.rotation.y = yaw;
    cliffMesh.castShadow = true;
    cliffMesh.receiveShadow = true;
    group.add(cliffMesh);
    segOccluders.push(cliffMesh);

    // Grassy top cap
    const grassH = 0.42;
    const grassGeo = new THREE.BoxGeometry(width, grassH, length);
    localGeometries.push(grassGeo);
    const grassMat = isTargetPad ? this.assets.materials.stone : this.assets.materials.grass;
    const grassMesh = new THREE.Mesh(grassGeo, grassMat);
    grassMesh.position.set(centerX, topY - grassH * 0.5, centerZ);
    grassMesh.rotation.y = yaw;
    grassMesh.castShadow = true;
    grassMesh.receiveShadow = true;
    group.add(grassMesh);
    segOccluders.push(grassMesh);

    // Optional sandy dirt path strip
    if (hasDirtTrail) {
      const dirtGeo = new THREE.BoxGeometry(1.75, 0.04, length - 0.2);
      localGeometries.push(dirtGeo);
      const dirtMesh = new THREE.Mesh(dirtGeo, this.assets.materials.dirtPath);
      dirtMesh.position.set(centerX, topY + 0.015, centerZ);
      dirtMesh.rotation.y = yaw;
      dirtMesh.receiveShadow = true;
      group.add(dirtMesh);
    }

    // Rapier static physics collider matching top surface flush at `topY`
    const totalH = cliffH + grassH;
    colliders.push(
      this.physics.addStaticBox(
        { x: centerX, y: topY - totalH * 0.5, z: centerZ },
        { hx: width * 0.5, hy: totalH * 0.5, hz: length * 0.5 },
        {
          rotationY: yaw,
          meta: isTargetPad
            ? { type: 'target_pad', gapId }
            : { type: 'ground', segmentIndex: gapId },
        }
      )
    );
  }

  #createWoodenBridge(group, colliders, localGeometries, { center, y, length, width, yaw, segmentIndex }) {
    const plankCount = 9;
    const plankSpacing = length / plankCount;
    const plankGeo = new THREE.BoxGeometry(width, 0.16, plankSpacing * 0.82);
    localGeometries.push(plankGeo);

    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(center.x, y, center.z);
    bridgeGroup.rotation.y = yaw;

    // Bearer beams under planks (inspired by 3d-kasumidera-ultra-realism deck craftsmanship)
    const bearerGeo = new THREE.BoxGeometry(0.18, 0.2, length + 0.15);
    localGeometries.push(bearerGeo);
    for (const bx of [-width * 0.34, width * 0.34]) {
      const bearer = new THREE.Mesh(bearerGeo, this.assets.materials.trunk);
      bearer.position.set(bx, -0.22, 0);
      bearer.castShadow = true;
      bridgeGroup.add(bearer);
    }

    for (let i = 0; i < plankCount; i++) {
      const zOff = -length * 0.5 + (i + 0.5) * plankSpacing;
      const plank = new THREE.Mesh(plankGeo, this.assets.materials.wood);
      const camberY = Math.sin(((i + 0.5) / plankCount) * Math.PI) * 0.05;
      plank.position.set((i % 2 === 0 ? 1 : -1) * 0.025, -0.07 + camberY, zOff);
      plank.castShadow = true;
      plank.receiveShadow = true;
      bridgeGroup.add(plank);
    }

    // Side rails & posts
    const beamGeo = new THREE.BoxGeometry(0.12, 0.14, length);
    const postGeo = new THREE.BoxGeometry(0.16, 0.85, 0.16);
    localGeometries.push(beamGeo, postGeo);

    for (const side of [-1, 1]) {
      const xSide = side * (width * 0.48);
      const rail = new THREE.Mesh(beamGeo, this.assets.materials.trunk);
      rail.position.set(xSide, 0.58, 0);
      rail.castShadow = true;
      bridgeGroup.add(rail);

      for (const zPost of [-length * 0.45, 0, length * 0.45]) {
        const post = new THREE.Mesh(postGeo, this.assets.materials.trunk);
        post.position.set(xSide, 0.35, zPost);
        post.castShadow = true;
        bridgeGroup.add(post);
      }
    }

    group.add(bridgeGroup);

    // Smooth single collider deck so runner glides cleanly across planks
    colliders.push(
      this.physics.addStaticBox(
        { x: center.x, y: y - 0.12, z: center.z },
        { hx: width * 0.5, hy: 0.12, hz: length * 0.52 },
        { rotationY: yaw, meta: { type: 'ground', segmentIndex } }
      )
    );
  }

  #createStoneArch(group, localGeometries, pos, yaw) {
    const archGroup = new THREE.Group();
    archGroup.position.copy(pos);
    archGroup.rotation.y = yaw;

    const pillarGeo = new THREE.BoxGeometry(0.55, 2.9, 0.55);
    const lintelGeo = new THREE.BoxGeometry(3.5, 0.55, 0.72);
    const capGeo = new THREE.BoxGeometry(3.8, 0.25, 0.86);
    localGeometries.push(pillarGeo, lintelGeo, capGeo);

    const leftPillar = new THREE.Mesh(pillarGeo, this.assets.materials.ancientSandstone);
    leftPillar.position.set(-1.35, 1.45, 0);
    leftPillar.castShadow = true;

    const rightPillar = new THREE.Mesh(pillarGeo, this.assets.materials.ancientSandstone);
    rightPillar.position.set(1.35, 1.45, 0);
    rightPillar.castShadow = true;

    const lintel = new THREE.Mesh(lintelGeo, this.assets.materials.ancientSandstone);
    lintel.position.set(0, 3.05, 0);
    lintel.castShadow = true;

    const cap = new THREE.Mesh(capGeo, this.assets.materials.stone);
    cap.position.set(0, 3.45, 0);
    cap.castShadow = true;

    archGroup.add(leftPillar, rightPillar, lintel, cap);
    group.add(archGroup);
  }

  #populateScenery(
    group,
    localGeometries,
    localMaterials,
    segOccluders,
    { runwayCenter, runwayLength, baseY, stairClimb = 0, takeoffPoint, landingPoint, dir, right }
  ) {
    const dummy = new THREE.Object3D();

    const surfaceYForAlong = (along) => (stairClimb > 0 && along > 0.3 ? baseY + stairClimb : baseY);

    // Instanced Trees (random count & spacing) placed safely outside runway trail & on side islets
    const treePositions = [];
    const treeCount = 4 + Math.floor(Math.random() * 4);
    for (let i = 0; i < treeCount; i++) {
      const side = Math.random() < 0.5 ? 1 : -1;
      const along = (Math.random() - 0.5) * (runwayLength * 0.78);
      const p = runwayCenter
        .clone()
        .addScaledVector(dir, along)
        .addScaledVector(right, side * (1.72 + Math.random() * 0.28));
      p.y = surfaceYForAlong(along);
      treePositions.push({ pos: p, scale: 0.72 + Math.random() * 0.52 });
    }

    // Add 2 decorative background cliff islets with waterfalls/trees near the gap flanks
    const waterfallSide = Math.random() < 0.5 ? 1 : -1;
    for (const side of [-1, 1]) {
      const midGap = takeoffPoint.clone().lerp(landingPoint, 0.35 + Math.random() * 0.3);
      const isletPos = midGap.clone().addScaledVector(right, side * (5.8 + Math.random() * 2.6));
      const isletTopY = Math.max(3.2, (takeoffPoint.y + landingPoint.y) * 0.5 + (side === waterfallSide ? 1.8 + Math.random() * 1.4 : -0.4 + Math.random() * 1.2));

      const rTop = 2.0 + Math.random() * 0.7;
      const isletCliffGeo = new THREE.CylinderGeometry(rTop, rTop + 0.6, isletTopY + 3.0, 7);
      const isletTopGeo = new THREE.CylinderGeometry(rTop + 0.25, rTop + 0.1, 0.48, 7);
      localGeometries.push(isletCliffGeo, isletTopGeo);

      const cliff = new THREE.Mesh(isletCliffGeo, this.assets.materials.cliff);
      cliff.position.set(isletPos.x, (isletTopY - 3.0) * 0.5, isletPos.z);
      cliff.castShadow = true;
      cliff.receiveShadow = true;
      group.add(cliff);

      const cap = new THREE.Mesh(isletTopGeo, this.assets.materials.grass);
      cap.position.set(isletPos.x, isletTopY, isletPos.z);
      cap.receiveShadow = true;
      group.add(cap);

      treePositions.push({
        pos: new THREE.Vector3(isletPos.x, isletTopY + 0.2, isletPos.z),
        scale: 0.9 + Math.random() * 0.35,
      });

      // Cascading waterfall + foaming water splash ring on the chosen side islet
      if (side === waterfallSide) {
        const wfGeo = new THREE.PlaneGeometry(1.5, isletTopY + 0.6);
        const wfMat = new THREE.MeshBasicMaterial({
          map: this.assets.textures.waterfall,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
        });
        const splashRingGeo = new THREE.RingGeometry(0.65, 1.35, 16);
        splashRingGeo.rotateX(-Math.PI / 2);
        const splashRingMat = new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.72,
        });
        localGeometries.push(wfGeo, splashRingGeo);
        localMaterials.push(wfMat, splashRingMat);

        const wf = new THREE.Mesh(wfGeo, wfMat);
        const towardGap = midGap.clone().sub(isletPos).setY(0).normalize();
        const wfX = isletPos.x + towardGap.x * (rTop + 0.35);
        const wfZ = isletPos.z + towardGap.z * (rTop + 0.35);
        wf.position.set(wfX, isletTopY * 0.5, wfZ);
        wf.lookAt(midGap.x, isletTopY * 0.5, midGap.z);
        group.add(wf);

        const splashRing = new THREE.Mesh(splashRingGeo, splashRingMat);
        splashRing.position.set(wfX, 0.08, wfZ);
        group.add(splashRing);
      }
    }

    // Floating lily pads on the turquoise river water (inspired by Ref 1)
    const lilyGeo = new THREE.CylinderGeometry(0.65, 0.65, 0.06, 8);
    localGeometries.push(lilyGeo);
    const lilyInst = new THREE.InstancedMesh(lilyGeo, this.assets.materials.lilyPad, 5);
    for (let i = 0; i < 5; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const along = (i - 2) * 2.1;
      const lp = takeoffPoint
        .clone()
        .lerp(landingPoint, 0.5)
        .addScaledVector(dir, along * 0.4)
        .addScaledVector(right, side * (2.6 + (i % 3) * 1.1));
      dummy.position.set(lp.x, 0.06, lp.z);
      dummy.rotation.set(0, i * 1.2, 0);
      dummy.scale.setScalar(0.75 + (i % 3) * 0.28);
      dummy.updateMatrix();
      lilyInst.setMatrixAt(i, dummy.matrix);
    }
    lilyInst.instanceMatrix.needsUpdate = true;
    group.add(lilyInst);

    if (treePositions.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 1.8, 6);
      const crownGeo = new THREE.DodecahedronGeometry(0.92, 0);
      localGeometries.push(trunkGeo, crownGeo);

      const trunkInst = new THREE.InstancedMesh(trunkGeo, this.assets.materials.trunk, treePositions.length);
      const crownInst = new THREE.InstancedMesh(crownGeo, this.assets.materials.foliage, treePositions.length * 2);
      trunkInst.castShadow = true;
      crownInst.castShadow = true;
      crownInst.receiveShadow = true;

      const color = new THREE.Color();
      treePositions.forEach((t, i) => {
        dummy.position.set(t.pos.x, t.pos.y + 0.85 * t.scale, t.pos.z);
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        // Lower & upper canopy clusters
        for (let c = 0; c < 2; c++) {
          dummy.position.set(
            t.pos.x + (c === 1 ? 0.15 : 0),
            t.pos.y + (1.85 + c * 0.72) * t.scale,
            t.pos.z
          );
          dummy.scale.setScalar(t.scale * (c === 0 ? 1.05 : 0.78));
          dummy.rotation.set(c * 0.4, i * 1.4, 0);
          dummy.updateMatrix();
          const idx = i * 2 + c;
          crownInst.setMatrixAt(idx, dummy.matrix);
          color.setHex(TREE_CANOPY_COLORS[(i + c) % TREE_CANOPY_COLORS.length]);
          crownInst.setColorAt(idx, color);
        }
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
      group.add(trunkInst, crownInst);
    }

    // Instanced Low-Poly Rocks & Flower Bushes
    const rockCount = 8;
    const rockGeo = new THREE.DodecahedronGeometry(0.32, 0);
    localGeometries.push(rockGeo);
    const rockInst = new THREE.InstancedMesh(rockGeo, this.assets.materials.rock, rockCount);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;

    for (let i = 0; i < rockCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const along = ((i / rockCount) - 0.5) * (runwayLength * 0.82);
      const p = runwayCenter
        .clone()
        .addScaledVector(dir, along)
        .addScaledVector(right, side * (1.45 + Math.random() * 0.55));
      dummy.position.set(p.x, surfaceYForAlong(along) + 0.1, p.z);
      dummy.rotation.set(Math.random(), Math.random() * 3, Math.random());
      dummy.scale.set(0.8 + Math.random() * 0.8, 0.55 + Math.random() * 0.6, 0.8 + Math.random() * 0.8);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    group.add(rockInst);

    const flowerCount = 14;
    const flowerGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    localGeometries.push(flowerGeo);
    localMaterials.push(flowerMat);

    const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
    const fCol = new THREE.Color();
    for (let i = 0; i < flowerCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const along = (Math.random() - 0.5) * (runwayLength * 0.85);
      const p = runwayCenter
        .clone()
        .addScaledVector(dir, along)
        .addScaledVector(right, side * (1.15 + Math.random() * 0.85));
      dummy.position.set(p.x, surfaceYForAlong(along) + 0.08, p.z);
      dummy.scale.setScalar(0.8 + Math.random() * 0.5);
      dummy.updateMatrix();
      flowerInst.setMatrixAt(i, dummy.matrix);
      fCol.setHex(FLOWER_COLORS[i % FLOWER_COLORS.length]);
      flowerInst.setColorAt(i, fCol);
    }
    flowerInst.instanceMatrix.needsUpdate = true;
    if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
    group.add(flowerInst);
  }

  #disposeSegment(seg) {
    this.scene.remove(seg.group);
    for (const col of seg.colliders) {
      this.physics.removeStaticBody(col);
    }
    for (const geo of seg.geometries) {
      geo.dispose();
    }
    for (const mat of seg.materials) {
      mat.dispose();
    }
    for (const occ of seg.occluders) {
      const idx = this.occluderMeshes.indexOf(occ);
      if (idx !== -1) this.occluderMeshes.splice(idx, 1);
    }
  }
}
