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
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);

    this.cameraShake = 0;
    this.targetCameraPos = new THREE.Vector3(0, 3.2, 13.5);
    this.targetLookAt = new THREE.Vector3(0, 1.8, 0);

    // 4. Particles, 3D Projectiles & Diyas array (Initialize before building arena!)
    this.particles = [];
    this.projectiles3D = [];
    this.statusEffects = [];
    this.impactEffects = [];
    this.diyas = [];

    // 5. Environment Map, Three-Point PBR Lighting & Stage
    this.setupEnvironment();
    this.setupLighting();
    this.buildFestiveArena();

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

    // 2. Warm Overhead Key Light (2048x2048 soft shadow map, bias -0.0005 to avoid muscle shadow acne)
    this.mainLight = new THREE.DirectionalLight(0xfff1dc, 1.15);
    this.mainLight.position.set(4, 16, 9);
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

    // 3. Cool Rim Backlight behind fighters to separate dark spiky hair & shoulders from backdrop
    this.rimLight = new THREE.DirectionalLight(0x7ab8ff, 0.95);
    this.rimLight.position.set(-6, 9, -9);
    this.scene.add(this.rimLight);

    // 4. HemisphereLight for natural sky-to-sandstone ground bounce fill
    if (typeof THREE.HemisphereLight === 'function') {
      this.hemiLight = new THREE.HemisphereLight(0xa4c6ff, 0x8d5a3a, 0.58);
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
    this.scene.add(this.platform);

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
    this.scene.add(ground);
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
    this.scene.add(mandalaMesh);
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

      this.scene.add(diyaGroup);
      this.diyas.push(flame);
    }

    // Warm ambient perimeter point light
    const diyaLight = new THREE.PointLight(0xff9f1a, 1.2, 18);
    diyaLight.position.set(0, 1.2, stageD * 0.45);
    this.scene.add(diyaLight);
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
      this.scene.add(col);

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
        this.scene.add(lantern);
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
    this.scene.add(archRoof);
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
        this.scene.add(person);

        // Head
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0x576574, roughness: 0.8 })
        );
        head.position.set(x, 1.8, z);
        this.scene.add(head);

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
          this.scene.add(sign);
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
        } else {
          // Mid-arena shot: show both attacker pose/face and the attack hitting & launching the opponent
          let focusX = (ownerPos.x + opponentPos.x) / 2;
          if (cinematic.projectile && cinematic.projectile.mesh) {
            focusX = ownerPos.x * 0.35 + cinematic.projectile.mesh.position.x * 0.65;
          }
          const releaseZ = Math.max(9.4, 7.4 + Math.abs(ownerPos.x - opponentPos.x) * 0.48);
          this.targetCameraPos.set(focusX * 0.65, targetY + 0.1, releaseZ);
          this.targetLookAt.set(focusX, midY + 1.55, 0);

          lerpSpeed = 0.14;
        }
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

    // Subtle flicker on perimeter diya flames
    const time = Date.now() * 0.008;
    if (this.diyas && Array.isArray(this.diyas)) {
      this.diyas.forEach((flame, idx) => {
        const flicker = 1.0 + Math.sin(time + idx * 1.5) * 0.15;
        flame.scale.set(0.8 * flicker, 1.4 * flicker, 0.8 * flicker);
      });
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

    // Sansad Showdown dramatic dark background during ultimate attack
    const isSuperActive = this.superLightTargetIntensity > 0;
    const targetAmbient = isSuperActive ? 0.08 : 0.22;
    const targetMain = isSuperActive ? 0.24 : 1.15;
    const targetHemi = isSuperActive ? 0.14 : 0.58;
    if (this.ambientLight) {
      this.ambientLight.intensity += (targetAmbient - this.ambientLight.intensity) * blend;
    }
    if (this.mainLight) {
      this.mainLight.intensity += (targetMain - this.mainLight.intensity) * blend;
    }
    if (this.hemiLight) {
      this.hemiLight.intensity += (targetHemi - this.hemiLight.intensity) * blend;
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
  }

  updateProjectiles(fighters, delta = 1 / 60) {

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
      proj.mesh.position.addScaledVector(proj.vel, delta);
      if (proj.spin) { proj.mesh.rotation.y += proj.spin * delta; proj.mesh.rotation.z += proj.spin * delta * 0.45; }
      proj.trailTimer = (proj.trailTimer || 0) - delta;
      if (proj.trailTimer <= 0) {
        proj.trailTimer = 0.075;
        if (proj.color) this.spawn3DHitSparks(proj.mesh.position.clone(), proj.color, proj.hitRadius > 1 ? 4 : 2);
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
          target.takeDamage(blocked ? Math.round(proj.damage * 1.28) : proj.damage, proj.owner, false);
          if (!blocked && proj.reaction && target.applySuperReaction) target.applySuperReaction(proj.owner, proj.reaction);
          this.spawn3DHitSparks(impactPoint, blocked ? 0x71e9cc : (proj.color || 0xff3838), blocked ? 15 : 30);
          this.spawnImpactFlash(impactPoint, blocked ? 0x71e9cc : (proj.color || 0xff3838), blocked ? 'BLOCK!' : (proj.hitLabel || 'IMPACT!'));
          this.triggerShake(0.65);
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

  disposeEffect(object) {
    if (!object) return;
    this.scene.remove(object);
    const geometries = new Set();
    const materials = new Set();
    object.traverse(child => {
      if (child.geometry) geometries.add(child.geometry);
      if (Array.isArray(child.material)) child.material.forEach(material => materials.add(material));
      else if (child.material) materials.add(child.material);
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => {
      if (material.map && !(material.map.userData && material.map.userData.shared)) material.map.dispose();
      material.dispose();
    });
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

window.GameScene3D = GameScene3D;
