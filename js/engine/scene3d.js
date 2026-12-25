/**
 * ===================================================================
 *  FIGHTKARO-STYLE 3D FESTIVE ARENA & CINEMATIC STAGE (Three.js)
 * ===================================================================
 *  Authentic FightKaro arena environment:
 *    - Checkered sandstone tiled arena floor
 *    - Central vibrant floral Rangoli Mandala battle emblem
 *    - Warm glowing earthen lamps (diyas/candles) along the perimeter
 *    - Grand classical stone colonnade rotunda with pillars in the background
 *    - Colorful audience crowd holding rally & satirical signboards
 *    - Floating festive firework embers and celebratory sparks
 *    - Dynamic tracking camera with zoom framing and impact shake
 *    - 3D to 2D screen projection helper for comic speech bubbles!
 * ===================================================================
 */

class GameScene3D {
  constructor(container) {
    this.container = container;

    // 1. Scene with atmospheric evening twilight fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x130f26); // Deep royal purple twilight
    this.scene.fog = new THREE.FogExp2(0x130f26, 0.018);

    // 2. Camera (Wide dynamic tracking perspective)
    this.camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / window.innerHeight,
      0.1,
      120
    );
    this.camera.position.set(0, 3.2, 13.5);

    // 3. WebGL Renderer (Three.js r128 PBR pipeline)
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    if (typeof THREE.sRGBEncoding !== 'undefined') this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = typeof THREE.PCFSoftShadowMap !== 'undefined' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.container.appendChild(this.renderer.domElement);

    this.cameraShake = 0;
    this.targetCameraPos = new THREE.Vector3(0, 3.2, 13.5);
    this.targetLookAt = new THREE.Vector3(0, 1.8, 0);

    // 4. Particles, 3D Projectiles, Arena Group & Diyas array (Initialize before building arena!)
    this.particles = [];
    this.projectiles3D = [];
    this.statusEffects = [];
    this.impactEffects = [];
    this.fettaClouds = [];
    this.diyas = [];
    this.discoProps = null;
    this.fieldProps = null;
    this.currentArena = 'disco';
    this.domainBgTex = null;
    this.baseLighting = { ambient: 0.26, main: 1.08, hemi: 0.56 };
    this.preloadInfiniteVoidBackdrop();

    this.arenaGroup = new THREE.Group();
    this.scene.add(this.arenaGroup);

    // 5. Environment Map, Three-Point PBR Lighting & Stage
    this.setupEnvironment();
    this.setupLighting();
    this.setArena(this.currentArena);

