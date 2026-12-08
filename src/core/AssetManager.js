import * as THREE from 'three';

/**
 * Generate paired Albedo (sRGB), Normal (NoColorSpace), and Roughness (NoColorSpace)
 * textures from a procedural 2D heightfield + color painter.
 */
function createPBRTextureSet(size, { repeat = [1, 1], anisotropy = 4, normalStrength = 2.2, paintFn }) {
  const heightField = new Float32Array(size * size);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');

  paintFn(aCtx, heightField, size);

  // Build tangent-space normal map + roughness map from heightField
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heightField[y * size + xm];
      const hR = heightField[y * size + xp];
      const hD = heightField[ym * size + x];
      const hU = heightField[yp * size + x];

      const dx = (hL - hR) * normalStrength;
      const dy = (hD - hU) * normalStrength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      normalData[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;

      // Higher ridges slightly smoother, crevices rougher
      const h = heightField[y * size + x];
      const roughVal = Math.max(90, Math.min(248, Math.round(215 - h * 65)));
      roughData[idx] = roughVal;
      roughData[idx + 1] = roughVal;
      roughData[idx + 2] = roughVal;
      roughData[idx + 3] = 255;
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat[0], repeat[1]);
  map.anisotropy = anisotropy;

  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeat[0], repeat[1]);
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.anisotropy = anisotropy;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeat[0], repeat[1]);
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.anisotropy = anisotropy;
  roughnessMap.needsUpdate = true;

  return { map, normalMap, roughnessMap };
}

function createContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(6, 20, 14, 0.58)');
  grad.addColorStop(0.55, 'rgba(6, 20, 14, 0.24)');
  grad.addColorStop(1, 'rgba(6, 20, 14, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWaterfallTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#2ab7ca');
  grad.addColorStop(0.2, '#62e0ec');
  grad.addColorStop(0.5, '#aef5fb');
  grad.addColorStop(0.8, '#53d7e6');
  grad.addColorStop(1, '#26b0c4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.58)' : 'rgba(220,252,255,0.32)';
    const x = Math.random() * size;
    const y = Math.random() * size;
    const h = 24 + Math.random() * 52;
    ctx.fillRect(x, y, 2 + Math.random() * 4, h);
    if (y + h > size) ctx.fillRect(x, y - size, 3, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  return tex;
}

export class AssetManager {
  constructor(maxAnisotropy = 4) {
    this.maxAnisotropy = Math.min(8, maxAnisotropy);
    this.textures = {};
    this.materials = {};
    this.geometries = {};
    this.#initProceduralAssets();
  }

  #initProceduralAssets() {
    // 1. Lush stylized meadow grass with multi-scale blades & clover patches
    const grassSet = createPBRTextureSet(256, {
      repeat: [2, 2],
      anisotropy: this.maxAnisotropy,
      normalStrength: 2.0,
      paintFn: (ctx, hf, s) => {
        ctx.fillStyle = '#4ea93f';
        ctx.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y++) {
          for (let x = 0; x < s; x++) {
            const n = Math.sin(x * 0.08) * Math.cos(y * 0.08) * 0.35 + Math.sin((x + y) * 0.22) * 0.2;
            hf[y * s + x] = 0.45 + n * 0.4;
          }
        }
        for (let i = 0; i < 1400; i++) {
          const x = Math.random() * s;
          const y = Math.random() * s;
          const bladeH = 4 + Math.random() * 9;
          ctx.fillStyle = i % 4 === 0 ? '#72cf52' : i % 4 === 1 ? '#3e9233' : i % 4 === 2 ? '#61be49' : '#85dd63';
          ctx.fillRect(x, y, 2, bladeH);
          const ix = Math.floor(x) % s;
          const iy = Math.floor(y) % s;
          hf[iy * s + ix] = Math.min(1, hf[iy * s + ix] + 0.35);
        }
      },
    });

    // 2. Stratified sedimentary earth & rock cliff face
    const cliffSet = createPBRTextureSet(256, {
      repeat: [2, 2],
      anisotropy: this.maxAnisotropy,
      normalStrength: 3.4,
      paintFn: (ctx, hf, s) => {
        ctx.fillStyle = '#714a32';
        ctx.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y++) {
          const band = Math.sin(y * 0.14) * 0.25 + Math.sin(y * 0.37) * 0.15;
          for (let x = 0; x < s; x++) {
            const crack = Math.sin(x * 0.19 + Math.sin(y * 0.1) * 2.0) * 0.22;
            const micro = (Math.random() - 0.5) * 0.18;
            hf[y * s + x] = Math.max(0, Math.min(1, 0.5 + band + crack + micro));
          }
        }
        for (let y = 0; y < s; y += 18) {
          ctx.fillStyle = y % 36 === 0 ? '#5c3b27' : '#84583c';
          ctx.fillRect(0, y, s, 8 + Math.random() * 7);
        }
        for (let i = 0; i < 320; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(34, 18, 10, 0.22)' : 'rgba(176, 125, 88, 0.16)';
          ctx.fillRect(Math.random() * s, Math.random() * s, 3 + Math.random() * 8, 10 + Math.random() * 18);
        }
      },
    });

    // 3. Sandy-earth worn trail with pebbles
    const dirtSet = createPBRTextureSet(256, {
      repeat: [2, 4],
      anisotropy: this.maxAnisotropy,
      normalStrength: 1.8,
      paintFn: (ctx, hf, s) => {
        ctx.fillStyle = '#d9ab6c';
        ctx.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y++) {
          for (let x = 0; x < s; x++) {
            const ripple = Math.sin(x * 0.12 + y * 0.05) * 0.18 + (Math.random() - 0.5) * 0.16;
            hf[y * s + x] = 0.5 + ripple;
          }
        }
        for (let i = 0; i < 550; i++) {
          const x = Math.random() * s;
          const y = Math.random() * s;
          const r = 1.5 + Math.random() * 3.5;
          ctx.fillStyle = i % 3 === 0 ? '#c39356' : i % 3 === 1 ? '#e8bf84' : '#b2844c';
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
          hf[(Math.floor(y) % s) * s + (Math.floor(x) % s)] += 0.28;
        }
      },
    });

    // 4. Weathered cedar bridge timber with wood grain & iron nail details
    const woodSet = createPBRTextureSet(256, {
      repeat: [1, 2],
      anisotropy: this.maxAnisotropy,
      normalStrength: 2.6,
      paintFn: (ctx, hf, s) => {
        ctx.fillStyle = '#b97236';
        ctx.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y++) {
          for (let x = 0; x < s; x++) {
            const grain = Math.sin(x * 0.35 + Math.sin(y * 0.08) * 1.5) * 0.22;
            const plankSeam = y % 32 < 3 ? -0.4 : 0;
            hf[y * s + x] = Math.max(0, Math.min(1, 0.58 + grain + plankSeam));
          }
        }
        for (let y = 0; y < s; y += 32) {
          ctx.fillStyle = '#4e2911';
          ctx.fillRect(0, y, s, 3);
          ctx.fillStyle = (y / 32) % 2 === 0 ? '#c97e40' : '#ad662c';
          ctx.fillRect(0, y + 3, s, 29);
          // Wood grain streaks
          ctx.fillStyle = 'rgba(70, 32, 10, 0.16)';
          for (let g = 0; g < 12; g++) {
            ctx.fillRect(Math.random() * s, y + 5 + Math.random() * 20, 22 + Math.random() * 45, 1.5);
          }
          // Iron nail heads near plank edges
          ctx.fillStyle = '#334155';
          for (const nx of [18, s - 22]) {
            ctx.beginPath();
            ctx.arc(nx, y + 16, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      },
    });

    // 5. Cut sandstone / ancient masonry blocks with mortar joints
    const stoneSet = createPBRTextureSet(256, {
      repeat: [2, 2],
      anisotropy: this.maxAnisotropy,
      normalStrength: 3.0,
      paintFn: (ctx, hf, s) => {
        ctx.fillStyle = '#9aa19c';
        ctx.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y++) {
          for (let x = 0; x < s; x++) {
            const row = Math.floor(y / 42);
            const xOff = row % 2 === 0 ? 0 : 32;
            const seamY = y % 42 < 3;
            const seamX = (x + xOff) % 64 < 3;
            const speck = (Math.random() - 0.5) * 0.15;
            hf[y * s + x] = seamX || seamY ? 0.15 : 0.65 + speck;
          }
        }
        for (let row = 0; row < 7; row++) {
          const y = row * 42;
          const xOff = row % 2 === 0 ? 0 : 32;
          for (let col = -1; col < 5; col++) {
            const x = col * 64 + xOff;
            ctx.fillStyle = (row + col) % 2 === 0 ? '#a4aba6' : '#8f9792';
            ctx.fillRect(x + 2, y + 2, 60, 38);
            ctx.fillStyle = 'rgba(255,255,255,0.12)';
            ctx.fillRect(x + 2, y + 2, 60, 3);
          }
          ctx.fillStyle = '#606864';
          ctx.fillRect(0, y, s, 3);
        }
      },
    });

    this.textures.grass = grassSet.map;
    this.textures.grassNormal = grassSet.normalMap;
    this.textures.grassRough = grassSet.roughnessMap;

    this.textures.cliff = cliffSet.map;
    this.textures.cliffNormal = cliffSet.normalMap;
    this.textures.cliffRough = cliffSet.roughnessMap;

    this.textures.dirtPath = dirtSet.map;
    this.textures.dirtNormal = dirtSet.normalMap;
    this.textures.dirtRough = dirtSet.roughnessMap;

    this.textures.wood = woodSet.map;
    this.textures.woodNormal = woodSet.normalMap;
    this.textures.woodRough = woodSet.roughnessMap;

    this.textures.stone = stoneSet.map;
    this.textures.stoneNormal = stoneSet.normalMap;
    this.textures.stoneRough = stoneSet.roughnessMap;

    this.textures.waterfall = createWaterfallTexture();
    this.textures.contactShadow = createContactShadowTexture();

    // Shared PBR materials
    this.materials.grass = new THREE.MeshStandardMaterial({
      map: grassSet.map,
      normalMap: grassSet.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: grassSet.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
    });

    // Cliff material enhanced with world-space shoreline wetness & mossy rim via onBeforeCompile
    this.materials.cliff = new THREE.MeshStandardMaterial({
      map: cliffSet.map,
      normalMap: cliffSet.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: cliffSet.roughnessMap,
      roughness: 0.95,
      metalness: 0.03,
    });
    this.materials.cliff.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vCliffWorldPos;`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
           vCliffWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vCliffWorldPos;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           // Wet waterline darkening near y = 0
           float wetBand = 1.0 - smoothstep(-0.2, 1.45, vCliffWorldPos.y);
           diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.48, 0.46), wetBand * 0.78);
           // Subtle sedimentary strata variation in world Y
           float strata = sin(vCliffWorldPos.y * 2.6 + sin(vCliffWorldPos.x * 0.7) * 0.6) * 0.07;
           diffuseColor.rgb *= (1.0 + strata);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           float wetGloss = 1.0 - smoothstep(-0.2, 1.35, vCliffWorldPos.y);
           roughnessFactor = mix(roughnessFactor, 0.24, wetGloss * 0.75);`
        );
    };
    this.materials.cliff.customProgramCacheKey = () => 'cliff-wet-strata-v1';

    this.materials.dirtPath = new THREE.MeshStandardMaterial({
      map: dirtSet.map,
      normalMap: dirtSet.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: dirtSet.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
    });

    this.materials.wood = new THREE.MeshStandardMaterial({
      map: woodSet.map,
      normalMap: woodSet.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: woodSet.roughnessMap,
      roughness: 0.82,
      metalness: 0.05,
    });

    this.materials.stone = new THREE.MeshStandardMaterial({
      map: stoneSet.map,
      normalMap: stoneSet.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: stoneSet.roughnessMap,
      roughness: 0.85,
      metalness: 0.06,
    });

    this.materials.ancientSandstone = new THREE.MeshStandardMaterial({
      color: 0xe3b97a,
      normalMap: stoneSet.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.76,
      metalness: 0.05,
    });

    this.materials.targetPad = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x14b8a6,
      emissiveIntensity: 0.95,
      roughness: 0.28,
      metalness: 0.22,
    });

    this.materials.beaconGlow = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.15,
    });

    this.materials.lilyPad = new THREE.MeshStandardMaterial({
      color: 0x5ca114,
      roughness: 0.62,
      metalness: 0.04,
      flatShading: true,
    });

    this.materials.trunk = new THREE.MeshStandardMaterial({
      color: 0x5a3822,
      normalMap: woodSet.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.9,
    });

    this.materials.foliage = new THREE.MeshStandardMaterial({
      color: 0x4eb849,
      roughness: 0.74,
      metalness: 0.02,
      flatShading: true,
    });

    this.materials.rock = new THREE.MeshStandardMaterial({
      color: 0x8a959c,
      normalMap: stoneSet.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.86,
      flatShading: true,
    });
  }

  async loadGLB(url) {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    return loader.loadAsync(url);
  }

  dispose() {
    Object.values(this.textures).forEach((t) => t.dispose());
    Object.values(this.materials).forEach((m) => m.dispose());
    Object.values(this.geometries).forEach((g) => g.dispose());
  }
}
