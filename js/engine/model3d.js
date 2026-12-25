/**
 * ===================================================================
 *  FIGHTKARO-STYLE 3D HUMANOID FIGHTER RIGGING & ANIMATIONS (Three.js)
 * ===================================================================
 *  Full articulated 3D human figures inspired by FightKaro:
 *    - Real human anatomy: head with expressive face texture, neck,
 *      torso/kurta/jacket, shoulders, arms, elbows, fists, pelvis,
 *      thighs, knees, calves, and shoes/sandals.
 *    - Modular face mapping: user and friends' photo textures can be
 *      applied directly onto the 3D head!
 *    - Authentic FightKaro fighting moves:
 *      * Martial arts horse stance with breathing bob & weave
 *      * Dynamic two-legged stepping strides and arm pumps
 *      * Snappy lead jabs with locking elbows
 *      * Full-torso power crosses
 *      * Ground-dip rising uppercuts
 *      * High roundhouse kicks & low floor sweeps
 *      * Crossed forearm boxing guard
 *      * Staggered hit reactions & airborne tumble knockouts
 *      * Victorious post-fight celebration dance ("Balle Balle" arms up!)
 * ===================================================================
 */

class HumanoidFighter3D {
  constructor(scene, config, isPlayer1 = true) {
    this.scene = scene;
    this.config = config || {};
    this.isPlayer1 = isPlayer1;
    this.charId = config.id || 'detective';

    // Root Group (anchored at fighter position in world space)
    this.root = new THREE.Group();
    this.scene.add(this.root);

    // Floor Contact Shadow (scales and fades with jumps and airborne tumbles)
    this.buildContactShadow();

    // Motion group (handles body translations and airborne trajectory)
    this.motionGroup = new THREE.Group();
    this.root.add(this.motionGroup);

    // Inner Model group (handles 3D facing angle)
    this.modelGroup = new THREE.Group();
    this.motionGroup.add(this.modelGroup);

    // Joints dictionary & mesh parts array (must be initialized before building body!)
    this.joints = {};
    this.handJoints = {};
    this.gokuHairMeshes = [];
    this.morphTargetMeshes = [];
    this.sashSpring = { lAngle: 0, lVel: 0, rAngle: 0, rVel: 0, xAngle: 0, xVel: 0 };
    this.meshParts = [];
    this.animTime = Math.random() * 10;
    this.currentFacing = isPlayer1 ? 1 : -1;
    this.hitFlashTimer = 0;
    this.pelvisRestOffset = this.charId === 'goku' ? 0.35 : 0;
    this.hasCustomGlb = false;

    const usesCustomGlb = Boolean(
      this.config && this.config.modelPath &&
      ['goku', 'itachi', 'candymal', 'fuzan', 'fuzan_avatar', 'ubham', 'shilion', 'raph', 'kabir', 'mala'].includes(this.charId)
    );

    if (usesCustomGlb) {
      // No Sphere/Cylinder Lego primitive fallback for GLB characters: initialize pivot hierarchy & load .glb directly
      this.initSkeletonPlaceholders();
    } else {
      // Build procedural humanoid body for non-GLB legacy characters
      this.buildHumanoidBody();
    }

    // Aura lighting & Combat VFX
    this.buildAuraLight();
    this.buildCombatVFX();
    if (this.charId === 'itachi') this.buildSusanooRig();

    // Load high-detail rigged .glb models (Goku, Itachi, Candy MAL, Fuzan Mistisuji, Screenshot Ubham & Shi Lion)
    if (usesCustomGlb) {
      this.loadCustomGlb(this.config.modelPath);
    }
    if (this.charId === 'fuzan') {
      this.loadBrahminFormGlb(this.config.brahminModelPath || 'assets/models/fuzan_brahmin.glb?v=1.0');
    }
  }

