import * as THREE from 'three';

export const WATER_LEVEL = 0.0;

export class Environment {
  constructor(scene, assetManager) {
    this.scene = scene;
    this.assets = assetManager;
    this.time = 0;
    this.waterfalls = [];

    this.#createWaterPlane();
    this.#createDistantIslands();
  }

  #createWaterPlane() {
    const geo = new THREE.PlaneGeometry(360, 360, 64, 64);
    geo.rotateX(-Math.PI / 2);

    this.waterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(22, 38, 18).normalize() },
        uDeepColor: { value: new THREE.Color(0x0d7489) },
        uShallowColor: { value: new THREE.Color(0x2cc7d4) },
        uSkyColor: { value: new THREE.Color(0x96eff8) },
        uFoamColor: { value: new THREE.Color(0xe6fffc) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vWave;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w1 = sin(wp.x * 0.42 + uTime * 1.65) * 0.06;
          float w2 = cos(wp.z * 0.51 + uTime * 1.35) * 0.06;
          float w3 = sin((wp.x - wp.z) * 0.72 + uTime * 2.1) * 0.03;
          float wave = w1 + w2 + w3;
          wp.y += wave;
          vWave = wave;
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSkyColor;
        uniform vec3 uFoamColor;
        varying vec3 vWorldPos;
        varying float vWave;

        void main() {
          vec2 p = vWorldPos.xz;

          // Multi-scale capillary wave normal
          float dx = cos(p.x * 0.85 + p.y * 0.35 + uTime * 2.1) * 0.14
                   + cos(p.x * 1.9 - p.y * 1.3 - uTime * 2.8) * 0.07;
          float dz = sin(p.y * 0.92 - p.x * 0.4 + uTime * 1.8) * 0.14
                   + sin(p.y * 2.1 + p.x * 1.1 + uTime * 2.5) * 0.07;
          vec3 N = normalize(vec3(-dx, 1.0, -dz));
          vec3 V = normalize(cameraPosition - vWorldPos);

          // Grazing-angle Fresnel reflection + sunlit specular glint
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
          vec3 R = reflect(-V, N);
          float spec = pow(max(dot(R, uSunDir), 0.0), 68.0);

          // Caustic-like underwater shimmer
          float c1 = sin(p.x * 0.95 + p.y * 0.55 + uTime * 2.2);
          float c2 = cos(p.x * 0.55 - p.y * 0.85 - uTime * 1.7);
          float caustic = smoothstep(-0.35, 0.85, c1 * 0.5 + c2 * 0.5);

          vec3 body = mix(uDeepColor, uShallowColor, caustic);
          vec3 col = mix(body, uSkyColor, clamp(fresnel * 0.85, 0.0, 0.88));
          col += vec3(1.0, 0.96, 0.84) * spec * 0.95;

          float crestFoam = smoothstep(0.085, 0.14, vWave);
          col = mix(col, uFoamColor, crestFoam * 0.35);

          gl_FragColor = vec4(col, 0.94);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
    });

    this.waterMesh = new THREE.Mesh(geo, this.waterMat);
    this.waterMesh.position.y = WATER_LEVEL;
    this.scene.add(this.waterMesh);
  }

  #createDistantIslands() {
    // Two layered canyon ridge bands (mid emerald mesas + far misty peaks) for atmospheric depth
    this.backdropGroup = new THREE.Group();
    const midMat = new THREE.MeshStandardMaterial({
      color: 0x4b8756,
      roughness: 0.92,
      flatShading: true,
    });
    const farMat = new THREE.MeshStandardMaterial({
      color: 0x5d998d,
      roughness: 0.96,
      flatShading: true,
    });
    const mesaGeo = new THREE.CylinderGeometry(8, 14, 18, 7);
    const peakGeo = new THREE.ConeGeometry(16, 30, 6);

    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2 + 0.15;
      const r = 72 + (i % 3) * 14;
      const mesa = new THREE.Mesh(mesaGeo, midMat);
      mesa.position.set(Math.cos(angle) * r, 5 + (i % 3) * 2.2, Math.sin(angle) * r);
      mesa.scale.set(1 + (i % 2) * 0.4, 0.7 + (i % 3) * 0.25, 1 + ((i + 1) % 2) * 0.35);
      mesa.rotation.y = angle;
      mesa.matrixAutoUpdate = false;
      mesa.updateMatrix();
      this.backdropGroup.add(mesa);
    }

    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const r = 115 + (i % 3) * 22;
      const peak = new THREE.Mesh(peakGeo, farMat);
      peak.position.set(Math.cos(angle) * r, 10 + (i % 4) * 3.5, Math.sin(angle) * r);
      peak.scale.set(1.1 + (i % 3) * 0.35, 0.85 + (i % 2) * 0.55, 1 + ((i + 1) % 3) * 0.3);
      peak.rotation.y = angle;
      peak.matrixAutoUpdate = false;
      peak.updateMatrix();
      this.backdropGroup.add(peak);
    }
    this.scene.add(this.backdropGroup);
  }

  registerWaterfall(material) {
    this.waterfalls.push(material);
  }

  unregisterWaterfall(material) {
    const idx = this.waterfalls.indexOf(material);
    if (idx !== -1) this.waterfalls.splice(idx, 1);
  }

  update(dt, playerPos) {
    this.time += dt;
    this.waterMat.uniforms.uTime.value = this.time;

    this.waterMesh.position.x = Math.round(playerPos.x / 8) * 8;
    this.waterMesh.position.z = Math.round(playerPos.z / 8) * 8;
    this.backdropGroup.position.set(playerPos.x, 0, playerPos.z);

    if (this.assets.textures.waterfall) {
      this.assets.textures.waterfall.offset.y -= dt * 1.45;
    }
  }

  dispose() {
    this.scene.remove(this.waterMesh);
    this.waterMesh.geometry.dispose();
    this.waterMat.dispose();
    this.scene.remove(this.backdropGroup);
  }
}