    window.addEventListener('resize', () => this.onResize());
  }

  /**
   * Builds a procedural studio/twilight environment map via PMREMGenerator (with optional RGBELoader .hdr support).
   */
  setupEnvironment(hdrEnvUrl = null) {
    if (typeof THREE.PMREMGenerator !== 'function') return;
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    if (typeof pmremGenerator.compileEquirectangularShader === 'function') {
      pmremGenerator.compileEquirectangularShader();
    }

    if (hdrEnvUrl && typeof THREE.RGBELoader === 'function') {
      const rgbe = new THREE.RGBELoader();
      if (typeof THREE.UnsignedByteType !== 'undefined') rgbe.setDataType(THREE.UnsignedByteType);
      rgbe.load(hdrEnvUrl, (hdrTex) => {
        const rt = pmremGenerator.fromEquirectangular(hdrTex);
        this.scene.environment = rt.texture;
        this._envRenderTarget = rt;
        hdrTex.dispose();
        pmremGenerator.dispose();
      });
      return;
    }

    // Procedural studio/sky box scene for realistic PBR skin, eye, and cloth reflections
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x1b1e36);

    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x242848, side: THREE.BackSide })
    );
    envScene.add(skyDome);

    // Warm overhead softbox key panel
    const keyPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({ color: 0xffe4be, side: THREE.DoubleSide })
    );
    keyPanel.position.set(4, 14, 8);
    keyPanel.lookAt(0, 0, 0);
    envScene.add(keyPanel);

    // Cool rear rim strip for crisp silhouette sheen on dark hair & shoulders
    const rimPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 8),
      new THREE.MeshBasicMaterial({ color: 0x6ba6ff, side: THREE.DoubleSide })
    );
    rimPanel.position.set(-7, 8, -12);
    rimPanel.lookAt(0, 2, 0);
    envScene.add(rimPanel);

    // Warm sandstone floor bounce panel
    const floorBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshBasicMaterial({ color: 0x6e472d, side: THREE.DoubleSide })
    );
    floorBounce.position.set(0, -6, 0);
    floorBounce.rotation.x = -Math.PI / 2;
    envScene.add(floorBounce);

    const envRT = pmremGenerator.fromScene(envScene, 0.04);
    this.scene.environment = envRT.texture;
    this._envRenderTarget = envRT;
    pmremGenerator.dispose();
  }

  setupLighting() {
    // 1. Subtle Ambient Fill (balanced with Hemisphere + IBL)
    this.ambientLight = new THREE.AmbientLight(0xffe8cc, 0.22);
    this.scene.add(this.ambientLight);

    // 2. Warm Front-Top Key Light (2048x2048 soft shadow map, bias -0.0005)
    this.mainLight = new THREE.DirectionalLight(0xfff5e6, 2.0);
    this.mainLight.position.set(3.5, 11, 11);
    this.mainLight.castShadow = true;
    this.mainLight.shadow.mapSize.width = 2048;
    this.mainLight.shadow.mapSize.height = 2048;
    this.mainLight.shadow.camera.near = 1;
    this.mainLight.shadow.camera.far = 35;
    this.mainLight.shadow.camera.left = -14;
    this.mainLight.shadow.camera.right = 14;
    this.mainLight.shadow.camera.top = 10;
    this.mainLight.shadow.camera.bottom = -4;
    this.mainLight.shadow.bias = -0.0005;
    this.scene.add(this.mainLight);

    // 3. Soft Rim Backlight behind fighters to separate dark hair & shoulders from backdrop
    this.rimLight = new THREE.DirectionalLight(0xe6f0ff, 0.45);
    this.rimLight.position.set(-6, 9, -9);
    this.scene.add(this.rimLight);

    // 4. Neutral HemisphereLight (no green/neon color cast on faces)
    if (typeof THREE.HemisphereLight === 'function') {
      this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 1.2);
      this.hemiLight.position.set(0, 14, 0);
      this.scene.add(this.hemiLight);
    }

    this.superLight = new THREE.PointLight(0xffffff, 0, 16);
    this.superLight.position.set(0, 3, 1);
    this.scene.add(this.superLight);
    this.superLightTargetIntensity = 0;
  }

  // ===================================================================
  // BUILD FESTIVE ARENA (RANGOLI FLOOR, DIYAS, COLONNADE, CROWD)
  // ===================================================================
  buildFestiveArena() {
    const stageWidth = 26;
    const stageDepth = 12;
    const stageThickness = 0.6;

    // 1. Checkered Sandstone Floor Texture (Warm Terracotta & Sandstone)
    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = 512;
    floorCanvas.height = 512;
    const fctx = floorCanvas.getContext('2d');
    const tileSize = 64;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        fctx.fillStyle = (r + c) % 2 === 0 ? '#d4a373' : '#b08968';
        fctx.fillRect(c * tileSize, r * tileSize, tileSize, tileSize);
        // Sandstone tile grout seam
        fctx.strokeStyle = 'rgba(74, 44, 23, 0.3)';
        fctx.lineWidth = 2;
        fctx.strokeRect(c * tileSize, r * tileSize, tileSize, tileSize);
      }
    }
    const floorTexture = new THREE.CanvasTexture(floorCanvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') floorTexture.encoding = THREE.sRGBEncoding;
    floorTexture.wrapS = THREE.RepeatWrapping;
    floorTexture.wrapT = THREE.RepeatWrapping;
    floorTexture.repeat.set(6, 3);

    const platformMat = new THREE.MeshStandardMaterial({
      map: floorTexture,
      roughness: 0.65,
      metalness: 0.05
    });

    this.platform = new THREE.Mesh(
      new THREE.BoxGeometry(stageWidth, stageThickness, stageDepth),
      platformMat
    );
    this.platform.position.y = -stageThickness / 2;
    this.platform.receiveShadow = true;
    this.arenaGroup.add(this.platform);

    // 2. Central Rangoli Mandala Battle Emblem
    this.buildRangoliMandala();

    // 3. Earthen Clay Lamps (Diyas) along the stage perimeter
    this.buildPerimeterDiyas(stageWidth, stageDepth);

    // 4. Grand Classical Colonnade Rotunda (Pillars & Lanterns)
    this.buildBackgroundColonnade();

    // 5. Crowd with Placards & Signboards
    this.buildSpectatorCrowd();

    // 6. Ground below stage
    const groundGeo = new THREE.PlaneGeometry(120, 80);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x0a0c14, roughness: 0.95 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -stageThickness - 0.05;
    ground.receiveShadow = true;
    this.arenaGroup.add(ground);
  }

  // ===================================================================
  // ARENA SWITCHING & DISPOSAL
  // ===================================================================
  clearArena() {
    if (this.arenaGroup) {
      while (this.arenaGroup.children.length > 0) {
        const child = this.arenaGroup.children[this.arenaGroup.children.length - 1];
        this.disposeObjectResources(child);
        if (typeof this.arenaGroup.remove === 'function') this.arenaGroup.remove(child);
        else this.arenaGroup.children.pop();
      }
    }
    this.diyas = [];
    this.discoProps = null;
    this.fieldProps = null;
    this.platform = null;
  }

  applyArenaLighting(preset) {
    this.baseLighting = { ambient: preset.ambient, main: preset.main, hemi: preset.hemi };
    const setLightHex = (light, prop, hex) => {
      if (light && light[prop] && typeof light[prop].setHex === 'function') {
        light[prop].setHex(hex);
      }
    };
    setLightHex(this.ambientLight, 'color', preset.ambientColor);
    setLightHex(this.mainLight, 'color', preset.mainColor);
    setLightHex(this.rimLight, 'color', preset.rimColor);
    setLightHex(this.hemiLight, 'color', preset.hemiSky);
    setLightHex(this.hemiLight, 'groundColor', preset.hemiGround);
    if (this.rimLight) this.rimLight.intensity = preset.rim;

    if (this.superLightTargetIntensity <= 0) {
      if (this.ambientLight) this.ambientLight.intensity = preset.ambient;
      if (this.mainLight) this.mainLight.intensity = preset.main;
      if (this.hemiLight) this.hemiLight.intensity = preset.hemi;
    }
  }

  setArena(arenaType = 'disco') {
    const validArenas = { disco: true, field: true, festive: true };
    const resolved = validArenas[arenaType] ? arenaType : 'disco';
    this.currentArena = resolved;
    this.clearArena();

    if (resolved === 'disco') {
      this.scene.background = new THREE.Color(0x0b0518);
      this.scene.fog = new THREE.FogExp2(0x0b0518, 0.015);
      this.applyArenaLighting({
        ambient: 0.12, ambientColor: 0xffffff,
        main: 1.65, mainColor: 0xfff5e6,
        rim: 0.65, rimColor: 0xd0e8ff,
        hemi: 0.90, hemiSky: 0xffffff, hemiGround: 0x444444
      });
      this.buildDiscoChamber();
    } else if (resolved === 'field') {
      this.scene.background = new THREE.Color(0x4ea8ee);
      this.scene.fog = new THREE.FogExp2(0x7cc4f8, 0.0075);
      this.applyArenaLighting({
        ambient: 0.08, ambientColor: 0xffffff,
        main: 2.0, mainColor: 0xfff5e6,
        rim: 0.35, rimColor: 0xe6f0ff,
        hemi: 1.2, hemiSky: 0xffffff, hemiGround: 0x444444
      });
      this.buildPlayingField();
    } else {
      this.scene.background = new THREE.Color(0x160b2e);
      this.scene.fog = new THREE.FogExp2(0x160b2e, 0.018);
      this.applyArenaLighting({
        ambient: 0.22, ambientColor: 0xffe8cc,
        main: 1.15, mainColor: 0xfff1dc,
        rim: 0.95, rimColor: 0x7ab8ff,
        hemi: 0.58, hemiSky: 0xa4c6ff, hemiGround: 0x8d5a3a
      });
      this.buildFestiveArena();
    }
    return this.currentArena;
  }

  // ===================================================================
  // BUILD DISCO CHAMBER ARENA (LED FLOOR, DISCO BALL, EQ BARS, SPOTLIGHTS)
  // ===================================================================
  buildDiscoChamber() {
    const stageWidth = 26;
    const stageDepth = 12;
    const stageThickness = 0.6;

    // 1. Illuminated Neon LED Grid Dance Floor
    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = 1024;
    floorCanvas.height = 512;
    const fctx = floorCanvas.getContext('2d');
    fctx.fillStyle = '#090614';
    fctx.fillRect(0, 0, 1024, 512);

    const tilePalette = ['#00f2ff', '#ff2a9d', '#9b59ff', '#ffd32a', '#00ffaa', '#ff5e57'];
    const cols = 16;
    const rows = 8;
    const tw = 1024 / cols;
    const th = 512 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const col = tilePalette[(r * 3 + c * 5) % tilePalette.length];
        fctx.fillStyle = col;
        fctx.globalAlpha = ((r + c) % 2 === 0) ? 0.85 : 0.45;
        fctx.fillRect(c * tw + 4, r * th + 4, tw - 8, th - 8);
        fctx.globalAlpha = 0.28;
        fctx.fillStyle = '#ffffff';
        fctx.fillRect(c * tw + 10, r * th + 10, tw - 20, th - 20);
      }
    }
    fctx.globalAlpha = 0.9;
    fctx.strokeStyle = '#00f2ff';
    fctx.lineWidth = 6;
    fctx.beginPath();
    fctx.arc(512, 256, 130, 0, Math.PI * 2);
    fctx.stroke();
    fctx.strokeStyle = '#ff2a9d';
    fctx.beginPath();
    fctx.arc(512, 256, 86, 0, Math.PI * 2);
    fctx.stroke();
    fctx.globalAlpha = 1;

    const floorTex = new THREE.CanvasTexture(floorCanvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') floorTex.encoding = THREE.sRGBEncoding;

    const danceMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      emissive: 0x261248,
      emissiveMap: floorTex,
      emissiveIntensity: 0.72,
      roughness: 0.22,
      metalness: 0.35
    });

    this.platform = new THREE.Mesh(
      new THREE.BoxGeometry(stageWidth, stageThickness, stageDepth),
      danceMat
    );
    this.platform.position.y = -stageThickness / 2;
    this.platform.receiveShadow = true;
    this.arenaGroup.add(this.platform);

    // Neon stage edge strips
    [
      { pos: [0, 0.02, stageDepth / 2 + 0.04], size: [stageWidth + 0.1, 0.08, 0.08], color: 0x00f2ff },
      { pos: [0, 0.02, -stageDepth / 2 - 0.04], size: [stageWidth + 0.1, 0.08, 0.08], color: 0xff2a9d }
    ].forEach(spec => {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(spec.size[0], spec.size[1], spec.size[2]),
        new THREE.MeshBasicMaterial({ color: spec.color })
      );
      strip.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      this.arenaGroup.add(strip);
    });

    // Glossy dark club floor below stage
    const subFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 80),
      new THREE.MeshStandardMaterial({ color: 0x070411, roughness: 0.3, metalness: 0.45 })
    );
    subFloor.rotation.x = -Math.PI / 2;
    subFloor.position.y = -stageThickness - 0.05;
    subFloor.receiveShadow = true;
    this.arenaGroup.add(subFloor);

    // 2. Ceiling Truss & Spinning Mirrored Disco Ball
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x222638, metalness: 0.85, roughness: 0.25 });
    const truss = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 28, 10), trussMat);
    truss.rotation.z = Math.PI / 2;
    truss.position.set(0, 7.1, -2.2);
    this.arenaGroup.add(truss);

    const ballCanvas = document.createElement('canvas');
    ballCanvas.width = 512;
    ballCanvas.height = 256;
    const bctx = ballCanvas.getContext('2d');
    bctx.fillStyle = '#5e6678';
    bctx.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 16) {
      for (let x = 0; x < 512; x += 16) {
        const lum = 155 + ((x * 7 + y * 13) % 100);
        bctx.fillStyle = `rgb(${lum}, ${lum + 5}, ${Math.min(255, lum + 18)})`;
        bctx.fillRect(x + 1, y + 1, 14, 14);
      }
    }
    const ballTex = new THREE.CanvasTexture(ballCanvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') ballTex.encoding = THREE.sRGBEncoding;

    const ballRig = new THREE.Group();
    ballRig.position.set(0, 5.75, -2.2);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 8), trussMat);
    cable.position.y = 1.0;
    ballRig.add(cable);

    const discoBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 22, 16),
      new THREE.MeshStandardMaterial({ map: ballTex, metalness: 0.92, roughness: 0.12 })
    );
    ballRig.add(discoBall);

    const ballRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.04, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x00f2ff })
    );
    ballRing.rotation.x = Math.PI / 2.6;
    ballRig.add(ballRing);
    this.arenaGroup.add(ballRig);

    // 3. Sweeping Translucent Spotlight Beams
    const beamConfigs = [
      { x: -8.5, color: 0xff2a9d, baseTilt: 0.35, phase: 0 },
      { x: -3.0, color: 0x00f2ff, baseTilt: 0.22, phase: 1.6 },
      { x: 3.0, color: 0xa55eea, baseTilt: -0.22, phase: 3.1 },
      { x: 8.5, color: 0xffd32a, baseTilt: -0.35, phase: 4.5 }
    ];
    const spotBeams = beamConfigs.map(cfg => {
      const pivot = new THREE.Group();
      pivot.position.set(cfg.x, 7.05, -2.2);

      const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.45, 10), trussMat);
      pivot.add(fixture);

      const beamMat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      if (typeof THREE.AdditiveBlending !== 'undefined') beamMat.blending = THREE.AdditiveBlending;

      const beam = new THREE.Mesh(new THREE.ConeGeometry(2.15, 8.6, 14), beamMat);
      beam.position.y = -4.3;
      pivot.add(beam);

      pivot.rotation.z = cfg.baseTilt;
      this.arenaGroup.add(pivot);
      return { pivot, baseTilt: cfg.baseTilt, phase: cfg.phase };
    });

    // 4. Chamber Columns & Pulsing Vertical Equalizer Light Bars
    const colMat = new THREE.MeshStandardMaterial({ color: 0x1e1836, metalness: 0.65, roughness: 0.32 });
    const eqBars = [];
    const eqColors = [0x00f2ff, 0xff2a9d, 0xffd32a, 0x00ffaa, 0x9b59ff];
    const numCols = 11;
    for (let i = 0; i < numCols; i++) {
      const x = -13 + (i / (numCols - 1)) * 26;
      const z = -6.8 - Math.cos(((i / (numCols - 1)) - 0.5) * Math.PI) * 2.4;

      if (i % 2 === 0) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 11, 12), colMat);
        col.position.set(x, 4.9, z);
        this.arenaGroup.add(col);
      }

      const eqColor = eqColors[i % eqColors.length];
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 4.8, 0.25),
        new THREE.MeshBasicMaterial({ color: eqColor })
      );
      bar.position.set(x, 2.4, z + 0.55);
      this.arenaGroup.add(bar);
      eqBars.push({ mesh: bar, phase: i * 0.65 });
    }

    // 5. Twin Giant Club Speaker Stacks (Left & Right backstage)
    const speakerBoxMat = new THREE.MeshStandardMaterial({ color: 0x14121d, roughness: 0.65, metalness: 0.2 });
    const speakerWoofers = [];
    [-10.8, 10.8].forEach((sx, sIdx) => {
      const cabinet = new THREE.Mesh(new THREE.BoxGeometry(2.0, 4.2, 1.6), speakerBoxMat);
      cabinet.position.set(sx, 2.1, -4.4);
      cabinet.rotation.y = sx < 0 ? 0.35 : -0.35;
      cabinet.castShadow = true;
      this.arenaGroup.add(cabinet);

      [1.2, 3.0].forEach((wy, wIdx) => {
        const woofer = new THREE.Mesh(
          new THREE.TorusGeometry(0.62, 0.09, 8, 20),
          new THREE.MeshBasicMaterial({ color: (sIdx + wIdx) % 2 === 0 ? 0xff2a9d : 0x00f2ff })
        );
        woofer.position.set(0, wy - 2.1, 0.84);
        cabinet.add(woofer);
        speakerWoofers.push({ mesh: woofer, phase: sIdx + wIdx * 0.5 });
      });
    });

    // 6. Dynamic Pulsing Club PointLights
    const clubLightLeft = new THREE.PointLight(0xff2a9d, 0.65, 20);
    clubLightLeft.position.set(-6.0, 4.4, 1.5);
    this.arenaGroup.add(clubLightLeft);

    const clubLightRight = new THREE.PointLight(0x00f2ff, 0.65, 20);
    clubLightRight.position.set(6.0, 4.4, 1.5);
    this.arenaGroup.add(clubLightRight);

    this.discoProps = {
      discoBall,
      ballRing,
      spotBeams,
      eqBars,
      speakerWoofers,
      lights: [clubLightLeft, clubLightRight]
    };
  }

  // ===================================================================
  // BUILD PLAYING FIELD ARENA (STADIUM TURF, GOALS, BLEACHERS, SKY)
  // ===================================================================
  buildPlayingField() {
    const stageWidth = 26;
    const stageDepth = 12;
    const stageThickness = 0.6;

    // 1. Mowed Green Grass Pitch with White Chalk Field Markings
    const pitchCanvas = document.createElement('canvas');
    pitchCanvas.width = 1024;
    pitchCanvas.height = 512;
    const pctx = pitchCanvas.getContext('2d');

    const stripes = 12;
    const sw = 1024 / stripes;
    for (let i = 0; i < stripes; i++) {
      pctx.fillStyle = i % 2 === 0 ? '#1f7a38' : '#289646';
      pctx.fillRect(i * sw, 0, sw + 1, 512);
    }

    // Chalk lines
    pctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    pctx.lineWidth = 8;
    pctx.strokeRect(24, 24, 976, 464);
    pctx.beginPath();
    pctx.moveTo(512, 24);
    pctx.lineTo(512, 488);
    pctx.stroke();

    pctx.beginPath();
    pctx.arc(512, 256, 84, 0, Math.PI * 2);
    pctx.stroke();
    pctx.fillStyle = '#ffffff';
    pctx.beginPath();
    pctx.arc(512, 256, 8, 0, Math.PI * 2);
    pctx.fill();

    // Left & Right penalty boxes
    pctx.strokeRect(24, 136, 128, 240);
    pctx.strokeRect(872, 136, 128, 240);
    pctx.strokeRect(24, 196, 52, 120);
    pctx.strokeRect(948, 196, 52, 120);

    const pitchTex = new THREE.CanvasTexture(pitchCanvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') pitchTex.encoding = THREE.sRGBEncoding;

    const pitchMat = new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.88,
      metalness: 0.0
    });

    this.platform = new THREE.Mesh(
      new THREE.BoxGeometry(stageWidth, stageThickness, stageDepth),
      pitchMat
    );
    this.platform.position.y = -stageThickness / 2;
    this.platform.receiveShadow = true;
    this.arenaGroup.add(this.platform);

    // Lush outfield grass surround
    const outfield = new THREE.Mesh(
      new THREE.PlaneGeometry(150, 100),
      new THREE.MeshStandardMaterial({ color: 0x1a5c2d, roughness: 0.94, metalness: 0.0 })
    );
    outfield.rotation.x = -Math.PI / 2;
    outfield.position.y = -stageThickness - 0.04;
    outfield.receiveShadow = true;
    this.arenaGroup.add(outfield);

    // 2. Left & Right Soccer Goalposts
    const postMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.35, metalness: 0.3 });
    const netMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide
    });

    [-11.8, 11.8].forEach(gx => {
      const inwardSign = gx < 0 ? 1 : -1;
      const goal = new THREE.Group();
      goal.position.set(gx, 0, -0.4);

      const postLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 8), postMat);
      postLeft.position.set(0, 1.4, -1.8);
      const postRight = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 8), postMat);
      postRight.position.set(0, 1.4, 1.8);
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.76, 8), postMat);
      crossbar.rotation.x = Math.PI / 2;
      crossbar.position.set(0, 2.8, 0);

      const netBack = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.8), netMat);
      netBack.rotation.y = Math.PI / 2;
      netBack.position.set(-inwardSign * 0.95, 1.4, 0);
      const netRoof = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 3.6), netMat);
      netRoof.rotation.x = Math.PI / 2;
      netRoof.position.set(-inwardSign * 0.475, 2.78, 0);

      goal.add(postLeft, postRight, crossbar, netBack, netRoof);
      this.arenaGroup.add(goal);
    });

    // 3. Stadium Perimeter Ad Boards along back touchline
    const boardLabels = [
      { bg: '#1e3799', fg: '#ffd32a', text: 'GANG SHOWDOWN CUP' },
      { bg: '#c0392b', fg: '#ffffff', text: 'GROUT BHARDIYA FC' },
      { bg: '#0fb9b1', fg: '#0a0c14', text: 'SHAKTI STADIUM' },
      { bg: '#2f3640', fg: '#4cd137', text: 'CHAMPIONS PITCH' }
    ];
    boardLabels.forEach((cfg, idx) => {
      const bCanvas = document.createElement('canvas');
      bCanvas.width = 512;
      bCanvas.height = 128;
      const ctx = bCanvas.getContext('2d');
      ctx.fillStyle = cfg.bg;
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = cfg.fg;
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, 500, 116);
      ctx.fillStyle = cfg.fg;
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cfg.text, 256, 64);

      const bTex = new THREE.CanvasTexture(bCanvas);
      if (typeof THREE.sRGBEncoding !== 'undefined') bTex.encoding = THREE.sRGBEncoding;

      const board = new THREE.Mesh(
        new THREE.BoxGeometry(5.8, 1.15, 0.25),
        new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.45 })
      );
      board.position.set(-9.3 + idx * 6.2, 0.58, -6.5);
      this.arenaGroup.add(board);
    });

    // 4. Stepped Stadium Bleachers & Cheering Crowd
    const tierMat = new THREE.MeshStandardMaterial({ color: 0x3b495e, roughness: 0.85 });
    [0, 1].forEach(tierIdx => {
      const step = new THREE.Mesh(new THREE.BoxGeometry(28, 1.2, 2.2), tierMat);
      step.position.set(0, 0.6 + tierIdx * 1.2, -8.3 - tierIdx * 2.1);
      this.arenaGroup.add(step);
    });
    const fanColors = [0xff4757, 0xffd32a, 0x1e90ff, 0xffffff, 0x2ed573, 0xff6b81];
    for (let i = 0; i < 24; i++) {
      const tier = i % 2;
      const fx = -12 + i * 1.05;
      const fy = 1.65 + tier * 1.2;
      const fz = -8.2 - tier * 2.1;
      const fanBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.9, 8),
        new THREE.MeshStandardMaterial({ color: fanColors[i % fanColors.length], roughness: 0.8 })
      );
      fanBody.position.set(fx, fy, fz);
      this.arenaGroup.add(fanBody);
    }

    // 5. Four Tall Stadium Floodlight Towers
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x5f6d82, metalness: 0.7, roughness: 0.4 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff4c8 });
    [[-14, -9.8], [14, -9.8], [-17, -3.5], [17, -3.5]].forEach(([tx, tz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 8.2, 8), towerMat);
      pole.position.set(tx, 3.6, tz);
      this.arenaGroup.add(pole);

      const head = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.4), towerMat);
      head.position.set(tx, 7.6, tz);
      this.arenaGroup.add(head);

      const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.78), bulbMat);
      panel.position.set(tx, 7.6, tz + 0.22);
      this.arenaGroup.add(panel);
    });

    // 6. Distant Green Hills & Drifting Sky Clouds
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x194d27, roughness: 0.95 });
    [-18, 0, 18].forEach((hx, idx) => {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(12, 14, 10), hillMat);
      hill.scale.set(1.6, 0.38 + (idx === 1 ? 0.1 : 0), 0.7);
      hill.position.set(hx, -0.5, -18);
      this.arenaGroup.add(hill);
    });

    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const clouds = [];
    for (let c = 0; c < 5; c++) {
      const cloud = new THREE.Group();
      cloud.position.set(-20 + c * 10, 7.6 + (c % 2) * 1.4, -15 - (c % 3) * 1.5);
      [-0.9, 0, 0.9].forEach((cx, pIdx) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(pIdx === 1 ? 1.05 : 0.75, 10, 8), cloudMat);
        puff.position.set(cx, pIdx === 1 ? 0.2 : 0, 0);
        cloud.add(puff);
      });
      this.arenaGroup.add(cloud);
      clouds.push({ group: cloud, speed: 0.45 + (c % 3) * 0.18 });
    }
    this.fieldProps = { clouds };
  }

  // --- PROCEDURAL VIBRANT RANGOLI MANDALA EMBLEM ---
  buildRangoliMandala() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    const cx = 512;
    const cy = 512;

    // Draw authentic layered star/lotus pointed petals
    const drawStarRing = (outerR, innerR, points, fillCol, strokeCol) => {
      ctx.fillStyle = fillCol;
      ctx.strokeStyle = strokeCol || '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < points * 2; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const angle = (i * Math.PI) / points;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };

    // Layer 1: Outermost Golden Saffron Star Rim (radius 480)
    drawStarRing(480, 420, 24, '#f1c40f', '#f39c12');

    // Layer 2: Deep Royal Blue Layer
    drawStarRing(410, 350, 20, '#2980b9', '#1b6497');

    // Layer 3: Hot Magenta / Crimson Layer
    drawStarRing(340, 280, 16, '#e84118', '#c23616');

    // Layer 4: Peacock Emerald Green
    drawStarRing(270, 210, 14, '#20bf6b', '#0fb9b1');

    // Layer 5: Saffron Orange Layer
    drawStarRing(200, 150, 12, '#fa8231', '#f7b731');

    // Central Multi-layered Sun Disc
    ctx.beginPath();
    ctx.arc(cx, cy, 140, 0, Math.PI * 2);
    ctx.fillStyle = '#eb3b5a';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fed330';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 90, 0, Math.PI * 2);
    ctx.fillStyle = '#fed330';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, 50, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    const mandalaTex = new THREE.CanvasTexture(canvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') mandalaTex.encoding = THREE.sRGBEncoding;
    const mandalaGeo = new THREE.PlaneGeometry(10.5, 10.5);
    const mandalaMat = new THREE.MeshBasicMaterial({
      map: mandalaTex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false
    });
    const mandalaMesh = new THREE.Mesh(mandalaGeo, mandalaMat);
    mandalaMesh.rotation.x = -Math.PI / 2;
    mandalaMesh.position.set(0, 0.025, 0);
    this.arenaGroup.add(mandalaMesh);
  }

  // --- EARTHEN DIYAS / CLAY LAMPS ALONG STAGE RIM ---
  buildPerimeterDiyas(stageW, stageD) {
    const numDiyas = 14;
    const clayMat = new THREE.MeshStandardMaterial({ color: 0x8c4627, roughness: 0.8 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa502 });

    for (let i = 0; i < numDiyas; i++) {
      const x = -stageW * 0.44 + (i / (numDiyas - 1)) * stageW * 0.88;
      const z = stageD * 0.46;

      const diyaGroup = new THREE.Group();
      diyaGroup.position.set(x, 0.04, z);

      // Clay bowl
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.08, 0.08, 8), clayMat);
      bowl.castShadow = true;
      diyaGroup.add(bowl);

      // Flame sphere
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), flameMat);
      flame.scale.set(0.8, 1.4, 0.8);
      flame.position.y = 0.08;
      diyaGroup.add(flame);

      this.arenaGroup.add(diyaGroup);
      this.diyas.push(flame);
    }

    // Warm ambient perimeter point light
    const diyaLight = new THREE.PointLight(0xff9f1a, 1.2, 18);
    diyaLight.position.set(0, 1.2, stageD * 0.45);
    this.arenaGroup.add(diyaLight);
  }

  // --- BACKGROUND GRAND COLONNADE ROTUNDA ---
  buildBackgroundColonnade() {
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x8a6d4b, // Warm classical sandstone
      roughness: 0.75,
      metalness: 0.1
    });

    const numPillars = 14;
    const radius = 18;
    const pillarHeight = 14;

    for (let i = 0; i < numPillars; i++) {
      const angle = Math.PI * 0.15 + (i / (numPillars - 1)) * Math.PI * 0.7;
      const x = Math.cos(angle) * radius;
      const z = -Math.sin(angle) * radius * 0.75 - 6;

      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.65, pillarHeight, 14),
        pillarMat
      );
      col.position.set(x, pillarHeight / 2 - 1, z);
      col.castShadow = true;
      col.receiveShadow = true;
      this.arenaGroup.add(col);

      // Hanging celebratory lantern (Kandil) on alternate pillars
      if (i % 2 === 1) {
        const lanternMat = new THREE.MeshBasicMaterial({
          color: i % 4 === 1 ? 0xff4757 : 0x00d2d3
        });
        const lantern = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.45, 0),
          lanternMat
        );
        lantern.position.set(x, 7.5, z + 0.8);
        this.arenaGroup.add(lantern);
      }
    }

    // Upper Colonnade Arch Dome Header
    const archRoof = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.88, 0.65, 8, 24, Math.PI * 0.75),
      pillarMat
    );
    archRoof.rotation.x = Math.PI / 2;
    archRoof.rotation.z = Math.PI * 0.12;
    archRoof.position.set(0, pillarHeight - 1, -12);
    this.arenaGroup.add(archRoof);
  }

  // --- SPECTATOR CROWD & SATIRICAL PLACARDS ---
  buildSpectatorCrowd() {
    const crowdMatColors = [0xe74c3c, 0x3498db, 0x2ecc71, 0xf39c12, 0x9b59b6, 0x1abc9c];
    const placardTexts = ['VOTE!', 'BADLAV', 'SUNO!', 'POWER!', 'JAI HIND', 'GANG!'];

    const spawnCrowdSide = (baseX, zMin, zMax) => {
      for (let i = 0; i < 18; i++) {
        const x = baseX + (Math.random() - 0.5) * 4;
        const z = zMin + Math.random() * (zMax - zMin);

        // Crowd silhouette capsule
        const color = crowdMatColors[i % crowdMatColors.length];
        const person = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 1.6, 8),
          new THREE.MeshStandardMaterial({ color: color, roughness: 0.9 })
        );
        person.position.set(x, 0.8, z);
        person.castShadow = true;
        this.arenaGroup.add(person);

        // Head
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0x576574, roughness: 0.8 })
        );
        head.position.set(x, 1.8, z);
        this.arenaGroup.add(head);

        // Signboard Placard on some spectators
        if (i % 3 === 0) {
          const signCanvas = document.createElement('canvas');
          signCanvas.width = 256;
          signCanvas.height = 128;
          const sctx = signCanvas.getContext('2d');
          sctx.fillStyle = '#ffffff';
          sctx.fillRect(0, 0, 256, 128);
          sctx.strokeStyle = '#2c3e50';
          sctx.lineWidth = 8;
          sctx.strokeRect(4, 4, 248, 120);
          sctx.fillStyle = '#c0392b';
          sctx.font = 'bold 36px sans-serif';
          sctx.textAlign = 'center';
          sctx.textBaseline = 'middle';
          sctx.fillText(placardTexts[i % placardTexts.length], 128, 64);

          const signTex = new THREE.CanvasTexture(signCanvas);
          if (typeof THREE.sRGBEncoding !== 'undefined') signTex.encoding = THREE.sRGBEncoding;
          const sign = new THREE.Mesh(
            new THREE.PlaneGeometry(1.2, 0.6),
            new THREE.MeshBasicMaterial({ map: signTex })
          );
          sign.position.set(x, 2.6, z);
          sign.rotation.y = baseX < 0 ? 0.35 : -0.35;
          this.arenaGroup.add(sign);
        }
      }
    };

    spawnCrowdSide(-16, -2, 5); // Left audience
    spawnCrowdSide(16, -2, 5);  // Right audience
  }

  // --- 3D TO 2D SCREEN PROJECTION HELPER (FOR COMIC SPEECH BUBBLES) ---
  toScreenPosition(worldPos) {
    const vector = worldPos.clone().project(this.camera);
    return {
      x: (vector.x * 0.5 + 0.5) * window.innerWidth,
      y: (-vector.y * 0.5 + 0.5) * window.innerHeight
    };
  }

  // --- DYNAMIC CAMERA TRACKING & CINEMATIC FRAMING ---
  updateCamera(p1Pos, p2Pos, isCinematic = false, delta = 1 / 60) {
    // Center point between the two fighters
    const midX = (p1Pos.x + p2Pos.x) / 2;
    const midY = (p1Pos.y + p2Pos.y) / 2;
    const dist = Math.abs(p1Pos.x - p2Pos.x);
    const cinematic = typeof isCinematic === 'object' ? isCinematic : null;

    // Normal arena camera parameters
    const targetZ = Math.max(10.5, Math.min(16.5, 9.5 + dist * 0.45));
    const targetY = Math.max(2.8, 2.5 + midY * 0.4);

    let lerpSpeed = 0.08;

    if (cinematic && cinematic.active) {
      const owner = cinematic.owner;
      const opponent = cinematic.opponent;
      const ownerPos = owner ? owner.pos : p1Pos;
      const opponentPos = opponent ? opponent.pos : p2Pos;
      const facing = owner ? owner.facing : 1;

      if (cinematic.phase === 'charge') {
        // --- SANSAD SHOWDOWN DRAMATIC FACE + WEAPON CLOSE-UP ON ATTACKER ---
        // Frame both the attacker's face (head joint) and their ultimate weapon/attack origin
        const progress = Math.min(1, (cinematic.elapsed || 0) / (cinematic.chargeTime || 1.15));
        let faceX = ownerPos.x + facing * 0.12;
        let faceY = ownerPos.y + 2.65;
        let faceZ = ownerPos.z || 0;
        let camDirX = facing * 0.32;
        let camDirZ = 0.95;

        const headJoint = owner && owner.model && owner.model.joints && owner.model.joints.head;
        if (headJoint && typeof headJoint.localToWorld === 'function' && typeof THREE !== 'undefined') {
          if (typeof headJoint.updateWorldMatrix === 'function') {
            headJoint.updateWorldMatrix(true, false);
          }
          const faceWorld = headJoint.localToWorld(new THREE.Vector3(0, 0.06, 0.24));
          faceX = faceWorld.x;
          faceY = faceWorld.y;
          faceZ = faceWorld.z;

          const frontProbe = headJoint.localToWorld(new THREE.Vector3(0, 0.06, 1.24));
          const dx = frontProbe.x - faceWorld.x;
          const dz = frontProbe.z - faceWorld.z;
          const dirLen = Math.hypot(dx, dz) || 1;
          // 3/4 front-side angle so both the face and extended weapon barrel read clearly
          const blendX = (dx / dirLen) * 0.35;
          const blendZ = (dz / dirLen) * 0.35 + 0.85;
          const blendLen = Math.hypot(blendX, blendZ) || 1;
          camDirX = blendX / blendLen;
          camDirZ = blendZ / blendLen;
        }

        // Locate weapon muzzle (e.g. Mega Blaster) or charging hands so the weapon stays in frame
        let weaponPos = null;
        const superType = owner && owner.config && owner.config.superMove && owner.config.superMove.type;
        if (superType === 'mega_blaster' && owner.model && typeof owner.model.getBlasterMuzzleWorld === 'function') {
          weaponPos = owner.model.getBlasterMuzzleWorld();
        } else if (owner && typeof owner.getHandsCenter === 'function' && superType !== 'amaterasu') {
          weaponPos = owner.getHandsCenter();
        }

        if (superType === 'amaterasu') {
          // Extreme Sharingan eye close-up on Itachi while his eyes ignite bright crimson red
          let eyeTarget = { x: faceX + facing * 0.04, y: faceY + 0.04, z: faceZ };
          if (owner && owner.model && typeof owner.model.getEyeWorldPositions === 'function') {
            const eyes = owner.model.getEyeWorldPositions();
            if (eyes && eyes.center) eyeTarget = eyes.center;
          }
          const eyeDist = 2.45 - progress * 0.48;
          this.targetCameraPos.set(
            eyeTarget.x + camDirX * eyeDist * 0.65,
            eyeTarget.y - 0.02,
            (eyeTarget.z || 0.2) + camDirZ * eyeDist
          );
          this.targetLookAt.set(eyeTarget.x, eyeTarget.y, eyeTarget.z || 0.2);
          lerpSpeed = 0.38;
        } else if (superType === 'umang_goli') {
          // Clear front-3/4 close-up on Candy MAL holding & eating the full Umang Vati packet
          const focusY = faceY - 0.22;
          const camDist = 3.55 - progress * 0.35;
          const angleX = -facing * 0.22;
          this.targetCameraPos.set(faceX + angleX * camDist, focusY + 0.08, (faceZ || 0.15) + camDist);
          this.targetLookAt.set(faceX, focusY, faceZ || 0.15);
          lerpSpeed = 0.34;
        } else if (superType === 'imposter_brahmin') {
          // Straight-on medium frame showing levitating Padmasana, coat hangers in both hands, mouth cig & full cigarette halo overhead
          const heroY = (ownerPos.y || 0) + 2.85;
          const camDist = 6.35 - progress * 0.30;
          this.targetCameraPos.set(faceX, heroY + 0.18, (faceZ || 0) + camDist);
          this.targetLookAt.set(faceX, heroY - 0.08, 0);
          lerpSpeed = 0.32;
        } else if (superType === 'skin_roulette') {
          // Frame Ubham AND the full 8-skin Valorant roulette wheel beside him cleanly
          const wheelFocusX = faceX + facing * 0.92;
          const wheelFocusY = (ownerPos.y || 0) + 1.82;
          const camDist = 6.25 - progress * 0.35;
          this.targetCameraPos.set(wheelFocusX, wheelFocusY + 0.15, (faceZ || 0.2) + camDist);
          this.targetLookAt.set(wheelFocusX, wheelFocusY - 0.05, 0.2);
          lerpSpeed = 0.28;
        } else if (superType === 'activa_crash') {
          const el = cinematic.elapsed || 0;
          if (el >= 1.68 && el <= 2.85) {
            // Cinematic hero close-up pushing IN on Shi Lion's raised hand & the falling Diet Coke can!
            const handX = faceX + facing * 0.42;
            const focusY = (ownerPos.y || 0) + 1.98;
            this.targetCameraPos.set(handX - facing * 0.85, focusY + 0.12, (faceZ || 0.2) + 3.75);
            this.targetLookAt.set(handX, focusY - 0.08, 0.12);
            lerpSpeed = 0.24;
          } else if (el < 1.68) {
            // Wide dynamic hero framing: catches whistle, incoming Activa roll-in AND full 360-deg flip mount cleanly!
            const bikeFocusX = faceX - facing * 0.32;
            const bikeFocusY = (ownerPos.y || 0) + 1.68;
            const camDist = 6.45 - progress * 0.30;
            this.targetCameraPos.set(bikeFocusX - facing * 0.95, bikeFocusY + 0.46, (faceZ || 0.2) + camDist);
            this.targetLookAt.set(faceX + facing * 0.06, bikeFocusY - 0.06, 0.10);
            lerpSpeed = 0.24;
          } else {
            // Seated & holding Diet Coke hero frame before the flash-cut!
            const bikeFocusX = faceX + facing * 0.16;
            const bikeFocusY = (ownerPos.y || 0) + 1.46;
            this.targetCameraPos.set(bikeFocusX - facing * 1.10, bikeFocusY + 0.38, (faceZ || 0.2) + 5.55);
            this.targetLookAt.set(bikeFocusX, bikeFocusY - 0.10, 0.08);
            lerpSpeed = 0.24;
          }
        } else if (superType === 'mayur_hybrid') {
          // Wide heroic frame capturing BOTH real dancing peacocks behind Mala & his Human-Peacock Hybrid form
          const focusY = (ownerPos.y || 0) + 2.05;
          const camDist = 7.35 - progress * 0.25;
          this.targetCameraPos.set(faceX - facing * 0.95, focusY + 0.35, (faceZ || 0.2) + camDist);
          this.targetLookAt.set(faceX, focusY - 0.10, -0.15);
          lerpSpeed = 0.26;
        } else {
          const lookX = weaponPos ? (faceX * 0.65 + weaponPos.x * 0.35) : (faceX + facing * 0.18);
          const lookY = weaponPos ? Math.max(faceY - 0.32, faceY * 0.72 + weaponPos.y * 0.28) : (faceY - 0.14);
          const lookZ = weaponPos ? (faceZ * 0.72 + weaponPos.z * 0.28) : faceZ;

          // Roomy upper-body close-up
          const camDist = 5.15 - progress * 0.45;
          const camX = lookX + camDirX * camDist;
          const camY = lookY - 0.04 + progress * 0.03;
          const camZ = lookZ + camDirZ * camDist;

          this.targetCameraPos.set(camX, camY, camZ);
          this.targetLookAt.set(lookX, lookY, lookZ);

          // Snappy, dramatic cut-in zoom speed onto face + weapon
          lerpSpeed = 0.28;
        }
      } else {
        // --- RELEASE PHASE ---
        const superType = owner && owner.config && owner.config.superMove && owner.config.superMove.type;
        if (superType === 'amaterasu') {
          // Hard cut straight from Itachi's red eyes onto the opponent burning in black flames!
          const sideOff = ownerPos.x <= opponentPos.x ? -0.95 : 0.95;
          this.targetCameraPos.set(opponentPos.x + sideOff, opponentPos.y + 1.85, 5.45);
          this.targetLookAt.set(opponentPos.x, opponentPos.y + 1.35, 0.12);
          lerpSpeed = 0.48;
        } else if (superType === 'activa_crash') {
          const relT = (cinematic.elapsed || 0) - (cinematic.chargeTime || 3.45);
          if (relT < 0.90) {
            // Once Shi Lion's charge animations finish, flash-cut to opponent transforming into Black Dog at the far edge!
            const sideOff = ownerPos.x <= opponentPos.x ? -0.85 : 0.85;
            this.targetCameraPos.set(opponentPos.x + sideOff, opponentPos.y + 1.48, 4.75);
            this.targetLookAt.set(opponentPos.x, opponentPos.y + 0.72, 0.12);
            lerpSpeed = 0.52;
          } else {
            // Then track Shi Lion riding the Activa the whole distance straight into the transformed Black Dog!
            const span = Math.abs(ownerPos.x - opponentPos.x);
            const focusX = ownerPos.x * 0.68 + opponentPos.x * 0.32;
            const releaseZ = Math.max(8.8, 6.6 + span * 0.44);
            this.targetCameraPos.set(focusX * 0.88, targetY + 0.25, releaseZ);
            this.targetLookAt.set(focusX, midY + 1.25, 0.10);
            lerpSpeed = 0.20;
          }
        } else if (superType === 'fetta_cloud' && ((cinematic.elapsed || 0) - (cinematic.chargeTime || 2.25)) >= 0.65) {
          // Frame opponent closely under the Fetta Cloud (white goo coat -> pale-green dizzy spiral-eye vomit!)
          const relT = (cinematic.elapsed || 0) - (cinematic.chargeTime || 2.25);
          const sideOff = ownerPos.x <= opponentPos.x ? -0.75 : 0.75;
          const isNauseaClose = relT >= 3.45;
          this.targetCameraPos.set(
            opponentPos.x + sideOff * (isNauseaClose ? 0.62 : 0.95),
            opponentPos.y + (isNauseaClose ? 2.15 : 2.38),
            isNauseaClose ? 5.15 : 6.45
          );
          this.targetLookAt.set(opponentPos.x, opponentPos.y + (isNauseaClose ? 1.85 : 1.75), 0.15);
          lerpSpeed = 0.24;
        } else if (superType === 'love_nuke') {
          // Wide sky-inclusive arena shot capturing Kabir, opponent & the giant crimson Love Sign dropping from middle sky!
          const centerX = (ownerPos.x + opponentPos.x) * 0.5;
          const span = Math.abs(ownerPos.x - opponentPos.x);
          this.targetCameraPos.set(centerX * 0.65, 3.65, Math.max(13.8, 11.2 + span * 0.48));
          this.targetLookAt.set(centerX, 3.15, 0.15);
          lerpSpeed = 0.22;
        } else {
          // Mid-arena shot: show both attacker pose/face and the attack hitting & launching the opponent
          let focusX = (ownerPos.x + opponentPos.x) / 2;
          if (cinematic.projectile && cinematic.projectile.mesh) {
            focusX = ownerPos.x * 0.35 + cinematic.projectile.mesh.position.x * 0.65;
          }
          const isRoulette = superType === 'skin_roulette' || superType === 'activa_crash';
          const isFettaCloud = superType === 'fetta_cloud';
          const releaseZ = isRoulette
            ? Math.max(12.2, 9.2 + Math.abs(ownerPos.x - opponentPos.x) * 0.62)
            : (isFettaCloud ? Math.max(10.8, 8.6 + Math.abs(ownerPos.x - opponentPos.x) * 0.50) : Math.max(9.4, 7.4 + Math.abs(ownerPos.x - opponentPos.x) * 0.48));
          this.targetCameraPos.set(focusX * (isRoulette ? 0.88 : 0.65), targetY + (isFettaCloud ? 0.55 : 0.1), releaseZ);
          this.targetLookAt.set(focusX, midY + (isFettaCloud ? 2.15 : 1.55), 0);

          lerpSpeed = 0.14;
        }
      }
    } else if (cinematic && cinematic.stage2Cinema && cinematic.kabirPos && cinematic.raphPos) {
      // Dramatic 32-second Stage-2 Kabir Singh entry & brotherhood interaction camera
      const el = cinematic.elapsed || 0;
      const rx = cinematic.raphPos.x || 0;
      const kx = cinematic.kabirPos.x || 0;
      const ox = cinematic.oppPos ? (cinematic.oppPos.x || 0) : -rx;
      const kDir = cinematic.kabirFacing || 1;
      if (cinematic.act === 1) {
        // Act 1 (0..4.5s): Low solemn close-up on bowed defeated Raph under Fetta rain
        this.targetCameraPos.set(rx - kDir * 0.55, 1.48, 4.65);
        this.targetLookAt.set(rx, 1.52, 0.10);
        lerpSpeed = 0.14;
      } else if (cinematic.act === 2) {
        // Act 2 (4.5..12.0s): Slow dolly tracking Kabir Singh's dramatic walk-in toward Raph
        const trackX = kx + kDir * 0.28;
        this.targetCameraPos.set(trackX - kDir * 0.95, 1.82, 5.25);
        this.targetLookAt.set(kx + kDir * 0.12, 1.72, 0.10);
        lerpSpeed = 0.14;
      } else if (cinematic.act === 3) {
        // Act 3 (12.0..20.5s): Slow orbiting two-shot around brothers during comfort interaction
        const pairX = (kx + rx) * 0.5;
        const orbitT = Math.max(0, el - 12.0);
        const orbitOff = Math.sin(orbitT * 0.42) * 1.45;
        this.targetCameraPos.set(pairX + orbitOff, 1.72, 4.55 - Math.min(0.45, orbitT * 0.05));
        this.targetLookAt.set(pairX, 1.62, 0.10);
        lerpSpeed = 0.12;
      } else if (cinematic.act === 4) {
        // Act 4 (20.5..27.5s): Heroic push-in on Kabir igniting Love Sign & facing opponent
        this.targetCameraPos.set(kx - kDir * 0.85, 1.74, 4.25);
        this.targetLookAt.set(kx + kDir * 0.22, 1.76, 0.12);
        lerpSpeed = 0.15;
      } else {
        // Act 5 (27.5..32.0s): Pull back smoothly to Stage-2 battle faceoff framing
        const pullT = Math.min(1, Math.max(0, (el - 27.5) / 4.5));
        const pairX = (kx + ox) * 0.5;
        const span = Math.abs(kx - ox);
        this.targetCameraPos.set(kx * (1 - pullT) + pairX * 0.55 * pullT, 1.85 + pullT * 0.55, 5.4 + pullT * (Math.max(8.2, 6.4 + span * 0.45) - 5.4));
        this.targetLookAt.set(kx * (1 - pullT) + pairX * pullT, 1.70 - pullT * 0.10, 0);
        lerpSpeed = 0.14;
      }
    } else if (cinematic && cinematic.intro && cinematic.focusPos) {
      // Pre-fight Character Intro Spotlight Camera
      const fx = cinematic.focusPos.x;
      const fy = cinematic.focusPos.y + 1.9;
      const fDir = cinematic.facing || 1;
      this.targetCameraPos.set(fx + fDir * 0.9, fy + 0.15, 5.4);
      this.targetLookAt.set(fx, fy, 0);
      lerpSpeed = 0.14;
    } else if (isCinematic === true) {
      // KO dramatic framing
      this.targetCameraPos.set(midX * 0.55, targetY - 0.25, targetZ - 4.2);
      this.targetLookAt.set(midX, midY + 1.5, 0);
      lerpSpeed = 0.1;
    } else {
      // Standard gameplay camera tracking
      this.targetCameraPos.set(midX * 0.55, targetY, targetZ);
      this.targetLookAt.set(midX, midY + 1.6, 0);
      lerpSpeed = 0.08;
    }

    // Smooth lerp for both camera position and target look-at
    this.camera.position.lerp(this.targetCameraPos, lerpSpeed);
    if (!this.currentLookAt) {
      this.currentLookAt = this.targetLookAt.clone ? this.targetLookAt.clone() : Object.assign({}, this.targetLookAt);
    } else if (this.currentLookAt.lerp) {
      this.currentLookAt.lerp(this.targetLookAt, lerpSpeed);
    }
    if (this.camera.lookAt) this.camera.lookAt(this.currentLookAt);

    // Apply Camera Shake
    if (this.cameraShake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake *= 0.88;
      if (this.cameraShake < 0.01) this.cameraShake = 0;
    }

    // Subtle flicker on perimeter diya flames + Disco / Field arena animations
    const time = Date.now() * 0.008;
    if (this.diyas && Array.isArray(this.diyas)) {
      this.diyas.forEach((flame, idx) => {
        const flicker = 1.0 + Math.sin(time + idx * 1.5) * 0.15;
        flame.scale.set(0.8 * flicker, 1.4 * flicker, 0.8 * flicker);
      });
    }

    if (this.discoProps) {
      const beat = time * 0.65;
      this.discoProps.discoBall.rotation.y += 1.4 * delta;
      this.discoProps.ballRing.rotation.z += 0.9 * delta;
      this.discoProps.spotBeams.forEach(entry => {
        entry.pivot.rotation.z = entry.baseTilt + Math.sin(beat * 0.75 + entry.phase) * 0.28;
      });
      this.discoProps.eqBars.forEach(bar => {
        const h = 0.35 + 0.65 * Math.abs(Math.sin(beat * 1.4 + bar.phase));
        bar.mesh.scale.y = h;
        bar.mesh.position.y = 2.4 * h;
      });
      this.discoProps.speakerWoofers.forEach(w => {
        const thump = 1.0 + Math.max(0, Math.sin(beat * 2.2 + w.phase)) * 0.14;
        w.mesh.scale.set(thump, thump, 1);
      });
      this.discoProps.lights.forEach((pt, idx) => {
        pt.intensity = 0.55 + 0.30 * Math.sin(beat * 1.8 + idx * Math.PI);
      });
    }

    if (this.fieldProps && this.fieldProps.clouds) {
      this.fieldProps.clouds.forEach(c => {
        c.group.position.x += c.speed * delta;
        if (c.group.position.x > 25) c.group.position.x = -25;
      });
    }
  }

  preloadInfiniteVoidBackdrop() {
    if (this.domainBgTex || typeof THREE === 'undefined' || typeof THREE.TextureLoader !== 'function') return null;
    const loader = new THREE.TextureLoader();
    loader.load('assets/backgrounds/fuzan_domain.jpg?v=1.0', (tex) => {
      if (!tex) return;
      if (typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
      this.domainBgTex = tex;
      if (this.domainVoidActive && this.domainProgress >= 0.78 && this.scene) {
        this.scene.background = tex;
      }
    });
    return null;
  }

  buildInfiniteVoidDomain() {
    if (this.domainVoidGroup) return this.domainVoidGroup;
    const group = new THREE.Group();
    group.visible = false;

    // 1) Semi-translucent dark cosmic mirror floor so galaxies shimmer beneath their feet
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 30),
      new THREE.MeshBasicMaterial({ color: 0x040718, transparent: true, opacity: 0.42 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.015;
    group.add(floor);

    const floorRings = [];
    [4.5, 8.2, 12.5].forEach((r, idx) => {
      const floorRing = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.035, 6, 48),
        new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? 0x38bdf8 : 0x818cf8, transparent: true, opacity: 0.52 - idx * 0.1, blending: THREE.AdditiveBlending })
      );
      floorRing.rotation.x = Math.PI / 2;
      floorRing.position.y = 0.03;
      group.add(floorRing);
      floorRings.push(floorRing);
    });

    // 2) Stage 2: Expanding Jagged Black Ink Rift behind Fuzan (swallows stark white into void)
    const inkGroup = new THREE.Group();
    inkGroup.position.set(0, 3.0, -2.6);
    inkGroup.visible = false;
    const inkMat = new THREE.MeshBasicMaterial({ color: 0x020006 });
    const inkRimMat = new THREE.MeshBasicMaterial({ color: 0x7e22ce, transparent: true, opacity: 0.55 });
    const centerInk = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), inkMat);
    inkGroup.add(centerInk);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const blob = new THREE.Mesh(new THREE.SphereGeometry(0.42 + (i % 3) * 0.18, 10, 8), inkMat);
      blob.position.set(Math.cos(a) * 0.85, Math.sin(a) * 0.85, -0.15);
      const tendril = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.35 + (i % 2) * 0.55, 6), i % 3 === 0 ? inkRimMat : inkMat);
      tendril.position.set(Math.cos(a) * 1.15, Math.sin(a) * 1.15, -0.2);
      tendril.rotation.z = a - Math.PI / 2;
      inkGroup.add(blob, tendril);
    }
    group.add(inkGroup);

    // 3) Stage 3: Dense High-Speed Neon Magenta / Violet / White Hyperspace Warp Speedlines!
    const warpLinesGroup = new THREE.Group();
    warpLinesGroup.position.set(0, 3.0, -6.8);
    warpLinesGroup.visible = false;
    const warpPalette = [0xff2e93, 0xe879f9, 0xa855f7, 0xffffff, 0xf43f5e];
    const warpLines = [];
    for (let i = 0; i < 72; i++) {
      const ang = (i / 72) * Math.PI * 2 + (i % 3) * 0.025;
      const dist = 1.2 + (i % 6) * 0.85;
      const len = 4.6 + (i % 4) * 1.8;
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(0.068 + (i % 2) * 0.035, len, 0.068),
        new THREE.MeshBasicMaterial({ color: warpPalette[i % warpPalette.length], transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending })
      );
      line.position.set(Math.cos(ang) * dist, Math.sin(ang) * dist, (i % 3) * 1.4 - 1.0);
      line.rotation.z = ang - Math.PI / 2;
      line.userData.ang = ang;
      line.userData.baseDist = dist;
      line.userData.speed = 14.0 + (i % 5) * 3.2;
      warpLinesGroup.add(line);
      warpLines.push(line);
    }
    group.add(warpLinesGroup);

    // 4) Stage 4: Subtle outer cosmic starlight streaks framing the final Black-Hole Infinite Void art
    const voidCore = new THREE.Group();
    voidCore.position.set(0, 4.2, -10.5);
    voidCore.visible = false;

    const lightStreaks = [];
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const dist = 6.8 + (i % 3) * 2.2;
      const len = 1.8 + (i % 3) * 1.2;
      const col = i % 3 === 0 ? 0xffffff : (i % 3 === 1 ? 0x7de8ff : 0x818cf8);
      const streak = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, len, 0.04),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending })
      );
      streak.position.set(Math.cos(ang) * dist, Math.sin(ang) * dist, 0.4);
      streak.rotation.z = ang - Math.PI / 2;
      streak.userData.ang = ang;
      streak.userData.baseDist = dist;
      voidCore.add(streak);
      lightStreaks.push(streak);
    }

    group.add(voidCore);
    group.userData.floor = floor;
    group.userData.floorRings = floorRings;
    group.userData.inkGroup = inkGroup;
    group.userData.warpLinesGroup = warpLinesGroup;
    group.userData.warpLines = warpLines;
    group.userData.voidCore = voidCore;
    group.userData.lightStreaks = lightStreaks;

    this.scene.add(group);
    this.domainVoidGroup = group;
    return group;
  }

  _setDomainBgColor(hex) {
    if (!this.scene) return;
    if (this.scene.background && !this.scene.background.isTexture && typeof this.scene.background.setHex === 'function') {
      this.scene.background.setHex(hex);
    } else {
      this.scene.background = new THREE.Color(hex);
    }
  }

  setInfiniteVoidDomain(active, centerX = 0) {
    this.domainVoidActive = !!active;
    if (active) {
      this.domainProgress = 0;
      this.preloadInfiniteVoidBackdrop();
      const voidGroup = this.buildInfiniteVoidDomain();
      if (this.arenaGroup) this.arenaGroup.visible = false;
      voidGroup.visible = true;
      voidGroup.position.x = (centerX || 0) * 0.85;
      this.updateInfiniteVoidDomain(0, 0);
    } else {
      if (this.domainVoidGroup) this.domainVoidGroup.visible = false;
      if (this.arenaGroup) this.arenaGroup.visible = true;
      const arena = this.currentArena || 'disco';
      const bgHex = arena === 'field' ? 0x4ea8ee : (arena === 'festive' ? 0x160b2e : 0x0b0518);
      const fogHex = arena === 'field' ? 0x7cc4f8 : bgHex;
      const fogDensity = arena === 'field' ? 0.0075 : (arena === 'festive' ? 0.018 : 0.015);
      this._setDomainBgColor(bgHex);
      if (this.scene && this.scene.fog) {
        if (this.scene.fog.color && typeof this.scene.fog.color.setHex === 'function') this.scene.fog.color.setHex(fogHex);
        this.scene.fog.density = fogDensity;
      }
    }
  }

  /**
   * Orchestrates the 4-beat JJK-style Domain Expansion opening transition:
   *   1. Stark whiteout flash (0..0.14)
   *   2. Expanding black ink rift blooming behind caster (0.14..0.34)
   *   3. Racing pink/violet/white warp speedlines across dark void (0.34..0.72)
   *   4. White horizon flash -> final Black-Hole Infinite Void artwork (0.72..1.0+)
   */
  updateInfiniteVoidDomain(progress = 1.0, delta = 1 / 60) {
    if (!this.domainVoidActive || !this.domainVoidGroup) return;
    this.domainProgress = progress;
    this._voidAnimTime = (this._voidAnimTime || 0) + delta;
    const ud = this.domainVoidGroup.userData;

    const showInk = progress >= 0.14 && progress < 0.34;
    const showWarp = progress >= 0.32 && progress < 0.72;
    const showVoidFinal = progress >= 0.78;

    if (ud.inkGroup) {
      ud.inkGroup.visible = showInk;
      if (showInk) {
        const inkT = Math.min(1, Math.max(0, (progress - 0.14) / 0.20));
        const sc = 0.25 + Math.pow(inkT, 1.55) * 14.5;
        if (ud.inkGroup.scale && typeof ud.inkGroup.scale.setScalar === 'function') ud.inkGroup.scale.setScalar(sc);
        ud.inkGroup.rotation.z += delta * 2.8;
      }
    }

    if (ud.warpLinesGroup) {
      ud.warpLinesGroup.visible = showWarp;
      if (showWarp && ud.warpLines) {
        ud.warpLines.forEach((ln, idx) => {
          const r = 1.1 + ((ln.userData.baseDist + this._voidAnimTime * ln.userData.speed + idx * 0.28) % 8.2);
          ln.position.x = Math.cos(ln.userData.ang) * r;
          ln.position.y = Math.sin(ln.userData.ang) * r;
        });
      }
    }

    if (ud.voidCore) ud.voidCore.visible = showVoidFinal;
    if (ud.floor && ud.floor.material) {
      ud.floor.material.opacity = showVoidFinal ? 0.42 : (progress >= 0.30 ? 0.78 : 0.0);
    }
    if (ud.floorRings) {
      ud.floorRings.forEach((r) => { r.visible = progress >= 0.30; });
    }

    if (progress < 0.30) {
      this._setDomainBgColor(0xfaf8ff);
    } else if (progress < 0.72) {
      this._setDomainBgColor(0x03000a);
    } else if (progress < 0.78) {
      this._setDomainBgColor(0xf2f7ff);
    } else {
      if (this.domainBgTex && this.scene) {
        this.scene.background = this.domainBgTex;
      } else {
        this._setDomainBgColor(0x010209);
      }
    }

    if (this.scene && this.scene.fog) {
      if (this.scene.fog.color && typeof this.scene.fog.color.setHex === 'function') {
        this.scene.fog.color.setHex(progress < 0.30 ? 0xfaf8ff : 0x040718);
      }
      this.scene.fog.density = progress < 0.78 ? 0.004 : 0.002;
    }
  }

  setSuperLighting(color, intensity, position, owner = null) {
    this.superLight.color.set(color);
    this.superLightTargetIntensity = Math.max(0, intensity);
    const superType = owner && owner.config && owner.config.superMove && owner.config.superMove.type;
    if (superType === 'amaterasu' && owner.model && typeof owner.model.getEyeWorldPositions === 'function') {
      const eyes = owner.model.getEyeWorldPositions();
      this.superLight.position.set(eyes.center.x + (owner.facing || 1) * 0.25, eyes.center.y + 0.04, eyes.center.z + 0.65);
    } else if (position) {
      this.superLight.position.set(position.x, position.y + 1.4, 1.5);
    }
  }

  updateSuperLighting(delta = 1 / 60) {
    const blend = Math.min(1, delta * 8);
    this.superLight.intensity += (this.superLightTargetIntensity - this.superLight.intensity) * blend;

    // Dramatic dark background during ultimate attack, returning to active arena lighting
    const base = this.baseLighting || { ambient: 0.22, main: 1.15, hemi: 0.58 };
    const isSuperActive = this.superLightTargetIntensity > 0;
    const targetAmbient = isSuperActive ? 0.08 : base.ambient;
    const targetMain = isSuperActive ? 0.24 : base.main;
    const targetHemi = isSuperActive ? 0.14 : base.hemi;
    if (this.ambientLight) {
      this.ambientLight.intensity += (targetAmbient - this.ambientLight.intensity) * blend;
    }
    if (this.mainLight) {
      this.mainLight.intensity += (targetMain - this.mainLight.intensity) * blend;
    }
    if (this.hemiLight) {
      this.hemiLight.intensity += (targetHemi - this.hemiLight.intensity) * blend;
    }

    // Animate Gojo Infinite Void cosmic event horizon & light streaks during Imposter Brahmin domain expansion
    if (this.domainVoidActive && this.domainVoidGroup && this.domainVoidGroup.visible) {
      this._voidAnimTime = (this._voidAnimTime || 0) + delta;
      const ud = this.domainVoidGroup.userData;
      if (ud.whiteRing) ud.whiteRing.rotation.z += delta * 0.45;
      if (ud.cyanRing) ud.cyanRing.rotation.z -= delta * 0.75;
      if (ud.indigoRing) ud.indigoRing.rotation.z += delta * 0.55;
      if (ud.orbitLoops) {
        ud.orbitLoops.forEach((loop, idx) => {
          loop.rotation.z += delta * (0.9 + idx * 0.35);
          loop.rotation.y += delta * (idx % 2 === 0 ? 0.45 : -0.45);
        });
      }
      if (ud.lightStreaks) {
        ud.lightStreaks.forEach((st, idx) => {
          const pulse = (this._voidAnimTime * 2.2 + idx * 0.19) % 1;
          const r = st.userData.baseDist + pulse * 3.8;
          st.position.x = Math.cos(st.userData.ang) * r;
          st.position.y = Math.sin(st.userData.ang) * r;
        });
      }
    }
  }

  triggerShake(intensity = 0.5) {
    this.cameraShake = Math.max(this.cameraShake, intensity);
  }

  spawn3DHitSparks(pos, color = 0xffa502, count = 15) {
    if (this.particles.length >= 32) {
      const oldest = this.particles.shift();
      this.disposeEffect(oldest.system);
    }
    const sparkGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = [];

    for (let i = 0; i < count; i++) {
      positions[i * 3] = pos.x;
      positions[i * 3 + 1] = pos.y;
      positions[i * 3 + 2] = pos.z;

      velocities.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * 8,
          (Math.random() - 0.2) * 8,
          (Math.random() - 0.5) * 4
        )
      );
    }

    sparkGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: color,
      size: 0.25,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending
    });

    const pSystem = new THREE.Points(sparkGeo, sparkMat);
    this.scene.add(pSystem);
    this.particles.push({ system: pSystem, velocities: velocities, life: 0.35, maxLife: 0.35 });
  }

  spawnGroundDust(x, pushDir = 1, count = 14) {
    if (this.particles.length >= 32) {
      const oldest = this.particles.shift();
      this.disposeEffect(oldest.system);
    }
    const dustGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = [];

    for (let i = 0; i < count; i++) {
      positions[i * 3] = x + (Math.random() - 0.5) * 0.55;
      positions[i * 3 + 1] = 0.08 + Math.random() * 0.14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.45;
      velocities.push(
        new THREE.Vector3(
          pushDir * (1.5 + Math.random() * 2.8) + (Math.random() - 0.5) * 1.4,
          1.4 + Math.random() * 1.9,
          (Math.random() - 0.5) * 1.8
        )
      );
    }

    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xe6d3b3,
      size: 0.34,
      transparent: true,
      opacity: 0.72
    });
    const dustSys = new THREE.Points(dustGeo, dustMat);
    this.scene.add(dustSys);
    this.particles.push({ system: dustSys, velocities: velocities, life: 0.42, maxLife: 0.42 });
  }

  spawnImpactFlash(pos, color = 0xff3838, label = 'IMPACT!') {
    if (!pos) return;

    const ringMaterial = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 28), ringMaterial);
    ring.position.copy(pos);
    ring.rotation.x = Math.PI / 2;
    ring.lookAt(this.camera.position);
    this.scene.add(ring);

    let labelElement = null;
    if (typeof document !== 'undefined' && document.createElement) {
      labelElement = document.createElement('div');
      labelElement.textContent = label;
      labelElement.style.cssText = 'position:fixed;z-index:30;pointer-events:none;font-family:Impact,Arial Black,sans-serif;font-size:24px;font-weight:900;color:#fff;text-shadow:0 2px 0 #222,0 0 12px #' + color.toString(16).padStart(6, '0') + ';transform:translate(-50%, -100%);';
      document.body.appendChild(labelElement);
    }

    this.impactEffects.push({ ring, labelElement, life: 0.42, maxLife: 0.42 });
  }

  getBlackFlameTextures() {
    if (this.blackFlameTextures) return this.blackFlameTextures;
    if (typeof document === 'undefined' || !document.createElement || typeof THREE.CanvasTexture !== 'function') {
      return null;
    }

    const makeFlameTex = (type) => {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = type === 'smoke' ? 128 : 192;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;

      if (type === 'smoke') {
        const grad = ctx.createRadialGradient(w * 0.5, h * 0.52, 6, w * 0.5, h * 0.5, w * 0.45);
        grad.addColorStop(0, 'rgba(14, 10, 22, 0.55)');
        grad.addColorStop(0.5, 'rgba(28, 18, 42, 0.3)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      } else {
        // Organic painted flame tongue silhouette using soft glowing gradients
        ctx.save();
        ctx.shadowBlur = 18;
        ctx.shadowColor = type === 'black' ? 'rgba(18, 8, 28, 0.9)' : 'rgba(255, 42, 98, 0.8)';

        const drawTongue = (cx, baseY, tipX, tipY, width, fillStyle) => {
          ctx.beginPath();
          ctx.moveTo(cx, baseY);
          ctx.bezierCurveTo(cx - width, baseY - (baseY - tipY) * 0.25, cx - width * 0.72, tipY + (baseY - tipY) * 0.38, tipX, tipY);
          ctx.bezierCurveTo(cx + width * 0.72, tipY + (baseY - tipY) * 0.38, cx + width, baseY - (baseY - tipY) * 0.25, cx, baseY);
          ctx.closePath();
          ctx.fillStyle = fillStyle;
          ctx.fill();
        };

        if (type === 'black') {
          // Bold pitch-black Amaterasu flame tongue rimmed with fiery crimson-white glow so it pops on dark stages
          ctx.shadowBlur = 14;
          ctx.shadowColor = 'rgba(255, 42, 72, 0.95)';
          const rimGrad = ctx.createLinearGradient(0, h * 0.94, 0, h * 0.08);
          rimGrad.addColorStop(0, 'rgba(255, 72, 58, 0.95)');
          rimGrad.addColorStop(0.5, 'rgba(210, 22, 56, 0.85)');
          rimGrad.addColorStop(1, 'rgba(120, 12, 48, 0)');
          drawTongue(w * 0.5, h * 0.94, w * 0.47, h * 0.06, w * 0.44, rimGrad);
          drawTongue(w * 0.34, h * 0.90, w * 0.22, h * 0.26, w * 0.24, rimGrad);
          drawTongue(w * 0.66, h * 0.90, w * 0.78, h * 0.22, w * 0.24, rimGrad);

          ctx.shadowBlur = 4;
          ctx.shadowColor = 'rgba(0, 0, 0, 1)';
          const blackCore = ctx.createLinearGradient(0, h * 0.92, 0, h * 0.12);
          blackCore.addColorStop(0, 'rgba(6, 2, 10, 1)');
          blackCore.addColorStop(0.65, 'rgba(2, 1, 5, 1)');
          blackCore.addColorStop(1, 'rgba(4, 1, 8, 0.92)');
          drawTongue(w * 0.5, h * 0.91, w * 0.48, h * 0.11, w * 0.34, blackCore);
          drawTongue(w * 0.35, h * 0.88, w * 0.24, h * 0.31, w * 0.17, blackCore);
          drawTongue(w * 0.65, h * 0.88, w * 0.76, h * 0.28, w * 0.17, blackCore);
        } else {
          const emberGrad = ctx.createLinearGradient(0, h * 0.9, 0, h * 0.12);
          emberGrad.addColorStop(0, 'rgba(255, 225, 235, 0.92)');
          emberGrad.addColorStop(0.35, 'rgba(255, 42, 98, 0.78)');
          emberGrad.addColorStop(0.75, 'rgba(155, 36, 225, 0.45)');
          emberGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          drawTongue(w * 0.5, h * 0.9, w * 0.54, h * 0.14, w * 0.36, emberGrad);
          drawTongue(w * 0.42, h * 0.84, w * 0.32, h * 0.36, w * 0.18, emberGrad);
        }
        ctx.restore();
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.userData = { shared: true };
      return tex;
    };

    this.blackFlameTextures = {
      black: makeFlameTex('black'),
      ember: makeFlameTex('ember'),
      smoke: makeFlameTex('smoke')
    };
    return this.blackFlameTextures;
  }

  applyBlackFlames(target, settings) {
    this.statusEffects = this.statusEffects.filter(effect => {
      if (effect.target !== target) return true;
      this.disposeEffect(effect.group); return false;
    });
    const group = new THREE.Group();
    const textures = this.getBlackFlameTextures();
    const canUseSprites = !!(textures && typeof THREE.Sprite === 'function' && typeof THREE.SpriteMaterial === 'function');
    const particles = [];

    if (canUseSprites) {
      // Dense pitch-black roaring Amaterasu flame tongues (renderOrder 4 in front) backlit by crimson embers
      const counts = [
        { kind: 'black', count: 24 },
        { kind: 'ember', count: 8 },
        { kind: 'smoke', count: 6 }
      ];
      counts.forEach(({ kind, count }) => {
        for (let i = 0; i < count; i++) {
          const mat = new THREE.SpriteMaterial({
            map: textures[kind],
            transparent: true,
            opacity: kind === 'smoke' ? 0.55 : (kind === 'ember' ? 0.75 : 1.0),
            blending: kind === 'ember' ? THREE.AdditiveBlending : THREE.NormalBlending,
            depthWrite: false
          });
          const sprite = new THREE.Sprite(mat);
          sprite.renderOrder = kind === 'black' ? 4 : (kind === 'ember' ? 2 : 1);
          const baseW = kind === 'smoke' ? (0.85 + (i % 3) * 0.25) : (kind === 'ember' ? (0.46 + (i % 3) * 0.14) : (0.76 + (i % 4) * 0.22));
          const baseH = kind === 'smoke' ? baseW : (kind === 'ember' ? (0.92 + (i % 3) * 0.24) : (1.50 + (i % 4) * 0.36));
          sprite.scale.set(baseW, baseH, 1);
          group.add(sprite);
          particles.push({
            mesh: sprite,
            kind,
            life: (i / count + Math.random() * 0.25) % 1,
            maxLife: kind === 'smoke' ? (1.1 + (i % 3) * 0.25) : (0.52 + (i % 4) * 0.14),
            baseX: ((i % 6) - 2.5) * 0.22 + (Math.random() - 0.5) * 0.18,
            baseZ: kind === 'black' ? (0.06 + (Math.random() - 0.3) * 0.42) : ((Math.random() - 0.5) * 0.32 - 0.12),
            startY: kind === 'smoke' ? 1.15 : (0.08 + (i % 4) * 0.24),
            riseHeight: kind === 'smoke' ? 1.85 : (1.65 + (i % 3) * 0.38),
            swayPhase: i * 1.37 + Math.random() * 2,
            swayFreq: 7.2 + (i % 4) * 1.8,
            swayAmp: 0.08 + (i % 3) * 0.04,
            baseW,
            baseH,
            maxOpacity: kind === 'smoke' ? 0.52 : (kind === 'ember' ? 0.72 : 1.0)
          });
        }
      });
    } else {
      const dark = new THREE.MeshBasicMaterial({ color: 0x100b16, transparent: true, opacity: 0.88, depthWrite: false, side: THREE.DoubleSide });
      const ember = new THREE.MeshBasicMaterial({ color: 0xff315f, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      for (let i = 0; i < 6; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), i % 2 ? dark : ember);
        puff.position.set(((i % 3) - 1) * 0.35, 0.4 + (i % 3) * 0.4, 0);
        group.add(puff);
        particles.push({
          mesh: puff, kind: i % 2 ? 'black' : 'ember',
          life: i / 6, maxLife: 0.7, baseX: puff.position.x, baseZ: 0, startY: 0.3, riseHeight: 1.5,
          swayPhase: i, swayFreq: 6, swayAmp: 0.1, baseW: 1, baseH: 1.2, maxOpacity: 0.9
        });
      }
    }

    const groundRingMat = new THREE.MeshBasicMaterial({ color: 0xd92658, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false });
    const groundRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 28), groundRingMat);
    groundRing.rotation.x = Math.PI / 2;
    groundRing.position.y = 0.06;
    group.add(groundRing);

    this.scene.add(group);
    this.statusEffects.push({
      target,
      group,
      particles,
      groundRing,
      time: settings.duration,
      maxTime: settings.duration,
      tick: settings.interval,
      interval: settings.interval,
      damage: settings.damage,
      pulse: 0,
      emberTimer: 0
    });
  }

  updateStatusEffects(fighters, delta = 1 / 60) {
    for (let i = this.statusEffects.length - 1; i >= 0; i--) {
      const effect = this.statusEffects[i];
      if (!fighters.includes(effect.target) || effect.target.isDead || effect.time <= 0) {
        this.disposeEffect(effect.group); this.statusEffects.splice(i, 1); continue;
      }
      effect.time -= delta; effect.tick -= delta; effect.pulse += delta; effect.emberTimer -= delta;
      effect.group.position.set(effect.target.pos.x, effect.target.pos.y, 0.15);
      const fade = Math.min(1, effect.time / 0.45);

      if (effect.particles && effect.particles.length) {
        effect.particles.forEach((p, idx) => {
          p.life = (p.life + delta / p.maxLife) % 1;
          const t = p.life;
          const y = p.startY + t * p.riseHeight;
          const sway = Math.sin(effect.pulse * p.swayFreq + p.swayPhase) * p.swayAmp * (0.35 + t);
          p.mesh.position.set(p.baseX + sway, y, p.baseZ);

          if (p.kind === 'smoke') {
            p.mesh.scale.set(p.baseW * (0.7 + t * 1.1), p.baseH * (0.7 + t * 0.9), 1);
          } else {
            const flicker = 0.9 + Math.sin(effect.pulse * 18 + idx * 1.7) * 0.14;
            p.mesh.scale.set(p.baseW * (1.05 - 0.55 * t) * flicker, p.baseH * (0.72 + 0.68 * t), 1);
          }

          if (p.mesh.material) {
            p.mesh.material.opacity = Math.sin(t * Math.PI) * p.maxOpacity * fade;
          }
        });
      }

      if (effect.groundRing) {
        const ringPulse = 1 + Math.sin(effect.pulse * 12) * 0.08;
        effect.groundRing.scale.set(ringPulse, ringPulse, 1);
        if (effect.groundRing.material) effect.groundRing.material.opacity = 0.65 * fade;
      }

      if (effect.emberTimer <= 0) {
        effect.emberTimer = 0.085;
        this.spawn3DHitSparks(new THREE.Vector3(effect.target.pos.x + (Math.random() - 0.5) * 0.6, effect.target.pos.y + 0.6 + Math.random() * 1.1, 0.25), Math.random() < 0.5 ? 0xff315f : 0x2a1438, 4);
      }

      if (effect.tick <= 0) {
        effect.tick += effect.interval;
        effect.target.takeDamage(effect.damage, null, false, false);
        this.spawn3DHitSparks(new THREE.Vector3(effect.target.pos.x, effect.target.pos.y + 1, 0.22), 0xff315f, 8);
      }
    }
  }

  clearStatusEffects() {
    this.statusEffects.forEach(effect => this.disposeEffect(effect.group));
    this.statusEffects.length = 0;
    if (this.fettaClouds) {
      this.fettaClouds.forEach(fc => this.disposeEffect(fc.group));
      this.fettaClouds.length = 0;
    }
  }

  /**
   * Summons a dense fluffy white Fetta Cloud overhead that pours white Fatta Rain & splatters.
   */
  spawnFettaCloudAndRain(centerX = 0, duration = 2.6, scale = 1.0) {
    if (!this.scene || typeof THREE === 'undefined') return null;
    if (!this.fettaClouds) this.fettaClouds = [];
    const group = new THREE.Group();
    const cloudY = 4.65;
    group.position.set(centerX, 0, 0.18);

    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfafaf9,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.35,
      roughness: 0.82,
      metalness: 0.02,
      transparent: true,
      opacity: 0.96
    });
    const puffMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf1f5f9,
      emissiveIntensity: 0.42,
      roughness: 0.78,
      transparent: true,
      opacity: 0.92
    });

    const cloudCluster = new THREE.Group();
    cloudCluster.position.y = cloudY;
    const puffSpecs = [
      [0, 0.12, 0, 0.88], [-0.72, 0.02, 0.08, 0.68], [0.72, 0.04, -0.06, 0.70],
      [-1.25, -0.10, 0.04, 0.52], [1.25, -0.08, 0.05, 0.54],
      [-0.38, 0.32, 0.18, 0.58], [0.40, 0.34, -0.14, 0.60],
      [0, -0.12, 0.25, 0.64], [-0.88, -0.14, -0.18, 0.48], [0.90, -0.12, 0.18, 0.50]
    ];
    puffSpecs.forEach(([px, py, pz, pr], idx) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(pr * scale, 12, 10), idx % 2 === 0 ? puffMat : cloudMat);
      m.position.set(px * scale, py * scale, pz * scale);
      m.userData = { baseY: py * scale, phase: idx * 0.75 };
      cloudCluster.add(m);
    });
    group.add(cloudCluster);

    const dropGeo = new THREE.CylinderGeometry(0.032 * scale, 0.052 * scale, 0.42 * scale, 6);
    const dropMat = new THREE.MeshBasicMaterial({ color: 0xfefefe, transparent: true, opacity: 0.92 });
    const drops = [];
    for (let i = 0; i < 36; i++) {
      const drop = new THREE.Mesh(dropGeo, dropMat);
      drop.position.set((Math.random() - 0.5) * 2.5 * scale, 0.4 + Math.random() * 4.1, (Math.random() - 0.5) * 0.9);
      drop.userData = {
        speed: 6.5 + Math.random() * 3.8,
        xOff: (Math.random() - 0.5) * 2.5 * scale,
        zOff: (Math.random() - 0.5) * 0.9
      };
      group.add(drop);
      drops.push(drop);
    }

    const splashes = [];
    const splatMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.84, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Mesh(new THREE.TorusGeometry(0.24 * scale, 0.042 * scale, 6, 18), splatMat);
      sp.rotation.x = Math.PI / 2;
      sp.position.set((Math.random() - 0.5) * 2.2 * scale, 0.04, (Math.random() - 0.5) * 0.7);
      sp.userData = { phase: i * 0.14 };
      group.add(sp);
      splashes.push(sp);
    }

    this.scene.add(group);
    const entry = { group, cloudCluster, drops, splashes, life: duration, maxLife: duration, elapsed: 0 };
    this.fettaClouds.push(entry);
    return entry;
  }

  updateProjectiles(fighters, delta = 1 / 60) {
    if (this.fettaClouds && this.fettaClouds.length) {
      for (let i = this.fettaClouds.length - 1; i >= 0; i--) {
        const fc = this.fettaClouds[i];
        fc.life -= delta;
        fc.elapsed += delta;
        if (fc.life <= 0) {
          this.disposeEffect(fc.group);
          this.fettaClouds.splice(i, 1);
          continue;
        }
        const fade = Math.min(1, fc.life / 0.45);
        if (fc.cloudCluster && fc.cloudCluster.children) {
          fc.cloudCluster.children.forEach((p) => {
            p.position.y = p.userData.baseY + Math.sin(fc.elapsed * 4.5 + p.userData.phase) * 0.08;
            if (p.material) p.material.opacity = 0.94 * fade;
          });
        }
        if (fc.drops) {
          fc.drops.forEach((d) => {
            d.position.y -= d.userData.speed * delta;
            if (d.position.y <= 0.12) {
              d.position.y = 4.35;
              d.position.x = d.userData.xOff + (Math.random() - 0.5) * 0.35;
            }
          });
        }
        if (fc.splashes) {
          fc.splashes.forEach((sp) => {
            const p = ((fc.elapsed * 2.4 + sp.userData.phase) % 1.0);
            if (sp.scale && sp.scale.setScalar) sp.scale.setScalar(0.55 + p * 1.45);
          });
        }
      }
    }

    if (this.impactEffects) {
      for (let i = this.impactEffects.length - 1; i >= 0; i--) {
        const flash = this.impactEffects[i];
        flash.life -= delta;
        const fade = Math.max(0, flash.life / flash.maxLife);
        flash.ring.scale.setScalar(1 + (1 - fade) * 1.8);
        if (flash.ring.material) flash.ring.material.opacity = fade;

        if (flash.labelElement && this.camera) {
          const screenPos = flash.ring.position.clone().project(this.camera);
          flash.labelElement.style.left = `${(screenPos.x * 0.5 + 0.5) * window.innerWidth}px`;
          flash.labelElement.style.top = `${(-screenPos.y * 0.5 + 0.5) * window.innerHeight}px`;
          flash.labelElement.style.opacity = String(fade);
        }

        if (flash.life <= 0) {
          this.disposeEffect(flash.ring);
          if (flash.labelElement && flash.labelElement.remove) flash.labelElement.remove();
          this.impactEffects.splice(i, 1);
        }
      }
    }

    // Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= delta;
      if (p.life <= 0) {
        this.disposeEffect(p.system);
        this.particles.splice(i, 1);
        continue;
      }

      const pos = p.system.geometry.attributes.position;
      const decay = p.life / p.maxLife;
      p.system.material.opacity = decay;

      for (let j = 0; j < p.velocities.length; j++) {
        pos.setX(j, pos.getX(j) + p.velocities[j].x * delta);
        pos.setY(j, pos.getY(j) + p.velocities[j].y * delta);
        pos.setZ(j, pos.getZ(j) + p.velocities[j].z * delta);
        p.velocities[j].y -= 9.8 * delta;
      }
      pos.needsUpdate = true;
    }

    // Update 3D Projectiles
    for (let i = this.projectiles3D.length - 1; i >= 0; i--) {
      const proj = this.projectiles3D[i];
      proj.elapsed = (proj.elapsed || 0) + delta;
      proj.mesh.position.addScaledVector(proj.vel, delta);
      if (proj.isSmallBird && proj.mesh.userData) {
        const target = fighters.find(f => f !== proj.owner && !f.isDead);
        if (target && target.pos) {
          const desiredY = (target.pos.y || 0) + 1.38;
          proj.mesh.position.y += (desiredY - proj.mesh.position.y) * Math.min(1, delta * 3.8);
        }
        proj.mesh.position.y += Math.sin(proj.elapsed * 16.0 + (proj.phase || 0)) * 0.95 * delta;
        const flap = Math.sin(proj.elapsed * 30.0 + (proj.phase || 0)) * 1.05;
        if (proj.mesh.userData.wingL) proj.mesh.userData.wingL.rotation.z = flap;
        if (proj.mesh.userData.wingR) proj.mesh.userData.wingR.rotation.z = -flap;
      } else if (proj.isPeacockFeather) {
        proj.mesh.rotation.z += delta * 14.0 * (proj.facing || 1);
      } else if (proj.spin) {
        proj.mesh.rotation.y += proj.spin * delta;
        proj.mesh.rotation.z += proj.spin * delta * 0.45;
      }
      proj.trailTimer = (proj.trailTimer || 0) - delta;
      if (proj.trailTimer <= 0) {
        proj.trailTimer = proj.isSmallBird ? 0.038 : 0.075;
        if (proj.color) this.spawn3DHitSparks(proj.mesh.position.clone(), proj.color, proj.isSmallBird ? 3 : (proj.hitRadius > 1 ? 4 : 2));
      }
      proj.life -= delta;

      // Hit checks
      const target = fighters.find(f => f !== proj.owner);
      if (target && !target.isDead) {
        const radius = proj.hitRadius || 1.3;
        let hit = false;
        let impactPoint = new THREE.Vector3(
          proj.mesh.position.x + (proj.collisionOffset ? proj.collisionOffset.x : 0),
          proj.mesh.position.y + (proj.collisionOffset ? proj.collisionOffset.y : 0),
          proj.mesh.position.z + (proj.collisionOffset ? proj.collisionOffset.z : 0)
        );
        if (proj.isBeam) {
          const dir = proj.facing || (proj.owner ? proj.owner.facing : 1) || 1;
          const base = proj.beamOriginX !== undefined ? proj.beamOriginX : proj.mesh.position.x;
          const tip = proj.mesh.position.x + dir * (proj.beamLength || 5.2);
          const minX = Math.min(base, tip) - 0.25;
          const maxX = Math.max(base, tip) + 0.25;
          const targetMidY = target.pos.y + 1.35;
          if (target.pos.x >= minX && target.pos.x <= maxX && Math.abs(targetMidY - proj.mesh.position.y) <= radius + 0.85) {
            hit = true;
            impactPoint = new THREE.Vector3(target.pos.x, targetMidY, 0.15);
          }
        } else {
          const d = impactPoint.distanceTo(new THREE.Vector3(target.pos.x, target.pos.y + 1.4, 0));
          hit = d < radius;
        }
        if (hit) {
          const blocked = target.isBlocking && proj.blockable !== false;
          let dealtDmg = blocked ? Math.max(1, Math.round(proj.damage * 0.5)) : proj.damage;
          if (proj.flockCap) {
            const left = Math.max(0, proj.flockCap.maxTotal - proj.flockCap.dealt);
            dealtDmg = Math.min(dealtDmg, left);
            proj.flockCap.dealt += dealtDmg;
          }
          if (dealtDmg > 0) {
            target.takeDamage(dealtDmg, proj.owner, false);
          }
          if (!blocked && proj.reaction && target.applySuperReaction) target.applySuperReaction(proj.owner, proj.reaction);
          this.spawn3DHitSparks(impactPoint, blocked ? 0x71e9cc : (proj.color || 0xff3838), proj.isSmallBird ? 12 : (blocked ? 15 : 30));
          this.spawnImpactFlash(impactPoint, blocked ? 0x71e9cc : (proj.color || 0xff3838), blocked ? 'BLOCK!' : (proj.hitLabel || 'IMPACT!'));
          this.triggerShake(proj.isSmallBird ? 0.14 : 0.65);
          this.disposeEffect(proj.mesh);
          this.projectiles3D.splice(i, 1);
          continue;
        }
      }

      if (proj.life <= 0) {
        this.disposeEffect(proj.mesh);
        this.projectiles3D.splice(i, 1);
      }
    }
  }

  disposeObjectResources(object) {
    if (!object) return;
    const geometries = new Set();
    const materials = new Set();
    const collect = (child) => {
      if (child.geometry) geometries.add(child.geometry);
      if (Array.isArray(child.material)) child.material.forEach(material => materials.add(material));
      else if (child.material) materials.add(child.material);
    };
    if (typeof object.traverse === 'function') object.traverse(collect);
    else collect(object);
    geometries.forEach(geometry => {
      if (typeof geometry.dispose === 'function') geometry.dispose();
    });
    materials.forEach(material => {
      if (material.map && !(material.map.userData && material.map.userData.shared) && typeof material.map.dispose === 'function') {
        material.map.dispose();
      }
      if (typeof material.dispose === 'function') material.dispose();
    });
  }

  disposeEffect(object) {
    if (!object) return;
    this.scene.remove(object);
    this.disposeObjectResources(object);
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  buildSmallBirdMesh(variantIdx = 0) {
    const bird = new THREE.Group();
    const palettes = [
      { body: 0x059669, belly: 0xfde047, wing: 0x064e3b, tip: 0x34d399 }, // Bright parakeet emerald
      { body: 0xeab308, belly: 0xfef9c3, wing: 0xa16207, tip: 0xfacc15 }, // Golden canary
      { body: 0x0284c7, belly: 0xe0f2fe, wing: 0x1e3a8a, tip: 0x38bdf8 }, // Sapphire bluebird
      { body: 0xea580c, belly: 0xffedd5, wing: 0x9a3412, tip: 0xfb923c }, // Coral cardinal
      { body: 0x7c3aed, belly: 0xf3e8ff, wing: 0x4c1d95, tip: 0xc084fc }, // Violet sunbird
      { body: 0x0d9488, belly: 0xccfbf1, wing: 0x134e4a, tip: 0x2dd4bf }  // Peacock swallow
    ];
    const pal = palettes[variantIdx % palettes.length];
    const bMat = new THREE.MeshBasicMaterial({ color: pal.body });
    const bellyMat = new THREE.MeshBasicMaterial({ color: pal.belly });
    const wMat = new THREE.MeshBasicMaterial({ color: pal.wing });
    const tipMat = new THREE.MeshBasicMaterial({ color: pal.tip });
    const beakMat = new THREE.MeshBasicMaterial({ color: 0xff6b00 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x09090b });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), bMat);
    body.scale.set(1.52, 0.92, 0.95);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 8), bellyMat);
    belly.scale.set(1.25, 0.72, 0.88);
    belly.position.set(0.02, -0.045, 0);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), bMat);
    head.position.set(0.17, 0.10, 0);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
    eyeL.position.set(0.21, 0.125, 0.068);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
    eyeR.position.set(0.21, 0.125, -0.068);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.13, 6), beakMat);
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.29, 0.095, 0);

    const tailTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.024, 0.12), wMat);
    tailTop.rotation.z = 0.24;
    tailTop.position.set(-0.26, 0.07, 0);
    const tailTip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.020, 0.14), tipMat);
    tailTip.rotation.z = 0.28;
    tailTip.position.set(-0.36, 0.095, 0);

    const wingL = new THREE.Group();
    wingL.position.set(0.02, 0.055, 0.10);
    const wingBladeL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.028, 0.40), wMat);
    wingBladeL.position.z = 0.19;
    const wingEdgeL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.024, 0.16), tipMat);
    wingEdgeL.position.set(-0.04, 0, 0.34);
    wingL.add(wingBladeL, wingEdgeL);

    const wingR = new THREE.Group();
    wingR.position.set(0.02, 0.055, -0.10);
    const wingBladeR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.028, 0.40), wMat);
    wingBladeR.position.z = -0.19;
    const wingEdgeR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.024, 0.16), tipMat);
    wingEdgeR.position.set(-0.04, 0, -0.34);
    wingR.add(wingBladeR, wingEdgeR);

    bird.add(body, belly, head, eyeL, eyeR, beak, tailTop, tailTip, wingL, wingR);
    bird.userData = { wingL, wingR };
    return bird;
  }

  spawnSmallBirdSwarm(owner, opponent) {
    if (!owner || !owner.pos || !this.scene) return 0;
    const facing = owner.facing || (opponent && opponent.pos && opponent.pos.x >= owner.pos.x ? 1 : -1) || 1;
    const count = 6;
    const flockCap = { dealt: 0, maxTotal: 4 };
    const paletteHex = [0x10b981, 0xfacc15, 0x38bdf8, 0xf97316, 0xa855f7, 0x2dd4bf];
    for (let idx = 0; idx < count; idx++) {
      const bird = this.buildSmallBirdMesh(idx);
      const startY = (owner.pos.y || 0) + 1.95 + (idx % 3) * 0.65;
      const startX = owner.pos.x - facing * (1.0 + idx * 0.85);
      bird.position.set(startX, startY, ((idx % 3) - 1) * 0.28);
      if (bird.scale && typeof bird.scale.set === 'function') bird.scale.set(facing * 1.48, 1.48, 1.48);
      this.scene.add(bird);
      const speed = 7.4 + (idx % 3) * 0.95;
      this.projectiles3D.push({
        mesh: bird,
        vel: new THREE.Vector3(facing * speed, -0.45 + (idx % 2) * 0.25, 0),
        owner,
        damage: 1,
        flockCap,
        life: 2.85,
        hitRadius: 1.05,
        blockable: true,
        color: paletteHex[idx % paletteHex.length],
        isSmallBird: true,
        phase: idx * 1.35,
        hitLabel: 'PECK!! 🐦'
      });
    }
    this.spawn3DHitSparks(new THREE.Vector3(owner.pos.x + facing * 0.45, (owner.pos.y || 0) + 2.25, 0.2), 0xfef08a, 18);
    return count;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

window.GameScene3D = GameScene3D;