  /**
   * Procedural tiled micro-normal texture for cloth materials lacking external normal maps.
   */
  getFabricMicroNormalMap() {
    if (this._fabricNormalTex) return this._fabricNormalTex;
    if (typeof document === 'undefined' || !document.createElement || typeof THREE === 'undefined' || typeof THREE.CanvasTexture !== 'function') {
      return null;
    }
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;

    // Fine orthogonal plain-weave cloth bump encoded as tangent-space RGB normals
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / 4) * Math.PI;
        const v = (y / 4) * Math.PI;
        const warp = Math.cos(u) * Math.sin(v * 0.5);
        const weft = Math.sin(u * 0.5) * Math.cos(v);
        const nx = (warp - weft) * 0.24;
        const ny = (weft - warp) * 0.24;
        const nz = Math.sqrt(Math.max(0.05, 1.0 - nx * nx - ny * ny));
        const idx = (y * size + x) * 4;
        data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    if (typeof THREE.RepeatWrapping !== 'undefined') {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }
    if (tex.repeat && typeof tex.repeat.set === 'function') tex.repeat.set(8, 8);
    if (typeof THREE.LinearEncoding !== 'undefined') tex.encoding = THREE.LinearEncoding;
    tex.needsUpdate = true;
    this._fabricNormalTex = tex;
    return tex;
  }

  /**
   * Ensures sRGB encoding on albedo/diffuse maps and linear encoding on data maps (r128).
   */
  configureTextureColorSpaces(mat) {
    if (!mat || typeof THREE === 'undefined') return;
    if (mat.map && typeof THREE.sRGBEncoding !== 'undefined') {
      mat.map.encoding = THREE.sRGBEncoding;
      mat.map.needsUpdate = true;
    }
    const linearEnc = typeof THREE.LinearEncoding !== 'undefined' ? THREE.LinearEncoding : undefined;
    if (linearEnc !== undefined) {
      ['normalMap', 'roughnessMap', 'aoMap', 'metalnessMap'].forEach((slot) => {
        if (mat[slot]) {
          mat[slot].encoding = linearEnc;
          mat[slot].needsUpdate = true;
        }
      });
    }
  }

  /**
   * Converts loaded .glb or source material into realistic r128 PBR materials based on mesh/material naming.
   */
  createPbrMaterialFromSource(meshName = '', srcMat = null, isSkinned = false) {
    const label = `${meshName || ''} ${(srcMat && srcMat.name) || ''}`.toLowerCase();
    const baseColor = (srcMat && srcMat.color && typeof srcMat.color.clone === 'function')
      ? srcMat.color.clone()
      : new THREE.Color(0xffffff);
    const sharedMaps = {};
    if (srcMat) {
      if (srcMat.map) sharedMaps.map = srcMat.map;
      if (srcMat.normalMap) {
        sharedMaps.normalMap = srcMat.normalMap;
        sharedMaps.normalScale = srcMat.normalScale || (typeof THREE.Vector2 === 'function' ? new THREE.Vector2(0.85, 0.85) : undefined);
      }
      if (srcMat.roughnessMap) sharedMaps.roughnessMap = srcMat.roughnessMap;
      if (srcMat.aoMap) sharedMaps.aoMap = srcMat.aoMap;
    }

    const canPhysical = typeof THREE.MeshPhysicalMaterial === 'function';
    const StandardCtor = typeof THREE.MeshStandardMaterial === 'function' ? THREE.MeshStandardMaterial : THREE.MeshBasicMaterial;
    const PhysicalCtor = canPhysical ? THREE.MeshPhysicalMaterial : StandardCtor;

    let pbrMat;
    if (label.includes('lens') || (srcMat && srcMat.transparent)) {
      pbrMat = new PhysicalCtor({
        color: baseColor,
        roughness: 0.05,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        transparent: true,
        opacity: (srcMat && typeof srcMat.opacity === 'number') ? srcMat.opacity : 0.16,
        depthWrite: false,
        side: typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2,
        skinning: isSkinned,
        ...sharedMaps
      });
    } else if (label.includes('glasses')) {
      pbrMat = new PhysicalCtor({
        color: baseColor,
        roughness: 0.18,
        metalness: 0.06,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
        side: typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2,
        skinning: isSkinned,
        ...sharedMaps
      });
    } else if (label.includes('beard')) {
      pbrMat = new StandardCtor({
        color: baseColor,
        roughness: 0.82,
        metalness: 0.0,
        side: typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2,
        skinning: isSkinned,
        ...sharedMaps
      });
    } else if (label.includes('eye') || label.includes('face_detail')) {
      pbrMat = new PhysicalCtor({
        color: baseColor,
        roughness: 0.05,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        skinning: isSkinned,
        ...sharedMaps
      });
    } else if (label.includes('skin')) {
      const isMatteHuman = ['candymal', 'fuzan', 'fuzan_avatar', 'ubham', 'shilion', 'raph', 'kabir', 'mala'].includes(this.charId) || label.includes('brahmin');
      pbrMat = new PhysicalCtor({
        color: baseColor,
        roughness: isMatteHuman ? 0.78 : 0.45,
        metalness: 0.0,
        clearcoat: isMatteHuman ? 0.0 : 0.15,
        clearcoatRoughness: isMatteHuman ? 0.85 : 0.4,
        skinning: isSkinned,
        ...sharedMaps
      });
    } else if (label.includes('hair')) {
      pbrMat = new StandardCtor({
        color: baseColor,
        roughness: 0.6,
        metalness: 0.04,
        alphaTest: 0.5,
        transparent: false,
        side: typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2,
        skinning: isSkinned,
        ...sharedMaps
      });
    } else if (label.includes('metal') || label.includes('plate') || label.includes('ring')) {
      pbrMat = new StandardCtor({
        color: baseColor,
        roughness: 0.28,
        metalness: 0.85,
        side: typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2,
        skinning: isSkinned,
        ...sharedMaps
      });
    } else if (label.includes('accessories')) {
      const isBeads = label.includes('brahmin');
      pbrMat = new StandardCtor({
        color: baseColor,
        roughness: isBeads ? 0.65 : 0.35,
        metalness: isBeads ? 0.12 : 0.55,
        side: typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2,
        skinning: isSkinned,
        ...sharedMaps
      });
    } else if (label.includes('boot') || label.includes('wrist') || label.includes('shoe') || label.includes('sneaker') || label.includes('obi') || label.includes('belt') || label.includes('sandal')) {
      pbrMat = new StandardCtor({
        color: baseColor,
        roughness: 0.55,
        metalness: 0.05,
        side: typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2,
        skinning: isSkinned,
        ...sharedMaps
      });
    } else {
      // Gi / Cloth default: high-roughness cotton weave with procedural micro-normal fallback
      const microNormal = !sharedMaps.normalMap ? this.getFabricMicroNormalMap() : null;
      pbrMat = new StandardCtor({
        color: baseColor,
        roughness: 0.85,
        metalness: 0.0,
        side: (srcMat && srcMat.side !== undefined) ? srcMat.side : (typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2),
        skinning: isSkinned,
        ...sharedMaps,
        ...(microNormal ? {
          normalMap: microNormal,
          normalScale: typeof THREE.Vector2 === 'function' ? new THREE.Vector2(0.55, 0.55) : undefined
        } : {})
      });
    }

    this.configureTextureColorSpaces(pbrMat);
    return pbrMat;
  }

  // --- MATERIAL & PROCEDURAL SCULPT HELPERS (PURE PBR r128) ---
  mat(color, roughness = 0.55, metalness = 0.05, options = {}) {
    if (typeof THREE !== 'undefined') {
      const canPhysical = options.clearcoat !== undefined && typeof THREE.MeshPhysicalMaterial === 'function';
      const MatCtor = canPhysical
        ? THREE.MeshPhysicalMaterial
        : (typeof THREE.MeshStandardMaterial === 'function' ? THREE.MeshStandardMaterial : THREE.MeshBasicMaterial);
      const m = new MatCtor({
        color: color,
        roughness: roughness,
        metalness: metalness,
        ...(options.clearcoat !== undefined ? { clearcoat: options.clearcoat, clearcoatRoughness: options.clearcoatRoughness ?? 0.4 } : {}),
        ...(options.map ? { map: options.map } : {}),
        ...(options.normalMap ? { normalMap: options.normalMap } : {}),
        ...(options.alphaTest !== undefined ? { alphaTest: options.alphaTest } : {}),
        ...(options.transparent !== undefined ? { transparent: options.transparent } : {}),
        ...(options.side !== undefined ? { side: options.side } : {})
      });
      this.configureTextureColorSpaces(m);
      return m;
    }
    return { color };
  }

  addPbrMesh(parent, geo, mat, extraMeshTransform = null) {
    const mesh = new THREE.Mesh(geo, mat);
    if (extraMeshTransform) extraMeshTransform(mesh);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    this.meshParts.push(mesh);
    return mesh;
  }

  addOutlinedMesh(parent, geo, mat, _unusedOutlineScale = 0, extraMeshTransform = null) {
    return this.addPbrMesh(parent, geo, mat, extraMeshTransform);
  }

  curvedHairGeo(len = 0.42, baseW = 0.095, thick = 0.065, bendX = 0.14, bendZ = -0.05) {
    if (typeof THREE === 'undefined' || typeof THREE.BufferGeometry !== 'function' || typeof THREE.BufferAttribute !== 'function') {
      return new THREE.ConeGeometry(baseW, len, 7);
    }
    const segs = 6;
    const ringPts = 6;
    const positions = [];
    const indices = [];

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const taper = Math.max(0.015, Math.pow(Math.sin((1 - t) * Math.PI * 0.5), 0.72));
      const rx = baseW * taper;
      const rz = thick * taper;
      const cx = bendX * t * t;
      const cy = len * t;
      const cz = bendZ * t * t;
      for (let k = 0; k < ringPts; k++) {
        const a = (k / ringPts) * Math.PI * 2;
        positions.push(cx + Math.cos(a) * rx, cy, cz + Math.sin(a) * rz);
      }
    }
    const tipIdx = positions.length / 3;
    positions.push(bendX, len * 1.02, bendZ);

    for (let s = 0; s < segs; s++) {
      const r0 = s * ringPts;
      const r1 = (s + 1) * ringPts;
      for (let k = 0; k < ringPts; k++) {
        const nk = (k + 1) % ringPts;
        indices.push(r0 + k, r1 + k, r1 + nk);
        indices.push(r0 + k, r1 + nk, r0 + nk);
      }
    }
    const lastRing = segs * ringPts;
    for (let k = 0; k < ringPts; k++) {
      indices.push(lastRing + k, tipIdx, lastRing + ((k + 1) % ringPts));
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geo.setIndex(indices);
    if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
    return geo;
  }

  latheGeo(profilePairs, segs = 16) {
    if (typeof THREE !== 'undefined' && typeof THREE.LatheGeometry === 'function' && typeof THREE.Vector2 === 'function') {
      const pts = profilePairs.map(([r, y]) => new THREE.Vector2(r, y));
      return new THREE.LatheGeometry(pts, segs);
    }
    const maxR = Math.max(...profilePairs.map(p => p[0]));
    const minY = Math.min(...profilePairs.map(p => p[1]));
    const maxY = Math.max(...profilePairs.map(p => p[1]));
    return new THREE.CylinderGeometry(maxR * 0.9, maxR * 0.8, Math.max(0.1, maxY - minY), segs);
  }

  getKanjiCrestTex(isFront = false) {
    if (typeof document === 'undefined' || !document.createElement || typeof THREE.CanvasTexture !== 'function') return null;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f06818';
    ctx.fillRect(0, 0, 256, 256);
    ctx.beginPath();
    ctx.arc(128, 128, isFront ? 96 : 108, 0, Math.PI * 2);
    ctx.fillStyle = '#f8f9fa';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#18181f';
    ctx.stroke();
    ctx.fillStyle = '#141418';
    ctx.font = `900 ${isFront ? 124 : 142}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('悟', 128, 134);
    const tex = new THREE.CanvasTexture(c);
    return tex;
  }

  getAkatsukiCoatTex() {
    if (typeof document === 'undefined' || !document.createElement || typeof THREE.CanvasTexture !== 'function') return null;
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#16151c';
    ctx.fillRect(0, 0, 512, 256);
    const drawCloud = (cx, cy, sc) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      ctx.beginPath();
      ctx.moveTo(-42, 12);
      ctx.bezierCurveTo(-50, -14, -22, -28, -4, -14);
      ctx.bezierCurveTo(6, -32, 34, -26, 36, -6);
      ctx.bezierCurveTo(52, -4, 52, 20, 30, 20);
      ctx.lineTo(-26, 20);
      ctx.closePath();
      ctx.fillStyle = '#d42038';
      ctx.fill();
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = '#f4f5f7';
      ctx.stroke();
      ctx.restore();
    };
    drawCloud(96, 86, 0.85);
    drawCloud(256, 152, 0.95);
    drawCloud(416, 78, 0.85);
    drawCloud(150, 210, 0.65);
    drawCloud(365, 205, 0.65);
    const tex = new THREE.CanvasTexture(c);
    return tex;
  }

  // --- DYNAMIC FLOOR CONTACT SHADOW ---
  buildContactShadow() {
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    const sGrad = sctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    sGrad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    sGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.45)');
    sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = sGrad;
    sctx.fillRect(0, 0, 128, 128);

    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    const shadowGeo = new THREE.PlaneGeometry(2.6, 1.6);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.02;
    this.root.add(this.contactShadow);
  }

  // --- SIGNATURE AURA POINT LIGHT ---
  buildAuraLight() {
    let auraColor = 0x00d2d3;
    if (this.charId === 'wizard') auraColor = 0x3742fa;
    else if (this.charId === 'goku') auraColor = 0x278cff;
    else if (this.charId === 'itachi') auraColor = 0x682941;
    else if (this.charId === 'explorer') auraColor = 0xffa502;
    else if (this.charId === 'golem') auraColor = 0xff4757;
    else if (this.charId === 'fuzan_avatar') auraColor = 0x00e5ff;
    else if (['candymal', 'fuzan', 'ubham', 'shilion', 'raph', 'kabir'].includes(this.charId)) auraColor = 0xfff0dd;

    const auraIntensity = ['candymal', 'fuzan', 'ubham', 'shilion', 'raph', 'kabir'].includes(this.charId) ? 0.45 : 1.2;
    this.auraLight = new THREE.PointLight(auraColor, auraIntensity, 5.5);
    this.auraLight.position.set(0, 1.6, 0.9);
    this.motionGroup.add(this.auraLight);
  }

  // --- COMBAT VFX ---
  buildCombatVFX() {
    // 1. Block Shield: Hexagonal energy barrier
    const shieldGeo = new THREE.CylinderGeometry(1.2, 1.2, 0.08, 6);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: this.isPlayer1 ? 0x00d2d3 : 0xff4757,
      transparent: true,
      opacity: 0.55,
      wireframe: true
    });
    this.blockShield = new THREE.Mesh(shieldGeo, shieldMat);
    this.blockShield.rotation.x = Math.PI / 2;
    this.blockShield.position.set(0.9, 1.5, 0.1);
    this.blockShield.visible = false;
    this.motionGroup.add(this.blockShield);

    // 2. Attack Hit Flash Spark
    const sparkGeo = new THREE.RingGeometry(0.15, 0.7, 12);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xfff200,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85
    });
    this.attackSpark = new THREE.Mesh(sparkGeo, sparkMat);
    this.attackSpark.position.set(1.4, 1.5, 0.1);
    this.attackSpark.visible = false;
    this.motionGroup.add(this.attackSpark);

    // 3. Super Aura: Spinning energy ring
    const superTorusGeo = new THREE.TorusGeometry(1.2, 0.06, 8, 24);
    const superTorusMat = new THREE.MeshBasicMaterial({
      color: 0xff3838,
      transparent: true,
      opacity: 0.75,
      wireframe: true
    });
    this.superAura = new THREE.Mesh(superTorusGeo, superTorusMat);
    this.superAura.rotation.x = Math.PI / 2;
    this.superAura.position.y = 0.2;
    this.superAura.visible = false;
    this.motionGroup.add(this.superAura);

    if (this.charId === 'detective' || (this.config.superMove && this.config.superMove.type === 'mega_blaster')) {
      this.buildMegaBlaster();
    }

    if (this.charId === 'itachi') {
      this.buildSharinganEyes();
    }

    if (this.charId === 'candymal') {
      this.buildUmangVatiProp();
    }

    if (this.charId === 'fuzan') {
      this.buildImposterBrahminProps();
    }

    if (this.charId === 'ubham') {
      this.buildUbhamRifle();
      this.buildUbhamDressAura();
      this.buildUbhamSmartphone();
    }

    if (this.charId === 'shilion') {
      this.buildShiLionProps();
    }

    if (this.charId === 'raph') {
      this.buildRaphProps();
    }

    if (this.charId === 'kabir') {
      this.buildKabirProps();
    }

    if (this.charId === 'mala') {
      this.buildMalaHybridProps();
    }

    this.buildDizzyStars();
    this.buildFettaReactionVFX();
  }

  createCoatHangerProp(barColor = 0xff1e2d, hookColor = 0xff6b6b) {
    const hanger = new THREE.Group();
    const wireMat = new THREE.MeshBasicMaterial({ color: barColor });
    const hookMat = new THREE.MeshBasicMaterial({ color: hookColor });

    // Thick bold top hook
    const hook = new THREE.Mesh(
      new THREE.TorusGeometry(0.082, 0.024, 8, 16, Math.PI * 1.38),
      hookMat
    );
    hook.position.set(0, 0.38, 0);
    hook.rotation.z = -0.35;
    hanger.add(hook);

    // Thick horizontal bottom bar (larger & clearly visible)
    const baseBar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.92, 10), wireMat);
    baseBar.rotation.z = Math.PI / 2;
    baseBar.position.set(0, 0, 0);
    hanger.add(baseBar);

    // Left & right thick angled triangle shoulders meeting below hook
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.54, 10), wireMat);
    legL.position.set(-0.23, 0.15, 0);
    legL.rotation.z = -0.96;
    const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.54, 10), wireMat);
    legR.position.set(0.23, 0.15, 0);
    legR.rotation.z = 0.96;
    hanger.add(legL, legR);

    hanger.userData.barColor = barColor;
    hanger.visible = false;
    return hanger;
  }

  createMouthCigaretteProp() {
    const cigGroup = new THREE.Group();
    const filter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.055, 8),
      new THREE.MeshBasicMaterial({ color: 0xc67c3e })
    );
    filter.position.y = 0.025;
    const paper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.013, 0.145, 8),
      new THREE.MeshBasicMaterial({ color: 0xf1f4f8 })
    );
    paper.position.y = 0.125;
    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xe61400 })
    );
    ember.position.y = 0.202;
    const emberGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2800, transparent: true, opacity: 0.45 })
    );
    emberGlow.position.y = 0.202;

    const smokePuffs = [];
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.026 + i * 0.012, 7, 6),
        new THREE.MeshBasicMaterial({ color: 0xd8dee9, transparent: true, opacity: 0.42 - i * 0.06 })
      );
      puff.position.set(0.02 * i, 0.24 + i * 0.06, 0);
      cigGroup.add(puff);
      smokePuffs.push(puff);
    }

    cigGroup.add(filter, paper, ember, emberGlow);
    cigGroup.position.set(0.035, 0.005, 0.215);
    cigGroup.rotation.x = Math.PI / 2 + 0.12;
    cigGroup.rotation.z = -0.24;
    cigGroup.visible = false;
    cigGroup.userData.emberGlow = emberGlow;
    cigGroup.userData.smokePuffs = smokePuffs;
    return cigGroup;
  }

  attachImposterPropsToRig(rig) {
    if (!rig || typeof THREE === 'undefined') return;
    const cigGroup = this.createMouthCigaretteProp();
    const hangerL = this.createCoatHangerProp(0xff1e2d, 0xff7070);
    const hangerR = this.createCoatHangerProp(0x16db48, 0x6bff91);
    if (rig.head && typeof rig.head.add === 'function') rig.head.add(cigGroup);
    if (rig.joints && (rig.joints.leftHand || rig.joints.leftElbow)) {
      hangerL.position.set(0, -0.09, 0.16);
      hangerL.rotation.set(0.12, 0, -0.32);
      (rig.joints.leftHand || rig.joints.leftElbow).add(hangerL);
    }
    if (rig.joints && (rig.joints.rightHand || rig.joints.rightElbow)) {
      hangerR.position.set(0, -0.09, 0.16);
      hangerR.rotation.set(0.12, 0, 0.32);
      (rig.joints.rightHand || rig.joints.rightElbow).add(hangerR);
    }
    rig.cigGroup = cigGroup;
    rig.cigEmberGlow = cigGroup.userData.emberGlow;
    rig.cigSmoke = cigGroup.userData.smokePuffs;
    rig.hangerL = hangerL;
    rig.hangerR = hangerR;
  }

  buildImposterBrahminProps() {
    if (typeof THREE === 'undefined') return;
    const holder = { head: this.head, joints: this.joints };
    this.attachImposterPropsToRig(holder);
    this.fuzanCigGroup = holder.cigGroup;
    this.fuzanCigEmberGlow = holder.cigEmberGlow;
    this.fuzanCigSmoke = holder.cigSmoke;
    this.fuzanHangerL = holder.hangerL;
    this.fuzanHangerR = holder.hangerR;
  }

  buildUmangVatiProp() {
    if (!this.head || typeof THREE === 'undefined') return;
    const propGroup = new THREE.Group();
    propGroup.visible = false;

    let packetTex = null;
    if (typeof document !== 'undefined' && document.createElement && typeof THREE.CanvasTexture === 'function') {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      const topGrad = ctx.createLinearGradient(0, 0, 0, 100);
      topGrad.addColorStop(0, '#c82d6b');
      topGrad.addColorStop(0.45, '#e87f24');
      topGrad.addColorStop(1, '#f4ba32');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, 256, 105);

      ctx.fillStyle = '#0f2416';
      ctx.fillRect(0, 96, 256, 108);

      ctx.fillStyle = '#ffd138';
      ctx.font = 'bold 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('उमंग', 128, 134);

      ctx.fillStyle = '#f5f7f8';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('वटी', 160, 178);

      ctx.fillStyle = '#9c1b2d';
      ctx.fillRect(0, 204, 256, 36);
      ctx.fillStyle = '#d6dce0';
      ctx.fillRect(0, 240, 256, 16);

      packetTex = new THREE.CanvasTexture(c);
      if (typeof THREE.sRGBEncoding !== 'undefined') packetTex.encoding = THREE.sRGBEncoding;
    }

    const packetMat = new THREE.MeshStandardMaterial({
      ...(packetTex ? { map: packetTex } : { color: 0xe87f24 }),
      roughness: 0.32,
      metalness: 0.45
    });
    const packetMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.052), packetMat);
    packetMesh.position.set(-0.08, -0.26, 0.44);
    packetMesh.rotation.z = 0.14;
    propGroup.add(packetMesh);

    const goliMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x265422, roughness: 0.42, metalness: 0.05 })
    );
    goliMesh.position.set(0.14, -0.22, 0.42);
    propGroup.add(goliMesh);

    this.umangPropGroup = propGroup;
    this.umangPacket = packetMesh;
    this.umangGoli = goliMesh;
    this.head.add(propGroup);
  }

  buildSharinganEyes() {
    if (!this.head || typeof THREE === 'undefined') return;
    const sharinganGroup = new THREE.Group();
    sharinganGroup.visible = false;

    let sharinganTex = null;
    if (typeof document !== 'undefined' && document.createElement && typeof THREE.CanvasTexture === 'function') {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      ctx.beginPath(); ctx.arc(64, 64, 58, 0, Math.PI * 2);
      const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
      grad.addColorStop(0, '#ff3556');
      grad.addColorStop(0.65, '#d60e2f');
      grad.addColorStop(1, '#4f0310');
      ctx.fillStyle = grad; ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = '#12060c'; ctx.stroke();
      ctx.fillStyle = '#0c050a';
      for (let i = 0; i < 3; i++) {
        ctx.save(); ctx.translate(64, 64); ctx.rotate((i * Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.bezierCurveTo(30, -22, 36, -46, 6, -54);
        ctx.bezierCurveTo(18, -30, 10, -14, 0, -8);
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(64, 64, 13, 0, Math.PI * 2); ctx.fillStyle = '#090409'; ctx.fill();
      ctx.beginPath(); ctx.arc(64, 64, 5, 0, Math.PI * 2); ctx.fillStyle = '#ff2a4d'; ctx.fill();
      sharinganTex = new THREE.CanvasTexture(c);
    }

    const irisGeo = typeof THREE.CircleGeometry === 'function'
      ? new THREE.CircleGeometry(0.048, 24)
      : new THREE.SphereGeometry(0.042, 8, 8);
    const irisMat = new THREE.MeshBasicMaterial({
      ...(sharinganTex ? { map: sharinganTex } : { color: 0xff1e42 }),
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xff2246,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const ringGeo = typeof THREE.RingGeometry === 'function'
      ? new THREE.RingGeometry(0.042, 0.068, 20)
      : new THREE.TorusGeometry(0.048, 0.012, 6, 16);

    const makeEye = (side) => {
      const eyeHolder = new THREE.Group();
      eyeHolder.position.set(side * 0.132, 0.052, 0.436);
      eyeHolder.rotation.y = side * 0.16;
      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.renderOrder = 3;
      const glow = new THREE.Mesh(ringGeo, glowMat);
      glow.position.z = 0.002;
      glow.renderOrder = 3;
      eyeHolder.add(iris, glow);
      return { eyeHolder, iris, glow };
    };

    const left = makeEye(-1);
    const right = makeEye(1);
    sharinganGroup.add(left.eyeHolder, right.eyeHolder);

    if (typeof THREE.PointLight === 'function') {
      const eyeLight = new THREE.PointLight(0xff1e42, 0, 5.8);
      eyeLight.position.set(0, 0.05, 0.72);
      sharinganGroup.add(eyeLight);
      this.eyeLight = eyeLight;
    }

    this.sharinganGroup = sharinganGroup;
    this.sharinganLeft = left.iris;
    this.sharinganRight = right.iris;
    this.sharinganGlowL = left.glow;
    this.sharinganGlowR = right.glow;
    this.sharinganIrisMat = irisMat;
    this.sharinganGlowMat = glowMat;
    if (typeof this.head.add === 'function') this.head.add(sharinganGroup);
  }

  getEyeWorldPositions() {
    const facing = this.currentFacing || (this.isPlayer1 ? 1 : -1);
    const rootX = this.root && this.root.position ? this.root.position.x : 0;
    const rootY = this.root && this.root.position ? this.root.position.y : 0;
    const fallback = () => ({
      center: new THREE.Vector3(rootX + facing * 0.22, rootY + 2.83, 0.35),
      left: new THREE.Vector3(rootX + facing * 0.22 - 0.08, rootY + 2.83, 0.38),
      right: new THREE.Vector3(rootX + facing * 0.22 + 0.08, rootY + 2.83, 0.32)
    });

    if (!this.head || typeof this.head.localToWorld !== 'function' || typeof THREE === 'undefined') {
      return fallback();
    }
    if (typeof this.head.updateWorldMatrix === 'function') {
      this.head.updateWorldMatrix(true, false);
    }
    if (this.hasSkinnedGlb && this.charId === 'itachi') {
      return {
        center: this.head.localToWorld(new THREE.Vector3(0, 0.131, 0.238)),
        left: this.head.localToWorld(new THREE.Vector3(-0.068, 0.131, 0.238)),
        right: this.head.localToWorld(new THREE.Vector3(0.068, 0.131, 0.238))
      };
    }
    return {
      center: this.head.localToWorld(new THREE.Vector3(0, 0.052, 0.44)),
      left: this.head.localToWorld(new THREE.Vector3(-0.132, 0.052, 0.44)),
      right: this.head.localToWorld(new THREE.Vector3(0.132, 0.052, 0.44))
    };
  }

  buildDizzyStars() {
    if (!this.head || typeof THREE === 'undefined') return;
    const starGroup = new THREE.Group();
    starGroup.position.set(0, this.charId === 'goku' ? 0.56 : 0.72, 0.05);
    starGroup.visible = false;

    const starMat = new THREE.MeshBasicMaterial({
      color: 0xffe047,
      side: THREE.DoubleSide
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide
    });

    for (let i = 0; i < 3; i++) {
      const holder = new THREE.Group();
      const angle = (i / 3) * Math.PI * 2;
      holder.position.set(Math.cos(angle) * 0.42, (i % 2) * 0.04, Math.sin(angle) * 0.42);

      const topCone = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.15, 4), starMat);
      topCone.position.y = 0.055;
      const botCone = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.15, 4), starMat);
      botCone.rotation.x = Math.PI;
      botCone.position.y = -0.055;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), coreMat);

      holder.add(topCone, botCone, dot);
      starGroup.add(holder);
    }

    this.dizzyStars = starGroup;
    if (typeof this.head.add === 'function') this.head.add(starGroup);
  }

  buildMegaBlaster() {
    if (!this.joints || !this.joints.rightElbow) return;

    // Stylized SFW anime/manga neon sticker-bomb weapon skin
    let skinTex = null;
    if (typeof document !== 'undefined' && document.createElement) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      const bgGrad = ctx.createLinearGradient(0, 0, 512, 256);
      bgGrad.addColorStop(0, '#1f0b38');
      bgGrad.addColorStop(0.5, '#6a11cb');
      bgGrad.addColorStop(1, '#ff2e93');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 512, 256);

      // Manga halftone dots
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      for (let x = 12; x < 512; x += 22) {
        for (let y = 12; y < 256; y += 22) {
          ctx.beginPath();
          ctx.arc(x, y, 4 + ((x + y) % 3), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Dynamic manga speed stripes
      ctx.fillStyle = '#00f2fe';
      ctx.beginPath();
      ctx.moveTo(0, 190); ctx.lineTo(512, 120); ctx.lineTo(512, 148); ctx.lineTo(0, 218);
      ctx.fill();

      ctx.fillStyle = '#ffdd59';
      ctx.beginPath();
      ctx.moveTo(0, 224); ctx.lineTo(512, 156); ctx.lineTo(512, 170); ctx.lineTo(0, 238);
      ctx.fill();

      // Anime emblem badges (stars, hearts, starbursts, katakana)
      const drawBadge = (cx, cy, r, fill, text) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = fill;
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const rad = i % 2 === 0 ? r : r * 0.65;
          const a = (i / 16) * Math.PI * 2;
          if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (text) {
          ctx.fillStyle = '#111';
          ctx.font = 'bold 26px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, 0, 2);
        }
        ctx.restore();
      };

      drawBadge(125, 88, 52, '#ff77c8', 'MEGA!');
      drawBadge(295, 78, 44, '#00f2fe', 'MAX');
      drawBadge(425, 92, 38, '#ffdd59', '★');

      // Cute anime spark eyes sticker (SFW arcade motif)
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(185, 130, 120, 74, 18) : ctx.rect(185, 130, 120, 74);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff2e93';
      ctx.beginPath(); ctx.arc(222, 165, 14, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(268, 165, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(226, 160, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(272, 160, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(245, 182, 9, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();

      skinTex = new THREE.CanvasTexture(canvas);
    }

    const blaster = new THREE.Group();
    // Anchor at hand center in rightElbow space; barrel points along -Y (world +Z when aimed forward)
    blaster.position.set(0, -0.52, 0.08);

    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: skinTex,
      roughness: 0.35,
      metalness: 0.35
    });
    const darkMetal = this.mat(0x1e272e, 0.4, 0.75);
    const neonPink = new THREE.MeshBasicMaterial({ color: 0xff2e93 });
    const neonCyan = new THREE.MeshBasicMaterial({ color: 0x00f2fe });

    // Pistol/Cannon Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.34), darkMetal);
    grip.position.set(0, 0.02, 0.02);
    blaster.add(grip);

    // Oversized Anime Mega Blaster Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.42), chassisMat);
    body.position.set(0, -0.35, 0.26);
    body.castShadow = true;
    blaster.add(body);

    // Top Cyber Rail & Scope Sight
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.85, 0.14), darkMetal);
    topRail.position.set(0, -0.32, 0.52);
    blaster.add(topRail);

    // Glowing Side Energy Coils
    [-0.21, 0.21].forEach((sideX) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.88, 0.1), neonCyan);
      strip.position.set(sideX, -0.36, 0.34);
      blaster.add(strip);
      const heartCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), neonPink);
      heartCore.position.set(sideX * 1.05, -0.15, 0.24);
      blaster.add(heartCore);
    });

    // Flared Plasma Muzzle & Core
    const barrelRing = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.2, 0.24, 16), darkMetal);
    barrelRing.position.set(0, -0.94, 0.26);
    blaster.add(barrelRing);

    const muzzleGlow = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 24), neonPink);
    muzzleGlow.rotation.x = Math.PI / 2;
    muzzleGlow.position.set(0, -1.06, 0.26);
    blaster.add(muzzleGlow);

    const muzzleCore = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), neonCyan);
    muzzleCore.position.set(0, -1.05, 0.26);
    blaster.add(muzzleCore);

    const muzzleAnchor = new THREE.Group();
    muzzleAnchor.position.set(0, -1.14, 0.26);
    blaster.add(muzzleAnchor);

    blaster.visible = false;
    this.joints.rightElbow.add(blaster);
    this.megaBlaster = blaster;
    this.blasterMuzzle = muzzleAnchor;
  }

  getBlasterMuzzleWorld() {
    if (this.blasterMuzzle && typeof this.blasterMuzzle.getWorldPosition === 'function' && typeof THREE !== 'undefined') {
      if (typeof this.blasterMuzzle.updateWorldMatrix === 'function') {
        this.blasterMuzzle.updateWorldMatrix(true, false);
      }
      return this.blasterMuzzle.getWorldPosition(new THREE.Vector3());
    }
    return null;
  }

  initSkeletonPlaceholders() {
    this.pelvis = new THREE.Group();
    this.pelvis.position.y = 1.45;
    this.modelGroup.add(this.pelvis);
    this.joints.pelvis = this.pelvis;

    this.torso = new THREE.Group();
    this.torso.position.y = 0.25;
    this.pelvis.add(this.torso);
    this.joints.torso = this.torso;

    this.neck = new THREE.Group();
    this.neck.position.y = 0.78;
    this.torso.add(this.neck);
    this.joints.neck = this.neck;

    this.head = new THREE.Group();
    this.head.position.y = 0.14;
    this.neck.add(this.head);
    this.joints.head = this.head;

    this.joints.leftShoulder = new THREE.Group();
    this.joints.rightShoulder = new THREE.Group();
    this.joints.leftElbow = new THREE.Group();
    this.joints.rightElbow = new THREE.Group();
    this.joints.leftHip = new THREE.Group();
    this.joints.rightHip = new THREE.Group();
    this.joints.leftKnee = new THREE.Group();
    this.joints.rightKnee = new THREE.Group();

    this.torso.add(this.joints.leftShoulder, this.joints.rightShoulder);
    this.joints.leftShoulder.add(this.joints.leftElbow);
    this.joints.rightShoulder.add(this.joints.rightElbow);
    this.pelvis.add(this.joints.leftHip, this.joints.rightHip);
    this.joints.leftHip.add(this.joints.leftKnee);
    this.joints.rightHip.add(this.joints.rightKnee);
  }

  // ===================================================================
  // LOAD ARTICULATED CUSTOM GLB MODEL (SKINNED OR STATIC RIG PARTS)
  // ===================================================================
  loadCustomGlb(modelPath) {
    if (!modelPath || typeof THREE === 'undefined' || typeof THREE.GLTFLoader !== 'function') return;
    const loader = new THREE.GLTFLoader();
    loader.load(modelPath, (gltf) => {
      if (!gltf || !gltf.scene || !this.pelvis) return;
      this.hasCustomGlb = true;

      const bonesByName = {};
      gltf.scene.traverse((obj) => {
        if (obj.isBone && obj.name) {
          bonesByName[obj.name] = obj;
          const stripped = obj.name.replace(/^mixamorig:?/i, '');
          if (stripped && !bonesByName[stripped]) bonesByName[stripped] = obj;
        }
      });

      // Skinned humanoid armature path (goku.glb, itachi.glb, candymal.glb, fuzan.glb, ubham.glb)
      if (bonesByName.Hips) {
        this.hasSkinnedGlb = true;
        this.pelvisRestOffset = (bonesByName.Hips.position && bonesByName.Hips.position.y > 0.5)
          ? (bonesByName.Hips.position.y - 1.45)
          : (this.charId === 'candymal' ? 0.03 : (this.charId === 'ubham' ? 0.02 : 0.17));
        if (this.pelvis && this.pelvis.parent) this.pelvis.parent.remove(this.pelvis);
        this.meshParts = [];
        this.gokuHairMat = null;

        this.pelvis = bonesByName.Hips;
        this.torso = bonesByName.Spine1 || bonesByName.Spine || bonesByName.Hips;
        this.neck = bonesByName.Neck || this.torso;
        this.head = bonesByName.Head || this.neck;
        this.joints.pelvis = this.pelvis;
        this.joints.torso = this.torso;
        this.joints.neck = this.neck;
        this.joints.head = this.head;
        this.joints.leftShoulder = bonesByName.LeftArm || bonesByName.LeftShoulder;
        this.joints.leftElbow = bonesByName.LeftForeArm;
        this.joints.leftHand = bonesByName.LeftHand || null;
        this.joints.rightShoulder = bonesByName.RightArm || bonesByName.RightShoulder;
        this.joints.rightElbow = bonesByName.RightForeArm;
        this.joints.rightHand = bonesByName.RightHand || null;
        this.joints.leftHip = bonesByName.LeftUpLeg;
        this.joints.leftKnee = bonesByName.LeftLeg;
        this.joints.rightHip = bonesByName.RightUpLeg;
        this.joints.rightKnee = bonesByName.RightLeg;
        this.gokuSashL = bonesByName.Sash_Tail_L || null;
        this.gokuSashR = bonesByName.Sash_Tail_R || null;
        this.gokuFingerBones = {
          left: bonesByName.LeftHandFingers || null,
          right: bonesByName.RightHandFingers || null
        };
        this.gokuHairBones = [
          'Hair_Crown_01', 'Hair_LeftUpper_02', 'Hair_LeftLower_03',
          'Hair_Right_04', 'Hair_Back_05', 'Hair_Bangs_06'
        ].map(n => bonesByName[n]).filter(Boolean);
        this.candyHoodieFlaps = [bonesByName.Hoodie_Flap_L, bonesByName.Hoodie_Flap_R].filter(Boolean);
        this.shilionJacketFlaps = [bonesByName.Jacket_Flap_L, bonesByName.Jacket_Flap_R].filter(Boolean);
        this.fuzanKurtaFlaps = [bonesByName.Kurta_Flap_L, bonesByName.Kurta_Flap_R].filter(Boolean);
        this.ubhamHaoriFlaps = [bonesByName.Haori_Flap_L, bonesByName.Haori_Flap_R].filter(Boolean);

        // Wire Itachi Uchiha cloak, sleeve flare, ponytail, headband tail & dual-seal finger bones
        this.itachiCloakSkirtBones = [
          { name: 'Cloak_Front_L', bone: bonesByName.Cloak_Front_L, xSign: 1, zSign: -1 },
          { name: 'Cloak_Front_R', bone: bonesByName.Cloak_Front_R, xSign: 1, zSign: 1 },
          { name: 'Cloak_Side_L', bone: bonesByName.Cloak_Side_L, xSign: 0.4, zSign: -1.35 },
          { name: 'Cloak_Side_R', bone: bonesByName.Cloak_Side_R, xSign: 0.4, zSign: 1.35 },
          { name: 'Cloak_Back_L', bone: bonesByName.Cloak_Back_L, xSign: -1.1, zSign: -0.75 },
          { name: 'Cloak_Back_R', bone: bonesByName.Cloak_Back_R, xSign: -1.1, zSign: 0.75 }
        ].filter(entry => !!entry.bone);
        this.itachiCollarBones = [bonesByName.Cloak_Collar_L, bonesByName.Cloak_Collar_R].filter(Boolean);
        this.itachiSleeveBones = {
          left: bonesByName.Sleeve_Flare_L || null,
          right: bonesByName.Sleeve_Flare_R || null
        };
        this.itachiPonytailBones = [
          bonesByName.Ponytail_Root,
          bonesByName.Ponytail_Mid,
          bonesByName.Ponytail_Tip
        ].filter(Boolean);
        this.itachiHeadbandTailBone = bonesByName.Headband_Tails || null;
        this.itachiSealBones = (bonesByName.LeftHandIndexMiddle || bonesByName.RightHandIndexMiddle) ? {
          leftIM: bonesByName.LeftHandIndexMiddle || null,
          leftRP: bonesByName.LeftHandRingPinky || null,
          leftThumb: bonesByName.LeftHandThumb || null,
          rightIM: bonesByName.RightHandIndexMiddle || null,
          rightRP: bonesByName.RightHandRingPinky || null,
          rightThumb: bonesByName.RightHandThumb || null
        } : null;

        if (this.charId === 'itachi' && this.sharinganGroup && this.head && typeof this.head.add === 'function') {
          const ch = this.sharinganGroup.children || [];
          if (ch[0]) {
            ch[0].position.set(-0.068, 0.131, 0.232);
            ch[0].rotation.y = -0.08;
            if (ch[0].scale && typeof ch[0].scale.setScalar === 'function') ch[0].scale.setScalar(0.46);
          }
          if (ch[1]) {
            ch[1].position.set(0.068, 0.131, 0.232);
            ch[1].rotation.y = 0.08;
            if (ch[1].scale && typeof ch[1].scale.setScalar === 'function') ch[1].scale.setScalar(0.46);
          }
          if (this.eyeLight && this.eyeLight.position) {
            this.eyeLight.position.set(0, 0.131, 0.29);
          }
          this.head.add(this.sharinganGroup);
        }

        if (this.dizzyStars && this.head && typeof this.head.add === 'function') {
          this.dizzyStars.position.set(0, (this.charId === 'itachi' || this.charId === 'candymal' || this.charId === 'fuzan' || this.charId === 'fuzan_avatar' || this.charId === 'ubham' || this.charId === 'shilion' || this.charId === 'raph' || this.charId === 'kabir' || this.charId === 'mala') ? 0.56 : 0.92, 0.05);
          this.head.add(this.dizzyStars);
        }
        this.attachFettaHeadVFX();
        if (this.kabirHeartGroup && (this.joints.rightHand || this.joints.rightElbow)) {
          this.kabirHeartGroup.position.set(0.0, -0.14, 0.16);
          this.kabirHeartGroup.rotation.set(0.18, 0, 0);
          if (this.kabirHeartGroup.scale && typeof this.kabirHeartGroup.scale.setScalar === 'function') {
            this.kabirHeartGroup.scale.setScalar(1.48);
          }
          (this.joints.rightHand || this.joints.rightElbow).add(this.kabirHeartGroup);
        }
        if (this.malaTailFanGroup && this.torso && typeof this.torso.add === 'function') {
          this.malaTailFanGroup.position.set(0, 0.28, -0.24);
          this.torso.add(this.malaTailFanGroup);
        }
        if (this.malaCrestCrown && this.head && typeof this.head.add === 'function') {
          this.malaCrestCrown.position.set(0, 0.42, 0.02);
          this.head.add(this.malaCrestCrown);
        }
        if (this.malaWingL && this.joints.leftShoulder && typeof this.joints.leftShoulder.add === 'function') {
          this.malaWingL.position.set(-0.08, -0.18, -0.06);
          this.joints.leftShoulder.add(this.malaWingL);
        }
        if (this.malaWingR && this.joints.rightShoulder && typeof this.joints.rightShoulder.add === 'function') {
          this.malaWingR.position.set(0.08, -0.18, -0.06);
          this.joints.rightShoulder.add(this.malaWingR);
        }
        if (this.malaWhistleFX && this.head && typeof this.head.add === 'function') {
          this.malaWhistleFX.position.set(0.02, 0.02, 0.24);
          this.head.add(this.malaWhistleFX);
        }
        if (this.raphShakerGroup && (this.joints.rightHand || this.joints.rightElbow)) {
          this.raphShakerGroup.position.set(0.0, -0.10, 0.18);
          this.raphShakerGroup.rotation.set(0.28, 0, -0.12);
          if (this.raphShakerGroup.scale && typeof this.raphShakerGroup.scale.setScalar === 'function') {
            this.raphShakerGroup.scale.setScalar(1.48);
          }
          (this.joints.rightHand || this.joints.rightElbow).add(this.raphShakerGroup);
        }
        if (this.shilionDietCokeGroup && (this.joints.rightHand || this.joints.rightElbow)) {
          this.shilionDietCokeGroup.position.set(0, -0.075, 0.075);
          this.shilionDietCokeGroup.rotation.set(Math.PI * 0.42, 0.15, 0);
          (this.joints.rightHand || this.joints.rightElbow).add(this.shilionDietCokeGroup);
        }
        if (this.shilionRageGroup && this.head && typeof this.head.add === 'function') {
          this.shilionRageGroup.position.set(0.18, 0.34, 0.18);
          this.head.add(this.shilionRageGroup);
        }
        if (this.shilionWhistleGroup && this.head && typeof this.head.add === 'function') {
          this.shilionWhistleGroup.position.set(0.03, 0.02, 0.25);
          this.head.add(this.shilionWhistleGroup);
        }
        if (this.umangPropGroup && this.head && typeof this.head.add === 'function') {
          this.umangPropGroup.position.set(0, 0.05, 0.04);
          this.head.add(this.umangPropGroup);
        }
        if (this.fuzanCigGroup && this.head && typeof this.head.add === 'function') {
          this.fuzanCigGroup.position.set(0.035, 0.005, 0.215);
          this.head.add(this.fuzanCigGroup);
        }
        if (this.fuzanHangerL && (this.joints.leftHand || this.joints.leftElbow)) {
          this.fuzanHangerL.position.set(0, -0.09, 0.16);
          this.fuzanHangerL.rotation.set(0.12, 0, -0.32);
          (this.joints.leftHand || this.joints.leftElbow).add(this.fuzanHangerL);
        }
        if (this.fuzanHangerR && (this.joints.rightHand || this.joints.rightElbow)) {
          this.fuzanHangerR.position.set(0, -0.09, 0.16);
          this.fuzanHangerR.rotation.set(0.12, 0, 0.32);
          (this.joints.rightHand || this.joints.rightElbow).add(this.fuzanHangerR);
        }
        if (this.ubhamRifleGroup && (this.joints.rightHand || this.joints.rightElbow)) {
          this.ubhamRifleGroup.position.set(-0.04, -0.08, 0.11);
          this.ubhamRifleGroup.rotation.set(Math.PI / 2, 0, 0);
          (this.joints.rightHand || this.joints.rightElbow).add(this.ubhamRifleGroup);
        }
        if (this.ubhamPhoneGroup && (this.joints.rightHand || this.joints.rightElbow)) {
          this.ubhamPhoneGroup.position.set(0, -0.07, 0.08);
          this.ubhamPhoneGroup.rotation.set(Math.PI / 2, 0, 0);
          (this.joints.rightHand || this.joints.rightElbow).add(this.ubhamPhoneGroup);
        }

        this.morphTargetMeshes = [];
        this.ubhamMeshThemeSlots = [];
        gltf.scene.traverse((child) => {
          if (!child.isMesh) return;
          child.frustumCulled = false;
          child.castShadow = true;
          child.receiveShadow = true;
          child.material = this.createPbrMaterialFromSource(child.name, child.material, !!child.isSkinnedMesh);
          if ((child.name || '').toLowerCase().includes('hair')) {
            this.gokuHairMat = child.material;
          }
          if (this.charId === 'ubham' && child.material) {
            const mName = child.name || '';
            if (mName === 'Ubham_Haori_Cloth' || mName === 'Ubham_Hair' || mName === 'Ubham_Cargo_Pants' || mName === 'Ubham_Sneakers') {
              this.ubhamMeshThemeSlots.push({
                name: mName,
                material: child.material,
                origColor: child.material.color && typeof child.material.color.getHex === 'function' ? child.material.color.getHex() : 0xffffff
              });
            }
          }
          if (child.morphTargetDictionary && child.morphTargetInfluences) {
            this.morphTargetMeshes.push(child);
          }
          this.meshParts.push(child);
        });
        this._fettaSavedMats = null;

        this.modelGroup.add(gltf.scene);
        if (this.charId === 'fuzan') {
          this.defaultRig = {
            root: gltf.scene,
            pelvis: this.pelvis,
            torso: this.torso,
            neck: this.neck,
            head: this.head,
            joints: { ...this.joints },
            kurtaFlaps: this.fuzanKurtaFlaps,
            cigGroup: this.fuzanCigGroup,
            cigEmberGlow: this.fuzanCigEmberGlow,
            cigSmoke: this.fuzanCigSmoke,
            hangerL: this.fuzanHangerL,
            hangerR: this.fuzanHangerR
          };
        }
        return;
      }

      // Legacy separate-part GLB fallback
      this.pelvisRestOffset = 0.29;

      // Remove procedural placeholder meshes + flat faceDisc while keeping joint hierarchy intact
      this.meshParts.forEach((m) => {
        if (m && m.parent) m.parent.remove(m);
      });
      this.meshParts = [];
      if (this.faceDisc && this.faceDisc.parent) {
        this.faceDisc.parent.remove(this.faceDisc);
        this.faceDisc = null;
      }

      // Align joint pivots exactly with articulated goku.glb part origins
      this.pelvis.position.set(0, 1.74, 0);
      this.torso.position.set(0, 0.134, 0);
      this.neck.position.set(0, 0.656, 0);
      this.head.position.set(0, 0, 0);
      this.joints.leftShoulder.position.set(-0.418, 0.485, 0);
      this.joints.leftElbow.position.set(-0.1, -0.368, 0);
      this.joints.rightShoulder.position.set(0.418, 0.485, 0);
      this.joints.rightElbow.position.set(0.1, -0.368, 0);
      this.joints.leftHip.position.set(-0.251, -0.251, 0);
      this.joints.leftKnee.position.set(-0.067, -0.636, 0);
      this.joints.rightHip.position.set(0.251, -0.251, 0);
      this.joints.rightKnee.position.set(0.067, -0.636, 0);

      if (this.dizzyStars) {
        this.dizzyStars.position.set(0, 0.94, 0.05);
      }

      const jointMap = {
        pelvis: this.pelvis,
        torso: this.torso,
        head: this.head,
        head_hair: this.head,
        leftShoulder: this.joints.leftShoulder,
        leftElbow: this.joints.leftElbow,
        rightShoulder: this.joints.rightShoulder,
        rightElbow: this.joints.rightElbow,
        leftHip: this.joints.leftHip,
        leftKnee: this.joints.leftKnee,
        rightHip: this.joints.rightHip,
        rightKnee: this.joints.rightKnee
      };

      const attachQueue = [];
      gltf.scene.traverse((child) => {
        if (child.isMesh && jointMap[child.name]) {
          attachQueue.push({ mesh: child, parentJoint: jointMap[child.name], partName: child.name });
        }
      });

      if (attachQueue.length === 0) {
        gltf.scene.traverse((child) => {
          if (!child.isMesh) return;
          child.frustumCulled = false;
          child.castShadow = true;
          child.receiveShadow = true;
          child.material = this.createPbrMaterialFromSource(child.name, child.material, false);
          this.meshParts.push(child);
        });
        this.modelGroup.add(gltf.scene);
        return;
      }

      attachQueue.forEach(({ mesh, parentJoint, partName }) => {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.position.set(0, 0, 0);
        mesh.rotation.set(0, 0, 0);
        mesh.scale.set(1, 1, 1);
        if (mesh.material) {
          mesh.material = mesh.material.clone();
          if (partName === 'head_hair') {
            this.gokuHairMat = mesh.material;
          }
        }
        parentJoint.add(mesh);
        this.meshParts.push(mesh);
      });

      // Add subtle inner joint spheres inside elbows, shoulders, hips, and knees
      const skinFiller = this.mat(0xe8af8c, 0.65, 0.04);
      const giFiller = this.mat(0xec5a10, 0.72, 0.04);
      [this.joints.leftElbow, this.joints.rightElbow].forEach((j) => {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skinFiller);
        j.add(cap);
        this.meshParts.push(cap);
      });
      [this.joints.leftShoulder, this.joints.rightShoulder].forEach((j) => {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), giFiller);
        j.add(cap);
        this.meshParts.push(cap);
      });
      [this.joints.leftHip, this.joints.rightHip, this.joints.leftKnee, this.joints.rightKnee].forEach((j) => {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), giFiller);
        j.add(cap);
        this.meshParts.push(cap);
      });
    }, undefined, (err) => {
      console.error('GLB failed to load:', modelPath, err);
    });
  }

  /**
   * Preloads the Imposter Brahmin transformation GLB (bald photo face, bare torso,
   * white Janeu cord, Rudraksha mala, cream-yellow Dhoti) sharing the 25-bone rig.
   */
  loadBrahminFormGlb(modelPath) {
    if (typeof THREE === 'undefined' || typeof THREE.GLTFLoader !== 'function') return;
    const loader = new THREE.GLTFLoader();
    loader.load(modelPath, (gltf) => {
      if (!gltf || !gltf.scene) return;
      const bonesByName = {};
      gltf.scene.traverse((obj) => {
        if (obj.isBone && obj.name) bonesByName[obj.name] = obj;
      });
      if (!bonesByName.Hips) return;

      gltf.scene.traverse((child) => {
        if (!child.isMesh) return;
        child.frustumCulled = false;
        child.castShadow = true;
        child.receiveShadow = true;
        child.material = this.createPbrMaterialFromSource(child.name, child.material, !!child.isSkinnedMesh);
        this.meshParts.push(child);
      });

      const rig = {
        root: gltf.scene,
        pelvis: bonesByName.Hips,
        torso: bonesByName.Spine1 || bonesByName.Spine || bonesByName.Hips,
        neck: bonesByName.Neck || bonesByName.Spine1 || bonesByName.Hips,
        head: bonesByName.Head || bonesByName.Neck || bonesByName.Hips,
        joints: {
          pelvis: bonesByName.Hips,
          torso: bonesByName.Spine1 || bonesByName.Spine || bonesByName.Hips,
          neck: bonesByName.Neck || bonesByName.Spine1 || bonesByName.Hips,
          head: bonesByName.Head || bonesByName.Neck || bonesByName.Hips,
          leftShoulder: bonesByName.LeftArm || bonesByName.LeftShoulder,
          leftElbow: bonesByName.LeftForeArm,
          leftHand: bonesByName.LeftHand || null,
          rightShoulder: bonesByName.RightArm || bonesByName.RightShoulder,
          rightElbow: bonesByName.RightForeArm,
          rightHand: bonesByName.RightHand || null,
          leftHip: bonesByName.LeftUpLeg,
          leftKnee: bonesByName.LeftLeg,
          rightHip: bonesByName.RightUpLeg,
          rightKnee: bonesByName.RightLeg
        },
        kurtaFlaps: [bonesByName.Kurta_Flap_L, bonesByName.Kurta_Flap_R].filter(Boolean)
      };
      this.attachImposterPropsToRig(rig);
      gltf.scene.visible = false;
      this.modelGroup.add(gltf.scene);
      this.brahminRig = rig;
    }, undefined, (err) => {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('Brahmin GLB load skipped:', modelPath, err);
      }
    });
  }

  // ===================================================================
  // BUILD FULL 3D HUMANOID BODY & CLOTHING HIERARCHY
  // ===================================================================
  buildHumanoidBody() {
    const cfg = this.config.body || {};
    // Palette selection with rich, saturated tones
    let skinCol = 0xf5c6a5; // Realistic warm brawler skin tone
    let clothCol1 = 0xe67e22; // Kurta / Shirt primary
    let clothCol2 = 0xdcdde1; // Pajama / Pants secondary
    let shoeCol = 0x2c3e50;  // Leather shoes / sandals
    let hairCol = 0x2c3e50;  // Dark hair

    if (this.charId === 'detective') {
      clothCol1 = 0x1e3799; // Navy blue trench coat
      clothCol2 = 0x718093; // Charcoal tailored slacks
      shoeCol = 0x192a56;   // Polished Oxford shoes
      hairCol = 0x2f3640;   // Dark hair
    } else if (this.charId === 'wizard') {
      clothCol1 = 0x4834d4; // Arcane purple-blue velvet robe
      clothCol2 = 0xf5f6fa; // Pure white silk dhoti
      shoeCol = 0x30336b;
      hairCol = 0xffffff;   // White hair and beard
    } else if (this.charId === 'explorer') {
      clothCol1 = 0xd35400; // Deep safari ochre vest
      clothCol2 = 0x57606f; // Olive cargo pants
      shoeCol = 0x4a3424;   // Leather hiking boots
      hairCol = 0x3d2714;
    } else if (this.charId === 'golem') {
      clothCol1 = 0x2f3542; // Volcanic basalt plate
      clothCol2 = 0xeb4d4b; // Molten lava wraps
      shoeCol = 0x1e272e;
      hairCol = 0xff4757;   // Molten magma crest
    } else if (this.charId === 'goku') {
      skinCol = 0xd99262; clothCol1 = 0xe85000; clothCol2 = 0xe85000; shoeCol = 0x162e61; hairCol = 0x101014;
    } else if (this.charId === 'itachi') {
      skinCol = 0xf3cab2; clothCol1 = 0x17171f; clothCol2 = 0x24242f; shoeCol = 0x14141c; hairCol = 0x15141b;
    } else if (this.charId === 'candymal') {
      skinCol = 0xcc9872; clothCol1 = 0x283447; clothCol2 = 0x576049; shoeCol = 0x2d3b55; hairCol = 0x1e1714;
    } else if (this.charId === 'fuzan') {
      skinCol = 0xa46c4a; clothCol1 = 0x243963; clothCol2 = 0x344662; shoeCol = 0x6e472b; hairCol = 0x201814;
    }

    const isGoku = this.charId === 'goku';
    const fabricNormal = isGoku ? this.getFabricMicroNormalMap() : null;
    const skinMat = isGoku
      ? this.mat(skinCol, 0.45, 0.0, { clearcoat: 0.15, clearcoatRoughness: 0.4 })
      : this.mat(skinCol, 0.56, 0.04);
    const coatTex = this.charId === 'itachi' ? this.getAkatsukiCoatTex() : null;
    const shirtMat = coatTex && typeof THREE.MeshStandardMaterial === 'function'
      ? new THREE.MeshStandardMaterial({ map: coatTex, roughness: 0.68, metalness: 0.04 })
      : this.mat(clothCol1, isGoku ? 0.85 : 0.62, 0.0, fabricNormal ? { normalMap: fabricNormal } : {});
    const pantsMat = this.mat(clothCol2, isGoku ? 0.85 : 0.65, 0.0, fabricNormal ? { normalMap: fabricNormal } : {});
    const shoeMat = this.mat(shoeCol, isGoku ? 0.55 : 0.45, isGoku ? 0.05 : 0.16);
    const hairMat = this.mat(
      hairCol,
      isGoku ? 0.6 : 0.72,
      isGoku ? 0.04 : 0.06,
      isGoku ? { alphaTest: 0.5, transparent: false, side: typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2 } : {}
    );
    this.baseHairCol = hairCol;
    this.hairMat = hairMat;

    // 1. Pelvis / Hips (Goku uses 7.5-head athletic waist; all other fighters keep their own build)
    this.pelvis = new THREE.Group();
    this.pelvis.position.y = isGoku ? 1.75 : 1.45;
    this.modelGroup.add(this.pelvis);
    this.joints.pelvis = this.pelvis;

    const pelvisGeo = isGoku
      ? this.latheGeo([[0.23, -0.22], [0.295, -0.07], [0.285, 0.08], [0.245, 0.17]], 18)
      : this.latheGeo([[0.34, -0.2], [0.43, -0.1], [0.44, 0.06], [0.39, 0.19]], 18);
    this.addOutlinedMesh(this.pelvis, pelvisGeo, pantsMat, isGoku ? 1.045 : 0, (m) => {
      m.scale.set(1.06, 1.0, isGoku ? 0.72 : 0.78);
    });

    if (this.charId === 'goku') {
      const obiMat = this.mat(0x162e61, 0.62, 0.05);
      // Lower orange Gi tunic skirt hem bridging waist belt over hips with zero hip-crease gap
      this.addOutlinedMesh(this.pelvis, new THREE.CylinderGeometry(0.255, 0.308, 0.25, 18), pantsMat, 1.042, (hem) => {
        hem.position.y = 0.02;
        hem.scale.set(1.07, 1.0, 0.73);
      });
      // Bunched tied obi belt + center-left knot + swaying cloth sash tails
      this.addOutlinedMesh(this.pelvis, new THREE.TorusGeometry(0.258, 0.052, 8, 22), obiMat, 1.05, (m) => {
        m.rotation.x = Math.PI / 2;
        m.position.y = 0.145;
        m.scale.set(1.09, 0.76, 1.15);
      });
      this.addOutlinedMesh(this.pelvis, new THREE.SphereGeometry(0.066, 10, 8), obiMat, 1.06, (m) => {
        m.position.set(-0.1, 0.145, 0.215);
      });
      const makeSashTail = (len, xOff, zRot) => {
        const pivot = new THREE.Group();
        pivot.position.set(-0.1 + xOff, 0.12, 0.225);
        this.addOutlinedMesh(pivot, new THREE.BoxGeometry(0.064, len, 0.022), obiMat, 1.06, (r) => {
          r.position.y = -len * 0.5;
          r.rotation.z = zRot;
        });
        this.pelvis.add(pivot);
        return pivot;
      };
      this.gokuSashL = makeSashTail(0.46, -0.028, 0.14);
      this.gokuSashR = makeSashTail(0.4, 0.032, -0.12);
    } else if (this.charId === 'itachi') {
      // Draped Akatsuki coat skirt shell with open front slit wrapping smoothly around thighs
      this.itachiCoatFlaps = [];
      const skirtPivot = new THREE.Group();
      skirtPivot.position.set(0, 0.12, 0);
      const skirtGeo = new THREE.CylinderGeometry(0.41, 0.54, 0.64, 18, 1, true, Math.PI * 0.18, Math.PI * 1.64);
      const skirtMat = shirtMat.clone ? shirtMat.clone() : shirtMat;
      if (skirtMat) skirtMat.side = THREE.DoubleSide;
      const skirt = new THREE.Mesh(skirtGeo, skirtMat);
      skirt.position.y = -0.32;
      skirt.scale.set(1.06, 1.0, 0.82);
      skirt.castShadow = true;
      skirtPivot.add(skirt);
      this.pelvis.add(skirtPivot);
      this.meshParts.push(skirt);
      this.itachiCoatFlaps.push(skirtPivot);
    }

    // 2. Contoured Athletic Torso & Chest
    this.torso = new THREE.Group();
    this.torso.position.y = isGoku ? 0.16 : 0.2;
    this.pelvis.add(this.torso);
    this.joints.torso = this.torso;

    const torsoGeo = isGoku
      ? this.latheGeo([[0.235, 0.0], [0.275, 0.26], [0.39, 0.62], [0.42, 0.82], [0.24, 0.95]], 18)
      : this.latheGeo([[0.37, 0.0], [0.4, 0.22], [0.49, 0.54], [0.52, 0.76], [0.34, 0.89]], 18);
    this.addOutlinedMesh(this.torso, torsoGeo, shirtMat, isGoku ? 1.038 : 0, (m) => {
      m.scale.set(isGoku ? 1.12 : 1.08, 1.0, isGoku ? 0.68 : 0.76);
    });

    if (this.charId === 'goku') {
      const navyMat = this.mat(0x162e61, 0.62, 0.05);
      // Sculpted collarbone & deep navy undershirt framed cleanly by V-lapels + crisp V-fold creases
      this.addOutlinedMesh(this.torso, new THREE.SphereGeometry(0.155, 14, 12), skinMat, 0, (m) => {
        m.position.set(0, 0.87, 0.065);
        m.scale.set(0.95, 0.36, 0.44);
      });
      this.addOutlinedMesh(this.torso, new THREE.CylinderGeometry(0.205, 0.14, 0.32, 14), navyMat, 1.025, (m) => {
        m.position.set(0, 0.69, 0.105);
        m.scale.set(1.02, 1.0, 0.6);
      });
      for (const side of [-1, 1]) {
        this.addOutlinedMesh(this.torso, new THREE.BoxGeometry(0.135, 0.52, 0.07), this.mat(0xe85000, 0.6, 0.04), 1.04, (lapel) => {
          lapel.position.set(side * 0.116, 0.56, 0.208);
          lapel.rotation.z = side * 0.4;
        });
        // Subtle diagonal V-fold drapery ridges on lower chest
        this.addOutlinedMesh(this.torso, new THREE.BoxGeometry(0.032, 0.34, 0.024), this.mat(0xc84000, 0.65, 0.04), 0, (fold) => {
          fold.position.set(side * 0.13, 0.28, 0.22);
          fold.rotation.z = side * 0.36;
        });
      }
      if (typeof THREE.CircleGeometry === 'function') {
        const backTex = this.getKanjiCrestTex(false);
        const frontTex = this.getKanjiCrestTex(true);
        if (backTex) {
          const backBadge = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshBasicMaterial({ map: backTex }));
          backBadge.position.set(0, 0.58, -0.285);
          backBadge.rotation.y = Math.PI;
          this.torso.add(backBadge);
          this.meshParts.push(backBadge);
        }
        if (frontTex) {
          const frontBadge = new THREE.Mesh(new THREE.CircleGeometry(0.07, 16), new THREE.MeshBasicMaterial({ map: frontTex }));
          frontBadge.position.set(-0.18, 0.66, 0.245);
          frontBadge.rotation.y = -0.32;
          this.torso.add(frontBadge);
          this.meshParts.push(frontBadge);
        }
      }
    } else if (this.charId === 'itachi') {
      // High flared Akatsuki collar (black exterior + crimson inside lining)
      const collarOut = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.33, 0.28, 16, 1, true), shirtMat);
      collarOut.position.y = 0.94;
      const collarIn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.355, 0.315, 0.27, 16, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x9e1928, roughness: 0.65, side: THREE.DoubleSide })
      );
      collarIn.position.y = 0.94;
      this.torso.add(collarOut, collarIn);
      this.meshParts.push(collarOut, collarIn);
    } else {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.12, 14), shirtMat);
      collar.position.y = 0.85;
      collar.castShadow = true;
      this.torso.add(collar);
      this.meshParts.push(collar);
    }

    // 3. Neck & Sculpted 3D Head
    this.neck = new THREE.Group();
    this.neck.position.y = isGoku ? 0.92 : 0.88;
    this.torso.add(this.neck);
    this.joints.neck = this.neck;

    this.addOutlinedMesh(
      this.neck,
      new THREE.CylinderGeometry(isGoku ? 0.095 : 0.155, isGoku ? 0.115 : 0.185, isGoku ? 0.18 : 0.24, 12),
      skinMat,
      isGoku ? 1.05 : 0,
      (m) => { m.position.y = isGoku ? 0.09 : 0.11; }
    );

    this.head = new THREE.Group();
    this.head.position.y = isGoku ? 0.18 : 0.25;
    this.neck.add(this.head);
    this.joints.head = this.head;

    const isItachi = this.charId === 'itachi';
    const isAnimeHead = isGoku || isItachi;
    this.addOutlinedMesh(
      this.head,
      new THREE.SphereGeometry(isGoku ? 0.235 : (isItachi ? 0.4 : 0.44), 24, 20),
      skinMat,
      isGoku ? 1.045 : 0,
      (m) => {
        m.scale.set(
          isGoku ? 0.9 : (isItachi ? 0.94 : 1.0),
          isGoku ? 1.02 : (isItachi ? 1.06 : 1.15),
          isGoku ? 0.98 : (isItachi ? 1.0 : 1.05)
        );
      }
    );

    if (isGoku) {
      // Sharp V-tapered anime jawline & chin + proportioned 7.5-head ears for Goku
      this.addOutlinedMesh(this.head, new THREE.SphereGeometry(0.155, 16, 12), skinMat, 1.045, (jaw) => {
        jaw.position.set(0, -0.115, 0.055);
        jaw.scale.set(0.76, 0.86, 0.88);
      });
      for (const side of [-1, 1]) {
        this.addOutlinedMesh(this.head, new THREE.SphereGeometry(0.052, 10, 8), skinMat, 1.04, (ear) => {
          ear.position.set(side * 0.22, -0.01, -0.01);
          ear.scale.set(0.42, 0.96, 0.64);
        });
      }
    } else if (isItachi) {
      // Sculpted Uchiha jawline & chin + ears on Itachi's own build
      const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), skinMat);
      jaw.position.set(0, -0.18, 0.08);
      jaw.scale.set(0.84, 0.88, 0.92);
      this.head.add(jaw);
      this.meshParts.push(jaw);
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skinMat);
        ear.position.set(side * 0.37, 0.0, 0.0);
        ear.scale.set(0.45, 0.95, 0.65);
        this.head.add(ear);
        this.meshParts.push(ear);
      }
    }

    // Photo-texture face disc for the original 4 arcade characters
    if (this.config.avatar && !isAnimeHead) {
      const texLoader = new THREE.TextureLoader();
      texLoader.load(this.config.avatar, (tex) => {
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        const faceMat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        });
        const faceDisc = new THREE.Mesh(new THREE.CircleGeometry(0.38, 32), faceMat);
        faceDisc.position.set(0, 0.05, 0.47);
        this.faceDisc = faceDisc;
        this.head.add(faceDisc);
      });
    }

    // Character-Specific 3D Hats, Hair & Accessories
    if (this.charId === 'detective') {
      // Fedora Hat
      const fedoraGroup = new THREE.Group();
      fedoraGroup.position.set(0, 0.38, 0);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.04, 16), this.mat(0x2f3640, 0.8, 0.1));
      brim.rotation.x = 0.08;
      fedoraGroup.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.35, 14), this.mat(0x2f3640, 0.8, 0.1));
      crown.position.set(0, 0.18, 0);
      crown.scale.set(1.0, 1.0, 1.15);
      fedoraGroup.add(crown);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.08, 14), this.mat(0x00d2d3, 0.5, 0.2));
      band.position.set(0, 0.08, 0);
      fedoraGroup.add(band);
      this.head.add(fedoraGroup);
      this.meshParts.push(brim, crown, band);
    } else if (this.charId === 'wizard') {
      // Pointed Wizard Hat
      const hatGroup = new THREE.Group();
      hatGroup.position.set(0, 0.36, 0);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.04, 16), this.mat(0x1e272e, 0.75, 0.1));
      hatGroup.add(brim);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.85, 14), this.mat(0x3742fa, 0.75, 0.1));
      cone.position.set(0, 0.42, -0.05);
      cone.rotation.x = -0.12;
      hatGroup.add(cone);
      this.head.add(hatGroup);
      this.meshParts.push(brim, cone);

      // Flowing 3D White Beard
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 10), this.mat(0xf1f2f6, 0.9, 0.05));
      beard.rotation.x = Math.PI - 0.2;
      beard.position.set(0, -0.32, 0.28);
      this.head.add(beard);
      this.meshParts.push(beard);
    } else if (this.charId === 'explorer') {
      // Safari Sun Hat
      const hatGroup = new THREE.Group();
      hatGroup.position.set(0, 0.36, 0);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.04, 16), this.mat(0xf39c12, 0.75, 0.1));
      hatGroup.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.3, 14), this.mat(0xe67e22, 0.75, 0.1));
      crown.position.set(0, 0.16, 0);
      hatGroup.add(crown);
      this.head.add(hatGroup);
      this.meshParts.push(brim, crown);
    } else if (this.charId === 'golem') {
      // Magma Horn Crest
      const horn1 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 8), this.mat(0xeb2f06, 0.6, 0.2));
      horn1.position.set(0.28, 0.48, 0.1);
      horn1.rotation.z = -0.35;
      const horn2 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 8), this.mat(0xeb2f06, 0.6, 0.2));
      horn2.position.set(-0.28, 0.48, 0.1);
      horn2.rotation.z = 0.35;
      this.head.add(horn1, horn2);
      this.meshParts.push(horn1, horn2);
    } else if (this.charId === 'goku') {
      // Integrated scalp dome + sculpted curved volumetric hair clusters + 4 prominent front bangs
      this.addOutlinedMesh(this.head, new THREE.SphereGeometry(0.242, 16, 12), hairMat, 1.04, (c) => {
        c.position.set(0, 0.085, -0.03);
        c.scale.set(0.98, 0.85, 1.0);
      });

      const gokuClusters = [
        // Broad layered Saiyan crown: long curved left wings, upright peak & flaring right/nape clusters
        { p: [-0.07, 0.19, -0.02], r: [0.06, 0.0, 0.68], geo: this.curvedHairGeo(0.58, 0.13, 0.07, 0.22, -0.05) },
        { p: [-0.14, 0.13, -0.03], r: [0.08, 0.0, 1.02], geo: this.curvedHairGeo(0.52, 0.118, 0.066, 0.2, -0.04) },
        { p: [-0.16, 0.05, -0.04], r: [0.05, 0.0, 1.34], geo: this.curvedHairGeo(0.4, 0.098, 0.056, 0.14, -0.03) },
        // Center crown peak curving toward right-back
        { p: [0.02, 0.22, -0.04], r: [-0.12, 0.0, 0.16], geo: this.curvedHairGeo(0.54, 0.125, 0.068, 0.15, -0.08) },
        // Flaring right-side spiky silhouette
        { p: [0.11, 0.17, -0.02], r: [0.06, 0.0, -0.68], geo: this.curvedHairGeo(0.48, 0.11, 0.06, -0.16, -0.04) },
        { p: [0.16, 0.09, -0.03], r: [0.06, 0.0, -1.08], geo: this.curvedHairGeo(0.44, 0.1, 0.055, -0.14, -0.03) },
        { p: [0.16, 0.01, -0.04], r: [0.08, 0.0, -1.36], geo: this.curvedHairGeo(0.36, 0.088, 0.05, -0.1, -0.02) },
        // Rear & nape hair clusters behind ears
        { p: [-0.09, 0.06, -0.18], r: [-0.78, 0.0, 0.34], geo: this.curvedHairGeo(0.42, 0.11, 0.06, 0.08, -0.14) },
        { p: [0.09, 0.05, -0.18], r: [-0.8, 0.0, -0.32], geo: this.curvedHairGeo(0.4, 0.105, 0.058, -0.08, -0.14) },
        // 4 crisp forehead bangs stopping neatly above brow ridge so fierce eyes stay unobstructed
        { p: [-0.085, 0.195, 0.145], r: [2.04, 0.0, 0.34], geo: this.curvedHairGeo(0.15, 0.046, 0.026, 0.035, 0.03) },
        { p: [-0.025, 0.21, 0.165], r: [1.98, 0.0, 0.12], geo: this.curvedHairGeo(0.165, 0.048, 0.028, 0.02, 0.035) },
        { p: [0.035, 0.21, 0.165], r: [1.98, 0.0, -0.12], geo: this.curvedHairGeo(0.16, 0.046, 0.026, -0.02, 0.035) },
        { p: [0.09, 0.19, 0.14], r: [2.06, 0.0, -0.36], geo: this.curvedHairGeo(0.14, 0.042, 0.024, -0.035, 0.03) }
      ];
      gokuClusters.forEach((cfg) => {
        this.addOutlinedMesh(this.head, cfg.geo, hairMat, 1.045, (m) => {
          m.position.set(cfg.p[0], cfg.p[1], cfg.p[2]);
          m.rotation.set(cfg.r[0], cfg.r[1], cfg.r[2]);
        });
      });
      this.addStylizedFace(skinMat);
    } else if (this.charId === 'itachi') {
      const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.415, 16, 12), hairMat);
      hairCap.position.set(0, 0.13, -0.06);
      hairCap.scale.set(1.0, 0.88, 0.98);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.405, 0.41, 0.15, 18), this.mat(0x2e2e38, 0.55, 0.2));
      band.position.set(0, 0.26, 0.01);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.125, 0.05), this.mat(0x9ca3af, 0.35, 0.65));
      plate.position.set(0, 0.26, 0.415);
      // Crossed-out Konoha slash across metal headband plate
      const slash = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.015), this.mat(0x18181f, 0.5, 0.4));
      slash.position.set(0, 0.26, 0.442);
      slash.rotation.z = 0.22;

      // Signature cheek-framing dark hair locks (both sides) + low back ponytail
      for (const side of [-1, 1]) {
        const lock = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.56, 7), hairMat);
        lock.position.set(side * 0.29, -0.04, 0.27);
        lock.rotation.x = Math.PI - 0.14;
        lock.rotation.z = side * 0.08;
        this.head.add(lock);
        this.meshParts.push(lock);
      }
      const ponytail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 8), hairMat);
      ponytail.position.set(0, -0.14, -0.38);
      ponytail.rotation.x = Math.PI + 0.35;
      this.head.add(hairCap, band, plate, slash, ponytail);
      this.meshParts.push(hairCap, band, plate, slash, ponytail);
      this.addStylizedFace(skinMat);
    } else {
      const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 14), hairMat);
      hairMesh.position.set(0, 0.12, -0.05);
      hairMesh.scale.set(1.02, 0.8, 1.05);
      hairMesh.castShadow = true;
      this.head.add(hairMesh);
      this.meshParts.push(hairMesh);
    }

    // 4. Muscular Arms & Articulated 5-Finger Human Hands (Left & Right)
    this.buildArm(1, shirtMat, skinMat);  // Right Arm (X > 0)
    this.buildArm(-1, shirtMat, skinMat); // Left Arm (X < 0)

    // 5. Anatomical Legs & Detailed Footwear (Left & Right)
    this.buildLeg(1, pantsMat, shoeMat);  // Right Leg (X > 0)
    this.buildLeg(-1, pantsMat, shoeMat); // Left Leg (X < 0)
  }

  addStylizedFace(skinMat) {
    const isItachi = this.charId === 'itachi';
    const isGoku = this.charId === 'goku';
    const eyeWhite = isGoku
      ? this.mat(0xf4f4ee, 0.05, 0.0, { clearcoat: 1.0, clearcoatRoughness: 0.04 })
      : this.mat(0xf8f8f4, 0.35, 0.02);
    const eyeDark = isGoku
      ? this.mat(0x101016, 0.05, 0.0, { clearcoat: 1.0, clearcoatRoughness: 0.04 })
      : this.mat(0x16161d, 0.32, 0.05);
    const mouthMat = this.mat(0x52282b, 0.55, 0.02);
    const eyeSpread = isGoku ? 0.076 : (isItachi ? 0.132 : 0.15);
    const eyeY = isGoku ? 0.028 : (isItachi ? 0.052 : 0.055);
    const eyeZ = isGoku ? 0.226 : (isItachi ? 0.372 : 0.415);
    const pupilZ = isGoku ? 0.244 : (isItachi ? 0.416 : 0.472);
    this.normalEyes = [];

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(isGoku ? 0.036 : (isItachi ? 0.058 : 0.065), 12, 10), eyeWhite);
      eye.scale.set(isGoku ? 1.18 : (isItachi ? 1.18 : 1.22), isGoku ? 0.72 : (isItachi ? 0.82 : 0.72), isGoku ? 0.78 : (isItachi ? 0.65 : 0.58));
      eye.position.set(side * eyeSpread, eyeY, eyeZ);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(isGoku ? 0.021 : (isItachi ? 0.034 : 0.031), 10, 8), eyeDark);
      pupil.scale.set(0.92, 1.08, isGoku ? 0.68 : 0.5);
      pupil.position.set(side * eyeSpread, eyeY, pupilZ);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(isGoku ? 0.094 : (isItachi ? 0.145 : 0.16), isGoku ? 0.016 : (isItachi ? 0.028 : 0.032), isGoku ? 0.024 : 0.042), eyeDark);
      brow.position.set(side * eyeSpread, eyeY + (isGoku ? 0.045 : (isItachi ? 0.072 : 0.095)), isGoku ? 0.241 : eyeZ + 0.025);
      brow.rotation.z = side * (isGoku ? -0.22 : -0.14);

      if (isGoku) {
        const lash = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.011, 0.024), eyeDark);
        lash.position.set(side * eyeSpread, eyeY + 0.022, 0.239);
        lash.rotation.z = side * -0.14;
        this.head.add(eye, pupil, lash, brow);
        this.meshParts.push(eye, pupil, lash, brow);
        this.normalEyes.push(eye, pupil, lash);
      } else {
        this.head.add(eye, pupil, brow);
        this.meshParts.push(eye, pupil, brow);
        this.normalEyes.push(eye, pupil);
      }

      if (isItachi) {
        const groove = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.14, 0.018), this.mat(0x6d323a, 0.6, 0.02));
        groove.position.set(side * 0.095, -0.055, 0.4);
        groove.rotation.z = side * 0.38;
        this.head.add(groove);
        this.meshParts.push(groove);
      }
    }

    const nose = new THREE.Mesh(new THREE.ConeGeometry(isGoku ? 0.022 : (isItachi ? 0.036 : 0.055), isGoku ? 0.072 : 0.11, 6), skinMat);
    nose.rotation.x = 0.72;
    nose.position.set(0, isGoku ? -0.026 : (isItachi ? -0.045 : -0.055), isGoku ? 0.252 : (isItachi ? 0.425 : 0.455));
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(isGoku ? 0.068 : (isItachi ? 0.11 : 0.12), isGoku ? 0.012 : (isItachi ? 0.022 : 0.025), 0.018), mouthMat);
    mouth.position.set(0, isGoku ? -0.102 : (isItachi ? -0.175 : -0.19), isGoku ? 0.224 : (isItachi ? 0.395 : 0.434));
    this.head.add(nose, mouth);
    this.meshParts.push(nose, mouth);
  }

  // --- BUILD ARTICULATED 5-FINGER HUMAN HAND ---
  buildHand(side, skinMat) {
    const prefix = side === 1 ? 'right' : 'left';
    const isGoku = this.charId === 'goku';
    const handScale = isGoku ? 0.78 : 1.0;
    const handGroup = new THREE.Group();
    handGroup.position.set(0, isGoku ? -0.53 : -0.49, 0.01);
    handGroup.scale.set(handScale, handScale, handScale);

    // Sculpted Palm & Knuckle Ridge
    const palm = this.addOutlinedMesh(handGroup, new THREE.SphereGeometry(0.102, 12, 10), skinMat, isGoku ? 1.05 : 0, (p) => {
      p.scale.set(0.88, 1.05, 0.46);
      p.position.y = -0.065;
    });

    // Thumb (2 segments) on inner-front edge of palm
    const thumbProx = new THREE.Group();
    thumbProx.position.set(-side * 0.072, -0.045, 0.032);
    const thumbLen1 = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.019, 0.075, 8), skinMat);
    thumbLen1.position.y = -0.038;
    thumbProx.add(thumbLen1);
    const thumbDist = new THREE.Group();
    thumbDist.position.y = -0.072;
    const thumbLen2 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.062, 8), skinMat);
    thumbLen2.position.y = -0.03;
    thumbDist.add(thumbLen2);
    thumbProx.add(thumbDist);
    handGroup.add(thumbProx);
    this.meshParts.push(thumbLen1, thumbLen2);

    // 4 Articulated Fingers (Index, Middle, Ring, Pinky) each with knuckle + tip phalanx
    const fingerSpecs = [
      { name: 'index',  x: -side * 0.056, r: 0.02,  l1: 0.088, l2: 0.072 },
      { name: 'middle', x: -side * 0.018, r: 0.021, l1: 0.098, l2: 0.08  },
      { name: 'ring',   x:  side * 0.02,  r: 0.02,  l1: 0.09,  l2: 0.074 },
      { name: 'pinky',  x:  side * 0.055, r: 0.017, l1: 0.072, l2: 0.058 }
    ];
    const fingers = [];
    fingerSpecs.forEach((f) => {
      const prox = new THREE.Group();
      prox.position.set(f.x, -0.145, 0.008);
      const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(f.r, f.r * 0.86, f.l1, 8), skinMat);
      seg1.position.y = -f.l1 * 0.5;
      seg1.castShadow = true;
      prox.add(seg1);

      const dist = new THREE.Group();
      dist.position.y = -f.l1;
      const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(f.r * 0.85, f.r * 0.68, f.l2, 8), skinMat);
      seg2.position.y = -f.l2 * 0.5;
      dist.add(seg2);

      prox.add(dist);
      handGroup.add(prox);
      this.meshParts.push(seg1, seg2);
      fingers.push({ name: f.name, prox, dist });
    });

    this.handJoints[prefix] = { group: handGroup, palm, thumbProx, thumbDist, fingers };
    return handGroup;
  }

  updateHandPose(side, mode = 'fist', factor = 0.6) {
    const prefix = side === 1 ? 'right' : 'left';
    const fingerBone = this.gokuFingerBones && this.gokuFingerBones[prefix];
    if (fingerBone) {
      const targetCurl = mode === 'fist' ? 0.95 : (mode === 'open' ? -0.32 : (mode === 'seal' ? 0.45 : 0.15));
      fingerBone.rotation.z += (-side * targetCurl - fingerBone.rotation.z) * factor;
    }
    if (this.itachiSealBones) {
      const imBone = this.itachiSealBones[`${prefix}IM`];
      const rpBone = this.itachiSealBones[`${prefix}RP`];
      const thBone = this.itachiSealBones[`${prefix}Thumb`];
      const imTarget = mode === 'fist' ? 0.95 : (mode === 'open' ? -0.32 : (mode === 'seal' ? -0.08 : 0.18));
      const rpTarget = mode === 'fist' ? 1.00 : (mode === 'open' ? -0.28 : (mode === 'seal' ? 1.25 : 0.28));
      const thTarget = mode === 'fist' ? 0.55 : (mode === 'open' ? -0.25 : (mode === 'seal' ? 0.72 : 0.16));
      if (imBone) imBone.rotation.z += (-side * imTarget - imBone.rotation.z) * factor;
      if (rpBone) rpBone.rotation.z += (-side * rpTarget - rpBone.rotation.z) * factor;
      if (thBone) thBone.rotation.z += (side * thTarget - thBone.rotation.z) * factor;
    }
    const h = this.handJoints && this.handJoints[prefix];
    if (!h) return;

    let curls = [1.45, 1.48, 1.48, 1.45]; // fist
    let thumbZ = side * 0.55;
    let thumbX = 0.95;
    let thumbTipX = 0.85;

    if (mode === 'open') {
      curls = [0.12, 0.14, 0.16, 0.18];
      thumbZ = -side * 0.35;
      thumbX = 0.15;
      thumbTipX = 0.1;
    } else if (mode === 'seal') {
      curls = [0.08, 0.08, 1.52, 1.55];
      thumbZ = side * 0.72;
      thumbX = 0.88;
      thumbTipX = 0.75;
    } else if (mode === 'relax') {
      curls = [0.52, 0.58, 0.65, 0.72];
      thumbZ = side * 0.2;
      thumbX = 0.45;
      thumbTipX = 0.35;
    }

    h.fingers.forEach((f, idx) => {
      const c = curls[idx];
      f.prox.rotation.x += (c - f.prox.rotation.x) * factor;
      f.dist.rotation.x += (c * 0.92 - f.dist.rotation.x) * factor;
    });
    h.thumbProx.rotation.x += (thumbX - h.thumbProx.rotation.x) * factor;
    h.thumbProx.rotation.z += (thumbZ - h.thumbProx.rotation.z) * factor;
    h.thumbDist.rotation.x += (thumbTipX - h.thumbDist.rotation.x) * factor;
  }

  // --- BUILD CONTOURED MUSCULAR ARM & 5-FINGER HAND ---
  buildArm(side, shirtMat, skinMat) {
    const isRight = side === 1;
    const prefix = isRight ? 'right' : 'left';
    const isGoku = this.charId === 'goku';
    const isItachi = this.charId === 'itachi';

    // Shoulder Pivot
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (isGoku ? 0.48 : 0.6), isGoku ? 0.8 : 0.72, 0);
    this.torso.add(shoulder);
    this.joints[`${prefix}Shoulder`] = shoulder;

    const cuffMat = isGoku ? this.mat(0x162e61, 0.62, 0.05) : shirtMat;
    if (isGoku) {
      // Flared orange Gi cap-sleeve over muscular deltoid + thin navy undershirt cuff underneath
      this.addOutlinedMesh(
        shoulder,
        this.latheGeo([[0.175, -0.14], [0.172, -0.03], [0.135, 0.07], [0.04, 0.11]], 14),
        shirtMat,
        1.045,
        (sl) => { sl.rotation.z = side * 0.12; }
      );
      this.addOutlinedMesh(shoulder, new THREE.CylinderGeometry(0.142, 0.152, 0.05, 14), cuffMat, 1.04, (und) => {
        und.position.y = -0.145;
      });
    } else {
      const sleeve = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), cuffMat);
      sleeve.scale.set(1.0, 0.9, 0.95);
      sleeve.castShadow = true;
      shoulder.add(sleeve);
      this.meshParts.push(sleeve);
    }

    const upperLen = isGoku ? 0.58 : 0.54;
    const upperMat = isGoku ? skinMat : shirtMat;
    const armGeo = this.latheGeo(
      isItachi
        ? [[0.2, -0.52], [0.21, -0.32], [0.18, -0.14], [0.17, 0.0]]
        : (isGoku
          ? [[0.108, -upperLen], [0.142, -0.34], [0.152, -0.18], [0.132, -0.06]]
          : [[0.13, -upperLen], [0.16, -0.35], [0.185, -0.18], [0.165, 0.0]]),
      14
    );
    this.addOutlinedMesh(shoulder, armGeo, upperMat, isGoku ? 1.045 : 0);

    // Elbow Pivot
    const elbow = new THREE.Group();
    elbow.position.y = -upperLen;
    shoulder.add(elbow);
    this.joints[`${prefix}Elbow`] = elbow;

    const forearmLen = isGoku ? 0.54 : 0.49;
    const forearmGeo = this.latheGeo(
      isGoku
        ? [[0.075, -forearmLen], [0.095, -0.34], [0.122, -0.16], [0.105, 0.0]]
        : [[0.095, -forearmLen], [0.118, -0.34], [0.15, -0.16], [0.13, 0.0]],
      14
    );
    this.addOutlinedMesh(elbow, forearmGeo, skinMat, isGoku ? 1.045 : 0);

    if (isGoku) {
      this.addOutlinedMesh(elbow, new THREE.CylinderGeometry(0.096, 0.086, 0.125, 14), this.mat(0x162e61, 0.6, 0.05), 1.045, (wb) => {
        wb.position.y = -0.45;
      });
    }

    // Real 5-Finger Articulated Hand
    const handGroup = this.buildHand(side, skinMat);
    elbow.add(handGroup);
  }

  // --- BUILD CONTOURED LEG & SCULPTED PIPED BOOT ---
  buildLeg(side, pantsMat, shoeMat) {
    const isRight = side === 1;
    const prefix = isRight ? 'right' : 'left';
    const isGoku = this.charId === 'goku';

    // Hip Pivot
    const hip = new THREE.Group();
    hip.position.set(side * (isGoku ? 0.195 : 0.3), -0.09, 0);
    this.pelvis.add(hip);
    this.joints[`${prefix}Hip`] = hip;

    const thighLen = isGoku ? 0.8 : 0.67;
    const thighGeo = this.latheGeo(
      isGoku
        ? [[0.145, -thighLen], [0.21, -0.46], [0.225, -0.2], [0.195, 0.0]]
        : [[0.17, -0.66], [0.21, -0.38], [0.245, -0.15], [0.23, 0.0]],
      16
    );
    this.addOutlinedMesh(hip, thighGeo, pantsMat, isGoku ? 1.042 : 0);

    // Knee Pivot
    const kneePivot = new THREE.Group();
    kneePivot.position.y = -thighLen;
    hip.add(kneePivot);
    this.joints[`${prefix}Knee`] = kneePivot;

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(isGoku ? 0.15 : 0.17, 10, 8), pantsMat);
    kneePivot.add(kneeCap);
    this.meshParts.push(kneeCap);

    const calfLen = isGoku ? 0.78 : 0.67;
    if (isGoku) {
      // Baggy bloused orange Gi pant cuff gathering cleanly over navy Turtle boot rim
      this.addOutlinedMesh(kneePivot, this.latheGeo([[0.135, -0.34], [0.215, -0.22], [0.205, -0.08], [0.168, 0.02]], 14), pantsMat, 1.045);
      this.addOutlinedMesh(kneePivot, new THREE.CylinderGeometry(0.135, 0.118, 0.44, 14), shoeMat, 1.045, (bs) => {
        bs.position.y = -0.55;
      });
      kneePivot.add(this._makeTrimMesh(new THREE.CylinderGeometry(0.143, 0.143, 0.042, 14), this.mat(0xf3a818, 0.45, 0.2), [0, -0.35, 0]));
      kneePivot.add(this._makeTrimMesh(new THREE.BoxGeometry(0.028, 0.42, 0.032), this.mat(0xf3a818, 0.45, 0.2), [0, -0.55, 0.128]));
      kneePivot.add(this._makeTrimMesh(new THREE.TorusGeometry(0.125, 0.016, 6, 16), this.mat(0xc1272d, 0.5, 0.1), [0, -0.68, 0], [Math.PI / 2, 0, 0]));
    } else {
      const calfGeo = this.latheGeo([[0.125, -0.63], [0.165, -0.36], [0.195, -0.16], [0.17, 0.0]], 14);
      this.addOutlinedMesh(kneePivot, calfGeo, pantsMat, 0);
    }

    // Sculpted Boot Foot
    const footGroup = new THREE.Group();
    footGroup.position.set(0, -calfLen, isGoku ? 0.08 : 0.1);
    this.addOutlinedMesh(footGroup, new THREE.BoxGeometry(isGoku ? 0.19 : 0.24, isGoku ? 0.12 : 0.14, isGoku ? 0.36 : 0.42), shoeMat, isGoku ? 1.05 : 0);
    this.addOutlinedMesh(footGroup, new THREE.SphereGeometry(isGoku ? 0.095 : 0.12, 10, 8), shoeMat, isGoku ? 1.05 : 0, (toe) => {
      toe.position.set(0, -0.01, isGoku ? 0.17 : 0.2);
      toe.scale.set(1.0, 0.62, 1.15);
    });

    if (isGoku) {
      footGroup.add(this._makeTrimMesh(new THREE.BoxGeometry(0.2, 0.03, 0.42), this.mat(0xf3a818, 0.5, 0.15), [0, -0.065, 0.025]));
      footGroup.add(this._makeTrimMesh(new THREE.BoxGeometry(0.03, 0.03, 0.22), this.mat(0xf3a818, 0.45, 0.25), [0, 0.052, 0.1], [0.22, 0, 0]));
    }

    kneePivot.add(footGroup);
  }

  _makeTrimMesh(geo, mat, pos, rot = null) {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    this.meshParts.push(m);
    return m;
  }

  // --- SPECTRAL CRIMSON SUSANOO RIBCAGE & GIANT FIST (FOR ITACHI PUNCHES) ---
  buildSusanooRig() {
    if (typeof THREE === 'undefined' || !this.root) return;
    const susanooGroup = new THREE.Group();
    susanooGroup.visible = false;

    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xff2b14,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xff8a30,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    // Spectral Uchiha Susanoo Ribcage around Itachi
    const ribcage = new THREE.Group();
    [1.15, 1.48, 1.82].forEach((ry, idx) => {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.66 - idx * 0.04, 0.055, 8, 22), outerMat);
      rib.position.set(-0.08, ry, 0);
      rib.rotation.x = Math.PI * 0.5;
      rib.rotation.y = (idx - 1) * 0.08;
      ribcage.add(rib);
    });
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.25, 10), coreMat);
    spine.position.set(-0.48, 1.5, 0);
    ribcage.add(spine);
    susanooGroup.add(ribcage);

    // Giant Spectral Susanoo Arm & Massive Clenched Fist punching along +X (scaled by facing)
    const armGroup = new THREE.Group();
    armGroup.position.set(0.25, 1.62, 0.08);

    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), outerMat);
    pauldron.position.set(-0.18, 0.08, 0);
    armGroup.add(pauldron);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.25, 1.15, 12), outerMat);
    forearm.rotation.z = -Math.PI / 2;
    forearm.position.set(0.45, 0, 0);
    armGroup.add(forearm);

    const boneCore = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.22, 0.22), coreMat);
    boneCore.position.set(0.45, 0, 0);
    armGroup.add(boneCore);

    // Colossal Spectral Fist & Knuckles
    const fistGroup = new THREE.Group();
    fistGroup.position.set(1.16, 0, 0);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.44), coreMat);
    fistGroup.add(palm);
    const auraShell = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), outerMat);
    fistGroup.add(auraShell);
    [-0.14, -0.05, 0.05, 0.14].forEach((kz) => {
      const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.09), coreMat);
      knuckle.position.set(0.24, 0.06, kz);
      fistGroup.add(knuckle);
    });
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.14), coreMat);
    thumb.position.set(0.10, 0.23, 0.14);
    fistGroup.add(thumb);

    const fistWave = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 24), coreMat);
    fistWave.rotation.y = Math.PI / 2;
    fistWave.position.set(0.26, 0, 0);
    fistGroup.add(fistWave);

    armGroup.add(fistGroup);
    susanooGroup.add(armGroup);

    this.root.add(susanooGroup);
    this.susanooGroup = susanooGroup;
    this.susanooRibcage = ribcage;
    this.susanooArm = armGroup;
    this.susanooFistWave = fistWave;
    this.susanooOuterMat = outerMat;
    this.susanooCoreMat = coreMat;
  }

  // --- FLASH IMPACT MATERIAL ---
  flashHitMaterial() {
    this.hitFlashTimer = 0.12;
    const flashIntensity = this.charId === 'goku' ? 0.35 : 0.95;
    this.meshParts.forEach((m) => {
      if (m.material && m.material.emissive) {
        m.material.emissive.setHex(0xff3333);
        m.material.emissiveIntensity = flashIntensity;
      }
    });
    if (this.auraLight) this.auraLight.intensity = 2.4;
  }

  restoreMaterials() {
    this.meshParts.forEach((m) => {
      if (m.material && m.material.emissive) {
        m.material.emissive.setHex(0x000000);
        m.material.emissiveIntensity = 0.0;
      }
    });
    if (this.charId === 'ubham' && this.ubhamActiveSkinId) {
      this.applyUbhamSkinTheme(this.ubhamActiveSkinId, true);
    }
    if (this._fettaNauseaActive) {
      this.applyPaleGreenNauseaTint(true, true);
    }
    if (this.auraLight) this.auraLight.intensity = 1.2;
  }

  buildUbhamRifle() {
    if (typeof THREE === 'undefined') return;
    const rifle = new THREE.Group();
    rifle.visible = false;

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x262135, roughness: 0.35, metalness: 0.65 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x9333ea, roughness: 0.25, metalness: 0.78 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xd8b4fe });

    // Slimmer interior structural receiver core behind the crisp artwork plane
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.58), bodyMat);
    receiver.position.set(0, 0.04, 0.18);
    rifle.add(receiver);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.42, 8), accentMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05, 0.64);
    rifle.add(barrel);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), glowMat);
    muzzle.position.set(0, 0.05, 0.88);
    rifle.add(muzzle);

    // High-Res Valorant Gun Artwork Plate aligned forward along +Z and top +Y
    let gunArtMesh = null;
    if (typeof THREE.PlaneGeometry === 'function') {
      const dblSide = typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2;
      const artMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        alphaTest: 0.08,
        side: dblSide
      });
      gunArtMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.86), artMat);
      gunArtMesh.rotation.y = -Math.PI / 2;
      gunArtMesh.position.set(0, 0.04, 0.34);
      rifle.add(gunArtMesh);
    }

    this.ubhamRifleGroup = rifle;
    this.ubhamRifleParts = { bodyMat, accentMat, glowMat, muzzle, gunArtMesh };
  }

  buildUbhamDressAura() {
    if (typeof THREE === 'undefined' || !this.motionGroup) return;
    const auraGrp = new THREE.Group();
    auraGrp.visible = false;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const chestRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.048, 8, 28), ringMat);
    chestRing.rotation.x = Math.PI / 2;
    chestRing.position.y = 1.62;
    const waistRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.042, 8, 28), ringMat);
    waistRing.rotation.x = Math.PI / 2;
    waistRing.position.y = 1.18;
    auraGrp.add(chestRing, waistRing);

    const wispMat = new THREE.MeshBasicMaterial({
      color: 0xd8b4fe,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const wisps = [];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const wisp = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.052, 0.68, 6), wispMat);
      wisp.position.set(Math.cos(ang) * 0.56, 1.38 + (i % 2) * 0.22, Math.sin(ang) * 0.42);
      wisp.userData = { baseAngle: ang, baseY: wisp.position.y };
      auraGrp.add(wisp);
      wisps.push(wisp);
    }

    this.motionGroup.add(auraGrp);
    this.ubhamDressAuraGroup = auraGrp;
    this.ubhamDressAuraParts = { chestRing, waistRing, ringMat, wispMat, wisps };
  }

  buildUbhamSmartphone() {
    if (typeof THREE === 'undefined') return;
    const phone = new THREE.Group();
    phone.visible = false;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.21, 0.022),
      new THREE.MeshStandardMaterial({ color: 0x161822, roughness: 0.25, metalness: 0.85 })
    );
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.175, 0.026),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    const camBump = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.052, 0.028),
      new THREE.MeshBasicMaterial({ color: 0x090b10 })
    );
    camBump.position.set(-0.022, 0.062, 0.004);
    const lensGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.016, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    lensGlow.position.set(-0.016, 0.068, 0.022);
    const flashBurst = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending })
    );
    flashBurst.position.set(0, 0.065, 0.055);
    flashBurst.visible = false;

    phone.add(body, screen, camBump, lensGlow, flashBurst);
    this.ubhamPhoneGroup = phone;
    this.ubhamPhoneFlashMesh = flashBurst;
  }

  buildShiLionProps() {
    if (typeof THREE === 'undefined' || !this.modelGroup) return;

    // 1. Sleek Black Honda Activa 6G 125cc Scooty mounted inside modelGroup (+Z forward = rider direction)
    const scooty = new THREE.Group();
    scooty.visible = false;

    const fallbackBody = new THREE.Group();
    const glossBlack = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.24, metalness: 0.42 });
    const matteBlack = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.78, metalness: 0.08 });
    const chromeMetal = new THREE.MeshStandardMaterial({ color: 0xd4dce6, roughness: 0.18, metalness: 0.88 });
    const tireRubber = new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.92, metalness: 0.04 });
    const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfff8cc });

    const makeWheel = (zPos) => {
      const wg = new THREE.Group();
      wg.position.set(0, 0.24, zPos);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.06, 10, 20), tireRubber);
      tire.rotation.y = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12), matteBlack);
      rim.rotation.z = Math.PI / 2;
      wg.add(tire, rim);
      return wg;
    };

    const wheelF = makeWheel(0.69);
    const wheelR = makeWheel(-0.62);
    fallbackBody.add(wheelF, wheelR);
    const fbApron = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 0.26), glossBlack);
    fbApron.position.set(0, 0.68, 0.56);
    const fbV = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.30, 0.28), chromeMetal);
    fbV.position.set(0, 0.70, 0.58);
    const fbHeadlight = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.05), headLightMat);
    fbHeadlight.position.set(0, 1.15, 0.60);
    const fbSeat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.70), matteBlack);
    fbSeat.position.set(0, 0.78, -0.32);
    const fbRear = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.78), glossBlack);
    fbRear.position.set(0, 0.58, -0.36);
    fallbackBody.add(fbApron, fbV, fbHeadlight, fbSeat, fbRear);
    scooty.add(fallbackBody);

    // Exhaust Smoke Puffs & Headlight Beam Cone
    const exhaustPuffs = [];
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.065 + i * 0.018, 7, 6),
        new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.52 })
      );
      puff.position.set(0.24, 0.32 + i * 0.06, -0.92 - i * 0.18);
      scooty.add(puff);
      exhaustPuffs.push(puff);
    }

    const beamCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.44, 1.35, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    beamCone.rotation.x = Math.PI / 2;
    beamCone.position.set(0, 1.12, 1.32);
    scooty.add(beamCone);

    this.modelGroup.add(scooty);
    this.shilionScootyGroup = scooty;
    this.shilionScootyParts = { wheelF, wheelR, exhaustPuffs, headlight: fbHeadlight };

    // Load the automotive-grade 15.4k-tri jet-black Activa 6G 125cc GLB asset cleanly
    if (typeof THREE.GLTFLoader === 'function') {
      const vLoader = new THREE.GLTFLoader();
      vLoader.load('assets/models/activa_6g.glb?v=1.2', (gltf) => {
        if (!gltf || !gltf.scene || !this.shilionScootyGroup) return;
        let glbWheelF = null;
        let glbWheelR = null;
        const canPhys = typeof THREE.MeshPhysicalMaterial === 'function';
        const StdCtor = typeof THREE.MeshStandardMaterial === 'function' ? THREE.MeshStandardMaterial : THREE.MeshBasicMaterial;
        const PhysCtor = canPhys ? THREE.MeshPhysicalMaterial : StdCtor;
        const dbl = typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2;

        gltf.scene.traverse((child) => {
          if (!child.isMesh) return;
          child.frustumCulled = false;
          child.castShadow = true;
          child.receiveShadow = true;
          const mName = (child.name || '').toLowerCase();
          if (mName === 'wheel_front') glbWheelF = child;
          else if (mName === 'wheel_rear') glbWheelR = child;

          const src = child.material || {};
          const maps = {};
          if (src.map) maps.map = src.map;
          if (src.normalMap) maps.normalMap = src.normalMap;
          if (src.roughnessMap) maps.roughnessMap = src.roughnessMap;

          if (mName.includes('body_black')) {
            child.material = new PhysCtor({
              color: 0xffffff,
              roughness: 0.14,
              metalness: 0.48,
              clearcoat: 1.0,
              clearcoatRoughness: 0.06,
              side: dbl,
              ...maps
            });
          } else if (mName.includes('chrome')) {
            child.material = new StdCtor({
              color: 0xf1f5f9,
              roughness: 0.12,
              metalness: 0.94,
              side: dbl,
              ...maps
            });
          } else if (mName.includes('red_accent')) {
            child.material = new PhysCtor({
              color: 0xdc2626,
              roughness: 0.22,
              metalness: 0.72,
              clearcoat: 0.85,
              side: dbl
            });
          } else if (mName.includes('lights')) {
            child.material = new PhysCtor({
              color: 0xffffff,
              roughness: 0.06,
              metalness: 0.10,
              clearcoat: 1.0,
              clearcoatRoughness: 0.04,
              ...(maps.map ? { map: maps.map, emissiveMap: maps.map, emissive: 0xffffff, emissiveIntensity: 0.58 } : {}),
              side: dbl
            });
          } else {
            child.material = new StdCtor({
              color: 0xffffff,
              roughness: 0.78,
              metalness: 0.10,
              side: dbl,
              ...maps
            });
          }
          this.configureTextureColorSpaces(child.material);
        });
        if (gltf.scene.scale && typeof gltf.scene.scale.setScalar === 'function') {
          gltf.scene.scale.setScalar(1.14);
        }
        if (fallbackBody.parent) fallbackBody.parent.remove(fallbackBody);
        this.shilionScootyGroup.add(gltf.scene);
        if (glbWheelF) this.shilionScootyParts.wheelF = glbWheelF;
        if (glbWheelR) this.shilionScootyParts.wheelR = glbWheelR;
      });
    }

    // 2. Crisp High-Contrast 3D Diet Coke Can (dual-sided 512x256 bold label facing both sides!)
    const coke = new THREE.Group();
    coke.visible = false;
    let cokeTex = null;
    if (typeof document !== 'undefined' && document.createElement && typeof THREE.CanvasTexture === 'function') {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 256;
      const ctx = c.getContext('2d');
      // Brushed silver-pearl Diet Coke aluminum wrap
      const bgGrad = ctx.createLinearGradient(0, 0, 512, 0);
      bgGrad.addColorStop(0, '#cfd6df');
      bgGrad.addColorStop(0.25, '#f1f5f9');
      bgGrad.addColorStop(0.5, '#cbd5e1');
      bgGrad.addColorStop(0.75, '#f1f5f9');
      bgGrad.addColorStop(1, '#cfd6df');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 512, 256);

      // Iconic bold crimson Diet Coke top & bottom bands + diagonal wave stripe
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 0, 512, 34);
      ctx.fillRect(0, 222, 512, 34);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 34, 512, 6);
      ctx.fillRect(0, 216, 512, 6);

      // Paint bold "Diet Coke" TWICE (at u=0.25 x=128 and u=0.75 x=384 -> squarely faces camera on both sides!)
      [128, 384].forEach((lx) => {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // Bright red diagonal dynamic Diet Coke swoosh underline
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(lx - 86, 178);
        ctx.quadraticCurveTo(lx, 152, lx + 88, 172);
        ctx.quadraticCurveTo(lx, 166, lx - 86, 186);
        ctx.fill();

        // Bold crimson "Diet"
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#ffffff';
        ctx.font = 'italic 900 44px Georgia, serif';
        ctx.strokeText('Diet', lx, 90);
        ctx.fillStyle = '#dc2626';
        ctx.fillText('Diet', lx, 90);

        // Bold jet-black "Coke"
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#ffffff';
        ctx.font = '900 58px Georgia, serif';
        ctx.strokeText('Coke', lx, 144);
        ctx.fillStyle = '#09090b';
        ctx.fillText('Coke', lx, 144);
        ctx.restore();
      });

      cokeTex = new THREE.CanvasTexture(c);
      if (typeof THREE.sRGBEncoding !== 'undefined') cokeTex.encoding = THREE.sRGBEncoding;
    }
    const canMat = new THREE.MeshStandardMaterial({
      ...(cokeTex ? { map: cokeTex } : { color: 0xe2e8f0 }),
      roughness: 0.42,
      metalness: 0.16,
      ...(cokeTex ? { emissiveMap: cokeTex, emissive: 0xffffff, emissiveIntensity: 0.22 } : {})
    });
    const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.25, 20), canMat);
    const canTop = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.026, 20), chromeMetal);
    canTop.position.y = 0.138;
    const canBot = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.020, 20), chromeMetal);
    canBot.position.y = -0.135;
    const canRedRing = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.008, 6, 20), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
    canRedRing.rotation.x = Math.PI / 2;
    canRedRing.position.y = 0.122;
    const fizzGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending })
    );
    fizzGlow.position.y = 0.195;
    const cokeTrail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.048, 0.64, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef2f2, transparent: true, opacity: 0.44, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    cokeTrail.position.y = 0.56;
    cokeTrail.visible = false;
    const cokeHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.115, 0.012, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending })
    );
    cokeHalo.rotation.x = Math.PI / 2;
    cokeHalo.position.y = -0.02;
    cokeHalo.visible = false;
    coke.add(canBody, canTop, canBot, canRedRing, fizzGlow, cokeTrail, cokeHalo);
    this.shilionDietCokeGroup = coke;
    this.shilionCokeDropFx = { cokeTrail, cokeHalo, fizzGlow };

    // 3. Angry Crimson Anime Rage Vein ("💢") over temple
    const rage = new THREE.Group();
    rage.visible = false;
    const rageMat = new THREE.MeshBasicMaterial({ color: 0xff2626 });
    [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].forEach((a) => {
      const arm = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 6, 12, Math.PI * 0.72), rageMat);
      arm.position.set(Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0);
      arm.rotation.z = a + Math.PI * 0.65;
      rage.add(arm);
    });
    this.shilionRageGroup = rage;

    // 4. Expanding Whistle Sound-Wave Rings (shown when Shi Lion whistles to summon his Activa 6G)
    const whistle = new THREE.Group();
    whistle.visible = false;
    const wave1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.015, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
    );
    const wave2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.20, 0.013, 6, 24),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })
    );
    wave2.position.z = 0.10;
    const noteCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.055, 0),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.95 })
    );
    noteCore.position.set(0.08, 0.12, 0.08);
    whistle.add(wave1, wave2, noteCore);
    this.shilionWhistleGroup = whistle;
    this.shilionWhistleParts = { wave1, wave2, noteCore };
  }

  buildRaphProps() {
    if (typeof THREE === 'undefined' || !this.modelGroup) return;
    const shaker = new THREE.Group();
    shaker.visible = false;
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.12 });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.046, 0.22, 14), bodyMat);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.054, 0.036, 14), stripeMat);
    band.position.y = 0.045;
    shaker.add(cup, band);

    const lidGroup = new THREE.Group();
    lidGroup.position.y = 0.125;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.059, 0.058, 0.046, 14), lidMat);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.034, 10), lidMat);
    cap.position.set(0.024, 0.032, 0);
    lidGroup.add(lid, cap);
    shaker.add(lidGroup);

    const frothMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.94 });
    const frothBurst = new THREE.Group();
    frothBurst.position.y = 0.16;
    frothBurst.visible = false;
    [[0, 0.05, 0, 0.058], [-0.04, 0.11, 0.02, 0.044], [0.04, 0.12, -0.02, 0.046], [0, 0.19, 0, 0.052]].forEach(([fx, fy, fz, fr]) => {
      const fb = new THREE.Mesh(new THREE.SphereGeometry(fr, 10, 8), frothMat);
      fb.position.set(fx, fy, fz);
      frothBurst.add(fb);
    });
    shaker.add(frothBurst);

    this.raphShakerGroup = shaker;
    this.raphShakerLidGroup = lidGroup;
    this.raphShakerFrothBurst = frothBurst;
  }

  buildKabirProps() {
    if (typeof THREE === 'undefined' || !this.modelGroup) return;
    const heart = new THREE.Group();
    heart.visible = false;
    const mat = new THREE.MeshBasicMaterial({ color: 0xdc0928 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xff2442, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending });
    if (typeof THREE.Shape === 'function' && typeof THREE.ExtrudeGeometry === 'function') {
      const s = new THREE.Shape();
      s.moveTo(0, 0.08);
      s.bezierCurveTo(0, 0.08, -0.02, 0.15, -0.09, 0.15);
      s.bezierCurveTo(-0.18, 0.15, -0.18, 0.02, -0.18, 0.02);
      s.bezierCurveTo(-0.18, -0.06, -0.10, -0.13, 0, -0.19);
      s.bezierCurveTo(0.10, -0.13, 0.18, -0.06, 0.18, 0.02);
      s.bezierCurveTo(0.18, 0.02, 0.18, 0.15, 0.09, 0.15);
      s.bezierCurveTo(0.02, 0.15, 0, 0.08, 0, 0.08);
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.015, bevelThickness: 0.015 });
      if (typeof geo.center === 'function') geo.center();
      heart.add(new THREE.Mesh(geo, mat));
    } else {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 8), mat);
      l.position.set(-0.07, 0.04, 0);
      const r = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 8), mat);
      r.position.set(0.07, 0.04, 0);
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.18, 8), mat);
      b.rotation.z = Math.PI;
      b.position.set(0, -0.06, 0);
      heart.add(l, r, b);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 6, 20), glowMat);
    heart.add(ring);
    this.kabirHeartGroup = heart;
  }

  buildMalaHybridProps() {
    if (typeof THREE === 'undefined' || !this.modelGroup) return;
    // 1. Giant Human-Peacock Hybrid Fanned Tail Plume attached behind torso (11 eye feathers!)
    const tailFan = new THREE.Group();
    tailFan.visible = false;
    const ribMat = new THREE.MeshBasicMaterial({ color: 0x059669 });
    const rimMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const blueMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
    const deepMat = new THREE.MeshBasicMaterial({ color: 0x1e1b4b });
    const feathers = [];
    for (let i = 0; i < 11; i++) {
      const fGrp = new THREE.Group();
      const ang = ((i / 10) - 0.5) * Math.PI * 1.15;
      const len = 1.48 - Math.abs(i - 5) * 0.05;
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.032, len, 0.022), ribMat);
      stem.position.y = len * 0.5;
      const blade = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), ribMat);
      blade.scale.set(1.0, 1.45, 0.25);
      blade.position.y = len;
      const goldEye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), rimMat);
      goldEye.scale.set(0.95, 1.25, 0.30);
      goldEye.position.set(0, len + 0.02, 0.02);
      const cyanEye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), blueMat);
      cyanEye.scale.set(0.95, 1.18, 0.34);
      cyanEye.position.set(0, len + 0.02, 0.032);
      const coreEye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), deepMat);
      coreEye.scale.set(0.9, 1.1, 0.4);
      coreEye.position.set(0, len + 0.02, 0.042);
      fGrp.add(stem, blade, goldEye, cyanEye, coreEye);
      fGrp.rotation.z = -ang;
      tailFan.add(fGrp);
      feathers.push({ grp: fGrp, baseRotZ: -ang, phase: i * 0.45 });
    }
    tailFan.userData = { feathers };
    this.malaTailFanGroup = tailFan;

    // 2. Hybrid Crown Plume & Wing Blades on Shoulders
    const crest = new THREE.Group();
    crest.visible = false;
    [-0.14, 0, 0.14].forEach((ox, idx) => {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, idx === 1 ? 0.36 : 0.28, 0.03), rimMat);
      f.position.set(ox, idx === 1 ? 0.18 : 0.14, 0);
      f.rotation.z = -ox * 2.1;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), blueMat);
      tip.position.set(ox * 1.4, idx === 1 ? 0.36 : 0.28, 0);
      crest.add(f, tip);
    });
    this.malaCrestCrown = crest;

    const makeWing = (sideSign) => {
      const w = new THREE.Group();
      w.visible = false;
      for (let k = 0; k < 4; k++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.44 - k * 0.05, 0.03), k % 2 === 0 ? blueMat : ribMat);
        blade.position.set(sideSign * (0.14 + k * 0.08), -0.08 - k * 0.06, -0.08);
        blade.rotation.z = sideSign * (0.45 + k * 0.22);
        w.add(blade);
      }
      return w;
    };
    this.malaWingL = makeWing(-1);
    this.malaWingR = makeWing(1);

    // 3. Musical Whistle Waves for summoning small birds mid-fight
    const whistleFx = new THREE.Group();
    whistleFx.visible = false;
    const wRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 6, 16), rimMat);
    const wRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.012, 6, 16), blueMat);
    whistleFx.add(wRing1, wRing2);
    this.malaWhistleFX = whistleFx;
    this.malaHybridGroup = tailFan;
  }

  getFettaFaceOffsets() {
    if (this.hasSkinnedGlb) {
      if (this.charId === 'goku' || this.charId === 'itachi') {
        return { eyeX: 0.068, eyeY: 0.130, eyeZ: 0.268, eyeR: 0.058, mouthY: 0.022, mouthZ: 0.242 };
      }
      return { eyeX: 0.064, eyeY: 0.184, eyeZ: 0.266, eyeR: 0.058, mouthY: 0.062, mouthZ: 0.242 };
    }
    return { eyeX: 0.145, eyeY: 0.115, eyeZ: 0.505, eyeR: 0.098, mouthY: -0.085, mouthZ: 0.492 };
  }

  attachFettaHeadVFX() {
    if (!this.head || typeof this.head.add !== 'function') return;
    const off = this.getFettaFaceOffsets();
    if (this.fettaSpiralEyesGroup) {
      const [eyeL, eyeR] = this.fettaSpiralEyesGroup.children || [];
      const eyeScale = off.eyeR / 0.040;
      if (eyeL) {
        eyeL.position.set(-off.eyeX, off.eyeY, off.eyeZ);
        if (eyeL.scale && eyeL.scale.setScalar) eyeL.scale.setScalar(eyeScale);
      }
      if (eyeR) {
        eyeR.position.set(off.eyeX, off.eyeY, off.eyeZ);
        if (eyeR.scale && eyeR.scale.setScalar) eyeR.scale.setScalar(eyeScale);
      }
      this.head.add(this.fettaSpiralEyesGroup);
    }
    if (this.fettaVomitGroup) {
      this.fettaVomitGroup.position.set(0, off.mouthY, off.mouthZ);
      const vScale = off.eyeR / 0.040;
      if (this.fettaVomitGroup.scale && this.fettaVomitGroup.scale.setScalar) {
        this.fettaVomitGroup.scale.setScalar(Math.min(1.45, Math.max(1.0, vScale)));
      }
      this.head.add(this.fettaVomitGroup);
    }
  }

  buildFettaReactionVFX() {
    if (typeof THREE === 'undefined' || !this.motionGroup) return;

    // 1. Thick glossy white protein-goo cocoon wrapping opponent for 3 seconds
    const gooGrp = new THREE.Group();
    gooGrp.visible = false;
    const PhysCtor = typeof THREE.MeshPhysicalMaterial === 'function' ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const gooMat = new PhysCtor({
      color: 0xfefefe,
      emissive: 0xdbeafe,
      emissiveIntensity: 0.22,
      roughness: 0.14,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.93
    });
    const gooBodySpecs = [
      [0, 1.48, 0.04, 0.54, 1.15, 0.44],
      [-0.28, 1.72, 0.08, 0.34, 0.42, 0.32],
      [0.28, 1.72, 0.08, 0.34, 0.42, 0.32],
      [0, 2.04, 0.05, 0.36, 0.32, 0.34],
      [-0.22, 1.12, 0.12, 0.32, 0.54, 0.32],
      [0.22, 1.12, 0.12, 0.32, 0.54, 0.32],
      [0, 0.62, 0.08, 0.42, 0.56, 0.36]
    ];
    const blobs = [];
    gooBodySpecs.forEach(([gx, gy, gz, sx, sy, sz], idx) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), gooMat);
      b.position.set(gx, gy, gz);
      b.scale.set(sx, sy, sz);
      b.userData = { sx, sy, sz, baseY: gy, phase: idx * 0.7 };
      gooGrp.add(b);
      blobs.push(b);
    });
    const drips = [];
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.018, 0.46, 8), gooMat);
      const sx = Math.cos(ang) * 0.44;
      const sz = Math.sin(ang) * 0.32;
      const sy = 1.15 + (i % 3) * 0.32;
      strand.position.set(sx, sy, sz);
      strand.userData = { baseY: sy, phase: i * 0.55 };
      gooGrp.add(strand);
      drips.push(strand);
    }
    const gooPuddle = new THREE.Mesh(
      new THREE.CircleGeometry(0.88, 22),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.88 })
    );
    gooPuddle.rotation.x = -Math.PI / 2;
    gooPuddle.position.set(0, 0.03, 0.08);
    gooGrp.add(gooPuddle);
    this.motionGroup.add(gooGrp);
    this.fettaGooGroup = gooGrp;
    this.fettaGooParts = { blobs, drips, gooPuddle };

    // 2. Hypnotic spinning cartoon spiral eyes for 3-second nausea stage
    const spiralGrp = new THREE.Group();
    spiralGrp.visible = false;
    let spiralTex = null;
    if (typeof document !== 'undefined' && document.createElement && typeof THREE.CanvasTexture === 'function') {
      const sc = document.createElement('canvas');
      sc.width = 128; sc.height = 128;
      const sctx = sc.getContext('2d');
      sctx.fillStyle = '#ffffff';
      sctx.beginPath();
      sctx.arc(64, 64, 60, 0, Math.PI * 2);
      sctx.fill();
      sctx.strokeStyle = '#65a30d';
      sctx.lineWidth = 7;
      sctx.stroke();

      sctx.strokeStyle = '#09090b';
      sctx.lineWidth = 7;
      sctx.lineCap = 'round';
      sctx.beginPath();
      const maxTheta = Math.PI * 5.6;
      for (let t = 0; t <= maxTheta; t += 0.14) {
        const rad = (t / maxTheta) * 52;
        const px = 64 + Math.cos(t) * rad;
        const py = 64 + Math.sin(t) * rad;
        if (t === 0) sctx.moveTo(px, py);
        else sctx.lineTo(px, py);
      }
      sctx.stroke();
      spiralTex = new THREE.CanvasTexture(sc);
      if (typeof THREE.sRGBEncoding !== 'undefined') spiralTex.encoding = THREE.sRGBEncoding;
    }
    const spiralMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: spiralTex || undefined,
      side: typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4
    });
    const eyeGeo = new THREE.CircleGeometry(0.040, 20);
    const sEyeL = new THREE.Mesh(eyeGeo, spiralMat);
    const sEyeR = new THREE.Mesh(eyeGeo, spiralMat);
    spiralGrp.add(sEyeL, sEyeR);
    this.fettaSpiralEyesGroup = spiralGrp;

    // 3. Comic green vomit stream + drops attached to mouth + floor puddle
    const vomitGrp = new THREE.Group();
    vomitGrp.visible = false;
    const vomitMat = new THREE.MeshBasicMaterial({ color: 0x84cc16, transparent: true, opacity: 0.90 });
    const vomitCoreMat = new THREE.MeshBasicMaterial({ color: 0xbef264, transparent: true, opacity: 0.92 });
    const mouthRing = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), vomitCoreMat);
    mouthRing.scale.set(1.25, 0.85, 0.75);
    vomitGrp.add(mouthRing);

    const jetGeo = new THREE.CylinderGeometry(0.036, 0.115, 1.15, 10);
    if (typeof jetGeo.translate === 'function') jetGeo.translate(0, -0.575, 0);
    const jet = new THREE.Mesh(jetGeo, vomitMat);
    jet.rotation.x = 0.36;
    jet.position.set(0, 0, 0.02);
    vomitGrp.add(jet);

    const vDrops = [];
    for (let i = 0; i < 14; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.042 + (i % 3) * 0.014, 8, 6), i % 2 === 0 ? vomitCoreMat : vomitMat);
      d.userData = { phase: i / 14, sideJitter: ((i % 5) - 2) * 0.042 };
      vomitGrp.add(d);
      vDrops.push(d);
    }
    this.fettaVomitGroup = vomitGrp;
    this.fettaVomitParts = { jet, mouthRing, vDrops };

    const vPuddle = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 20),
      new THREE.MeshBasicMaterial({ color: 0x84cc16, transparent: true, opacity: 0.84 })
    );
    vPuddle.rotation.x = -Math.PI / 2;
    vPuddle.position.set(0, 0.035, 0.52);
    vPuddle.visible = false;
    this.motionGroup.add(vPuddle);
    this.fettaVomitPuddle = vPuddle;

    this.attachFettaHeadVFX();
  }

  applyPaleGreenNauseaTint(active, force = false) {
    if (!force && this._fettaNauseaActive === !!active) return;
    this._fettaNauseaActive = !!active;

    if (!this._fettaSavedMats || this._fettaSavedMats.length === 0) {
      this._fettaSavedMats = [];
      const seen = new Set();
      const recordMesh = (mesh, isFace = false) => {
        if (!mesh || !mesh.material || seen.has(mesh.material)) return;
        const m = mesh.material;
        seen.add(m);
        const nm = (mesh.name || '').toLowerCase();
        const isSkinMesh = isFace || (/skin|arm|hand|jaw|ear|neck/.test(nm) && !/beard|glasses|hair/.test(nm)) || (!this.hasCustomGlb && nm === '');
        this._fettaSavedMats.push({
          mat: m,
          isSkin: isSkinMesh,
          origColor: m.color && typeof m.color.getHex === 'function' ? m.color.getHex() : null,
          origEmissive: m.emissive && typeof m.emissive.getHex === 'function' ? m.emissive.getHex() : null,
          origEmInt: typeof m.emissiveIntensity === 'number' ? m.emissiveIntensity : 0
        });
      };
      (this.meshParts || []).forEach(m => recordMesh(m, false));
      if (this.faceDisc) recordMesh(this.faceDisc, true);
    }

    if (active) {
      if (this.hitFlashTimer > 0) return;
      this._fettaSavedMats.forEach((entry) => {
        const m = entry.mat;
        if (!m) return;
        if (entry.isSkin) {
          if (m.color && typeof m.color.setHex === 'function') m.color.setHex(0x28b836);
          if (m.emissive && typeof m.emissive.setHex === 'function') {
            m.emissive.setHex(0x64e86a);
            m.emissiveIntensity = 0.42;
          }
        } else {
          if (m.emissive && typeof m.emissive.setHex === 'function') {
            m.emissive.setHex(0x1f4d1a);
            m.emissiveIntensity = 0.14;
          }
        }
      });
    } else {
      this._fettaSavedMats.forEach((entry) => {
        const m = entry.mat;
        if (!m) return;
        if (entry.origColor !== null && m.color && typeof m.color.setHex === 'function') {
          m.color.setHex(entry.origColor);
        }
        if (entry.origEmissive !== null && m.emissive && typeof m.emissive.setHex === 'function') {
          m.emissive.setHex(entry.origEmissive);
          m.emissiveIntensity = entry.origEmInt;
        }
      });
      if (this.charId === 'ubham' && this.ubhamActiveSkinId) {
        this.applyUbhamSkinTheme(this.ubhamActiveSkinId, true);
      }
    }
  }

  buildBlackDogForm() {
    if (typeof THREE === 'undefined' || !this.motionGroup || this.blackDogGroup) return;
    const dog = new THREE.Group();
    dog.visible = false;

    const coatMat = new THREE.MeshStandardMaterial({ color: 0x121318, roughness: 0.74, metalness: 0.08 });
    const earMat = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.78, metalness: 0.06 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0x060608, roughness: 0.25, metalness: 0.15 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.42, metalness: 0.12 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.85 });
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x09090b });

    // Grounded Black Dog Torso
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.88, 12), coatMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.56, 0);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), coatMat);
    chest.position.set(0, 0.58, 0.34);
    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), coatMat);
    rump.position.set(0, 0.56, -0.36);
    dog.add(body, chest, rump);

    // Neck + Red Dog Collar + Gold Tag
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.26, 10), coatMat);
    neck.position.set(0, 0.72, 0.42);
    neck.rotation.x = 0.35;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.032, 8, 16), collarMat);
    collar.rotation.x = Math.PI / 2 + 0.32;
    collar.position.set(0, 0.70, 0.43);
    const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.015, 10), goldMat);
    tag.rotation.x = Math.PI / 2;
    tag.position.set(0, 0.62, 0.57);
    dog.add(neck, collar, tag);

    // Head, Pointed Ears, Snout & Startled Cartoon Eyes
    const headGrp = new THREE.Group();
    headGrp.position.set(0, 0.86, 0.52);
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), coatMat);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.125, 0.24, 10), coatMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.04, 0.18);
    const wetNose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), noseMat);
    wetNose.position.set(0, -0.01, 0.30);
    headGrp.add(cranium, snout, wetNose);

    [-1, 1].forEach((s) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.19, 6), earMat);
      ear.position.set(s * 0.13, 0.19, -0.02);
      ear.rotation.z = -s * 0.34;
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), eyeWhiteMat);
      ew.position.set(s * 0.082, 0.055, 0.16);
      const ep = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), pupilMat);
      ep.position.set(s * 0.085, 0.055, 0.205);
      headGrp.add(ew, ep, ear);
    });
    dog.add(headGrp);

    // 4 Articulated Legs Standing on Ground Y = 0
    const legs = [];
    [[-0.14, 0.32], [0.14, 0.32], [-0.14, -0.32], [0.14, -0.32]].forEach(([lx, lz]) => {
      const lg = new THREE.Group();
      lg.position.set(lx, 0.44, lz);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.42, 8), coatMat);
      limb.position.y = -0.21;
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), coatMat);
      paw.position.set(0, -0.41, 0.03);
      lg.add(limb, paw);
      dog.add(lg);
      legs.push(lg);
    });

    // Tail
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.048, 0.38, 8), coatMat);
    tail.position.set(0, 0.68, -0.58);
    tail.rotation.x = -0.82;
    dog.add(tail);

    this.motionGroup.add(dog);
    this.blackDogGroup = dog;
    this.blackDogParts = { headGrp, legs, tail };
  }

  getUbhamWeaponTex(path) {
    if (!this._ubhamWeaponTexCache) this._ubhamWeaponTexCache = {};
    if (this._ubhamWeaponTexCache[path]) return this._ubhamWeaponTexCache[path];
    if (typeof THREE === 'undefined' || typeof THREE.TextureLoader !== 'function') return null;
    const tex = new THREE.TextureLoader().load(path);
    if (tex && typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
    this._ubhamWeaponTexCache[path] = tex;
    return tex;
  }

  applyUbhamSkinTheme(skinId = null, force = false) {
    if (!force && this.ubhamActiveSkinId === skinId) return;
    this.ubhamActiveSkinId = skinId || null;

    const themes = {
      reaver: {
        img: 'assets/weapons/01_Reaver_cutout.png?v=1.0',
        clothColor: 0xd8b4fe, clothEmissive: 0x9333ea, clothEmInt: 0.78,
        hairColor: 0x7c3aed, hairEmissive: 0x6b21a8, hairEmInt: 0.62,
        pantsColor: 0x1e132d, gunBody: 0x1e132d, gunAccent: 0x9333ea, gunGlow: 0xe879f9, aura: 0xa855f7
      },
      kuronami: {
        img: 'assets/weapons/02_Kuronami_cutout.png?v=1.0',
        clothColor: 0x7dd3fc, clothEmissive: 0x0ea5e9, clothEmInt: 0.80,
        hairColor: 0x38bdf8, hairEmissive: 0x0369a1, hairEmInt: 0.64,
        pantsColor: 0x0f1f2e, gunBody: 0x162636, gunAccent: 0x38bdf8, gunGlow: 0xe0f2fe, aura: 0x38bdf8
      },
      blackthorn: {
        img: 'assets/weapons/03_Blackthorn_cutout.png?v=1.0',
        clothColor: 0xfca5a5, clothEmissive: 0xdc2626, clothEmInt: 0.82,
        hairColor: 0xdc2626, hairEmissive: 0x991b1b, hairEmInt: 0.65,
        pantsColor: 0x1a090c, gunBody: 0x1b0b0e, gunAccent: 0xdc2626, gunGlow: 0xfda4af, aura: 0xef4444
      },
      mystbloom: {
        img: 'assets/weapons/04_Mystbloom_cutout.png?v=1.0',
        clothColor: 0xfbcfe8, clothEmissive: 0xec4899, clothEmInt: 0.78,
        hairColor: 0xf9a8d4, hairEmissive: 0xdb2777, hairEmInt: 0.62,
        pantsColor: 0x2c1626, gunBody: 0x361b2e, gunAccent: 0xf472b6, gunGlow: 0xfef08a, aura: 0xf472b6
      },
      ayakashi: {
        img: 'assets/weapons/05_Ayakashi_cutout.png?v=1.0',
        clothColor: 0xf8fafc, clothEmissive: 0xe11d48, clothEmInt: 0.76,
        hairColor: 0xf1f5f9, hairEmissive: 0xef4444, hairEmInt: 0.64,
        pantsColor: 0x161218, gunBody: 0x1a151c, gunAccent: 0xe11d48, gunGlow: 0xfca5a5, aura: 0xef4444
      },
      ora: {
        img: 'assets/weapons/06_Ora_DJ_cutout.png?v=1.0',
        clothColor: 0x86efac, clothEmissive: 0x22c55e, clothEmInt: 0.80,
        hairColor: 0x4ade80, hairEmissive: 0x16a34a, hairEmInt: 0.66,
        pantsColor: 0x0d2116, gunBody: 0x16261d, gunAccent: 0x22c55e, gunGlow: 0xd9f99d, aura: 0x4ade80
      },
      dolmir: {
        img: 'assets/weapons/07_Dolmirs_Revenge_cutout.png?v=1.0',
        clothColor: 0xf0abfc, clothEmissive: 0xc026d3, clothEmInt: 0.80,
        hairColor: 0xd946ef, hairEmissive: 0x86198f, hairEmInt: 0.64,
        pantsColor: 0x24152a, gunBody: 0x291a2e, gunAccent: 0xc026d3, gunGlow: 0xf5d0fe, aura: 0xd946ef
      },
      champions: {
        img: 'assets/weapons/08_Champions_2025_cutout.png?v=1.0',
        clothColor: 0xffffff, clothEmissive: 0xf59e0b, clothEmInt: 0.82,
        hairColor: 0xfef3c7, hairEmissive: 0xf59e0b, hairEmInt: 0.72,
        pantsColor: 0x1c1710, gunBody: 0x1a1610, gunAccent: 0xfacc15, gunGlow: 0xfef9c3, aura: 0xfacc15
      }
    };
    const cfg = skinId ? themes[skinId] : null;

    if (this.ubhamMeshThemeSlots && this.hitFlashTimer <= 0) {
      this.ubhamMeshThemeSlots.forEach((slot) => {
        const mat = slot.material;
        if (!mat) return;
        if (!cfg) {
          if (mat.color && mat.color.setHex) mat.color.setHex(slot.origColor);
          if (mat.emissive && mat.emissive.setHex) {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0.0;
          }
        } else if (slot.name === 'Ubham_Hair') {
          if (mat.color && mat.color.setHex) mat.color.setHex(cfg.hairColor);
          if (mat.emissive && mat.emissive.setHex) {
            mat.emissive.setHex(cfg.hairEmissive);
            mat.emissiveIntensity = cfg.hairEmInt;
          }
        } else if (slot.name === 'Ubham_Haori_Cloth' || slot.name === 'Ubham_Sneakers') {
          if (mat.color && mat.color.setHex) mat.color.setHex(cfg.clothColor);
          if (mat.emissive && mat.emissive.setHex) {
            mat.emissive.setHex(cfg.clothEmissive);
            mat.emissiveIntensity = cfg.clothEmInt;
          }
        } else if (slot.name === 'Ubham_Cargo_Pants') {
          if (mat.color && mat.color.setHex) mat.color.setHex(cfg.pantsColor);
        }
      });
    }

    if (this.ubhamRifleParts && cfg) {
      const rp = this.ubhamRifleParts;
      if (rp.bodyMat && rp.bodyMat.color && rp.bodyMat.color.setHex) rp.bodyMat.color.setHex(cfg.gunBody);
      if (rp.accentMat && rp.accentMat.color && rp.accentMat.color.setHex) rp.accentMat.color.setHex(cfg.gunAccent);
      if (rp.glowMat && rp.glowMat.color && rp.glowMat.color.setHex) rp.glowMat.color.setHex(cfg.gunGlow);
      if (rp.gunArtMesh && cfg.img) {
        const tex = this.getUbhamWeaponTex(cfg.img);
        if (tex && rp.gunArtMesh.material) {
          rp.gunArtMesh.material.map = tex;
          rp.gunArtMesh.material.needsUpdate = true;
          rp.gunArtMesh.visible = true;
        } else {
          rp.gunArtMesh.visible = false;
        }
      }
    }
    if (this.ubhamDressAuraParts && cfg) {
      const dap = this.ubhamDressAuraParts;
      if (dap.ringMat && dap.ringMat.color && dap.ringMat.color.setHex) dap.ringMat.color.setHex(cfg.aura);
      if (dap.wispMat && dap.wispMat.color && dap.wispMat.color.setHex) dap.wispMat.color.setHex(cfg.gunGlow || cfg.aura);
    }
    if (this.auraLight && this.auraLight.color && this.auraLight.color.setHex) {
      this.auraLight.color.setHex(cfg ? cfg.aura : 0xa855f7);
    }
  }

  /**
   * Drives facial morph target influences cleanly across combat states when the loaded .glb provides them.
   */
  updateMorphExpressions(state, delta = 1 / 60) {
    if (!this.morphTargetMeshes || !this.morphTargetMeshes.length) return;
    const isCharging = state === 'super_charge' || state === 'intro';
    const isUltimate = state === 'super_attack';
    const isHit = state === 'hit' || state === 'knockdown' || state === 'swept_fall';
    const isAttack = state.startsWith('punch') || state.startsWith('kick') || state.startsWith('air_') || state === 'uppercut' || state === 'sweep';

    const targets = {
      brow_angry: isUltimate ? 1.0 : (isCharging ? 0.85 : (isAttack ? 0.72 : (isHit ? 0.25 : 0.0))),
      mouth_shout: isUltimate ? 1.0 : (isHit ? 0.7 : (isAttack ? 0.55 : (isCharging ? 0.4 : 0.0))),
      eyes_squint: isHit ? 0.92 : (isUltimate ? 0.75 : (isCharging ? 0.65 : (isAttack ? 0.45 : 0.0)))
    };

    const blend = Math.min(1, delta * 14);
    this.morphTargetMeshes.forEach((mesh) => {
      const dict = mesh.morphTargetDictionary;
      const inf = mesh.morphTargetInfluences;
      if (!dict || !inf) return;
      Object.keys(targets).forEach((morphName) => {
        const idx = dict[morphName];
        if (idx !== undefined && typeof inf[idx] === 'number') {
          inf[idx] += (targets[morphName] - inf[idx]) * blend;
        }
      });
    });
  }

  // ===================================================================
  // FIGHTKARO-STYLE 3D COMBAT KINEMATICS & ANIMATION LOGIC
  // ===================================================================
  updateAnimation(state, facing, delta, actionTime = 0, superType = null, hitType = 'hit_high', isDead = false, motion = null) {
    this.animTime += delta;
    this.currentFacing = facing;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= delta;
      if (this.hitFlashTimer <= 0) {
        this.restoreMaterials();
      }
    }

    // Dynamic ground contact shadow scaling with jumps and air tumbles
    if (this.contactShadow) {
      const height = Math.max(0, this.root.position.y);
      const scale = Math.max(0.3, 1.0 - (height * 0.18));
      this.contactShadow.scale.set(scale, scale, scale);
      this.contactShadow.material.opacity = Math.max(0.12, 0.85 - (height * 0.14));
    }

    if (this.blockShield) this.blockShield.visible = false;
    if (this.attackSpark) { this.attackSpark.visible = false; this.attackSpark.scale.set(1, 1, 1); }
    if (this.susanooGroup) this.susanooGroup.visible = false;
    if (this.superAura) this.superAura.visible = false;
    if (this.megaBlaster) this.megaBlaster.visible = false;

    // Seamless Fuzan <-> Imposter Brahmin transformation swap during Ultimate
    if (this.charId === 'fuzan' && this.defaultRig) {
      const isBrahminUlt = superType === 'imposter_brahmin' && !isDead &&
        (state === 'super_charge' || state === 'super_attack' || state === 'super_recovery') &&
        !!(this.brahminRig && this.brahminRig.root);
      const activeRig = isBrahminUlt ? this.brahminRig : this.defaultRig;
      this.defaultRig.root.visible = !isBrahminUlt;
      if (this.brahminRig && this.brahminRig.root) this.brahminRig.root.visible = isBrahminUlt;
      this.pelvis = activeRig.pelvis;
      this.torso = activeRig.torso;
      this.neck = activeRig.neck;
      this.head = activeRig.head;
      this.joints = activeRig.joints;
      this.fuzanKurtaFlaps = activeRig.kurtaFlaps;
      this.fuzanCigGroup = activeRig.cigGroup;
      this.fuzanCigEmberGlow = activeRig.cigEmberGlow;
      this.fuzanCigSmoke = activeRig.cigSmoke;
      this.fuzanHangerL = activeRig.hangerL;
      this.fuzanHangerR = activeRig.hangerR;
    }
    if (this.charId === 'ubham') {
      const activeSkin = isDead ? null : ((motion && motion.ubhamSkinId) || null);
      this.applyUbhamSkinTheme(activeSkin);
      if (this.ubhamRifleGroup) {
        this.ubhamRifleGroup.visible = !!(motion && motion.ubhamRifle && !isDead);
      }
      if (this.ubhamDressAuraGroup) {
        this.ubhamDressAuraGroup.visible = !!(activeSkin && !isDead);
        if (this.ubhamDressAuraGroup.visible && this.ubhamDressAuraParts) {
          this.ubhamDressAuraGroup.rotation.y += delta * 2.6;
          this.ubhamDressAuraParts.wisps.forEach((w, idx) => {
            const p = ((this.animTime * 2.4 + idx * 0.25) % 1.0);
            w.position.y = 1.05 + p * 0.95;
          });
          if (this.auraLight) this.auraLight.intensity = 2.6 + Math.sin(this.animTime * 7.0) * 0.45;
        }
      }
      if (this.ubhamPhoneGroup) {
        const showPhone = !!(motion && motion.ubhamPhonePose && !isDead);
        this.ubhamPhoneGroup.visible = showPhone;
        if (this.ubhamPhoneFlashMesh) {
          const flashing = !!(showPhone && motion && motion.ubhamPhotoFlash);
          this.ubhamPhoneFlashMesh.visible = flashing;
          if (flashing && this.ubhamPhoneFlashMesh.scale && this.ubhamPhoneFlashMesh.scale.setScalar) {
            this.ubhamPhoneFlashMesh.scale.setScalar(2.4 + Math.sin(this.animTime * 38) * 0.5);
          }
        }
      }
    }
    if (this.charId === 'shilion') {
      const showScooty = !!(motion && motion.shilionScooty && !isDead);
      const showCoke = !!(motion && motion.shilionDietCoke && !isDead);
      const showRage = !!(state === 'super_charge' && superType === 'activa_crash' && !isDead);
      const showWhistle = !!(state === 'super_charge' && superType === 'activa_crash' && actionTime < 0.85 && !isDead);
      if (this.shilionScootyGroup) {
        this.shilionScootyGroup.visible = showScooty;
        if (showScooty) {
          const isArriving = (state === 'super_charge' && superType === 'activa_crash' && actionTime < 0.88);
          const isLandingBounce = (state === 'super_charge' && superType === 'activa_crash' && actionTime >= 1.52 && actionTime < 1.72);
          if (isArriving) {
            const arriveP = Math.min(1, Math.max(0, (actionTime - 0.08) / 0.80));
            const easeOut = 1 - Math.pow(1 - arriveP, 3);
            this.shilionScootyGroup.position.set(0, 0, -3.8 * (1 - easeOut));
            const brakeDip = arriveP > 0.72
              ? Math.sin(((arriveP - 0.72) / 0.28) * Math.PI) * 0.085
              : -0.04 * Math.sin(arriveP * Math.PI);
            this.shilionScootyGroup.rotation.set(brakeDip, 0, -facing * 0.16 * Math.sin(arriveP * Math.PI));
          } else if (isLandingBounce) {
            const b = Math.sin(((actionTime - 1.52) / 0.20) * Math.PI);
            this.shilionScootyGroup.position.set(0, -0.055 * b, 0);
            this.shilionScootyGroup.rotation.set(0.03 * b, 0, 0);
          } else {
            this.shilionScootyGroup.position.set(0, 0, 0);
            this.shilionScootyGroup.rotation.set(0, 0, 0);
          }
          if (this.shilionScootyParts) {
            const speedSpin = state === 'super_attack' ? 28.0 : (isArriving ? 30.0 : 3.5);
            if (this.shilionScootyParts.wheelF) this.shilionScootyParts.wheelF.rotation.x += delta * speedSpin;
            if (this.shilionScootyParts.wheelR) this.shilionScootyParts.wheelR.rotation.x += delta * speedSpin;
            if (this.shilionScootyParts.exhaustPuffs) {
              this.shilionScootyParts.exhaustPuffs.forEach((puff, idx) => {
                const p = ((this.animTime * 3.8 + idx * 0.25) % 1.0);
                puff.position.z = -0.96 - p * 0.72;
                puff.position.y = 0.34 + p * 0.28;
                if (puff.scale && puff.scale.setScalar) puff.scale.setScalar(0.75 + p * 0.85);
              });
            }
          }
        } else {
          this.shilionScootyGroup.position.set(0, 0, 0);
          this.shilionScootyGroup.rotation.set(0, 0, 0);
        }
      }
      if (this.shilionWhistleGroup) {
        this.shilionWhistleGroup.visible = showWhistle;
        if (showWhistle && this.shilionWhistleParts) {
          const cyc = (actionTime * 3.6) % 1.0;
          const cyc2 = ((actionTime + 0.14) * 3.6) % 1.0;
          const { wave1, wave2, noteCore } = this.shilionWhistleParts;
          if (wave1) {
            wave1.position.z = cyc * 0.26;
            if (wave1.scale && wave1.scale.setScalar) wave1.scale.setScalar(0.55 + cyc * 1.15);
            if (wave1.material) wave1.material.opacity = Math.max(0, 0.95 * (1 - cyc));
          }
          if (wave2) {
            wave2.position.z = 0.08 + cyc2 * 0.32;
            if (wave2.scale && wave2.scale.setScalar) wave2.scale.setScalar(0.50 + cyc2 * 1.25);
            if (wave2.material) wave2.material.opacity = Math.max(0, 0.85 * (1 - cyc2));
          }
          if (noteCore) {
            noteCore.position.y = 0.10 + Math.sin(this.animTime * 16.0) * 0.05;
            noteCore.rotation.z += delta * 5.0;
          }
        }
      }
      if (this.shilionDietCokeGroup) {
        this.shilionDietCokeGroup.visible = showCoke;
        if (showCoke) {
          const isDropWindow = (state === 'super_charge' && superType === 'activa_crash' && actionTime >= 1.72 && actionTime < 2.52);
          const dropFrac = isDropWindow ? Math.max(0, 1 - (actionTime - 1.72) / 0.80) : 0;
          if (dropFrac > 0) {
            const dropH = Math.pow(dropFrac, 1.25) * 1.65;
            this.shilionDietCokeGroup.position.set(0, -0.075 - 0.19 * dropH, 0.075 + 0.98 * dropH);
            // Keep can upright so "Diet Coke" text reads crystal clear all the way down!
            this.shilionDietCokeGroup.rotation.set(Math.PI * 0.42, dropFrac * Math.PI * 1.6, 0.06 * Math.sin(dropFrac * 8.0));
            if (this.shilionDietCokeGroup.scale && typeof this.shilionDietCokeGroup.scale.setScalar === 'function') {
              this.shilionDietCokeGroup.scale.setScalar(1.62);
            }
          } else {
            this.shilionDietCokeGroup.position.set(0, -0.075, 0.075);
            this.shilionDietCokeGroup.rotation.set(Math.PI * 0.42, 0.05, 0);
            if (this.shilionDietCokeGroup.scale && typeof this.shilionDietCokeGroup.scale.setScalar === 'function') {
              this.shilionDietCokeGroup.scale.setScalar(1.30);
            }
          }
          if (this.shilionCokeDropFx) {
            if (this.shilionCokeDropFx.cokeTrail) this.shilionCokeDropFx.cokeTrail.visible = dropFrac > 0;
            if (this.shilionCokeDropFx.cokeHalo) this.shilionCokeDropFx.cokeHalo.visible = dropFrac > 0;
          }
        }
      }
      if (this.shilionRageGroup) {
        this.shilionRageGroup.visible = showRage;
        if (showRage && this.shilionRageGroup.scale && this.shilionRageGroup.scale.setScalar) {
          this.shilionRageGroup.scale.setScalar(1.0 + Math.sin(this.animTime * 22.0) * 0.22);
        }
      }
    }
    if (this.charId === 'kabir' && this.kabirHeartGroup) {
      const showHeart = !!(motion && motion.kabirHeart && !isDead);
      this.kabirHeartGroup.visible = showHeart;
      if (showHeart) {
        this.kabirHeartGroup.rotation.y += delta * 4.5;
      }
    }
    if (this.charId === 'mala') {
      const showHybrid = !!(motion && motion.malaHybrid && !isDead);
      const showWhistle = !!(motion && motion.malaWhistle && !isDead);
      if (this.malaTailFanGroup) {
        this.malaTailFanGroup.visible = showHybrid;
        if (showHybrid && this.malaTailFanGroup.userData && this.malaTailFanGroup.userData.feathers) {
          this.malaTailFanGroup.userData.feathers.forEach((f) => {
            f.grp.rotation.z = f.baseRotZ + Math.sin(this.animTime * 5.2 + f.phase) * 0.06;
            f.grp.rotation.x = Math.sin(this.animTime * 3.8 + f.phase) * 0.08;
          });
        }
      }
      if (this.malaCrestCrown) {
        this.malaCrestCrown.visible = showHybrid;
        if (showHybrid) this.malaCrestCrown.rotation.z = Math.sin(this.animTime * 7.5) * 0.12;
      }
      if (this.malaWingL) this.malaWingL.visible = showHybrid;
      if (this.malaWingR) this.malaWingR.visible = showHybrid;
      if (this.malaWhistleFX) {
        this.malaWhistleFX.visible = showWhistle;
        if (showWhistle && this.malaWhistleFX.scale) {
          const p = 0.8 + Math.abs(Math.sin(this.animTime * 16.0)) * 0.65;
          this.malaWhistleFX.scale.setScalar(p);
        }
      }
    }
    if (this.charId === 'raph' && this.raphShakerGroup) {
      const showShaker = !!(motion && motion.raphShaker && !isDead);
      this.raphShakerGroup.visible = showShaker;
      if (showShaker && state === 'super_charge') {
        const beats = (motion && Array.isArray(motion.raphBeatTimes) && motion.raphBeatTimes.length === 4)
          ? motion.raphBeatTimes
          : [0.05, 0.78, 1.55, 2.95];
        const b1 = beats[1] || 0.78;
        const b2 = beats[2] || 1.55;
        const b3 = beats[3] || 2.95;
        const popStart = b2 + Math.max(0.35, (b3 - b2) * 0.72);
        const popFrac = Math.max(0, Math.min(1, (actionTime - popStart) / Math.max(0.22, b3 - popStart)));
        if (actionTime < b1) {
          const p1 = Math.sin(Math.min(1, actionTime / Math.max(0.35, b1 * 0.72)) * Math.PI);
          this.raphShakerGroup.rotation.z = -0.18 + p1 * 0.48;
        } else if (actionTime < b2) {
          const p2 = Math.sin(Math.min(1, (actionTime - b1) / Math.max(0.35, (b2 - b1) * 0.72)) * Math.PI);
          this.raphShakerGroup.rotation.z = -0.18 - p2 * 0.52;
        } else {
          this.raphShakerGroup.rotation.z = -0.18 + Math.sin(this.animTime * 34.0) * 0.46;
        }
        if (this.raphShakerLidGroup) {
          this.raphShakerLidGroup.position.y = 0.125 + popFrac * 0.40;
          this.raphShakerLidGroup.rotation.z = popFrac * 1.15;
        }
        if (this.raphShakerFrothBurst) {
          this.raphShakerFrothBurst.visible = popFrac > 0.08;
          if (this.raphShakerFrothBurst.visible && this.raphShakerFrothBurst.scale && this.raphShakerFrothBurst.scale.setScalar) {
            this.raphShakerFrothBurst.scale.setScalar(0.65 + popFrac * 1.65 + Math.sin(this.animTime * 26) * 0.14);
          }
        }
      } else {
        this.raphShakerGroup.rotation.z = -0.18;
        if (this.raphShakerLidGroup) {
          this.raphShakerLidGroup.position.y = 0.125;
          this.raphShakerLidGroup.rotation.z = 0;
        }
        if (this.raphShakerFrothBurst) this.raphShakerFrothBurst.visible = false;
      }
    }
    const showFettaGoo = !!(motion && motion.fettaGoo && !isDead);
    const showFettaNausea = !!(motion && motion.fettaNausea && !isDead);
    if (this.fettaGooGroup) {
      this.fettaGooGroup.visible = showFettaGoo;
      if (showFettaGoo && this.fettaGooParts) {
        const timeLeft = typeof motion.fettaGooTimeLeft === 'number' ? motion.fettaGooTimeLeft : 3.0;
        const peelOut = timeLeft < 0.35 ? Math.max(0.2, timeLeft / 0.35) : 1.0;
        this.fettaGooParts.blobs.forEach((b) => {
          const wob = 1.0 + Math.sin(this.animTime * 7.5 + b.userData.phase) * 0.07;
          b.scale.set(b.userData.sx * wob * peelOut, b.userData.sy * (1.0 / wob) * peelOut, b.userData.sz * wob * peelOut);
          b.position.y = b.userData.baseY + Math.sin(this.animTime * 5.0 + b.userData.phase) * 0.025;
        });
        this.fettaGooParts.drips.forEach((d) => {
          const stretch = 0.85 + ((this.animTime * 0.6 + d.userData.phase) % 0.65);
          d.scale.set(1, stretch, 1);
          d.position.y = d.userData.baseY - (stretch - 0.85) * 0.18;
        });
      }
    }
    if (this.fettaSpiralEyesGroup) {
      this.fettaSpiralEyesGroup.visible = showFettaNausea;
      if (showFettaNausea) {
        const [eyeL, eyeR] = this.fettaSpiralEyesGroup.children || [];
        if (eyeL) eyeL.rotation.z += delta * 15.0;
        if (eyeR) eyeR.rotation.z -= delta * 15.0;
      }
    }
    if (this.fettaVomitGroup) {
      this.fettaVomitGroup.visible = showFettaNausea;
      if (showFettaNausea && this.fettaVomitParts) {
        const pulse = 0.92 + Math.sin(this.animTime * 22.0) * 0.18;
        if (this.fettaVomitParts.jet) {
          this.fettaVomitParts.jet.scale.set(pulse, 1.0 + Math.sin(this.animTime * 16.0) * 0.08, pulse);
        }
        if (this.fettaVomitParts.mouthRing && this.fettaVomitParts.mouthRing.scale) {
          this.fettaVomitParts.mouthRing.scale.setScalar(0.85 + Math.sin(this.animTime * 20.0) * 0.25);
        }
        this.fettaVomitParts.vDrops.forEach((vd) => {
          const prog = (this.animTime * 2.1 + vd.userData.phase) % 1.0;
          vd.position.set(vd.userData.sideJitter * prog, -prog * prog * 1.15 - prog * 0.15, prog * 0.68);
          if (vd.scale && vd.scale.setScalar) vd.scale.setScalar(1.15 - prog * 0.45);
        });
      }
    }
    if (this.fettaVomitPuddle) {
      this.fettaVomitPuddle.visible = showFettaNausea;
      if (showFettaNausea && this.fettaVomitPuddle.scale && this.fettaVomitPuddle.scale.setScalar) {
        this.fettaVomitPuddle.scale.setScalar(0.85 + Math.sin(this.animTime * 8.0) * 0.08);
      }
    }
    this.applyPaleGreenNauseaTint(showFettaNausea);
    const isBlackDog = !!(motion && motion.blackDogForm && !isDead);
    if (isBlackDog && !this.blackDogGroup) {
      this.buildBlackDogForm();
    }
    if (this.modelGroup) this.modelGroup.visible = !isBlackDog;
    if (this.blackDogGroup) {
      this.blackDogGroup.visible = isBlackDog;
      if (isBlackDog && this.blackDogParts) {
        const scurry = this.animTime * 24.0;
        const hitBounce = (state === 'knockdown' || state === 'hit') ? 0.22 : 0.0;
        this.blackDogGroup.rotation.y = this.visualFacingY || (facing * Math.PI * 0.28);
        this.blackDogGroup.position.y = Math.abs(Math.sin(scurry * 0.5)) * 0.06 + hitBounce;
        if (this.blackDogParts.headGrp) {
          this.blackDogParts.headGrp.rotation.z = Math.sin(this.animTime * 28.0) * 0.14;
          this.blackDogParts.headGrp.rotation.x = Math.sin(this.animTime * 18.0) * 0.10 - (hitBounce > 0 ? 0.25 : 0);
        }
        if (this.blackDogParts.tail) {
          this.blackDogParts.tail.rotation.z = Math.sin(this.animTime * 34.0) * 0.45;
        }
        if (this.blackDogParts.legs) {
          this.blackDogParts.legs.forEach((lg, idx) => {
            lg.rotation.x = Math.sin(scurry + idx * Math.PI * 0.5) * 0.55;
          });
        }
      }
    }
    const isDrunkFrenzy = !!(motion && motion.drunk && !isDead);
    if (this.dizzyStars) {
      const showStars = (state === 'knockdown' && !!isDead) || isDrunkFrenzy || !!(motion && motion.dizzy && !isDead) || !!(motion && motion.fettaNausea && !isDead);
      this.dizzyStars.visible = showStars;
      if (showStars) {
        this.dizzyStars.rotation.y += delta * (isDrunkFrenzy ? 6.4 : 4.6);
        this.dizzyStars.children.forEach((star, idx) => {
          star.rotation.y += delta * 5.2;
          star.position.y = Math.sin(this.animTime * 6 + idx * 2.1) * 0.045;
        });
      }
    }

    if (this.umangPropGroup) {
      const isEating = state === 'super_charge' && superType === 'umang_goli' && !isDead;
      this.umangPropGroup.visible = isEating;
      if (isEating) {
        // Synced to Candy MAL's 4.416s voice dialogue: hold packet -> lift/pour -> swallow right as audio finishes!
        const eatP = Math.min(1, actionTime / 4.45);
        const liftT = Math.max(0, Math.min(1, (eatP - 0.22) / 0.54));
        const swallowT = Math.max(0, Math.min(1, (eatP - 0.78) / 0.22));
        if (this.umangPacket) {
          // Stage 1: Hold full packet prominently in front; Stage 2: Raise & tip packet straight into mouth!
          this.umangPacket.position.set(
            -0.06 * (1 - liftT),
            -0.28 + liftT * 0.22,
            0.44 - liftT * 0.14
          );
          this.umangPacket.rotation.z = 0.14 - liftT * 1.35;
          this.umangPacket.rotation.y = Math.sin(this.animTime * 3.5) * 0.12 * (1 - liftT);
          const pScale = swallowT > 0 ? Math.max(0.01, 1.15 * (1 - swallowT)) : (1.15 + Math.sin(eatP * Math.PI) * 0.08);
          if (this.umangPacket.scale && this.umangPacket.scale.setScalar) this.umangPacket.scale.setScalar(pScale);
        }
        if (this.umangGoli) {
          const pour = Math.max(0, Math.min(1, (eatP - 0.36) / 0.40));
          this.umangGoli.position.set(
            0.10 * (1 - pour),
            -0.24 + pour * 0.14,
            0.42 - pour * 0.16
          );
          const sc = eatP > 0.76 ? Math.max(0.01, 1.0 - (eatP - 0.76) * 5.5) : 1.0;
          if (this.umangGoli.scale && this.umangGoli.scale.setScalar) this.umangGoli.scale.setScalar(sc);
        }
      }
    }

    if (this.charId === 'goku' && this.hitFlashTimer <= 0) {
      const isSsj = state === 'super_charge' || state === 'super_attack' || state === 'super_recovery';
      if (this.hairMat) {
        if (this.hairMat.color) this.hairMat.color.setHex(isSsj ? 0xffdf4d : this.baseHairCol);
        if (this.hairMat.emissive) {
          this.hairMat.emissive.setHex(isSsj ? 0xffb700 : 0x000000);
          this.hairMat.emissiveIntensity = isSsj ? 0.55 : 0;
        }
      }
      if (this.gokuHairMat) {
        if (this.gokuHairMat.color) this.gokuHairMat.color.setHex(isSsj ? 0xffef5c : 0xffffff);
        if (this.gokuHairMat.emissive) {
          this.gokuHairMat.emissive.setHex(isSsj ? 0xffb700 : 0x000000);
          this.gokuHairMat.emissiveIntensity = isSsj ? 0.85 : 0;
        }
      }
    }

    if (this.charId === 'itachi') {
      const isSharingan = state === 'super_charge' || state === 'super_attack' || state === 'super_recovery';
      if (this.sharinganGroup) {
        this.sharinganGroup.visible = isSharingan;
        if (isSharingan) {
          const isBlazing = state === 'super_charge' || state === 'super_attack';
          const pulse = isBlazing ? (1.12 + Math.sin(this.animTime * 22) * 0.14) : 1.0;
          if (this.sharinganLeft) this.sharinganLeft.rotation.z += delta * (isBlazing ? 9.5 : 5.2);
          if (this.sharinganRight) this.sharinganRight.rotation.z += delta * (isBlazing ? 9.5 : 5.2);
          if (this.sharinganGlowL && this.sharinganGlowL.scale && this.sharinganGlowL.scale.setScalar) {
            this.sharinganGlowL.scale.setScalar(pulse * 1.35);
          }
          if (this.sharinganGlowR && this.sharinganGlowR.scale && this.sharinganGlowR.scale.setScalar) {
            this.sharinganGlowR.scale.setScalar(pulse * 1.35);
          }
          if (this.sharinganGlowMat) {
            this.sharinganGlowMat.opacity = isBlazing ? 1.0 : 0.72;
            if (this.sharinganGlowMat.color && this.sharinganGlowMat.color.setHex) {
              this.sharinganGlowMat.color.setHex(0xff0022);
            }
          }
          if (this.sharinganIrisMat && this.sharinganIrisMat.color && this.sharinganIrisMat.color.setHex) {
            this.sharinganIrisMat.color.setHex(isBlazing ? 0xff3b52 : 0xffffff);
          }
        }
      }
      if (this.eyeLight) {
        this.eyeLight.intensity = !isSharingan ? 0 : (state === 'super_attack' ? 7.2 : (state === 'super_charge' ? 5.8 : 1.8));
      }
      if (this.normalEyes) {
        this.normalEyes.forEach(mesh => { mesh.visible = !isSharingan; });
      }
      if (this.auraLight) {
        if (isSharingan) {
          this.auraLight.position.set(facing * 0.15, 2.85, 0.85);
        } else {
          this.auraLight.position.set(0, 1.6, 0.9);
          this.auraLight.intensity = 0.65;
        }
      }
    }

    if (this.fuzanCigGroup) {
      const showBrahminProps = (state === 'super_charge' || state === 'super_attack' || state === 'super_recovery') && superType === 'imposter_brahmin' && !isDead;
      this.fuzanCigGroup.visible = showBrahminProps;
      if (showBrahminProps) {
        if (this.fuzanCigEmberGlow && this.fuzanCigEmberGlow.scale && this.fuzanCigEmberGlow.scale.setScalar) {
          this.fuzanCigEmberGlow.scale.setScalar(0.85 + Math.sin(this.animTime * 22) * 0.25);
        }
        if (this.fuzanCigSmoke) {
          this.fuzanCigSmoke.forEach((puff, idx) => {
            const cyc = (this.animTime * 1.4 + idx * 0.25) % 1;
            puff.position.set(Math.sin(this.animTime * 4 + idx) * 0.03, 0.22 + cyc * 0.22, -cyc * 0.14);
            if (puff.scale && puff.scale.setScalar) puff.scale.setScalar(0.75 + cyc * 0.8);
          });
        }
      }
      if (this.fuzanHangerL) this.fuzanHangerL.visible = showBrahminProps;
      if (this.fuzanHangerR) this.fuzanHangerR.visible = showBrahminProps;
    }

    // Base facing orientation: faces opponent on forward/idle/attacks, turns away on walk_back, faces front on Padmasana, and full side-ride on Activa
    const baseFacingY = facing === 1 ? (Math.PI * 0.28) : (-Math.PI * 0.28);
    const isBrahminMeditating = (state === 'super_charge' && superType === 'imposter_brahmin' && !isDead);
    const isScootyRiding = (this.charId === 'shilion' && !isDead && (state === 'super_attack' || (state === 'super_charge' && actionTime >= 0.05)) && superType === 'activa_crash');
    const targetFacingY = isBrahminMeditating ? 0 : (isScootyRiding ? facing * Math.PI * 0.45 : (state === 'walk_back' ? -baseFacingY : baseFacingY));
    if (typeof this.visualFacingY !== 'number') this.visualFacingY = baseFacingY;
    this.visualFacingY += (targetFacingY - this.visualFacingY) * Math.min(1, delta * 14);
    this.modelGroup.rotation.y = this.visualFacingY;

    // Target transforms for joints
    const j = this.joints;
    let pelvisX = 0;
    let pelvisY = 1.45;
    let pelvisZ = 0;
    let pelvisRot = { x: 0, y: 0, z: 0 };
    let isShilionFlipping = false;
    let torsoRot = { x: 0, y: 0, z: 0 };
    let headRot = { x: 0, y: 0, z: 0 };

    // Default neutral limb angles
    let lShoulder = { x: -0.65, y: 0, z: 0.25 };
    let rShoulder = { x: -0.65, y: 0, z: -0.25 };
    let lElbow = { x: -1.35, y: 0, z: 0 };
    let rElbow = { x: -1.35, y: 0, z: 0 };

    let lHip = { x: 0, y: 0, z: 0 };
    let rHip = { x: 0, y: 0, z: 0 };
    let lKnee = { x: 0, y: 0, z: 0 };
    let rKnee = { x: 0, y: 0, z: 0 };

    let mPos = { x: 0, y: 0, z: 0 };
    let mRot = { x: 0, y: 0, z: 0 };
    let lerpSpeed = 0.35;
    let leftHandMode = 'fist';
    let rightHandMode = 'fist';

    const isFwdLeadL = (facing === 1);

    // -----------------------------------------------------------------
    // 1. IDLE (Athletic Boxing / Martial Arts Brawler Guard Stance)
    // -----------------------------------------------------------------
    if (state === 'idle') {
      const breath = Math.sin(this.animTime * 4.6);
      const sway = Math.sin(this.animTime * 2.4);
      pelvisY = 1.4 + breath * 0.04;
      mPos.x = sway * 0.035;

      // Grounded athletic stance: torso angled ~35° toward opponent, head locked on target
      torsoRot.y = isFwdLeadL ? (0.42 + sway * 0.04) : (-0.42 + sway * 0.04);
      torsoRot.x = 0.13 + breath * 0.02;
      headRot.y = isFwdLeadL ? -0.34 : 0.34;
      headRot.x = 0.06;
      if (this.charId === 'mala') {
        headRot.x += Math.sin(this.animTime * 6.8) * 0.14;
        headRot.z = Math.sin(this.animTime * 3.4) * 0.10;
      }

      // Both fists guarding chin/cheek with rhythmic boxing bob & weave
      if (isFwdLeadL) {
        lShoulder.x = -0.88 + breath * 0.05;
        lShoulder.z = 0.22;
        lElbow.x = -1.78 + breath * 0.04; // Lead fist guarding brow/cheek
        rShoulder.x = -0.76 - breath * 0.04;
        rShoulder.z = -0.18;
        rElbow.x = -1.98; // Rear fist tight against jaw
        lHip.x = -0.34;
        lKnee.x = 0.54; // Bent athletic knees
        rHip.x = 0.3;
        rKnee.x = 0.42;
      } else {
        rShoulder.x = -0.88 + breath * 0.05;
        rShoulder.z = -0.22;
        rElbow.x = -1.78 + breath * 0.04;
        lShoulder.x = -0.76 - breath * 0.04;
        lShoulder.z = 0.18;
        lElbow.x = -1.98;
        rHip.x = -0.34;
        rKnee.x = 0.54;
        lHip.x = 0.3;
        lKnee.x = 0.42;
      }
    }
    // -----------------------------------------------------------------
    // 1b. CHARACTER-SPECIFIC PRE-FIGHT INTRO ENTRANCES
    // -----------------------------------------------------------------
    else if (state === 'intro') {
      const t = this.animTime;
      const introProgress = Math.min(1, actionTime / 1.2);
      if (this.charId === 'detective') {
        // Inspector Clue: Fedora brim tip + forward detective scan
        pelvisY = 1.44;
        torsoRot.x = 0.14; torsoRot.y = isFwdLeadL ? 0.28 : -0.28;
        headRot.z = -facing * 0.14; headRot.y = isFwdLeadL ? -0.18 : 0.18;
        rShoulder.x = -1.68; rShoulder.z = -0.25; rElbow.x = -1.78;
        lShoulder.x = -0.42; lElbow.x = -1.45;
        lerpSpeed = 0.42;
      } else if (this.charId === 'wizard') {
        // Cyber Mage: Floating levitation & dual spell channeling
        pelvisY = 1.44;
        mPos.y = 0.28 + Math.sin(t * 6.2) * 0.07;
        torsoRot.x = -0.08;
        lShoulder.x = -1.08; lShoulder.z = -0.45; lElbow.x = -1.05;
        rShoulder.x = -1.08; rShoulder.z = 0.45; rElbow.x = -1.05;
        lHip.x = -0.18; rHip.x = 0.12; lKnee.x = 0.35; rKnee.x = 0.25;
        if (this.auraLight) this.auraLight.intensity = 2.5;
        lerpSpeed = 0.45;
      } else if (this.charId === 'explorer') {
        // Compass Scout: Shades brow scanning horizon with confident stride
        pelvisY = 1.42;
        torsoRot.y = isFwdLeadL ? 0.32 : -0.32;
        headRot.y = isFwdLeadL ? -0.24 : 0.24;
        lShoulder.x = -1.75; lShoulder.z = 0.18; lElbow.x = -1.85;
        rShoulder.x = 0.22; rElbow.x = -1.42;
        lHip.x = -0.32; lKnee.x = 0.48; rHip.x = 0.25;
        lerpSpeed = 0.42;
      } else if (this.charId === 'golem') {
        // Pyre Titan: Raises heavy obsidian fists then stomps down with power
        const beat = introProgress < 0.45 ? 0 : 1;
        pelvisY = beat ? 1.24 : 1.46;
        mPos.y = beat ? -0.08 : 0.12;
        torsoRot.x = beat ? 0.24 : -0.16;
        lShoulder.x = beat ? -0.65 : -2.25; lShoulder.z = beat ? -0.55 : -0.28; lElbow.x = -1.15;
        rShoulder.x = beat ? -0.65 : -2.25; rShoulder.z = beat ? 0.55 : 0.28; rElbow.x = -1.15;
        lHip.x = beat ? -0.52 : -0.2; lKnee.x = beat ? 0.85 : 0.32;
        rHip.x = beat ? -0.52 : -0.2; rKnee.x = beat ? 0.85 : 0.32;
        if (this.auraLight) this.auraLight.intensity = 2.8;
        lerpSpeed = 0.52;
      } else if (this.charId === 'goku') {
        // Goku: Focused Saiyan horse stance + ki power-up burst
        pelvisY = 1.22;
        mPos.y = -0.08 + Math.sin(t * 22) * 0.015;
        torsoRot.x = 0.14; torsoRot.y = isFwdLeadL ? 0.35 : -0.35;
        headRot.y = isFwdLeadL ? -0.28 : 0.28;
        lShoulder.x = 0.22; lShoulder.z = -0.28; lElbow.x = -1.45;
        rShoulder.x = 0.22; rShoulder.z = 0.28; rElbow.x = -1.45;
        lHip.x = -0.45; lKnee.x = 0.72; rHip.x = 0.4; rKnee.x = 0.62;
        if (this.auraLight) this.auraLight.intensity = 3.0;
        lerpSpeed = 0.5;
      } else if (this.charId === 'itachi') {
        // Itachi Uchiha: Calm motionless two-finger shinobi seal before face
        pelvisY = 1.44;
        torsoRot.y = -facing * 0.22;
        headRot.y = facing * 0.16; headRot.x = 0.04;
        rShoulder.x = -1.28; rShoulder.z = -0.24; rElbow.x = -1.82;
        lShoulder.x = 0.28; lShoulder.z = 0.15; lElbow.x = -0.48;
        rightHandMode = 'seal';
        leftHandMode = 'relax';
        lerpSpeed = 0.45;
      } else if (this.charId === 'candymal') {
        // Candy MAL: Heavyweight chest thump + wide grounded brawler stance
        const bounce = Math.sin(introProgress * Math.PI * 3.0);
        pelvisY = 1.36 + Math.max(0, bounce) * 0.04;
        torsoRot.x = 0.12; torsoRot.y = isFwdLeadL ? 0.24 : -0.24;
        headRot.y = isFwdLeadL ? -0.18 : 0.18;
        lShoulder.x = -0.85; lShoulder.z = -0.35; lElbow.x = -1.65;
        rShoulder.x = -0.92 + Math.abs(bounce) * 0.25; rShoulder.z = 0.22; rElbow.x = -1.78;
        lHip.x = -0.26; lKnee.x = 0.44; rHip.x = 0.24; rKnee.x = 0.42;
        if (this.auraLight) this.auraLight.intensity = 2.4;
        lerpSpeed = 0.46;
      } else if (this.charId === 'fuzan') {
        // Fuzan Mistisuji: Sleek Bengali martial crouch + indigo Panjabi sleeve adjust
        const cuffPull = Math.sin(introProgress * Math.PI * 2.0);
        pelvisY = 1.44;
        torsoRot.x = 0.08; torsoRot.y = isFwdLeadL ? 0.28 : -0.28;
        headRot.y = isFwdLeadL ? -0.22 : 0.22; headRot.x = 0.04;
        lShoulder.x = -0.88 - Math.max(0, cuffPull) * 0.18; lShoulder.z = -0.22; lElbow.x = -1.72;
        rShoulder.x = -0.96 + Math.max(0, -cuffPull) * 0.18; rShoulder.z = 0.22; rElbow.x = -1.68;
        lHip.x = -0.28; lKnee.x = 0.46; rHip.x = 0.28; rKnee.x = 0.44;
        leftHandMode = 'open'; rightHandMode = 'fist';
        if (this.auraLight) this.auraLight.intensity = 2.3;
        lerpSpeed = 0.48;
      } else if (this.charId === 'ubham') {
        // Screenshot Ubham: Camera-frame hand box [ ] + sharp agile stance
        pelvisY = 1.44;
        torsoRot.y = -facing * 0.16;
        headRot.y = facing * 0.12; headRot.x = 0.04;
        lShoulder.x = -1.32; lShoulder.z = -0.18; lElbow.x = -1.75;
        rShoulder.x = -1.32; rShoulder.z = 0.18; rElbow.x = -1.75;
        lHip.x = -0.24; lKnee.x = 0.42; rHip.x = 0.24; rKnee.x = 0.38;
        leftHandMode = 'open'; rightHandMode = 'open';
        if (this.auraLight) this.auraLight.intensity = 2.5;
        lerpSpeed = 0.5;
      } else if (this.charId === 'shilion') {
        // Shi Lion: Short-tempered broad heavyweight glaring & shaking angry fist!
        const temper = Math.sin(t * 20.0);
        pelvisY = 1.38;
        mPos.y = Math.abs(temper) * 0.025;
        torsoRot.x = 0.14; torsoRot.y = isFwdLeadL ? 0.26 : -0.26;
        headRot.x = 0.08; headRot.y = isFwdLeadL ? -0.20 : 0.20;
        rShoulder.x = -1.25 + temper * 0.18; rShoulder.z = 0.18; rElbow.x = -1.45;
        lShoulder.x = -0.68; lShoulder.z = -0.24; lElbow.x = -1.55;
        lHip.x = -0.28; lKnee.x = 0.46; rHip.x = 0.26; rKnee.x = 0.42;
        leftHandMode = 'fist'; rightHandMode = 'fist';
        if (this.auraLight) this.auraLight.intensity = 2.6;
        lerpSpeed = 0.48;
      } else if (this.charId === 'kabir') {
        // Kabir Singh: Intense calm glare adjusting aviator sunglasses before battle
        pelvisY = 1.44;
        torsoRot.y = isFwdLeadL ? 0.30 : -0.30;
        headRot.y = isFwdLeadL ? -0.24 : 0.24; headRot.x = 0.04;
        rShoulder.x = -1.52; rShoulder.z = -0.18; rElbow.x = -1.78;
        lShoulder.x = -0.36; lShoulder.z = -0.22; lElbow.x = -1.15;
        lHip.x = -0.26; lKnee.x = 0.44; rHip.x = 0.26; rKnee.x = 0.40;
        leftHandMode = 'relax'; rightHandMode = 'seal';
        if (this.auraLight) this.auraLight.intensity = 2.4;
        lerpSpeed = 0.48;
      } else if (this.charId === 'fuzan_avatar') {
        const pulse = Math.sin(t * 7.0);
        pelvisY = 1.44;
        torsoRot.y = isFwdLeadL ? 0.34 : -0.34;
        headRot.y = isFwdLeadL ? -0.26 : 0.26; headRot.x = -0.04;
        rShoulder.x = -1.42 + pulse * 0.08; rShoulder.z = 0.24; rElbow.x = -0.58;
        lShoulder.x = -0.62; lShoulder.z = -0.34; lElbow.x = -1.25;
        lHip.x = -0.32; lKnee.x = 0.46; rHip.x = 0.28; rKnee.x = 0.38;
        leftHandMode = 'open'; rightHandMode = 'grip';
        if (this.auraLight) this.auraLight.intensity = 2.8;
        lerpSpeed = 0.48;
      } else if (this.charId === 'mala') {
        // Mala the Mayur King: Hilarious proud peacock wing-flap strut + neck-bob squawk!
        const flap = Math.sin(t * 15.0);
        pelvisY = 1.44 + Math.abs(flap) * 0.05;
        torsoRot.x = -0.12; torsoRot.y = Math.sin(t * 4.2) * 0.28;
        headRot.x = Math.sin(t * 12.0) * 0.22; headRot.z = flap * 0.14;
        lShoulder.x = -0.75 + flap * 0.42; lShoulder.z = -0.88 - flap * 0.32; lElbow.x = -1.15;
        rShoulder.x = -0.75 + flap * 0.42; rShoulder.z = 0.88 + flap * 0.32; rElbow.x = -1.15;
        lHip.x = -0.28 + Math.max(0, flap) * 0.25; lKnee.x = 0.48; rHip.x = 0.22; rKnee.x = 0.34;
        leftHandMode = 'open'; rightHandMode = 'open';
        if (this.auraLight) this.auraLight.intensity = 2.6;
        lerpSpeed = 0.52;
      }
    }
    // -----------------------------------------------------------------
    else if (state === 'walk_fwd') {
      const stride = Math.sin(this.animTime * 9.5);
      const lift = Math.max(0, Math.cos(this.animTime * 9.5));
      pelvisY = 1.41 + Math.abs(stride) * 0.06;
      mRot.z = -0.1 * facing; // Athletic forward lean without stiff tilt

      // Heel-toe leg stride & counter-rotating hips/shoulders
      lHip.x = stride * 0.68;
      rHip.x = -stride * 0.68;
      lKnee.x = 0.22 + Math.max(0, -stride * 0.85) + lift * 0.18;
      rKnee.x = 0.22 + Math.max(0, stride * 0.85) + Math.max(0, -lift) * 0.18;

      // Active combat loose guard rather than stiff pendulum arms
      lShoulder.x = -0.78 - stride * 0.32;
      rShoulder.x = -0.72 + stride * 0.32;
      lElbow.x = -1.68;
      rElbow.x = -1.78;
      torsoRot.y = (isFwdLeadL ? 0.35 : -0.35) + stride * 0.18;
      headRot.y = isFwdLeadL ? -0.28 : 0.28;
      leftHandMode = 'relax';
      rightHandMode = 'relax';
    }
    // -----------------------------------------------------------------
    // 3. WALK BACKWARD (Turns & Looks Backward Relative to Opponent!)
    // -----------------------------------------------------------------
    else if (state === 'walk_back') {
      const stride = Math.sin(this.animTime * 9.0);
      const lift = Math.max(0, Math.cos(this.animTime * 9.0));
      pelvisY = 1.41 + Math.abs(stride) * 0.055;
      // Since modelGroup smoothly rotated toward retreat side (-baseFacingY), step forward in retreat direction
      mRot.z = 0.09 * facing;

      lHip.x = stride * 0.62;
      rHip.x = -stride * 0.62;
      lKnee.x = 0.22 + Math.max(0, -stride * 0.78) + lift * 0.16;
      rKnee.x = 0.22 + Math.max(0, stride * 0.78) + Math.max(0, -lift) * 0.16;

      lShoulder.x = -0.82 - stride * 0.26;
      rShoulder.x = -0.78 + stride * 0.26;
      lElbow.x = -1.75;
      rElbow.x = -1.82;
      torsoRot.y = (isFwdLeadL ? -0.26 : 0.26) + stride * 0.14;
      headRot.y = isFwdLeadL ? 0.18 : -0.18;
    }
    // -----------------------------------------------------------------
    // 4. JUMP (Airborne Tuck with Knees Raised)
    // -----------------------------------------------------------------
    else if (state === 'jump_prepare') {
      pelvisY = 0.96; mPos.y = -0.08; torsoRot.x = 0.18;
      lHip.x = -1.15; rHip.x = -1.15; lKnee.x = 1.75; rKnee.x = 1.75;
      lShoulder.x = -0.95; rShoulder.x = -0.95; lerpSpeed = 0.62;
    }
    else if (state === 'jump') {
      lHip.x = -0.95;
      lKnee.x = 1.45;
      rHip.x = -0.75;
      rKnee.x = 1.25;

      lShoulder.x = -1.25;
      rShoulder.x = -1.25;
      lElbow.x = -0.85;
      rElbow.x = -0.85;
    }
    else if (state === 'sweep') {
      const phase = Math.min(1, actionTime / 0.72);
      const extension = phase < 0.3 ? phase / 0.3 * 0.18 : Math.sin(Math.min(1, (phase - 0.3) / 0.7) * Math.PI);
      const supportHip = isFwdLeadL ? 'left' : 'right';
      pelvisY = 0.62 + extension * 0.06; torsoRot.x = 0.55; torsoRot.y = -0.12 * facing;
      mPos.x = facing * extension * 0.25;
      if (supportHip === 'left') {
        lHip.x = -0.75; lKnee.x = 2.0;
        rHip.x = -1.45 - extension * 0.25; rHip.z = 0.15 * facing; rKnee.x = 0.05 + extension * 0.1;
      } else {
        rHip.x = -0.75; rKnee.x = 2.0;
        lHip.x = -1.45 - extension * 0.25; lHip.z = -0.15 * facing; lKnee.x = 0.05 + extension * 0.1;
      }
      lShoulder.x = -0.15; rShoulder.x = -0.15; lElbow.x = -1.85; rElbow.x = -1.85; lerpSpeed = 0.72;
      if (this.attackSpark) { this.attackSpark.visible = phase > 0.3 && phase < 0.8; this.attackSpark.position.set(1.45 * facing, 0.28, 0.14); }
    }
    else if (state.startsWith('air_')) {
      const kick = state.includes('kick');
      const forward = state === 'air_forward_kick' || state === 'air_combo_kick';
      const down = state === 'air_dive_kick';
      const combo = state.includes('combo');
      const phase = Math.min(1, actionTime / 0.48);
      const strike = Math.sin(Math.min(1, phase * 1.4) * Math.PI);
      pelvisY = 1.22; torsoRot.x = down ? 0.5 : (forward ? -0.28 : -0.08);
      torsoRot.y = -facing * (forward ? 0.22 : 0.05);
      lShoulder.x = combo ? -1.6 : -1.1; rShoulder.x = combo ? -1.6 : -1.1;
      lElbow.x = -1.1; rElbow.x = -1.1;
      if (kick) {
        const hip = isFwdLeadL ? 'right' : 'left';
        if (hip === 'right') { rHip.x = (down ? -0.7 : -1.0) - strike * (forward ? 1.3 : 0.95); rKnee.x = down ? 0.1 : 0.25; lHip.x = 0.45; lKnee.x = 0.7; }
        else { lHip.x = (down ? -0.7 : -1.0) - strike * (forward ? 1.3 : 0.95); lKnee.x = down ? 0.1 : 0.25; rHip.x = 0.45; rKnee.x = 0.7; }
      } else {
        const arm = isFwdLeadL ? 'left' : 'right';
        if (arm === 'left') { lShoulder.x = -0.85 - strike * 0.9; lElbow.x = -1.3 + strike * 1.05; }
        else { rShoulder.x = -0.85 - strike * 0.9; rElbow.x = -1.3 + strike * 1.05; }
        lHip.x = -0.6; rHip.x = -0.6; lKnee.x = 0.95; rKnee.x = 0.95;
      }
      if (this.attackSpark) { this.attackSpark.visible = strike > 0.55; this.attackSpark.position.set((kick ? 1.45 : 1.15) * facing, down ? 0.72 : 1.65, 0.15); }
      lerpSpeed = 0.75;
    }
    else if (state === 'landing_recovery' || state === 'swept_ground') {
      pelvisY = 0.55; mPos.y = -0.72; torsoRot.x = 0.35;
      lHip.x = -0.75; rHip.x = -0.75; lKnee.x = 1.2; rKnee.x = 1.2;
      lShoulder.x = -0.15; rShoulder.x = -0.15; lerpSpeed = 0.58;
    }
    else if (state === 'swept_fall') {
      const fall = Math.min(1, actionTime / 0.55);
      mPos.x = -0.55 * facing * fall; mPos.y = -0.9 * fall;
      mRot.z = facing * (0.2 + fall * 1.2); pelvisY = 0.95;
      lHip.x = -0.2; rHip.x = -1.35; lKnee.x = 0.75; rKnee.x = 0.15;
      lShoulder.x = 0.15; rShoulder.x = 0.25; lerpSpeed = 0.62;
    }
    else if (state === 'getup') {
      const rise = Math.min(1, actionTime / 0.48);
      pelvisY = 0.52 + rise * 0.88;
      mPos.y = -0.62 * (1 - rise);
      mRot.z = facing * 0.85 * (1 - rise);
      torsoRot.x = 0.72 * Math.sin(rise * Math.PI);
      lHip.x = -0.9 * (1 - rise); rHip.x = -0.6 * (1 - rise);
      lKnee.x = 1.6 * (1 - rise); rKnee.x = 1.2 * (1 - rise);
      lShoulder.x = -1.1 * (1 - rise) - 0.8 * rise;
      rShoulder.x = -1.1 * (1 - rise) - 0.75 * rise;
      leftHandMode = rise < 0.75 ? 'open' : 'fist';
      rightHandMode = rise < 0.75 ? 'open' : 'fist';
      lerpSpeed = 0.38;
    }
    // -----------------------------------------------------------------
    // 5. CROUCH (Low Ducking Guard)
    // -----------------------------------------------------------------
    else if (state === 'crouch') {
      pelvisY = 0.95;
      lHip.x = -1.45;
      lKnee.x = 2.15;
      rHip.x = -1.45;
      rKnee.x = 2.15;

      torsoRot.x = 0.35;
      lElbow.x = -1.95;
      rElbow.x = -1.95;
      lerpSpeed = 0.5;
    }
    // -----------------------------------------------------------------
    // 6. STEP-IN LEAD JAB (Lead Leg Steps In, Rear Hand Guards Cheek!)
    // -----------------------------------------------------------------
    else if (state === 'punch_1' || state === 'jab') {
      const phase = Math.min(1, actionTime / 0.28);
      const windup = Math.max(0, Math.min(1, phase / 0.22));
      const strike = Math.max(0, Math.min(1, (phase - 0.22) / 0.36));
      const retract = Math.max(0, (phase - 0.58) / 0.42);
      const extension = Math.sin(strike * Math.PI / 2) * (1 - retract);
      const chamber = windup * (1 - extension);

      pelvisY = 1.4 - 0.05 * extension;
      mPos.x = facing * (0.1 + extension * 0.56 - chamber * 0.08);
      lerpSpeed = 0.8;

      if (isFwdLeadL) {
        lShoulder.x = -0.62 + chamber * 0.28 - extension * 1.12;
        lShoulder.z = 0.16;
        lElbow.x = -1.78 - chamber * 0.2 + extension * 1.72;
        lElbow.y = -0.55 * extension; // Forearm pronation twisting knuckles flat into impact
        torsoRot.y = 0.2 * chamber + 0.68 * extension;
        torsoRot.x = 0.14 * extension;
        headRot.y = -0.45 * extension;
        rShoulder.x = -0.84;
        rShoulder.z = -0.2;
        rElbow.x = -2.02; // Rear fist tight on cheek!
        lHip.x = -0.34 - extension * 0.34;
        lKnee.x = 0.54 + extension * 0.16;
        rHip.x = 0.3 + extension * 0.28;
      } else {
        rShoulder.x = -0.62 + chamber * 0.28 - extension * 1.12;
        rShoulder.z = -0.16;
        rElbow.x = -1.78 - chamber * 0.2 + extension * 1.72;
        rElbow.y = 0.55 * extension;
        torsoRot.y = -0.2 * chamber - 0.68 * extension;
        torsoRot.x = 0.14 * extension;
        headRot.y = 0.45 * extension;
        lShoulder.x = -0.84;
        lShoulder.z = 0.2;
        lElbow.x = -2.02;
        rHip.x = -0.34 - extension * 0.34;
        rKnee.x = 0.54 + extension * 0.16;
        lHip.x = 0.3 + extension * 0.28;
      }

      if (this.attackSpark) {
        this.attackSpark.visible = phase > 0.24 && phase < 0.72;
        this.attackSpark.position.set(1.42 * facing, 1.82, 0.12);
        this.attackSpark.rotation.z += 0.3;
      }
    }
    // -----------------------------------------------------------------
    // 7. DIPPING BODY BLOW HOOK (Drops Center, Whips Bent Arm into Ribs!)
    // -----------------------------------------------------------------
    else if (state === 'punch_2' || state === 'cross') {
      const phase = Math.min(1, actionTime / 0.35);
      const windup = Math.max(0, Math.min(1, phase / 0.24));
      const strike = Math.max(0, Math.min(1, (phase - 0.24) / 0.38));
      const retract = Math.max(0, (phase - 0.62) / 0.38);
      const extension = Math.sin(strike * Math.PI / 2) * (1 - retract);
      const chamber = windup * (1 - extension);

      pelvisY = 1.4 - 0.16 * (0.45 * chamber + 0.9 * extension);
      mPos.x = facing * (0.14 + extension * 0.72 - chamber * 0.12);
      mPos.y = -0.09 * (0.4 * chamber + extension);
      lerpSpeed = 0.76;

      if (isFwdLeadL) {
        // Rear arm drops & whips horizontally with bent elbow into midsection
        rShoulder.x = -0.32 + chamber * 0.32 - extension * 0.96;
        rShoulder.z = 0.48 * chamber - 0.58 * extension;
        rElbow.x = -1.42 - chamber * 0.22 + extension * 0.2; // Keeps bent-elbow hook shape
        rElbow.y = -0.32 * extension;
        torsoRot.x = 0.24 * extension;
        torsoRot.y = 0.42 * chamber - 0.78 * extension;
        headRot.y = 0.38 * extension;
        lShoulder.x = -0.94;
        lShoulder.z = 0.22;
        lElbow.x = -2.02; // Lead fist protects chin!
        lHip.x = -0.45 - extension * 0.22;
        lKnee.x = 0.68 + extension * 0.24;
        rHip.x = 0.45 * extension;
        rKnee.x = 0.52;
      } else {
        lShoulder.x = -0.32 + chamber * 0.32 - extension * 0.96;
        lShoulder.z = -0.48 * chamber + 0.58 * extension;
        lElbow.x = -1.42 - chamber * 0.22 + extension * 0.2;
        lElbow.y = 0.32 * extension;
        torsoRot.x = 0.24 * extension;
        torsoRot.y = -0.42 * chamber + 0.78 * extension;
        headRot.y = -0.38 * extension;
        rShoulder.x = -0.94;
        rShoulder.z = -0.22;
        rElbow.x = -2.02;
        rHip.x = -0.45 - extension * 0.22;
        rKnee.x = 0.68 + extension * 0.24;
        lHip.x = 0.45 * extension;
        lKnee.x = 0.52;
      }

      if (this.attackSpark) {
        this.attackSpark.visible = phase > 0.26 && phase < 0.74;
        this.attackSpark.position.set(1.55 * facing, 1.25, 0.14);
        this.attackSpark.scale.set(1.3, 1.3, 1.3);
      }
    }
    // -----------------------------------------------------------------
    // 7b. CRITICAL 3RD HIT — STEP-IN ELBOW / HEAVY HOOK FINISHER
    // -----------------------------------------------------------------
    else if (state === 'punch_3') {
      const phase = Math.min(1, actionTime / 0.4);
      const windup = Math.max(0, Math.min(1, phase / 0.26));
      const strike = Math.max(0, Math.min(1, (phase - 0.26) / 0.36));
      const retract = Math.max(0, (phase - 0.62) / 0.38);
      const extension = Math.sin(strike * Math.PI / 2) * (1 - retract);
      const chamber = windup * (1 - extension);

      pelvisY = 1.4 - 0.08 * extension;
      mPos.x = facing * (0.18 + extension * 0.9 - chamber * 0.18);
      mPos.y = -0.04 * chamber + 0.04 * extension;
      lerpSpeed = 0.78;

      if (isFwdLeadL) {
        // Cock shoulder back then slash tight folded elbow horizontally across chin
        rShoulder.x = -0.38 + chamber * 0.35 - extension * 1.15;
        rShoulder.z = 0.78 * chamber - 0.85 * extension;
        rElbow.x = -1.96; // Tightly folded forearm so elbow drives through!
        rElbow.y = -0.45 * extension;
        torsoRot.x = 0.12 * chamber - 0.08 * extension;
        torsoRot.y = 0.56 * chamber - 0.94 * extension;
        headRot.y = 0.48 * extension;
        lShoulder.x = -0.78;
        lShoulder.z = 0.25;
        lElbow.x = -1.85;
        lHip.x = -0.36 - extension * 0.44;
        lKnee.x = 0.58 + extension * 0.24;
        rHip.x = 0.32 + extension * 0.48;
      } else {
        lShoulder.x = -0.38 + chamber * 0.35 - extension * 1.15;
        lShoulder.z = -0.78 * chamber + 0.85 * extension;
        lElbow.x = -1.96;
        lElbow.y = 0.45 * extension;
        torsoRot.x = 0.12 * chamber - 0.08 * extension;
        torsoRot.y = -0.56 * chamber + 0.94 * extension;
        headRot.y = -0.48 * extension;
        rShoulder.x = -0.78;
        rShoulder.z = -0.25;
        rElbow.x = -1.85;
        rHip.x = -0.36 - extension * 0.44;
        rKnee.x = 0.58 + extension * 0.24;
        lHip.x = 0.32 + extension * 0.48;
      }

      if (this.attackSpark) {
        this.attackSpark.visible = phase > 0.28 && phase < 0.76;
        this.attackSpark.position.set(1.65 * facing, 1.85, 0.16);
        this.attackSpark.scale.set(1.65, 1.65, 1.65);
      }
    }
    // -----------------------------------------------------------------
    // 8. RISING UPPERCUT (Dip -> Skyward Launch -> Return!)
    // -----------------------------------------------------------------
    else if (state === 'uppercut') {
      const phase = Math.min(1, actionTime / 0.35);
      const windup = Math.max(0, Math.min(1, phase / 0.24));
      const strike = Math.max(0, Math.min(1, (phase - 0.24) / 0.42));
      const retract = Math.max(0, (phase - 0.66) / 0.34);
      const extension = Math.sin(strike * Math.PI / 2) * (1 - retract);
      const chamber = windup * (1 - extension);

      pelvisY = 1.45 - 0.28 * chamber;
      mPos.x = facing * (0.1 + 0.45 * extension);
      mPos.y = -0.14 * chamber + 0.85 * extension;
      lerpSpeed = 0.72;

      if (isFwdLeadL) {
        rShoulder.x = -0.15 + chamber * 0.45 - extension * 2.52;
        rElbow.x = -1.75 + extension * 1.48;
        torsoRot.x = 0.28 * chamber - 0.38 * extension;
        torsoRot.y = 0.25 * chamber - 0.45 * extension;
        headRot.x = -0.55 * extension;
      } else {
        lShoulder.x = -0.15 + chamber * 0.45 - extension * 2.52;
        lElbow.x = -1.75 + extension * 1.48;
        torsoRot.x = 0.28 * chamber - 0.38 * extension;
        torsoRot.y = -0.25 * chamber + 0.45 * extension;
        headRot.x = -0.55 * extension;
      }

      lHip.x = -0.45 * extension;
      rHip.x = 0.35 * extension;

      if (this.attackSpark) {
        this.attackSpark.visible = phase > 0.25 && phase < 0.75;
        this.attackSpark.position.set(0.9 * facing, 2.5, 0.1);
      }
    }
    // -----------------------------------------------------------------
    // 9. HIGH ROUNDHOUSE KICK (Leg Whips High in Overhead Arc!)
    // -----------------------------------------------------------------
    else if (state === 'kick_1' || state === 'roundhouse') {
      const phase = Math.min(1, actionTime / 0.36);
      const windup = Math.max(0, Math.min(1, phase / 0.2));
      const strike = Math.max(0, Math.min(1, (phase - 0.2) / 0.34));
      const retract = Math.max(0, (phase - 0.54) / 0.46);
      const extension = Math.sin(strike * Math.PI / 2) * (1 - retract);
      const chamber = windup * (1 - extension);
      // 3-stage martial arts kick: knee chambers tucked high, shin whips out, then re-chambers
      const kneeFold = 1.25 * windup * (1 - extension * 0.88) + 0.72 * retract;
      mPos.x = facing * (0.18 + extension * 0.44);
      mPos.y = 0.08 + extension * 0.14;
      lerpSpeed = 0.72;
      if (isFwdLeadL) {
        rHip.x = -0.65 - chamber * 0.6 - extension * 1.48;
        rHip.z = -0.28 - extension * 0.26;
        rKnee.x = kneeFold;
        lHip.x = 0.22 + extension * 0.16;
        lKnee.x = 0.35 + extension * 0.32;
        torsoRot.z = 0.14 + extension * 0.42;
        torsoRot.y = -0.18 - extension * 0.42;
        // Counter-balancing arm swing for athletic kick posture
        lShoulder.x = -0.78;
        lElbow.x = -1.88;
        rShoulder.x = -0.25 + extension * 0.78;
        rShoulder.z = 0.28 * extension;
        rElbow.x = -1.15;
      } else {
        lHip.x = -0.65 - chamber * 0.6 - extension * 1.48;
        lHip.z = 0.28 + extension * 0.26;
        lKnee.x = kneeFold;
        rHip.x = 0.22 + extension * 0.16;
        rKnee.x = 0.35 + extension * 0.32;
        torsoRot.z = -0.14 - extension * 0.42;
        torsoRot.y = 0.18 + extension * 0.42;
        rShoulder.x = -0.78;
        rElbow.x = -1.88;
        lShoulder.x = -0.25 + extension * 0.78;
        lShoulder.z = -0.28 * extension;
        lElbow.x = -1.15;
      }
      leftHandMode = 'fist';
      rightHandMode = 'relax';

      if (this.attackSpark) {
        this.attackSpark.visible = phase > 0.2 && phase < 0.7;
        this.attackSpark.position.set(1.6 * facing, 2.1, 0.1);
      }
    }
    // -----------------------------------------------------------------
    // 10. LOW SWEEP KICK (FightKaro Floor Sweep!)
    // -----------------------------------------------------------------
    else if (state === 'kick_2' || state === 'low_kick') {
      const phase = Math.min(1, actionTime / 0.4);
      const windup = Math.max(0, Math.min(1, phase / 0.24));
      const strike = Math.max(0, Math.min(1, (phase - 0.24) / 0.42));
      const retract = Math.max(0, (phase - 0.66) / 0.34);
      const extension = Math.sin(strike * Math.PI / 2) * (1 - retract);
      pelvisY = 0.92 - extension * 0.06;
      mPos.x = facing * (0.18 + extension * 0.4);
      mPos.y = -0.28 - extension * 0.12;
      lerpSpeed = 0.68;
      if (isFwdLeadL) {
        rHip.x = -0.6 - windup * 0.25 - extension * 0.95;
        rHip.z = 0.3 + extension * 0.15;
        rKnee.x = 0.85 - extension * 0.78;
        lHip.x = -1.1 - extension * 0.2;
        lKnee.x = 1.65 + extension * 0.35;
      } else {
        lHip.x = -0.6 - windup * 0.25 - extension * 0.95;
        lHip.z = -0.3 - extension * 0.15;
        lKnee.x = 0.85 - extension * 0.78;
        rHip.x = -1.1 - extension * 0.2;
        rKnee.x = 1.65 + extension * 0.35;
      }

      torsoRot.x = 0.34 + extension * 0.24;
      torsoRot.y = -facing * extension * 0.12;

      if (this.attackSpark) {
        this.attackSpark.visible = phase > 0.24 && phase < 0.75;
        this.attackSpark.position.set(1.4 * facing, 0.35, 0.1);
      }
    }
    // -----------------------------------------------------------------
    // 11. GRAB & THROW (Both Arms Reach & Pull Back!)
    // -----------------------------------------------------------------
    else if (state === 'grab') {
      const phase = Math.min(1, actionTime / 0.42);
      const reach = Math.sin(Math.min(1, phase * 1.15) * Math.PI);
      mPos.x = 0.85 * facing * reach;
      lShoulder.x = -0.65 - 0.85 * reach;
      lElbow.x = -1.6 + 0.95 * reach;
      rShoulder.x = -0.65 - 0.85 * reach;
      rElbow.x = -1.6 + 0.95 * reach;
      torsoRot.x = 0.3 * reach;
      lerpSpeed = 0.65;
    }
    // -----------------------------------------------------------------
    // 11B. CANDY MAL SIGNATURE MOVES: BELLY REBOUND & CANNONBALL SLAM
    // -----------------------------------------------------------------
    else if (state === 'belly_rebound') {
      if (actionTime < 0.22) {
        // 01. Wind-Up & Taunt: Double-palm belly pat bounce
        const pat = Math.sin(actionTime * 28.0);
        pelvisY = 1.38 + Math.abs(pat) * 0.04;
        torsoRot.x = -0.10;
        lShoulder.x = -0.82 + pat * 0.25; lShoulder.z = -0.22; lElbow.x = -1.65;
        rShoulder.x = -0.82 - pat * 0.25; rShoulder.z = 0.22; rElbow.x = -1.65;
        lHip.x = -0.32; rHip.x = 0.30; lKnee.x = 0.52; rKnee.x = 0.50;
      } else {
        // 02-03. Belly Absorb -> Elastic Springboard Bounce
        const absorb = Math.sin(Math.min(1, (actionTime - 0.22) / 0.55) * Math.PI);
        const sprung = motion && motion.bellyCounter ? 0.42 : 0.0;
        pelvisY = 1.34;
        mPos.x = facing * (0.28 + absorb * 0.26 + sprung);
        torsoRot.x = -0.34 * absorb - sprung * 0.25;
        headRot.x = -0.15;
        lShoulder.x = -0.35; lShoulder.z = -0.68; lElbow.x = -1.15;
        rShoulder.x = -0.35; rShoulder.z = 0.68; rElbow.x = -1.15;
        lHip.x = -0.42; rHip.x = -0.18; lKnee.x = 0.68; rKnee.x = 0.48;
        if (this.attackSpark) { this.attackSpark.visible = absorb > 0.35; this.attackSpark.position.set(0.68 * facing, 1.32, 0.25); }
      }
      leftHandMode = 'open'; rightHandMode = 'open';
      lerpSpeed = 0.72;
    }
    else if (state === 'cannonball_slam') {
      // 04. Tuck Roll & Flying Belly-Slam Crash
      const spinPhase = Math.min(1, actionTime / 0.48);
      if (actionTime < 0.42) {
        pelvisY = 1.16;
        mRot.x = spinPhase * Math.PI * 2.1 * facing;
        torsoRot.x = 0.68;
        lShoulder.x = -1.25; rShoulder.x = -1.25; lShoulder.z = -0.22; rShoulder.z = 0.22;
        lElbow.x = -1.85; rElbow.x = -1.85;
        lHip.x = -1.55; rHip.x = -1.55; lKnee.x = 2.05; rKnee.x = 2.05;
      } else {
        // Horizontal flying belly-first splash onto the target!
        pelvisY = 0.92;
        torsoRot.x = 1.15; headRot.x = -0.45;
        lShoulder.x = -0.55; rShoulder.x = -0.55; lShoulder.z = -0.75; rShoulder.z = 0.75;
        lElbow.x = -0.85; rElbow.x = -0.85;
        lHip.x = 0.35; rHip.x = 0.35; lKnee.x = 0.45; rKnee.x = 0.45;
        if (this.attackSpark) { this.attackSpark.visible = true; this.attackSpark.position.set(0.85 * facing, 0.55, 0.25); }
      }
      leftHandMode = 'fist'; rightHandMode = 'fist';
      lerpSpeed = 0.85;
    }
    else if (state === 'belly_pat_recovery') {
      // 05. Proud Satisfied Belly-Pat Taunt Recovery
      const pat = Math.sin(actionTime * 20.0);
      pelvisY = 1.40;
      torsoRot.x = -0.14; headRot.x = -0.08;
      lShoulder.x = -0.78 + pat * 0.22; lShoulder.z = -0.26; lElbow.x = -1.62;
      rShoulder.x = -0.78 - pat * 0.22; rShoulder.z = 0.26; rElbow.x = -1.62;
      lHip.x = -0.24; rHip.x = 0.24; lKnee.x = 0.38; rKnee.x = 0.38;
      leftHandMode = 'open'; rightHandMode = 'open';
      lerpSpeed = 0.55;
    }
    // -----------------------------------------------------------------
    // 12. BLOCK GUARD (Forearms Crossed Across Face)
    // -----------------------------------------------------------------
    else if (state === 'block') {
      mPos.x = -0.22 * facing;
      lShoulder.x = -1.25;
      lShoulder.z = 0.65;
      lElbow.x = -1.95; // Crossed forearm defense!

      rShoulder.x = -1.25;
      rShoulder.z = -0.65;
      rElbow.x = -1.95;

      headRot.x = 0.35; // Chin tucked

      if (this.blockShield) {
        this.blockShield.visible = true;
        this.blockShield.position.x = 0.85 * facing;
        this.blockShield.rotation.z += 0.08;
      }
    }
    else if (state === 'low_block') {
      pelvisY = 0.82; mPos.y = -0.08;
      lHip.x = -0.95; rHip.x = -0.95; lKnee.x = 1.45; rKnee.x = 1.45;
      lShoulder.x = -1.05; rShoulder.x = -1.05; lShoulder.z = 0.4; rShoulder.z = -0.4;
      lElbow.x = -1.9; rElbow.x = -1.9; headRot.x = 0.22; lerpSpeed = 0.58;
      if (this.blockShield) { this.blockShield.visible = true; this.blockShield.position.x = 0.7 * facing; this.blockShield.position.y = 0.75; }
    }
    // -----------------------------------------------------------------
    // 13. CONTEXT-ACCURATE HIT REACTIONS (Head Snap / Body Clutch / Heavy Stagger)
    // -----------------------------------------------------------------
    else if (state === 'hit') {
      const hitDur = hitType === 'hit_heavy' ? 0.36 : (hitType === 'hit_body' ? 0.31 : 0.28);
      const ht = Math.min(1, Math.max(0, actionTime / hitDur));
      const snap = Math.sin(Math.min(1, 0.2 + ht / 0.22 * 0.8) * Math.PI / 2) * (1 - Math.max(0, (ht - 0.34) / 0.66));
      const recoil = Math.max(0.28, snap);

      if (hitType === 'hit_body') {
        // Waist crunch: folds forward clutching stomach/ribs
        pelvisY = 1.4 - 0.18 * recoil;
        mPos.x = -0.34 * facing * recoil;
        mPos.y = -0.06 * recoil;
        torsoRot.x = 0.76 * recoil;
        headRot.x = 0.48 * recoil;
        lShoulder.x = -0.85 * recoil;
        lShoulder.z = 0.48 * recoil; // Inward hug across ribs
        lElbow.x = -1.85;
        rShoulder.x = -0.85 * recoil;
        rShoulder.z = -0.48 * recoil;
        rElbow.x = -1.85;
        lKnee.x = 0.62; rKnee.x = 0.56;
      } else if (hitType === 'hit_heavy') {
        // Critical heavy stagger: violently arched back, arms thrown wide off-balance!
        pelvisY = 1.4 + 0.06 * recoil;
        mPos.x = -0.84 * facing * recoil;
        mPos.y = 0.12 * recoil;
        headRot.x = -0.82 * recoil;
        headRot.y = (isFwdLeadL ? -0.45 : 0.45) * recoil;
        torsoRot.x = -0.62 * recoil;
        torsoRot.y = (isFwdLeadL ? 0.38 : -0.38) * recoil;
        lShoulder.x = 0.62 * recoil;
        lShoulder.z = -0.88 * recoil; // Flung wide outward!
        lElbow.x = -0.42;
        rShoulder.x = 0.62 * recoil;
        rShoulder.z = 0.88 * recoil;
        rElbow.x = -0.42;
        lHip.x = -0.42 * recoil;
        lKnee.x = 0.7 * recoil;
        rHip.x = 0.28 * recoil;
        leftHandMode = 'open';
        rightHandMode = 'open';
      } else {
        // High jab hit: crisp head snap backward & sideways
        mPos.x = -0.44 * facing * recoil;
        mPos.y = 0.08 * recoil;
        headRot.x = -0.84 * recoil;
        headRot.y = (isFwdLeadL ? -0.62 : 0.62) * recoil;
        headRot.z = (isFwdLeadL ? 0.26 : -0.26) * recoil;
        torsoRot.x = -0.34 * recoil;
        lShoulder.x = -0.35 + 0.42 * recoil;
        rShoulder.x = -0.35 + 0.42 * recoil;
        lElbow.x = -1.2;
        rElbow.x = -1.2;
      }

      lerpSpeed = 0.78;
      this.flashHitMaterial();
    }
    // -----------------------------------------------------------------
    // 14. KNOCKDOWN / STAGE 2 TAG / WHITE GOO COAT / DIZZY VOMIT
    // -----------------------------------------------------------------
    else if (state === 'raph_defeat_slump') {
      const sigh = Math.sin(this.animTime * 2.2) * 0.03;
      pelvisY = 1.31 + sigh * 0.3;
      torsoRot.x = 0.40 + sigh;
      headRot.x = 0.78 + sigh * 0.8;
      lShoulder.x = 0.14; lShoulder.z = -0.18; lElbow.x = -0.32;
      rShoulder.x = 0.14; rShoulder.z = 0.18; rElbow.x = -0.32;
      lHip.x = -0.22; rHip.x = 0.24; lKnee.x = 0.42; rKnee.x = 0.42;
      leftHandMode = 'relax'; rightHandMode = 'relax';
      lerpSpeed = 0.32;
    }
    else if (state === 'raph_look_kabir') {
      const nod = Math.sin(this.animTime * 3.0) * 0.07;
      pelvisY = 1.35;
      torsoRot.x = 0.18; torsoRot.y = -facing * 0.42;
      headRot.x = 0.24 + nod; headRot.y = -facing * 0.44;
      lShoulder.x = 0.06; lShoulder.z = -0.16; lElbow.x = -0.45;
      rShoulder.x = 0.06; rShoulder.z = 0.16; rElbow.x = -0.45;
      lHip.x = -0.20; rHip.x = 0.22; lKnee.x = 0.38; rKnee.x = 0.38;
      leftHandMode = 'relax'; rightHandMode = 'relax';
      lerpSpeed = 0.24;
    }
    else if (state === 'kabir_walk_slow') {
      const stride = Math.sin(this.animTime * 3.8);
      const lift = Math.max(0, Math.cos(this.animTime * 3.8));
      pelvisY = 1.43 + Math.abs(stride) * 0.035;
      mRot.z = -0.05 * facing;
      lHip.x = stride * 0.44;
      rHip.x = -stride * 0.44;
      lKnee.x = 0.16 + Math.max(0, -stride * 0.55) + lift * 0.10;
      rKnee.x = 0.16 + Math.max(0, stride * 0.55) + Math.max(0, -lift) * 0.10;
      lShoulder.x = 0.12 - stride * 0.18; lShoulder.z = -0.16; lElbow.x = -0.45;
      rShoulder.x = -1.15; rShoulder.z = 0.10; rElbow.x = -1.55;
      torsoRot.y = (isFwdLeadL ? 0.18 : -0.18) + stride * 0.09;
      torsoRot.z = stride * 0.04;
      headRot.x = 0.05; headRot.y = isFwdLeadL ? -0.14 : 0.14;
      leftHandMode = 'relax'; rightHandMode = 'fist';
      if (this.auraLight) this.auraLight.intensity = 1.65;
      lerpSpeed = 0.30;
    }
    else if (state === 'kabir_comfort') {
      const pat = Math.sin(this.animTime * 3.2) * 0.08;
      pelvisY = 1.42;
      torsoRot.x = 0.10; torsoRot.y = facing * 0.14;
      headRot.x = 0.12; headRot.y = -facing * 0.10;
      rShoulder.x = -1.24 + pat; rShoulder.z = 0.14; rElbow.x = -0.26;
      lShoulder.x = -0.46; lShoulder.z = -0.18; lElbow.x = -1.32;
      lHip.x = -0.20; rHip.x = 0.22; lKnee.x = 0.34; rKnee.x = 0.30;
      leftHandMode = 'fist'; rightHandMode = 'open';
      if (this.auraLight) this.auraLight.intensity = 2.0;
      lerpSpeed = 0.28;
    }
    else if (state === 'kabir_ignite') {
      const pulse = Math.sin(this.animTime * 8.0) * 0.05;
      pelvisY = 1.44;
      torsoRot.x = -0.06; torsoRot.y = isFwdLeadL ? 0.26 : -0.26;
      headRot.x = -0.04; headRot.y = isFwdLeadL ? -0.22 : 0.22;
      rShoulder.x = -1.68 + pulse; rShoulder.z = 0.12; rElbow.x = -0.42;
      lShoulder.x = -0.62; lShoulder.z = -0.22; lElbow.x = -1.35;
      lHip.x = -0.32; rHip.x = 0.30; lKnee.x = 0.48; rKnee.x = 0.42;
      leftHandMode = 'fist'; rightHandMode = 'grip';
      if (this.auraLight) this.auraLight.intensity = 3.2;
      lerpSpeed = 0.34;
    }
    else if (state === 'fuzan_defeat_slump') {
      const sigh = Math.sin(this.animTime * 3.2) * 0.04;
      pelvisY = 1.24 + sigh * 0.2;
      torsoRot.x = 0.42 + sigh;
      headRot.x = 0.38;
      lShoulder.x = -0.55; rShoulder.x = -0.55;
      lElbow.x = -0.82; rElbow.x = -0.82;
      lHip.x = -0.65; rHip.x = 0.18; lKnee.x = 1.25; rKnee.x = 0.85;
      lerpSpeed = 0.28;
    }
    else if (state === 'fuzan_avatar_awaken') {
      const surge = Math.sin(this.animTime * 7.5);
      pelvisY = 1.48;
      mPos.y = Math.max(0, Math.sin(Math.min(1, actionTime / 1.4) * Math.PI * 0.5) * 0.14);
      torsoRot.x = -0.14; torsoRot.y = -facing * 0.24;
      headRot.x = -0.18; headRot.y = facing * 0.18;
      rShoulder.x = -2.28 + surge * 0.08; rShoulder.z = 0.18; rElbow.x = -0.22;
      lShoulder.x = -0.68; lShoulder.z = -0.45; lElbow.x = -0.92;
      lHip.x = -0.34; rHip.x = 0.28; lKnee.x = 0.48; rKnee.x = 0.34;
      leftHandMode = 'open'; rightHandMode = 'grip';
      if (this.auraLight) this.auraLight.intensity = 3.4;
      lerpSpeed = 0.38;
    }
    else if (state === 'fetta_goo') {
      const struggle = Math.sin(this.animTime * 15.0);
      pelvisY = 1.38 + Math.abs(struggle) * 0.03;
      torsoRot.x = 0.08;
      torsoRot.z = struggle * 0.09;
      headRot.y = Math.sin(this.animTime * 12.0) * 0.28;
      headRot.x = -0.10;
      lShoulder.x = -1.12; lShoulder.z = 0.38; lElbow.x = -1.58;
      rShoulder.x = -1.12; rShoulder.z = -0.38; rElbow.x = -1.58;
      lHip.x = -0.22; rHip.x = 0.22; lKnee.x = 0.38; rKnee.x = 0.38;
      leftHandMode = 'open'; rightHandMode = 'open';
      lerpSpeed = 0.55;
    }
    else if (state === 'fetta_vomit') {
      const retch = Math.sin(this.animTime * 11.0);
      const spinT = this.animTime * 15.0;
      pelvisY = 1.28 + retch * 0.04;
      torsoRot.x = 0.28 + retch * 0.09;
      torsoRot.z = Math.sin(this.animTime * 6.5) * 0.16;
      headRot.z = Math.sin(spinT) * 0.38;
      headRot.y = Math.cos(spinT) * 0.44;
      headRot.x = -0.06 + Math.sin(this.animTime * 10.0) * 0.12;
      lShoulder.x = -0.32; lShoulder.z = 0.24; lElbow.x = -1.12;
      rShoulder.x = -0.32; rShoulder.z = -0.24; rElbow.x = -1.12;
      lHip.x = -0.36; rHip.x = 0.34; lKnee.x = 0.62; rKnee.x = 0.58;
      leftHandMode = 'open'; rightHandMode = 'open';
      lerpSpeed = 0.65;
    }
    else if (state === 'knockdown') {
      mPos.x = -1.1 * facing;
      mPos.y = -1.35;
      mRot.z = facing * (Math.PI / 2.05);

      lShoulder.x = 0.35;
      lShoulder.z = -0.75;
      rShoulder.x = 0.35;
      rShoulder.z = 0.75;
      lHip.x = -0.35;
      lKnee.x = 0.55;
      rHip.x = -0.35;
      rKnee.x = 0.55;
    }
    // -----------------------------------------------------------------
    // 15. VICTORY CELEBRATION DANCE (FightKaro "Balle Balle" Dance!)
    // -----------------------------------------------------------------
    else if (state === 'victory_dance' || state === 'win') {
      if (this.charId === 'ubham') {
        if (motion && motion.ubhamVictoryWalking) {
          // Brisk confident walk toward the fallen opponent while pulling out smartphone
          const stride = Math.sin(this.animTime * 11.0);
          pelvisY = 1.42 + Math.abs(stride) * 0.05;
          mRot.z = -0.06 * facing;
          lHip.x = stride * 0.62; rHip.x = -stride * 0.62;
          lKnee.x = 0.24 + Math.max(0, -stride * 0.78);
          rKnee.x = 0.24 + Math.max(0, stride * 0.78);
          rShoulder.x = -0.95; rShoulder.z = 0.14; rElbow.x = -1.25;
          lShoulder.x = -0.35 - stride * 0.25; lShoulder.z = -0.18; lElbow.x = -0.85;
          torsoRot.x = 0.12; headRot.x = 0.18;
          rightHandMode = 'fist'; leftHandMode = 'relax';
          lerpSpeed = 0.45;
        } else {
          // Standing over fallen opponent, leaning down taking a photo with smartphone + camera flash!
          pelvisY = 1.38;
          torsoRot.x = 0.28; torsoRot.y = -facing * 0.14;
          headRot.x = 0.42; headRot.y = facing * 0.10;
          rShoulder.x = -1.22; rShoulder.z = 0.08; rElbow.x = -0.48;
          lShoulder.x = -0.85; lShoulder.z = -0.36; lElbow.x = -1.45;
          lHip.x = -0.24; rHip.x = 0.26; lKnee.x = 0.42; rKnee.x = 0.34;
          rightHandMode = 'fist'; leftHandMode = 'seal';
          if (motion && motion.ubhamPhotoFlash && this.auraLight) this.auraLight.intensity = 6.2;
          lerpSpeed = 0.42;
        }
      } else if (this.charId === 'fuzan_avatar') {
        const pulse = Math.sin(this.animTime * 8.0);
        pelvisY = 1.44 + Math.max(0, pulse) * 0.04;
        torsoRot.x = -0.10; torsoRot.y = -facing * 0.24;
        headRot.x = -0.22; headRot.y = facing * 0.16;
        rShoulder.x = -2.35 + pulse * 0.10; rShoulder.z = 0.20; rElbow.x = -0.20;
        lShoulder.x = -0.55; lShoulder.z = -0.45; lElbow.x = -1.15;
        lHip.x = -0.32; lKnee.x = 0.46; rHip.x = 0.28; rKnee.x = 0.36;
        leftHandMode = 'open'; rightHandMode = 'grip';
        if (this.auraLight) this.auraLight.intensity = 3.2;
        lerpSpeed = 0.48;
      } else if (this.charId === 'mala') {
        // Hilarious Mayur Rain Dance! Flaring arms wide like fluttering tail feathers while prancing & bobbing!
        const prance = Math.sin(this.animTime * 11.5);
        const flap = Math.sin(this.animTime * 14.5);
        pelvisY = 1.42 + Math.abs(prance) * 0.14;
        mRot.y = Math.sin(this.animTime * 2.6) * 0.75;
        torsoRot.z = Math.sin(this.animTime * 7.5) * 0.22;
        headRot.x = -0.16 + Math.sin(this.animTime * 16.0) * 0.22;
        lShoulder.x = -1.35; lShoulder.z = -1.05 + flap * 0.45; lElbow.x = -0.55;
        rShoulder.x = -1.35; rShoulder.z = 1.05 - flap * 0.45; rElbow.x = -0.55;
        lHip.x = Math.max(-1.05, prance * 0.95); lKnee.x = Math.max(0.25, prance * 1.35);
        rHip.x = Math.max(-1.05, -prance * 0.95); rKnee.x = Math.max(0.25, -prance * 1.35);
        leftHandMode = 'open'; rightHandMode = 'open';
        lerpSpeed = 0.56;
      } else {
        const danceStep = Math.sin(this.animTime * 9);
        pelvisY = 1.45 + Math.abs(danceStep) * 0.12;

        // Both arms waving high in the air celebrating!
        lShoulder.x = -2.85 + Math.sin(this.animTime * 6) * 0.25;
        lShoulder.z = 0.45;
        lElbow.x = -0.65;

        rShoulder.x = -2.85 - Math.sin(this.animTime * 6) * 0.25;
        rShoulder.z = -0.45;
        rElbow.x = -0.65;

        // One knee bouncing high in celebration!
        lHip.x = Math.max(-1.1, danceStep * 1.1);
        lKnee.x = Math.max(0.2, danceStep * 1.5);
        rHip.x = -danceStep * 0.3;
        rKnee.x = 0.3;

        headRot.y = Math.sin(this.animTime * 5) * 0.35;
        headRot.x = -0.25; // Looking up joyfully
        torsoRot.z = Math.sin(this.animTime * 4.5) * 0.15;
      }
    }
    // -----------------------------------------------------------------
    // 16. SUPER MOVE CHARGE (Power Levitation with Vibration)
    // -----------------------------------------------------------------
    else if (state === 'super_charge') {
      if (superType === 'kamehameha') {
        // Sideways stance with torso coiled away from target, head facing target/camera,
        // and both open 5-finger hands cupped close together charging the sphere
        pelvisY = 1.06; mPos.y = -0.06 + Math.sin(this.animTime * 16) * 0.022;
        torsoRot.x = 0.16; torsoRot.y = -facing * 0.62;
        headRot.y = facing * 0.52; headRot.x = -0.1;
        if (isFwdLeadL) {
          rShoulder.x = -0.35; rShoulder.z = -0.15; rElbow.x = -1.25;
          lShoulder.x = -0.55; lShoulder.z = 0.78; lElbow.x = -1.35;
        } else {
          lShoulder.x = -0.35; lShoulder.z = 0.15; lElbow.x = -1.25;
          rShoulder.x = -0.55; rShoulder.z = -0.78; rElbow.x = -1.35;
        }
        lHip.x = -0.58; rHip.x = -0.32; lKnee.x = 0.92; rKnee.x = 0.62;
        leftHandMode = 'open'; rightHandMode = 'open';
        lerpSpeed = 0.48;
      } else if (superType === 'amaterasu') {
        // Calm upright shinobi stare: both Sharingan eyes plainly framed toward opponent/camera!
        pelvisY = 1.44; mPos.y = 0.02;
        torsoRot.y = -facing * 0.14; torsoRot.x = 0.04;
        headRot.x = -0.04; headRot.y = facing * 0.1;
        rShoulder.x = -1.16; rShoulder.z = -0.24; rElbow.x = -1.78;
        lShoulder.x = 0.28; lShoulder.z = 0.15; lElbow.x = -0.52;
        rightHandMode = 'seal'; leftHandMode = 'relax';
        lerpSpeed = 0.52;
      } else if (superType === 'mega_blaster') {
        pelvisY = 1.45; mPos.y = 0.04 + Math.sin(this.animTime * 14) * 0.015;
        torsoRot.x = -0.06; torsoRot.y = -facing * 0.14; headRot.x = -0.06; headRot.y = facing * 0.1;
        rShoulder.x = -1.18; rShoulder.z = -0.05; rElbow.x = -0.58;
        lShoulder.x = -1.02; lShoulder.z = -0.25; lElbow.x = -0.78;
        lHip.x = -0.18; rHip.x = 0.15; lKnee.x = 0.22; rKnee.x = 0.12;
        if (this.megaBlaster) this.megaBlaster.visible = true;
        lerpSpeed = 0.45;
      } else if (superType === 'cyber_popup') {
        // Cyber Mage furiously speed-typing on holographic laptop/keyboard
        const typeTap = Math.sin(this.animTime * 28);
        pelvisY = 1.42; mPos.y = 0.12 + Math.sin(this.animTime * 10) * 0.04;
        torsoRot.x = 0.18; headRot.x = 0.12;
        lShoulder.x = -0.95; rShoulder.x = -0.95; lShoulder.z = 0.15; rShoulder.z = -0.15;
        lElbow.x = -1.15 + typeTap * 0.28; rElbow.x = -1.15 - typeTap * 0.28;
        lerpSpeed = 0.52;
      } else if (superType === 'gps_drop') {
        // Compass Scout dramatically squinting at spinning GPS compass in hand
        pelvisY = 1.42; torsoRot.y = -facing * 0.18;
        headRot.z = facing * 0.14; headRot.x = 0.12;
        rShoulder.x = -1.05; rShoulder.z = -0.15; rElbow.x = -1.25;
        lShoulder.x = -0.45; lShoulder.z = -0.3; lElbow.x = -1.55;
        lerpSpeed = 0.45;
      } else if (superType === 'spicy_slam') {
        // Pyre Titan clutches fiery chili belly vibrating from extreme heat
        pelvisY = 1.32; mPos.x = Math.sin(this.animTime * 34) * 0.035;
        torsoRot.x = 0.22; headRot.x = -0.25;
        lShoulder.x = -0.82; rShoulder.x = -0.82; lShoulder.z = 0.48; rShoulder.z = -0.48;
        lElbow.x = -1.35; rElbow.x = -1.35;
        lHip.x = -0.42; rHip.x = -0.42; lKnee.x = 0.72; rKnee.x = 0.72;
        lerpSpeed = 0.55;
      } else if (superType === 'candy_rush') {
        // Candy MAL: Heavyweight low sumo windup pulling neon sugar orbs into his chest
        pelvisY = 1.26; mPos.y = -0.05 + Math.sin(this.animTime * 18) * 0.018;
        torsoRot.x = 0.16; headRot.x = -0.08;
        lShoulder.x = -0.92; rShoulder.x = -0.92; lShoulder.z = -0.32; rShoulder.z = 0.32;
        lElbow.x = -1.55; rElbow.x = -1.55;
        lHip.x = -0.46; rHip.x = -0.46; lKnee.x = 0.78; rKnee.x = 0.78;
        leftHandMode = 'fist'; rightHandMode = 'fist';
        lerpSpeed = 0.54;
      } else if (superType === 'umang_goli') {
        // Synced to 4.416s Umang Vati dialogue: Stage 1 Hold Packet Out -> Stage 2 Lift & Pour -> Stage 3 Final Gulp!
        const eatP = Math.min(1, actionTime / 4.45);
        const liftT = Math.max(0, Math.min(1, (eatP - 0.22) / 0.54));
        const gulpTilt = eatP > 0.78 ? (eatP - 0.78) / 0.22 : 0;
        pelvisY = 1.42;
        torsoRot.x = 0.05 - liftT * 0.22 - gulpTilt * 0.20;
        torsoRot.y = -facing * 0.08;
        headRot.x = 0.12 - liftT * 0.45 - gulpTilt * 0.32;
        lShoulder.x = -0.95 - liftT * 0.55; lShoulder.z = -0.05; lElbow.x = -1.35 - liftT * 0.45;
        rShoulder.x = -1.05 - liftT * 0.65; rShoulder.z = 0.05; rElbow.x = -1.40 - liftT * 0.48;
        leftHandMode = 'open'; rightHandMode = 'open';
        lerpSpeed = 0.58;
      } else if (superType === 'imposter_brahmin') {
        // Fuzan Mistisuji: Levitating in Padmasana (lotus cross-legged pose), outstretched arms gripping two Coat Hangers, puffing lit cigarette!
        const levitate = Math.sin(this.animTime * 4.2) * 0.08;
        pelvisY = 1.24; mPos.y = 0.78 + levitate;
        torsoRot.x = 0.04; torsoRot.y = 0;
        headRot.x = 0.06; headRot.y = 0;
        // Arms angled outward holding bright Red & Green coat hangers cleanly visible
        lShoulder.x = -0.26; lShoulder.z = -0.78; lElbow.x = -0.24;
        rShoulder.x = -0.26; rShoulder.z = 0.78; rElbow.x = -0.24;
        // Crossed Padmasana lotus thighs & knees
        lHip.x = -1.28; lHip.y = -0.32; lHip.z = -0.82; lKnee.x = 1.92;
        rHip.x = -1.28; rHip.y = 0.32; rHip.z = 0.82; rKnee.x = 1.92;
        leftHandMode = 'fist'; rightHandMode = 'fist';
        lerpSpeed = 0.56;
      } else if (superType === 'screenshot_flash') {
        // Screenshot Ubham: Both hands raised framing the opponent like a viewfinder before snapping the shutter
        pelvisY = 1.38; mPos.y = 0.08 + Math.sin(this.animTime * 10) * 0.03;
        torsoRot.x = 0.1; torsoRot.y = -facing * 0.12;
        headRot.x = -0.05; headRot.y = facing * 0.12;
        lShoulder.x = -1.42; lShoulder.z = 0.12; lElbow.x = -1.45;
        rShoulder.x = -1.42; rShoulder.z = -0.12; rElbow.x = -1.45;
        lHip.x = -0.36; lKnee.x = 0.58; rHip.x = 0.28; rKnee.x = 0.36;
        leftHandMode = 'open'; rightHandMode = 'open';
        lerpSpeed = 0.65;
      } else if (superType === 'skin_roulette') {
        // Stage 01: Right palm extended summoning spinning Skin Wheel -> Stage 02/03: Two-hand equips locked Valorant rifle!
        const locked = actionTime >= 1.32;
        pelvisY = 1.40;
        if (!locked) {
          torsoRot.x = 0.06; torsoRot.y = -facing * 0.18;
          headRot.x = -0.04; headRot.y = facing * 0.16;
          rShoulder.x = -1.32; rShoulder.z = -0.12; rElbow.x = -0.22;
          lShoulder.x = 0.18; lShoulder.z = -0.28; lElbow.x = -1.05;
          leftHandMode = 'open'; rightHandMode = 'open';
        } else {
          mPos.y = 0.06 + Math.sin(this.animTime * 10) * 0.025;
          torsoRot.x = 0.08; torsoRot.y = -facing * 0.10;
          headRot.x = -0.02; headRot.y = facing * 0.10;
          rShoulder.x = -1.24; rShoulder.z = 0.22; rElbow.x = -1.18;
          lShoulder.x = -1.08; lShoulder.z = -0.32; lElbow.x = -1.32;
          leftHandMode = 'fist'; rightHandMode = 'fist';
        }
        lHip.x = -0.28; lKnee.x = 0.48; rHip.x = 0.24; rKnee.x = 0.34;
        lerpSpeed = 0.62;
      } else if (superType === 'activa_crash') {
        // 1) Whistle & summon Activa 6G (0..0.88s) -> 2) 360-deg frontflip mount onto saddle (0.88..1.54s) -> 3) Seated Diet Coke catch!
        const isWhistling = actionTime < 0.88;
        const isFlipping = actionTime >= 0.88 && actionTime < 1.54;
        const holdingCoke = actionTime >= 1.72;
        const isCatching = actionTime >= 1.72 && actionTime < 2.52;
        const catchDip = (actionTime >= 2.52 && actionTime < 2.75)
          ? Math.sin(((actionTime - 2.52) / 0.23) * Math.PI) * 0.24
          : 0;
        const landDip = (actionTime >= 1.54 && actionTime < 1.74)
          ? Math.sin(((actionTime - 1.54) / 0.20) * Math.PI) * 0.08
          : 0;
        if (isWhistling) {
          // Stands on camera-foreground lane whistling with 2 fingers to lips as Activa rolls in behind him!
          pelvisX = -facing * 0.52;
          pelvisY = 1.40;
          torsoRot.x = 0.06; torsoRot.y = -facing * 0.16;
          headRot.x = -0.08; headRot.y = -facing * 0.12;
          rShoulder.x = -1.68; rShoulder.z = -0.30; rElbow.x = -1.78;
          lShoulder.x = -0.42; lShoulder.z = -0.34; lElbow.x = -1.24;
          lHip.x = -0.14; lKnee.x = 0.24; rHip.x = 0.14; rKnee.x = 0.22;
          leftHandMode = 'fist'; rightHandMode = 'seal';
          lerpSpeed = 0.45;
        } else if (isFlipping) {
          const u = (actionTime - 0.88) / 0.66;
          const smoothU = u * u * (3 - 2 * u);
          const arc = Math.sin(u * Math.PI);
          isShilionFlipping = true;
          pelvisX = -facing * 0.52 * (1 - smoothU);
          pelvisY = 1.40 * (1 - smoothU) + 1.06 * smoothU + 1.42 * arc;
          pelvisZ = -0.10 * arc;
          pelvisRot.x = smoothU * Math.PI * 2;
          torsoRot.x = 0.28 * arc + 0.20 * smoothU; torsoRot.y = 0;
          headRot.x = 0.18 * arc - 0.08 * smoothU; headRot.y = 0;
          const straddle = u > 0.48 ? (u - 0.48) / 0.52 : 0;
          lShoulder.x = -1.10; lShoulder.z = -0.14; lElbow.x = -0.24 - 1.15 * arc;
          rShoulder.x = -1.10; rShoulder.z = 0.14; rElbow.x = -0.24 - 1.15 * arc;
          lHip.x = -0.96 * smoothU - 0.58 * arc; lHip.z = -0.18 * straddle; lKnee.x = 1.22 * smoothU + 0.88 * arc;
          rHip.x = -0.96 * smoothU - 0.58 * arc; rHip.z = 0.18 * straddle; rKnee.x = 1.22 * smoothU + 0.88 * arc;
          leftHandMode = 'open'; rightHandMode = 'open';
          lerpSpeed = 0.78;
        } else {
          pelvisX = 0;
          pelvisY = 1.06 - landDip + Math.sin(this.animTime * 14.0) * 0.012;
          torsoRot.x = 0.20 + landDip * 0.45; torsoRot.y = 0;
          headRot.x = isCatching ? -0.26 : -0.08; headRot.y = 0;
          lShoulder.x = -1.10; lShoulder.z = -0.14; lElbow.x = -0.24;
          if (holdingCoke) {
            rShoulder.x = -1.44 + catchDip; rShoulder.z = 0.24; rElbow.x = -0.50 + catchDip * 0.5;
          } else {
            rShoulder.x = -1.10; rShoulder.z = 0.14; rElbow.x = -0.24;
          }
          lHip.x = -0.96; lHip.z = -0.18; lKnee.x = 1.22;
          rHip.x = -0.96; rHip.z = 0.18; rKnee.x = 1.22;
          leftHandMode = 'fist'; rightHandMode = isCatching ? 'open' : 'fist';
          lerpSpeed = 0.36;
        }
      } else if (superType === 'fetta_cloud') {
        // Synced to Raph's 4-sound voice clip: Beat 1 short snap -> Beat 2 short snap -> Beat 3 long rapid churn + lid pop!
        const beats = (motion && Array.isArray(motion.raphBeatTimes) && motion.raphBeatTimes.length === 4)
          ? motion.raphBeatTimes
          : [0.05, 0.78, 1.55, 2.95];
        const b1 = beats[1] || 0.78;
        const b2 = beats[2] || 1.55;
        const b3 = beats[3] || 2.95;
        if (actionTime < b1) {
          const pulse1 = Math.sin(Math.min(1, Math.max(0, actionTime) / Math.max(0.32, b1 * 0.72)) * Math.PI);
          pelvisY = 1.40 + pulse1 * 0.06;
          torsoRot.x = -0.06 - pulse1 * 0.08; torsoRot.y = facing * (0.06 + pulse1 * 0.10);
          headRot.x = -0.14 - pulse1 * 0.08; headRot.z = pulse1 * 0.12;
          rShoulder.x = -1.78 - pulse1 * 0.42; rShoulder.z = -0.14; rElbow.x = -0.96 + pulse1 * 0.18;
          lShoulder.x = -1.78 - pulse1 * 0.42; lShoulder.z = 0.14; lElbow.x = -0.96 + pulse1 * 0.18;
          leftHandMode = 'fist'; rightHandMode = 'fist';
          lerpSpeed = 0.74;
        } else if (actionTime < b2) {
          const pulse2 = Math.sin(Math.min(1, (actionTime - b1) / Math.max(0.32, (b2 - b1) * 0.72)) * Math.PI);
          pelvisY = 1.40 + pulse2 * 0.07;
          torsoRot.x = -0.08 - pulse2 * 0.10; torsoRot.y = -facing * (0.05 + pulse2 * 0.10);
          headRot.x = -0.16 - pulse2 * 0.10; headRot.z = -pulse2 * 0.14;
          rShoulder.x = -1.82 - pulse2 * 0.46; rShoulder.z = -0.18; rElbow.x = -0.92 + pulse2 * 0.22;
          lShoulder.x = -1.82 - pulse2 * 0.46; lShoulder.z = 0.18; lElbow.x = -0.92 + pulse2 * 0.22;
          leftHandMode = 'fist'; rightHandMode = 'fist';
          lerpSpeed = 0.76;
        } else {
          const longFrac = Math.min(1, (actionTime - b2) / Math.max(0.4, b3 - b2));
          const shake = Math.sin(this.animTime * 34.0);
          const pump = Math.cos(this.animTime * 34.0);
          const amp = 0.22 + longFrac * 0.16;
          pelvisY = 1.40 + Math.abs(shake) * 0.045;
          torsoRot.x = -0.12 - longFrac * 0.06; torsoRot.y = facing * 0.08 + shake * 0.08;
          headRot.x = -0.22; headRot.z = shake * 0.10;
          rShoulder.x = -2.10 + shake * amp; rShoulder.z = -0.16; rElbow.x = -0.80 + pump * 0.26;
          lShoulder.x = -2.10 - shake * amp; lShoulder.z = 0.16; lElbow.x = -0.80 - pump * 0.26;
          leftHandMode = 'fist'; rightHandMode = 'fist';
          lerpSpeed = 0.80;
        }
      } else if (superType === 'love_nuke') {
        const throwWind = Math.max(0, Math.min(1, (actionTime - 0.95) / 0.55));
        pelvisY = 1.42;
        if (throwWind <= 0.15) {
          torsoRot.x = 0.08; torsoRot.y = -facing * 0.18;
          headRot.x = -0.06; headRot.y = facing * 0.18;
          rShoulder.x = -1.28; rShoulder.z = 0.12; rElbow.x = -0.52;
          lShoulder.x = -0.45; lShoulder.z = -0.22; lElbow.x = -1.25;
        } else {
          torsoRot.x = -0.22 * throwWind;
          headRot.x = -0.38 * throwWind;
          rShoulder.x = -1.28 - throwWind * 1.45; rShoulder.z = 0.16; rElbow.x = -0.22;
          lShoulder.x = -1.05 * throwWind; lShoulder.z = -0.35; lElbow.x = -0.55;
        }
        lHip.x = -0.32; lKnee.x = 0.48; rHip.x = 0.24; rKnee.x = 0.36;
        leftHandMode = 'open'; rightHandMode = throwWind > 0.45 ? 'open' : 'fist';
        lerpSpeed = 0.72;
      } else if (superType === 'navi_eywa_spear') {
        const riseT = Math.min(1, actionTime / 1.1);
        const spin = Math.sin(this.animTime * 10.0);
        pelvisY = 1.46; mPos.y = riseT * 0.58 + spin * 0.04;
        torsoRot.x = -0.18; headRot.x = -0.24;
        rShoulder.x = -2.35; rShoulder.z = 0.28 + spin * 0.18; rElbow.x = -0.28;
        lShoulder.x = -1.25; lShoulder.z = -0.58; lElbow.x = -0.45;
        lHip.x = -0.36; lKnee.x = 0.62; rHip.x = 0.20; rKnee.x = 0.28;
        leftHandMode = 'open'; rightHandMode = 'grip';
        lerpSpeed = 0.72;
      } else if (superType === 'mayur_hybrid') {
        const transformed = actionTime >= 1.15;
        const flap = Math.sin(this.animTime * 12.0);
        pelvisY = 1.42;
        mPos.y = transformed ? (0.34 + Math.sin(this.animTime * 5.5) * 0.06) : 0.02;
        torsoRot.x = transformed ? -0.18 : 0.18;
        headRot.x = transformed ? -0.26 : 0.12;
        headRot.z = transformed ? 0 : flap * 0.10;
        lShoulder.x = -0.95; lShoulder.z = transformed ? (-1.18 + flap * 0.25) : -0.65; lElbow.x = -0.45;
        rShoulder.x = -0.95; rShoulder.z = transformed ? (1.18 - flap * 0.25) : 0.65; rElbow.x = -0.45;
        lHip.x = -0.32; rHip.x = 0.28; lKnee.x = 0.48; rKnee.x = 0.38;
        leftHandMode = 'open'; rightHandMode = 'open';
        lerpSpeed = 0.56;
      } else {
        mPos.y = 0.45 + Math.sin(this.animTime * 16) * 0.08;
        lShoulder.x = 0.65; lShoulder.z = -0.65; lElbow.x = -1.85;
        rShoulder.x = 0.65; rShoulder.z = 0.65; rElbow.x = -1.85;
        torsoRot.x = -0.35; headRot.x = -0.45;
      }

      if (this.superAura) {
        this.superAura.visible = superType !== 'amaterasu';
        this.superAura.rotation.z += 0.15;
      }
      if (this.auraLight) this.auraLight.intensity = superType === 'amaterasu' ? 1.1 : (superType === 'imposter_brahmin' ? 0.85 : 3.5);
    }
    else if (state === 'super_attack') {
      if (superType === 'kamehameha') {
        // Sideways forward lunge thrusting both open 5-finger palms straight toward opponent
        pelvisY = 1.24; mPos.x = facing * 0.45;
        torsoRot.x = 0.24; torsoRot.y = -facing * 0.12;
        headRot.x = -0.2; headRot.y = facing * 0.12;
        lShoulder.x = -1.56; rShoulder.x = -1.56; lShoulder.z = 0.26; rShoulder.z = -0.26;
        lElbow.x = -0.05; rElbow.x = -0.05;
        lHip.x = -0.62; rHip.x = 0.35; lKnee.x = 0.85; rKnee.x = 0.12;
        leftHandMode = 'open'; rightHandMode = 'open'; lerpSpeed = 0.85;
      } else if (superType === 'amaterasu') {
        const release = Math.min(1, actionTime / 0.25);
        pelvisY = 1.44;
        lShoulder.x = 0.22; lShoulder.z = 0.18; lElbow.x = -0.58;
        rShoulder.x = -1.28; rShoulder.z = -0.22; rElbow.x = -1.65; // Shinobi hand near eye/temple channeling Amaterasu
        torsoRot.y = -facing * 0.12; torsoRot.x = 0.02;
        headRot.x = -0.02; headRot.y = facing * 0.12;
        rightHandMode = 'seal'; leftHandMode = 'relax';
        mPos.x = facing * release * 0.1; lerpSpeed = 0.72;
      } else if (superType === 'mega_blaster') {
        const recoil = Math.max(0, 1 - actionTime * 4);
        torsoRot.x = -0.22 * recoil; torsoRot.y = -facing * 0.08;
        mPos.x = -facing * (0.28 * recoil);
        rShoulder.x = -1.36 - 0.18 * recoil; rShoulder.z = 0.08; rElbow.x = -0.22;
        lShoulder.x = -1.25 - 0.15 * recoil; lShoulder.z = -0.28; lElbow.x = -0.35;
        lHip.x = -0.35; rHip.x = 0.28; lKnee.x = 0.42; rKnee.x = 0.18;
        if (this.megaBlaster) this.megaBlaster.visible = true;
        lerpSpeed = 0.78;
      } else if (superType === 'cyber_popup') {
        // Flings arms wide casting the 404 pop-up torrent
        lShoulder.x = -1.62; rShoulder.x = -1.62; lShoulder.z = -0.45; rShoulder.z = 0.45;
        lElbow.x = -0.15; rElbow.x = -0.15; torsoRot.x = -0.24; mPos.x = facing * 0.18;
        lerpSpeed = 0.75;
      } else if (superType === 'gps_drop') {
        // Points heroically skyward/forward as the giant Map Pin drops from orbit
        rShoulder.x = -2.35; rElbow.x = -0.12; lShoulder.x = -0.45; lElbow.x = -1.2;
        torsoRot.x = -0.18; headRot.x = -0.25; mPos.x = facing * 0.22;
        lerpSpeed = 0.76;
      } else if (superType === 'spicy_slam') {
        // High leap then massive tectonic belly-flop smash onto the stage!
        const slamT = Math.min(1, actionTime / 0.32);
        if (slamT < 0.55) {
          mPos.y = Math.sin((slamT / 0.55) * Math.PI) * 1.45;
          torsoRot.x = -0.35; lShoulder.x = -2.4; rShoulder.x = -2.4;
        } else {
          pelvisY = 0.85; mPos.y = -0.32; torsoRot.x = 0.92;
          lShoulder.x = -0.6; rShoulder.x = -0.6; lShoulder.z = -0.65; rShoulder.z = 0.65;
          lHip.x = 0.4; rHip.x = 0.4;
        }
        lerpSpeed = 0.82;
      } else if (superType === 'candy_rush') {
        // Candy MAL: Heavy jump -> dual-fist Sugar Meteor ground smash!
        const rushT = Math.min(1, actionTime / 0.36);
        if (rushT < 0.45) {
          mPos.y = Math.sin((rushT / 0.45) * Math.PI * 0.5) * 0.95;
          torsoRot.x = -0.22;
          lShoulder.x = -2.35; rShoulder.x = -2.35; lElbow.x = -0.45; rElbow.x = -0.45;
        } else {
          pelvisY = 1.04; mPos.x = facing * 0.28; mPos.y = -0.14;
          torsoRot.x = 0.48; headRot.x = -0.18;
          lShoulder.x = -0.58; rShoulder.x = -0.58; lShoulder.z = -0.25; rShoulder.z = 0.25;
          lElbow.x = -0.35; rElbow.x = -0.35;
          lHip.x = -0.55; rHip.x = 0.28; lKnee.x = 0.85; rKnee.x = 0.45;
        }
        leftHandMode = 'fist'; rightHandMode = 'fist';
        lerpSpeed = 0.8;
      } else if (superType === 'umang_goli') {
        // Burp / hiccup head-back stagger as bhaang kicks in!
        const kickIn = Math.sin(this.animTime * 18);
        pelvisY = 1.32;
        torsoRot.x = -0.32; torsoRot.z = kickIn * 0.18;
        headRot.x = -0.48; headRot.z = -kickIn * 0.22;
        lShoulder.x = -0.65; lShoulder.z = -0.75; lElbow.x = -0.85;
        rShoulder.x = -0.65; rShoulder.z = 0.75; rElbow.x = -0.85;
        lHip.x = -0.35; rHip.x = 0.28; lKnee.x = 0.58; rKnee.x = 0.45;
        leftHandMode = 'open'; rightHandMode = 'open';
        lerpSpeed = 0.68;
      } else if (superType === 'imposter_brahmin') {
        // Two-hand overhead-to-forward throw launching the spinning aura circle at the opponent!
        const throwT = Math.min(1, actionTime / 0.38);
        pelvisY = 1.40;
        mPos.x = facing * (0.14 + throwT * 0.16);
        torsoRot.x = 0.08 + throwT * 0.14; torsoRot.y = -facing * 0.12;
        headRot.x = -0.06; headRot.y = facing * 0.12;
        lShoulder.x = -2.05 + throwT * 0.56; lShoulder.z = -0.24; lElbow.x = -0.22;
        rShoulder.x = -2.05 + throwT * 0.56; rShoulder.z = 0.24; rElbow.x = -0.22;
        lHip.x = -0.38; rHip.x = 0.30; lKnee.x = 0.52; rKnee.x = 0.24;
        leftHandMode = 'open'; rightHandMode = 'open';
        lerpSpeed = 0.78;
      } else if (superType === 'screenshot_flash') {
        // Explosive Moon Breathing crescent flash slash dash!
        const snapT = Math.min(1, actionTime / 0.36);
        const arc = Math.sin(snapT * Math.PI);
        pelvisY = 1.34; mPos.x = facing * (0.38 + arc * 0.42); mPos.y = arc * 0.24;
        torsoRot.x = 0.22; torsoRot.y = facing * 0.45;
        headRot.x = -0.08; headRot.y = -facing * 0.28;
        rShoulder.x = -1.55; rShoulder.z = 0.85; rElbow.x = -0.12;
        lShoulder.x = -0.45; lShoulder.z = -0.55; lElbow.x = -1.1;
        lHip.x = -0.58; rHip.x = 0.38; lKnee.x = 0.72; rKnee.x = 0.28;
        leftHandMode = 'open'; rightHandMode = 'fist';
        lerpSpeed = 0.88;
      } else if (superType === 'skin_roulette') {
        // Stage 04: Tactical braced Valorant rifle aim firing the skin-themed finisher vortex/blast!
        const recoil = Math.max(0, 1 - actionTime * 3.5);
        pelvisY = 1.34; mPos.x = -facing * (0.18 * recoil);
        torsoRot.x = 0.14 - 0.16 * recoil; torsoRot.y = -facing * 0.18;
        headRot.x = -0.04; headRot.y = facing * 0.18;
        rShoulder.x = -1.52 - 0.12 * recoil; rShoulder.z = 0.08; rElbow.x = -0.16;
        lShoulder.x = -1.36; lShoulder.z = -0.26; lElbow.x = -0.82;
        lHip.x = -0.42; rHip.x = 0.28; lKnee.x = 0.54; rKnee.x = 0.24;
        leftHandMode = 'fist'; rightHandMode = 'fist';
        lerpSpeed = 0.82;
      } else if (superType === 'activa_crash') {
        // Seated on jet-black Activa 6G, left hand steering handlebar, right hand thrusting Diet Coke can forward!
        const revVib = Math.sin(this.animTime * 30.0) * 0.014;
        pelvisY = 1.06 + revVib;
        mRot.z = facing * 0.035;
        torsoRot.x = 0.22; torsoRot.y = 0;
        headRot.x = -0.12; headRot.y = 0;
        lShoulder.x = -1.10; lShoulder.z = -0.12; lElbow.x = -0.24;
        rShoulder.x = -1.42; rShoulder.z = 0.22; rElbow.x = -0.44;
        lHip.x = -0.98; lHip.z = -0.18; lKnee.x = 1.22;
        rHip.x = -0.98; rHip.z = 0.18; rKnee.x = 1.22;
        leftHandMode = 'fist'; rightHandMode = 'fist';
        lerpSpeed = 0.52;
      } else if (superType === 'fetta_cloud') {
        // Beat 4 (4th LONG sound): Raised double-arm gym-bro roar surging upward while Fetta Cloud rains white!
        const pulse4 = actionTime < 1.85 ? Math.sin(this.animTime * 16.0) : 0;
        pelvisY = 1.40 + Math.abs(pulse4) * 0.03;
        torsoRot.x = -0.20 - Math.max(0, pulse4) * 0.06; headRot.x = -0.30;
        lShoulder.x = -2.32 + pulse4 * 0.14; lShoulder.z = -0.35; lElbow.x = -0.18;
        rShoulder.x = -2.32 - pulse4 * 0.14; rShoulder.z = 0.35; rElbow.x = -0.18;
        lHip.x = -0.28; lKnee.x = 0.42; rHip.x = 0.22; rKnee.x = 0.30;
        leftHandMode = 'open'; rightHandMode = 'open';
        lerpSpeed = 0.78;
      } else if (superType === 'love_nuke') {
        // Kabir watches sky & points upward as the giant Love Sign plunges as a nuclear bomb
        pelvisY = 1.42;
        torsoRot.x = -0.14; torsoRot.y = -facing * 0.16;
        headRot.x = -0.28; headRot.y = facing * 0.12;
        rShoulder.x = -2.25; rShoulder.z = 0.22; rElbow.x = -0.15;
        lShoulder.x = -0.52; lShoulder.z = -0.26; lElbow.x = -1.32;
        lHip.x = -0.30; lKnee.x = 0.44; rHip.x = 0.24; rKnee.x = 0.34;
        leftHandMode = 'fist'; rightHandMode = 'open';
        lerpSpeed = 0.68;
      } else if (superType === 'navi_eywa_spear') {
        const thrust = Math.sin(Math.min(1, actionTime * 4.0) * Math.PI);
        pelvisY = 1.44; mPos.y = 0.16; mPos.x = facing * thrust * 0.42;
        torsoRot.x = 0.26; torsoRot.y = -facing * 0.42;
        headRot.x = -0.06;
        rShoulder.x = -1.55 - thrust * 0.45; rShoulder.z = 0.14; rElbow.x = -0.16;
        lShoulder.x = -0.68; lShoulder.z = -0.48; lElbow.x = -1.15;
        lHip.x = -0.44; rHip.x = 0.36; lKnee.x = 0.58; rKnee.x = 0.34;
        leftHandMode = 'open'; rightHandMode = 'grip';
        lerpSpeed = 0.84;
      } else if (superType === 'mayur_hybrid') {
        const throwCycle = Math.sin(this.animTime * 22.0);
        pelvisY = 1.44; mPos.y = 0.22;
        torsoRot.x = 0.16; torsoRot.y = throwCycle * 0.32;
        headRot.x = -0.08;
        lShoulder.x = -1.45 + throwCycle * 0.65; lShoulder.z = -0.52; lElbow.x = -0.32;
        rShoulder.x = -1.45 - throwCycle * 0.65; rShoulder.z = 0.52; rElbow.x = -0.32;
        lHip.x = -0.40; rHip.x = 0.34; lKnee.x = 0.52; rKnee.x = 0.32;
        leftHandMode = 'open'; rightHandMode = 'open';
        lerpSpeed = 0.80;
      } else {
        lShoulder.x = -1.35; rShoulder.x = -1.35; lShoulder.z = -0.08; rShoulder.z = 0.08;
        lElbow.x = -0.25; rElbow.x = -0.25; torsoRot.x = -0.22; mPos.x = facing * 0.22; lerpSpeed = 0.7;
      }
    }
    else if (state === 'super_recovery') {
      if (superType === 'kamehameha') {
        pelvisY = 1.18; torsoRot.x = 0.18; mPos.y = -0.1; headRot.x = -0.05;
        lShoulder.x = -1.22; rShoulder.x = -1.22; lShoulder.z = 0.18; rShoulder.z = -0.18;
        lElbow.x = -0.45; rElbow.x = -0.45;
        lHip.x = -0.38; rHip.x = 0.2; lKnee.x = 0.58; rKnee.x = 0.25; lerpSpeed = 0.24;
      } else if (superType === 'amaterasu') {
        pelvisY = 1.38; torsoRot.x = 0.12; torsoRot.y = -facing * 0.12; headRot.x = 0.12;
        lShoulder.x = -0.65; lElbow.x = -1.45;
        rShoulder.x = -0.75; rElbow.x = -1.55; lerpSpeed = 0.3;
      } else if (superType === 'mega_blaster') {
        pelvisY = 1.42; torsoRot.x = 0.1; headRot.x = 0.08;
        rShoulder.x = -0.45; rElbow.x = -0.95;
        lShoulder.x = -0.35; lElbow.x = -0.85;
        if (this.megaBlaster) this.megaBlaster.visible = true;
        lerpSpeed = 0.28;
      } else if (superType === 'cyber_popup' || superType === 'gps_drop') {
        pelvisY = 1.42; torsoRot.x = 0.08;
        lShoulder.x = -0.45; rShoulder.x = -0.45; lElbow.x = -1.3; rElbow.x = -1.3;
        lerpSpeed = 0.28;
      } else if (superType === 'spicy_slam' || superType === 'candy_rush' || superType === 'umang_goli') {
        pelvisY = 1.18; torsoRot.x = 0.32; mPos.y = -0.10; headRot.x = 0.16;
        lShoulder.x = -0.35; rShoulder.x = -0.35; lElbow.x = -1.15; rElbow.x = -1.15;
        lerpSpeed = 0.26;
      } else if (superType === 'imposter_brahmin') {
        pelvisY = 1.42; torsoRot.x = 0.08; headRot.x = 0.06;
        lShoulder.x = -0.62; rShoulder.x = -0.52; lElbow.x = -1.45; rElbow.x = -1.25;
        lerpSpeed = 0.3;
      } else if (superType === 'screenshot_flash' || superType === 'skin_roulette' || superType === 'activa_crash' || superType === 'fetta_cloud' || superType === 'love_nuke') {
        pelvisY = 1.42; torsoRot.x = 0.08; headRot.x = 0.04;
        rShoulder.x = -0.82; rShoulder.z = 0.14; rElbow.x = -1.25;
        lShoulder.x = -0.68; lShoulder.z = -0.22; lElbow.x = -1.42;
        lerpSpeed = 0.32;
      } else {
        pelvisY = 1.1; torsoRot.x = 0.28; mPos.y = -0.16;
        lShoulder.x = -0.2; rShoulder.x = -0.2; lElbow.x = -1.05; rElbow.x = -1.05; headRot.x = 0.25; lerpSpeed = 0.32;
      }
    }
    // -----------------------------------------------------------------
    // 17. ABSURD DRUNKEN BHAANG FRENZY MOVES (12s NON-STOP RAMPAGE!)
    // -----------------------------------------------------------------
    else if (state === 'drunk_windmill') {
      const spin = this.animTime * 15.0;
      pelvisY = 1.38 + Math.abs(Math.sin(spin * 0.5)) * 0.08;
      torsoRot.x = 0.18; torsoRot.z = Math.sin(spin * 0.4) * 0.28;
      torsoRot.y = Math.cos(spin * 0.5) * 0.45;
      lShoulder.x = spin; rShoulder.x = spin + Math.PI;
      lShoulder.z = -0.45; rShoulder.z = 0.45;
      lElbow.x = -0.45; rElbow.x = -0.45;
      lHip.x = Math.sin(spin * 0.5) * 0.45; rHip.x = -Math.sin(spin * 0.5) * 0.45;
      lKnee.x = 0.45; rKnee.x = 0.45;
      mPos.x = facing * 0.38;
      if (this.attackSpark) { this.attackSpark.visible = true; this.attackSpark.position.set(1.35 * facing, 1.72, 0.16); }
      lerpSpeed = 0.85;
    }
    else if (state === 'drunk_belly') {
      const p = Math.sin(Math.min(1, actionTime / 0.36) * Math.PI);
      pelvisY = 1.34; mPos.x = facing * (0.2 + p * 0.72);
      torsoRot.x = -0.52 * p; torsoRot.z = Math.sin(this.animTime * 8) * 0.18;
      headRot.x = -0.25 * p;
      lShoulder.x = 0.65 * p; lShoulder.z = -0.65; lElbow.x = -0.6;
      rShoulder.x = 0.65 * p; rShoulder.z = 0.65; rElbow.x = -0.6;
      lHip.x = -0.45 * p; rHip.x = 0.35 * p; lKnee.x = 0.6;
      if (this.attackSpark) { this.attackSpark.visible = p > 0.45; this.attackSpark.position.set(1.4 * facing, 1.25, 0.2); }
      lerpSpeed = 0.82;
    }
    else if (state === 'drunk_flurry') {
      const alt = Math.sin(this.animTime * 28.0);
      pelvisY = 1.36; mPos.x = facing * 0.36;
      torsoRot.y = alt * 0.65; torsoRot.x = 0.20;
      lShoulder.x = -1.25 - alt * 0.65; lElbow.x = -0.85 + alt * 0.65;
      rShoulder.x = -1.25 + alt * 0.65; rElbow.x = -0.85 - alt * 0.65;
      lShoulder.z = -0.35; rShoulder.z = 0.35;
      lHip.x = -0.32; rHip.x = 0.28; lKnee.x = 0.48; rKnee.x = 0.42;
      if (this.attackSpark) { this.attackSpark.visible = true; this.attackSpark.position.set(1.48 * facing, 1.78 + alt * 0.18, 0.16); }
      lerpSpeed = 0.88;
    }
    else if (state === 'drunk_spinkick') {
      const phase = Math.min(1, actionTime / 0.46);
      pelvisY = 1.32; mPos.x = facing * (0.25 + Math.sin(phase * Math.PI) * 0.48);
      mPos.y = Math.sin(phase * Math.PI) * 0.26;
      mRot.y = phase * Math.PI * 2.0 * facing;
      mRot.z = -0.28 * facing;
      rHip.x = -1.65; rHip.z = -0.35; rKnee.x = 0.15;
      lHip.x = 0.35; lKnee.x = 0.65;
      lShoulder.x = -0.6; rShoulder.x = -0.6; lShoulder.z = -0.75; rShoulder.z = 0.75;
      if (this.attackSpark) { this.attackSpark.visible = phase > 0.25 && phase < 0.82; this.attackSpark.position.set(1.55 * facing, 1.85, 0.16); }
      lerpSpeed = 0.82;
    }
    else if (state === 'drunk_uppercut') {
      const p = Math.sin(Math.min(1, actionTime / 0.40) * Math.PI);
      pelvisY = 1.24 + p * 0.24; mPos.x = facing * (0.15 + p * 0.55); mPos.y = p * 0.62;
      torsoRot.x = -0.36 * p; torsoRot.z = Math.sin(this.animTime * 10) * 0.25;
      rShoulder.x = -2.55 * p; rElbow.x = -0.35;
      lShoulder.x = -0.6; lShoulder.z = -0.65;
      lHip.x = -0.45 * p; rHip.x = 0.35 * p;
      if (this.attackSpark) { this.attackSpark.visible = p > 0.45; this.attackSpark.position.set(1.05 * facing, 2.35, 0.15); }
      lerpSpeed = 0.82;
    }

    if (this.charId === 'mala' && motion && motion.malaWhistle && state !== 'knockdown') {
      rShoulder.x = -1.66; rShoulder.z = -0.22; rElbow.x = -1.82;
      lShoulder.x = -0.42; lShoulder.z = -0.35; lElbow.x = -1.35;
      headRot.x = -0.16; headRot.z = -0.10;
      rightHandMode = 'seal';
    }

    // Alcoholic Unsteady Sway Overlay across all idle/walk/attack poses during Umang Vati Overdrive!
    if (isDrunkFrenzy && state !== 'knockdown') {
      const wobble = Math.sin(this.animTime * 4.4);
      const lurch = Math.cos(this.animTime * 2.9);
      torsoRot.z += wobble * 0.24;
      torsoRot.x += lurch * 0.15;
      headRot.z += Math.sin(this.animTime * 6.2) * 0.22;
      headRot.y += Math.cos(this.animTime * 3.7) * 0.18;
      mRot.z += wobble * 0.08 * facing;
    }

    // Apply Lerping to Motion Group
    this.motionGroup.position.x += (mPos.x - this.motionGroup.position.x) * lerpSpeed;
    this.motionGroup.position.y += (mPos.y - this.motionGroup.position.y) * lerpSpeed;
    this.motionGroup.position.z += (mPos.z - this.motionGroup.position.z) * lerpSpeed;

    this.motionGroup.rotation.x += (mRot.x - this.motionGroup.rotation.x) * lerpSpeed;
    this.motionGroup.rotation.y += (mRot.y - this.motionGroup.rotation.y) * lerpSpeed;
    this.motionGroup.rotation.z += (mRot.z - this.motionGroup.rotation.z) * lerpSpeed;

    // Apply Lerping to Every Joint
    if (this.charId === 'candymal') {
      // Wide barrel chest/belly clearance so stocky arms don't clip into torso
      lShoulder.z -= 0.14;
      rShoulder.z += 0.14;
    } else if (this.charId === 'shilion') {
      lShoulder.z -= 0.05;
      rShoulder.z += 0.05;
    }
    const pelvisTargetY = pelvisY + (this.pelvisRestOffset || 0);
    if (this.pelvis) {
      if (isShilionFlipping) {
        this._shilionWasFlipping = true;
        this.pelvis.position.x = pelvisX;
        this.pelvis.position.y = pelvisTargetY;
        this.pelvis.position.z = pelvisZ;
        this.pelvis.rotation.set(pelvisRot.x, pelvisRot.y, pelvisRot.z);
      } else {
        if (this._shilionWasFlipping) {
          this._shilionWasFlipping = false;
          this.pelvis.rotation.x = 0;
        }
        this.pelvis.position.x += (pelvisX - this.pelvis.position.x) * lerpSpeed;
        this.pelvis.position.y += (pelvisTargetY - this.pelvis.position.y) * lerpSpeed;
        this.pelvis.position.z += (pelvisZ - this.pelvis.position.z) * lerpSpeed;
        this.lerpRot(this.pelvis, pelvisRot, lerpSpeed);
      }
    }
    this.lerpRot(j.torso, torsoRot, lerpSpeed);
    this.lerpRot(j.neck, { x: 0, y: 0, z: 0 }, lerpSpeed);
    this.lerpRot(j.head, headRot, lerpSpeed);

    this.lerpRot(j.leftShoulder, lShoulder, lerpSpeed);
    this.lerpRot(j.leftElbow, lElbow, lerpSpeed);
    this.lerpRot(j.rightShoulder, rShoulder, lerpSpeed);
    this.lerpRot(j.rightElbow, rElbow, lerpSpeed);

    this.lerpRot(j.leftHip, lHip, lerpSpeed);
    this.lerpRot(j.leftKnee, lKnee, lerpSpeed);
    this.lerpRot(j.rightHip, rHip, lerpSpeed);
    this.lerpRot(j.rightKnee, rKnee, lerpSpeed);

    // Articulate all 5 fingers per hand (fist / 2-finger shinobi seal / open palm / relaxed)
    this.updateHandPose(-1, leftHandMode, Math.min(1, lerpSpeed + 0.1));
    this.updateHandPose(1, rightHandMode, Math.min(1, lerpSpeed + 0.1));

    // Facial morph-target expressions (no-op if .glb lacks morph targets)
    this.updateMorphExpressions(state, delta);

    // Animate manifested crimson Susanoo ribcage + giant spectral arm/fist for full 5-second duration
    const isSusanooActive = !!(motion && motion.susanoo && !isDead);
    const isSusanooPunch = !!(isSusanooActive && motion.susanooPunch);
    if (this.susanooGroup && isSusanooActive) {
      this.susanooGroup.visible = true;
      if (this.susanooGroup.scale && typeof this.susanooGroup.scale.set === 'function') {
        this.susanooGroup.scale.set(facing, 1, 1);
      }
      const timeLeft = typeof motion.susanooTimeLeft === 'number' ? motion.susanooTimeLeft : 5.0;
      const timerFade = timeLeft < 0.55 ? Math.max(0.12, timeLeft / 0.55) : 1.0;

      if (this.susanooRibcage && this.susanooRibcage.scale && this.susanooRibcage.scale.setScalar) {
        this.susanooRibcage.scale.setScalar(1.0 + Math.sin(this.animTime * 6.0) * 0.035);
      }

      if (isSusanooPunch) {
        const dur = state === 'punch_3' ? 0.4 : (state === 'uppercut' ? 0.35 : (state === 'punch_2' ? 0.35 : 0.28));
        const phase = Math.min(1, actionTime / dur);
        const strike = Math.sin(Math.min(1, phase * 1.15) * Math.PI);
        if (this.susanooArm) {
          this.susanooArm.position.set(0.15 + strike * 1.48, state === 'uppercut' ? (1.42 + strike * 0.85) : 1.56, 0.08);
          this.susanooArm.rotation.z = state === 'uppercut' ? (-0.25 + strike * 0.55) : (-0.12 + strike * 0.14);
        }
        if (this.susanooFistWave && this.susanooFistWave.scale && this.susanooFistWave.scale.setScalar) {
          this.susanooFistWave.scale.setScalar(0.55 + strike * 1.15);
        }
        if (this.susanooOuterMat) this.susanooOuterMat.opacity = 0.50 * timerFade;
        if (this.susanooCoreMat) this.susanooCoreMat.opacity = 0.78 * timerFade;
        if (this.auraLight) {
          if (this.auraLight.color && this.auraLight.color.setHex) this.auraLight.color.setHex(0xff3818);
          this.auraLight.intensity = 2.8 * timerFade;
        }
      } else {
        // Poised spectral guardian stance while manifested between punches across the 5-second window
        const hover = Math.sin(this.animTime * 4.5) * 0.05;
        if (this.susanooArm) {
          this.susanooArm.position.set(0.06, 1.62 + hover, 0.12);
          this.susanooArm.rotation.z = -0.18 + Math.sin(this.animTime * 3.8) * 0.05;
        }
        if (this.susanooFistWave && this.susanooFistWave.scale && this.susanooFistWave.scale.setScalar) {
          this.susanooFistWave.scale.setScalar(0.45 + Math.sin(this.animTime * 6.5) * 0.08);
        }
        if (this.susanooOuterMat) this.susanooOuterMat.opacity = 0.36 * timerFade;
        if (this.susanooCoreMat) this.susanooCoreMat.opacity = 0.56 * timerFade;
        if (this.auraLight) {
          if (this.auraLight.color && this.auraLight.color.setHex) this.auraLight.color.setHex(0xff3818);
          this.auraLight.intensity = 1.45 * timerFade;
        }
      }
    }

    // Secondary damped spring/pendulum dynamics on belt/sash tails + hair plumes driven by fighter velocity
    const isMoving = state === 'walk_fwd' || state === 'walk_back' || state === 'jump' || state === 'super_charge' || state === 'super_attack';
    const vx = motion && typeof motion.vx === 'number' ? motion.vx : (isMoving ? facing * 3.5 : 0);
    const vy = motion && typeof motion.vy === 'number' ? motion.vy : 0;
    const dt = Math.min(0.05, Math.max(0.001, delta || 1 / 60));
    const windSway = Math.sin(this.animTime * 5.2) * 0.055;
    const velDragZ = Math.max(-0.48, Math.min(0.48, -vx * 0.065 + torsoRot.y * 0.16));
    const velLiftX = Math.max(-0.35, Math.min(0.45, Math.abs(vx) * 0.045 + Math.max(0, -vy) * 0.035));

    if (!this.sashSpring) this.sashSpring = { lAngle: 0, lVel: 0, rAngle: 0, rVel: 0, xAngle: 0, xVel: 0 };
    const stepSpring = (angKey, velKey, target, stiffness = 95, damping = 10) => {
      const sp = this.sashSpring;
      const force = stiffness * (target - sp[angKey]) - damping * sp[velKey];
      sp[velKey] += force * dt;
      sp[angKey] += sp[velKey] * dt;
      return sp[angKey];
    };

    const sashSwingX = stepSpring('xAngle', 'xVel', velLiftX, 88, 9.5);
    if (this.gokuSashL) {
      this.gokuSashL.rotation.z = stepSpring('lAngle', 'lVel', velDragZ - 0.06 + windSway);
      this.gokuSashL.rotation.x = sashSwingX;
    }
    if (this.gokuSashR) {
      this.gokuSashR.rotation.z = stepSpring('rAngle', 'rVel', velDragZ + 0.08 - windSway * 0.8);
      this.gokuSashR.rotation.x = sashSwingX * 0.85;
    }
    if (this.gokuHairBones && this.gokuHairBones.length) {
      this.gokuHairBones.forEach((hb, idx) => {
        const powerFlutter = (state === 'super_charge' || state === 'super_attack') ? Math.sin(this.animTime * 22 + idx) * 0.08 : 0;
        const motionLag = velDragZ * 0.15 + Math.sin(this.animTime * 4.8 + idx * 0.9) * 0.025;
        hb.rotation.z += (motionLag + powerFlutter - hb.rotation.z) * 0.2;
      });
    }
    if (this.candyHoodieFlaps && this.candyHoodieFlaps.length) {
      this.candyHoodieFlaps.forEach((flap, idx) => {
        const openSwing = (isMoving ? 0.18 : 0.04) + Math.sin(this.animTime * 4.8 + idx) * 0.045;
        flap.rotation.x += (openSwing + sashSwingX * 0.35 - flap.rotation.x) * 0.2;
        flap.rotation.z += ((idx === 0 ? -0.06 : 0.06) + velDragZ * 0.25 - flap.rotation.z) * 0.2;
      });
    }
    if (this.shilionJacketFlaps && this.shilionJacketFlaps.length) {
      this.shilionJacketFlaps.forEach((flap, idx) => {
        const openSwing = (isMoving ? 0.20 : 0.04) + Math.sin(this.animTime * 5.0 + idx) * 0.048;
        flap.rotation.x += (openSwing + sashSwingX * 0.38 - flap.rotation.x) * 0.22;
        flap.rotation.z += ((idx === 0 ? -0.07 : 0.07) + velDragZ * 0.25 - flap.rotation.z) * 0.22;
      });
    }
    if (this.fuzanKurtaFlaps && this.fuzanKurtaFlaps.length) {
      const kneeKick = Math.max(0, j.leftHip ? -j.leftHip.rotation.x : 0, j.rightHip ? -j.rightHip.rotation.x : 0);
      this.fuzanKurtaFlaps.forEach((flap, idx) => {
        const sideSign = idx === 0 ? -1 : 1; // L (-X) swings outward (-Z rot), R (+X) swings outward (+Z rot)
        const wave = Math.sin(this.animTime * 5.2 + idx * 1.1) * 0.035;
        const flareOut = (isMoving ? 0.16 : 0.03) + (state === 'super_charge' || state === 'super_attack' ? 0.20 : 0) + kneeKick * 0.38;
        const targetX = -kneeKick * 0.36 - sashSwingX * 0.25 + wave;
        const targetZ = sideSign * flareOut + velDragZ * 0.16;
        flap.rotation.x += (targetX - flap.rotation.x) * 0.25;
        flap.rotation.z += (targetZ - flap.rotation.z) * 0.25;
      });
    }
    if (this.ubhamHaoriFlaps && this.ubhamHaoriFlaps.length) {
      const kneeKick = Math.max(0, j.leftHip ? -j.leftHip.rotation.x : 0, j.rightHip ? -j.rightHip.rotation.x : 0);
      this.ubhamHaoriFlaps.forEach((flap, idx) => {
        const sideSign = idx === 0 ? -1 : 1;
        const wave = Math.sin(this.animTime * 5.5 + idx * 1.2) * 0.04;
        const flareOut = (isMoving ? 0.18 : 0.04) + (state === 'super_charge' || state === 'super_attack' ? 0.24 : 0) + kneeKick * 0.35;
        const targetX = -kneeKick * 0.32 - sashSwingX * 0.28 + wave;
        const targetZ = sideSign * flareOut + velDragZ * 0.22;
        flap.rotation.x += (targetX - flap.rotation.x) * 0.25;
        flap.rotation.z += (targetZ - flap.rotation.z) * 0.25;
      });
    }
    if (this.itachiCoatFlaps && this.itachiCoatFlaps.length) {
      this.itachiCoatFlaps.forEach((flap, idx) => {
        const targetSway = (isMoving ? 0.16 : 0.03) + Math.sin(this.animTime * 4.5 + idx) * 0.04;
        flap.rotation.x += (targetSway - flap.rotation.x) * 0.18;
      });
    }
    if (this.itachiCloakSkirtBones && this.itachiCloakSkirtBones.length) {
      const flareBase = (isMoving ? 0.12 : 0.025) + (state === 'super_charge' || state === 'super_attack' ? 0.16 : 0);
      const kneeKick = Math.max(0, j.leftHip ? -j.leftHip.rotation.x : 0, j.rightHip ? -j.rightHip.rotation.x : 0);
      this.itachiCloakSkirtBones.forEach((entry, idx) => {
        const wave = Math.sin(this.animTime * 5.0 + idx * 0.95) * 0.035;
        const frontClearance = entry.xSign > 0 ? -kneeKick * 0.68 : 0;
        const targetX = entry.xSign * (-flareBase + sashSwingX * 0.35 + wave) + frontClearance;
        const targetZ = entry.zSign * (flareBase * 0.45 + velDragZ * 0.35 + wave * 0.6);
        entry.bone.rotation.x += (targetX - entry.bone.rotation.x) * 0.28;
        entry.bone.rotation.z += (targetZ - entry.bone.rotation.z) * 0.2;
      });
    }
    if (this.itachiSleeveBones) {
      if (this.itachiSleeveBones.left) {
        const tgt = velDragZ * 0.28 + Math.sin(this.animTime * 4.4) * 0.03;
        this.itachiSleeveBones.left.rotation.z += (tgt - this.itachiSleeveBones.left.rotation.z) * 0.2;
      }
      if (this.itachiSleeveBones.right) {
        const tgt = velDragZ * 0.28 - Math.sin(this.animTime * 4.4) * 0.03;
        this.itachiSleeveBones.right.rotation.z += (tgt - this.itachiSleeveBones.right.rotation.z) * 0.2;
      }
    }
    if (this.itachiPonytailBones && this.itachiPonytailBones.length) {
      this.itachiPonytailBones.forEach((pb, idx) => {
        const flutter = (state === 'super_charge' || state === 'super_attack') ? Math.sin(this.animTime * 18 + idx) * 0.06 : 0;
        const lagX = sashSwingX * (0.28 + idx * 0.18) + Math.sin(this.animTime * 4.6 + idx * 0.8) * 0.03;
        const lagZ = velDragZ * (0.22 + idx * 0.15) + flutter;
        pb.rotation.x += (lagX - pb.rotation.x) * 0.22;
        pb.rotation.z += (lagZ - pb.rotation.z) * 0.22;
      });
    }
    if (this.itachiHeadbandTailBone) {
      const hbX = sashSwingX * 0.45 + Math.sin(this.animTime * 6.2) * 0.06;
      const hbZ = velDragZ * 0.45 + Math.cos(this.animTime * 5.1) * 0.05;
      this.itachiHeadbandTailBone.rotation.x += (hbX - this.itachiHeadbandTailBone.rotation.x) * 0.22;
      this.itachiHeadbandTailBone.rotation.z += (hbZ - this.itachiHeadbandTailBone.rotation.z) * 0.22;
    }
  }

  lerpRot(obj, target, factor) {
    if (!obj || !target) return;
    obj.rotation.x += (target.x - obj.rotation.x) * factor;
    obj.rotation.y += (target.y - obj.rotation.y) * factor;
    obj.rotation.z += (target.z - obj.rotation.z) * factor;
  }

  destroy() {
    this.scene.remove(this.root);
  }
}

window.HumanoidFighter3D = HumanoidFighter3D;
