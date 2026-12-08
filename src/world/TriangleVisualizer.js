import * as THREE from 'three';
import { toPersianDigits } from '../mathematics/PythagoreanEngine.js';

export class TriangleVisualizer {
  constructor(scene, labelsLayer) {
    this.scene = scene;
    this.labelsLayer = labelsLayer;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this.anchorA = new THREE.Vector3();
    this.anchorB = new THREE.Vector3();
    this.anchorC = new THREE.Vector3();
    this.pulseTime = 0;

    this.lineMats = {
      a: new THREE.LineDashedMaterial({ color: 0x38bdf8, dashSize: 0.35, gapSize: 0.18, transparent: true, opacity: 0.95 }),
      b: new THREE.LineDashedMaterial({ color: 0x4ade80, dashSize: 0.35, gapSize: 0.18, transparent: true, opacity: 0.95 }),
      c: new THREE.LineDashedMaterial({ color: 0xfacc15, dashSize: 0.42, gapSize: 0.16, transparent: true, opacity: 0.98 }),
      corner: new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
    };

    this.fillMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.#buildLabels();
  }

  #buildLabels() {
    this.labelElA = document.createElement('div');
    this.labelElA.className = 'world-label world-label--a hidden';

    this.labelElB = document.createElement('div');
    this.labelElB.className = 'world-label world-label--b hidden';

    this.labelElC = document.createElement('div');
    this.labelElC.className = 'world-label world-label--c hidden';

    this.labelsLayer.append(this.labelElA, this.labelElB, this.labelElC);
  }

  #clearGeometry() {
    while (this.group.children.length > 0) {
      const child = this.group.children.pop();
      child.geometry?.dispose();
    }
  }

  showForGap(gap, enteredGuess = null) {
    this.#clearGeometry();

    const p0 = gap.takeoffPoint.clone().add(new THREE.Vector3(0, 0.25, 0));
    const p2 = gap.landingPoint.clone().add(new THREE.Vector3(0, 0.25, 0));
    // Right-angle vertex directly below/above landingPoint at takeoff's Y
    const p1 = new THREE.Vector3(p2.x, p0.y, p2.z);

    // Line A (horizontal)
    const geoA = new THREE.BufferGeometry().setFromPoints([p0, p1]);
    const lineA = new THREE.Line(geoA, this.lineMats.a);
    lineA.computeLineDistances();

    // Line B (vertical)
    const geoB = new THREE.BufferGeometry().setFromPoints([p1, p2]);
    const lineB = new THREE.Line(geoB, this.lineMats.b);
    lineB.computeLineDistances();

    // Line C (hypotenuse)
    const geoC = new THREE.BufferGeometry().setFromPoints([p0, p2]);
    const lineC = new THREE.Line(geoC, this.lineMats.c);
    lineC.computeLineDistances();

    // Translucent right triangle fill
    const fillGeo = new THREE.BufferGeometry();
    fillGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([
        p0.x, p0.y, p0.z,
        p1.x, p1.y, p1.z,
        p2.x, p2.y, p2.z,
      ], 3)
    );
    const fillMesh = new THREE.Mesh(fillGeo, this.fillMat);

    // Right angle square marker at p1
    const dirHoriz = p0.clone().sub(p1).normalize();
    const dirVert = p2.clone().sub(p1).normalize();
    const s = Math.min(0.55, p0.distanceTo(p1) * 0.25, p1.distanceTo(p2) * 0.25);
    const c1 = p1.clone().addScaledVector(dirHoriz, s);
    const c2 = c1.clone().addScaledVector(dirVert, s);
    const c3 = p1.clone().addScaledVector(dirVert, s);
    const cornerGeo = new THREE.BufferGeometry().setFromPoints([c1, c2, c3]);
    const cornerLine = new THREE.Line(cornerGeo, this.lineMats.corner);

    this.group.add(fillMesh, lineA, lineB, lineC, cornerLine);
    this.group.visible = true;

    const horizOut = p1.clone().sub(p0).setY(0).normalize();
    this.anchorA.lerpVectors(p0, p1, 0.5).add(new THREE.Vector3(0, p2.y >= p0.y ? -0.42 : 0.42, 0));
    this.anchorB.lerpVectors(p1, p2, 0.5).addScaledVector(horizOut, 0.75);
    this.anchorC.lerpVectors(p0, p2, 0.5).add(new THREE.Vector3(0, 0.6, 0)).addScaledVector(horizOut, -0.45);

    const { a, b } = gap.question;
    this.labelElA.textContent = `افقی: ${toPersianDigits(a)} متر`;
    this.labelElB.textContent = `ارتفاع: ${toPersianDigits(b)} متر`;
    this.updateGuessPreview(enteredGuess);

    this.labelElA.classList.remove('hidden');
    this.labelElB.classList.remove('hidden');
    this.labelElC.classList.remove('hidden');
  }

  updateGuessPreview(guessText) {
    if (guessText) {
      this.labelElC.innerHTML = `وتر (پرش): <span class="ltr-math">${toPersianDigits(guessText)}</span> متر`;
    } else {
      this.labelElC.textContent = 'وتر (پرش): ؟ متر';
    }
  }

  hide() {
    this.group.visible = false;
    this.labelElA.classList.add('hidden');
    this.labelElB.classList.add('hidden');
    this.labelElC.classList.add('hidden');
  }

  update(dt, camera) {
    if (!this.group.visible) return;
    this.pulseTime += dt;
    this.fillMat.opacity = 0.11 + 0.05 * Math.sin(this.pulseTime * 3.2);

    const posA = this.#projectPoint(this.anchorA, camera);
    const posB = this.#projectPoint(this.anchorB, camera);
    const posC = this.#projectPoint(this.anchorC, camera);

    // Prevent label overlap on compact mobile landscape screens
    if (posB && posC && Math.abs(posB.x - posC.x) < 110 && Math.abs(posB.y - posC.y) < 30) {
      posC.y = Math.max(48, posB.y - 32);
    }

    this.#applyLabelPos(this.labelElA, posA);
    this.#applyLabelPos(this.labelElB, posB);
    this.#applyLabelPos(this.labelElC, posC);
  }

  #projectPoint(worldPos, camera) {
    const v = worldPos.clone().project(camera);
    if (v.z > 1) return null;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const bottomReserve = h <= 520 ? 110 : 140;
    return {
      x: Math.max(68, Math.min(w - 68, (v.x * 0.5 + 0.5) * w)),
      y: Math.max(48, Math.min(h - bottomReserve, (-v.y * 0.5 + 0.5) * h)),
    };
  }

  #applyLabelPos(el, pos) {
    if (!pos) {
      el.style.opacity = '0';
      return;
    }
    el.style.left = `${pos.x}px`;
    el.style.top = `${pos.y}px`;
    el.style.opacity = '1';
  }

  dispose() {
    this.#clearGeometry();
    this.scene.remove(this.group);
    Object.values(this.lineMats).forEach((m) => m.dispose());
    this.fillMat.dispose();
    this.labelElA.remove();
    this.labelElB.remove();
    this.labelElC.remove();
  }
}
