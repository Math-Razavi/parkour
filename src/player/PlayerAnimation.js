import * as THREE from 'three';

function makeQuatTrack(nodeName, times, eulerAnglesXYZ) {
  const values = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [x, y, z] of eulerAnglesXYZ) {
    e.set(x, y, z);
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, values);
}

export class PlayerAnimation {
  constructor(player) {
    this.player = player;
    this.mixer = new THREE.AnimationMixer(player.root);
    this.actions = {};
    this.currentName = null;
    this.runCycleTimer = 0;
    this.onFootstep = null;

    this.#buildClips();
    this.play('Idle', 0.05);
  }

  #buildClips() {
    // Idle clip
    const idleClip = new THREE.AnimationClip('Idle', 1.4, [
      new THREE.VectorKeyframeTrack('pelvis.position', [0, 0.7, 1.4], [0, 0.78, 0, 0, 0.81, 0, 0, 0.78, 0]),
      makeQuatTrack('torso', [0, 0.7, 1.4], [[0.03, 0, 0], [0.06, 0, 0], [0.03, 0, 0]]),
      makeQuatTrack('armL', [0, 0.7, 1.4], [[0.06, 0, 0.12], [-0.05, 0, 0.15], [0.06, 0, 0.12]]),
      makeQuatTrack('armR', [0, 0.7, 1.4], [[-0.05, 0, -0.12], [0.06, 0, -0.15], [-0.05, 0, -0.12]]),
      makeQuatTrack('legL', [0, 1.4], [[0, 0, 0], [0, 0, 0]]),
      makeQuatTrack('legR', [0, 1.4], [[0, 0, 0], [0, 0, 0]]),
      makeQuatTrack('scarf', [0, 0.7, 1.4], [[0.15, 0, 0], [0.28, 0.1, 0], [0.15, 0, 0]]),
    ]);

    // Running clip
    const runTimes = [0, 0.15, 0.3, 0.45, 0.6];
    const runClip = new THREE.AnimationClip('Run', 0.6, [
      new THREE.VectorKeyframeTrack(
        'pelvis.position',
        runTimes,
        [0, 0.75, 0, 0, 0.84, 0, 0, 0.75, 0, 0, 0.84, 0, 0, 0.75, 0]
      ),
      makeQuatTrack('torso', runTimes, [
        [0.18, 0.08, 0],
        [0.2, 0, 0],
        [0.18, -0.08, 0],
        [0.2, 0, 0],
        [0.18, 0.08, 0],
      ]),
      makeQuatTrack('legL', runTimes, [
        [0.85, 0, 0],
        [0.0, 0, 0],
        [-0.85, 0, 0],
        [0.0, 0, 0],
        [0.85, 0, 0],
      ]),
      makeQuatTrack('legR', runTimes, [
        [-0.85, 0, 0],
        [0.0, 0, 0],
        [0.85, 0, 0],
        [0.0, 0, 0],
        [-0.85, 0, 0],
      ]),
      makeQuatTrack('armL', runTimes, [
        [-0.75, 0, 0.14],
        [0.0, 0, 0.14],
        [0.75, 0, 0.14],
        [0.0, 0, 0.14],
        [-0.75, 0, 0.14],
      ]),
      makeQuatTrack('armR', runTimes, [
        [0.75, 0, -0.14],
        [0.0, 0, -0.14],
        [-0.75, 0, -0.14],
        [0.0, 0, -0.14],
        [0.75, 0, -0.14],
      ]),
      makeQuatTrack('scarf', runTimes, [
        [0.45, 0.12, 0],
        [0.55, 0, 0],
        [0.45, -0.12, 0],
        [0.55, 0, 0],
        [0.45, 0.12, 0],
      ]),
    ]);

    // Jumping clip
    const jumpClip = new THREE.AnimationClip('Jump', 0.5, [
      makeQuatTrack('torso', [0, 0.25, 0.5], [[0.22, 0, 0], [0.1, 0, 0], [0.16, 0, 0]]),
      makeQuatTrack('armL', [0, 0.25, 0.5], [[-1.35, 0, 0.3], [-1.6, 0, 0.4], [-1.1, 0, 0.25]]),
      makeQuatTrack('armR', [0, 0.25, 0.5], [[-1.35, 0, -0.3], [-1.6, 0, -0.4], [-1.1, 0, -0.25]]),
      makeQuatTrack('legL', [0, 0.25, 0.5], [[-0.65, 0, 0], [-0.45, 0, 0], [-0.3, 0, 0]]),
      makeQuatTrack('legR', [0, 0.25, 0.5], [[0.55, 0, 0], [0.35, 0, 0], [0.15, 0, 0]]),
      makeQuatTrack('scarf', [0, 0.5], [[0.7, 0, 0], [0.85, 0, 0]]),
    ]);

