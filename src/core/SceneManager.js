import * as THREE from 'three';

export class SceneManager {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x88dce8);
    this.scene.fog = new THREE.FogExp2(0x9ce3ec, 0.0068);
    this.envTexture = null;

    this.#createSkyDome();
    this.#createLights();
  }

  /**
   * Generate a lightweight procedural canyon-daylight environment map (IBL)
   * using PMREMGenerator so all PBR materials reflect warm sun and turquoise sky.
   */
  initEnvironmentIBL(renderer) {
    if (this.envTexture) return;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 16, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `
          varying vec3 vPos;
          void main() {
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vPos;
          void main() {
            vec3 dir = normalize(vPos);
            vec3 sky = mix(vec3(0.58, 0.88, 0.92), vec3(0.18, 0.58, 0.85), smoothstep(0.0, 0.75, dir.y));
            vec3 ground = vec3(0.22, 0.36, 0.20);
            vec3 col = mix(ground, sky, smoothstep(-0.18, 0.12, dir.y));
            vec3 sunDir = normalize(vec3(0.45, 0.78, 0.38));
            float sunDot = max(dot(dir, sunDir), 0.0);
            col += vec3(1.0, 0.92, 0.72) * pow(sunDot, 24.0) * 1.4;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    envScene.add(dome);

    this.envTexture = pmrem.fromScene(envScene, 0.04).texture;
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.68;

    dome.geometry.dispose();
    dome.material.dispose();
    pmrem.dispose();
  }

  #createSkyDome() {
    const skyGeo = new THREE.SphereGeometry(280, 28, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2387c9) },
        midColor: { value: new THREE.Color(0x7be0eb) },
        bottomColor: { value: new THREE.Color(0xd7faec) },
        sunColor: { value: new THREE.Color(0xfff1c4) },
        sunDir: { value: new THREE.Vector3(22, 38, 18).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vLocalDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        uniform vec3 sunColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPos;
        varying vec3 vLocalDir;
        void main() {
          float h = vLocalDir.y;
          vec3 col = mix(bottomColor, midColor, smoothstep(-0.1, 0.25, h));
          col = mix(col, topColor, smoothstep(0.22, 0.85, h));
          float sunGlow = pow(max(dot(vLocalDir, sunDir), 0.0), 18.0);
          col = mix(col, sunColor, sunGlow * 0.42);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);
  }

  #createLights() {
    this.hemiLight = new THREE.HemisphereLight(0xc2f6ff, 0x3b6335, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1cf, 2.05);
    this.sunLight.position.set(22, 38, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    const d = 26;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0002;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.intensity = 0.72;

    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle cool sky rim light from opposite canyon ridge for 3-point separation
    this.rimLight = new THREE.DirectionalLight(0x88e5ff, 0.42);
    this.rimLight.position.set(-18, 16, -22);
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);
  }

  updateSunTarget(playerPos) {
    this.sunLight.position.set(playerPos.x + 22, playerPos.y + 38, playerPos.z + 18);
    this.sunLight.target.position.copy(playerPos);
    this.sunLight.target.updateMatrixWorld();

    this.rimLight.position.set(playerPos.x - 18, playerPos.y + 16, playerPos.z - 22);
    this.rimLight.target.position.copy(playerPos);
    this.rimLight.target.updateMatrixWorld();

    if (this.skyDome) {
      this.skyDome.position.copy(playerPos);
    }
  }

  setShadowResolution(size) {
    if (this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  dispose() {
    this.envTexture?.dispose();
    this.skyDome?.geometry.dispose();
    this.skyDome?.material.dispose();
  }
}