    // Falling clip
    const fallClip = new THREE.AnimationClip('Fall', 0.4, [
      makeQuatTrack('armL', [0, 0.2, 0.4], [[-2.1, 0, 0.45], [-2.35, 0, 0.6], [-2.1, 0, 0.45]]),
      makeQuatTrack('armR', [0, 0.2, 0.4], [[-2.35, 0, -0.6], [-2.1, 0, -0.45], [-2.35, 0, -0.6]]),
      makeQuatTrack('legL', [0, 0.2, 0.4], [[-0.4, 0, 0], [0.25, 0, 0], [-0.4, 0, 0]]),
      makeQuatTrack('legR', [0, 0.2, 0.4], [[0.25, 0, 0], [-0.4, 0, 0], [0.25, 0, 0]]),
    ]);

    // Landing clip
    const landClip = new THREE.AnimationClip('Land', 0.28, [
      new THREE.VectorKeyframeTrack('pelvis.position', [0, 0.12, 0.28], [0, 0.62, 0, 0, 0.66, 0, 0, 0.78, 0]),
      makeQuatTrack('torso', [0, 0.14, 0.28], [[0.34, 0, 0], [0.2, 0, 0], [0.05, 0, 0]]),
      makeQuatTrack('legL', [0, 0.14, 0.28], [[-0.35, 0, 0], [-0.2, 0, 0], [0, 0, 0]]),
      makeQuatTrack('legR', [0, 0.14, 0.28], [[-0.35, 0, 0], [-0.2, 0, 0], [0, 0, 0]]),
    ]);

    // Hurt clip
    const hurtClip = new THREE.AnimationClip('Hurt', 0.5, [
      makeQuatTrack('torso', [0, 0.25, 0.5], [[-0.45, 0, 0], [-0.25, 0.2, 0], [0, 0, 0]]),
      makeQuatTrack('armL', [0, 0.5], [[-1.5, 0, 0.7], [-1.2, 0, 0.5]]),
      makeQuatTrack('armR', [0, 0.5], [[-1.5, 0, -0.7], [-1.2, 0, -0.5]]),
    ]);

    // Victory clip
    const victoryClip = new THREE.AnimationClip('Victory', 0.8, [
      new THREE.VectorKeyframeTrack('pelvis.position', [0, 0.4, 0.8], [0, 0.78, 0, 0, 0.96, 0, 0, 0.78, 0]),
      makeQuatTrack('armL', [0, 0.4, 0.8], [[-2.5, 0, 0.3], [-2.8, 0, 0.5], [-2.5, 0, 0.3]]),
      makeQuatTrack('armR', [0, 0.4, 0.8], [[-2.5, 0, -0.3], [-2.8, 0, -0.5], [-2.5, 0, -0.3]]),
    ]);

    const all = {
      Idle: idleClip,
      Run: runClip,
      Jump: jumpClip,
      Fall: fallClip,
      Land: landClip,
      Hurt: hurtClip,
      Victory: victoryClip,
    };

    for (const [name, clip] of Object.entries(all)) {
      const action = this.mixer.clipAction(clip);
      if (name === 'Land' || name === 'Hurt') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      this.actions[name] = action;
    }
  }

  play(name, fadeDuration = 0.16) {
    if (this.currentName === name) return;
    const next = this.actions[name];
    if (!next) return;

    const prev = this.currentName ? this.actions[this.currentName] : null;
    next.reset().play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fadeDuration, true);
    }
    this.currentName = name;
    this.runCycleTimer = 0;
  }

  update(dt) {
    this.mixer.update(dt);
    if (this.currentName === 'Run' && this.onFootstep) {
      this.runCycleTimer += dt;
      if (this.runCycleTimer >= 0.3) {
        this.runCycleTimer -= 0.3;
        this.onFootstep();
      }
    }
  }

  dispose() {
    this.mixer.stopAllAction();
  }
}
