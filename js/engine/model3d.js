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
    this.meshParts = [];
    this.animTime = Math.random() * 10;
    this.currentFacing = isPlayer1 ? 1 : -1;
    this.hitFlashTimer = 0;
    this.pelvisRestOffset = 0;
    this.hasCustomGlb = false;

    // Build the 3D Humanoid Body (with GLB upgrade when provided)
    this.buildHumanoidBody();
    if (this.charId === 'goku' && this.config.modelPath && typeof THREE !== 'undefined' && typeof THREE.GLTFLoader === 'function') {
      this.loadCustomGlb(this.config.modelPath);
    }

    // Aura lighting & Combat VFX
    this.buildAuraLight();
    this.buildCombatVFX();
  }

  // --- MATERIAL HELPER ---
  mat(color, roughness = 0.55, metalness = 0.15) {
    return new THREE.MeshStandardMaterial({
      color: color,
      roughness: roughness,
      metalness: metalness
    });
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

    this.auraLight = new THREE.PointLight(auraColor, 1.2, 5.5);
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

    this.buildDizzyStars();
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
      eyeHolder.position.set(side * 0.078, 0.044, 0.484);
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
    return {
      center: this.head.localToWorld(new THREE.Vector3(0, 0.044, 0.495)),
      left: this.head.localToWorld(new THREE.Vector3(-0.078, 0.044, 0.495)),
      right: this.head.localToWorld(new THREE.Vector3(0.078, 0.044, 0.495))
    };
  }

  buildDizzyStars() {
    if (!this.head || typeof THREE === 'undefined') return;
    const starGroup = new THREE.Group();
    starGroup.position.set(0, 0.72, 0.05);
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

  // ===================================================================
  // LOAD ARTICULATED CUSTOM GLB MODEL (E.G. GOKU 3D SCULPT)
  // ===================================================================
  loadCustomGlb(modelPath) {
    if (!modelPath || typeof THREE === 'undefined' || typeof THREE.GLTFLoader !== 'function') return;
    const loader = new THREE.GLTFLoader();
    loader.load(modelPath, (gltf) => {
      if (!gltf || !gltf.scene || !this.pelvis) return;
      this.hasCustomGlb = true;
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

      // Add subtle matching joint filler spheres inside elbows, shoulders, hips, and knees
      // so extreme kicks/punches bend cleanly without exposing hollow caps
      const skinFiller = this.mat(0xe8af8c, 0.65, 0.04);
      const giFiller = this.mat(0xec5a10, 0.72, 0.04);
      [this.joints.leftElbow, this.joints.rightElbow].forEach((j) => {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), skinFiller);
        j.add(cap);
        this.meshParts.push(cap);
      });
      [this.joints.leftShoulder, this.joints.rightShoulder].forEach((j) => {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), giFiller);
        j.add(cap);
        this.meshParts.push(cap);
      });
      [this.joints.leftHip, this.joints.rightHip, this.joints.leftKnee, this.joints.rightKnee].forEach((j) => {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 8), giFiller);
        j.add(cap);
        this.meshParts.push(cap);
      });
    }, undefined, (err) => {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('Custom GLB load skipped:', modelPath, err);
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
      clothCol1 = 0xf07820; clothCol2 = 0x2368d8; shoeCol = 0x203d94; hairCol = 0x191719;
    } else if (this.charId === 'itachi') {
      clothCol1 = 0x17171d; clothCol2 = 0x292833; shoeCol = 0x121218; hairCol = 0x151318;
    }

    const skinMat = this.mat(skinCol, 0.55, 0.05);
    const shirtMat = this.mat(clothCol1, 0.6, 0.05);
    const pantsMat = this.mat(clothCol2, 0.65, 0.05);
    const shoeMat = this.mat(shoeCol, 0.45, 0.2);
    const hairMat = this.mat(hairCol, 0.8, 0.05);
    this.baseHairCol = hairCol;
    this.hairMat = hairMat;

    // 1. Pelvis / Hips (Root of humanoid skeletal hierarchy at Y = 1.45)
    this.pelvis = new THREE.Group();
    this.pelvis.position.y = 1.45;
    this.modelGroup.add(this.pelvis);
    this.joints.pelvis = this.pelvis;

    // Pelvis cloth mesh (pants waist)
    const pelvisMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.44, 0.35, 12), pantsMat);
    pelvisMesh.castShadow = true;
    pelvisMesh.receiveShadow = true;
    this.pelvis.add(pelvisMesh);
    this.meshParts.push(pelvisMesh);

    // 2. Torso & Chest (Waist to neck)
    this.torso = new THREE.Group();
    this.torso.position.y = 0.2;
    this.pelvis.add(this.torso);
    this.joints.torso = this.torso;

    // Kurta / Coat Body
    const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.48, 0.85, 12), shirtMat);
    torsoMesh.position.y = 0.42;
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.torso.add(torsoMesh);
    this.meshParts.push(torsoMesh);

    // Collar detail
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.12, 12), shirtMat);
    collar.position.y = 0.85;
    collar.castShadow = true;
    this.torso.add(collar);
    this.meshParts.push(collar);

    // 3. Neck & Head
    this.neck = new THREE.Group();
    this.neck.position.y = 0.88;
    this.torso.add(this.neck);
    this.joints.neck = this.neck;

    const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.22, 10), skinMat);
    neckMesh.position.y = 0.11;
    neckMesh.castShadow = true;
    this.neck.add(neckMesh);
    this.meshParts.push(neckMesh);

    this.head = new THREE.Group();
    this.head.position.y = 0.25;
    this.neck.add(this.head);
    this.joints.head = this.head;

    // 3D Human Head Geometry
    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.44, 24, 20), skinMat);
    headSphere.scale.set(1.0, 1.15, 1.05);
    headSphere.castShadow = true;
    this.head.add(headSphere);
    this.meshParts.push(headSphere);

    // Expressive Photo-Texture Face Disc (wraps cleanly over head without cutting in)
    if (this.config.avatar) {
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
        if (this.hasCustomGlb) return;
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
      const spikes = [];
      for (let i = 0; i < 7; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.62 + (i % 3) * 0.1, 7), hairMat);
        const angle = i * Math.PI * 2 / 7;
        spike.position.set(Math.cos(angle) * 0.3, 0.36 + (i % 2) * 0.06, Math.sin(angle) * 0.15);
        spike.rotation.z = -Math.cos(angle) * 0.42;
        this.head.add(spike); spikes.push(spike);
      }
      this.meshParts.push(...spikes);
      this.addStylizedFace(skinMat);
    } else if (this.charId === 'itachi') {
      const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.43, 16, 12), hairMat);
      hairCap.position.set(0, 0.12, -0.12);
      hairCap.scale.set(1.02, 0.86, 0.92);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.17, 0.16), this.mat(0x383841, 0.5, 0.25));
      band.position.set(0, 0.3, 0.34);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.13, 0.045), this.mat(0x8d8b91, 0.4, 0.55));
      plate.position.set(0, 0.3, 0.43);
      const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.16), hairMat);
      fringe.position.set(0.29, -0.08, 0.3);
      this.head.add(hairCap, band, plate, fringe); this.meshParts.push(hairCap, band, plate, fringe);
      this.addStylizedFace(skinMat);
    } else {
      // Default Stylized Hair
      const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 14), hairMat);
      hairMesh.position.set(0, 0.12, -0.05);
      hairMesh.scale.set(1.02, 0.8, 1.05);
      hairMesh.castShadow = true;
      this.head.add(hairMesh);
      this.meshParts.push(hairMesh);
    }

    // 4. Arms & Hands (Left & Right)
    this.buildArm(1, shirtMat, skinMat);  // Right Arm (X > 0)
    this.buildArm(-1, shirtMat, skinMat); // Left Arm (X < 0)

    // 5. Legs & Shoes (Left & Right)
    this.buildLeg(1, pantsMat, shoeMat);  // Right Leg (X > 0)
    this.buildLeg(-1, pantsMat, shoeMat); // Left Leg (X < 0)
  }

  addStylizedFace(skinMat) {
    const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf8f8f4, roughness: 0.35 });
    const eyeDark = new THREE.MeshStandardMaterial({ color: 0x17171d, roughness: 0.32 });
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0x4a2528, roughness: 0.55 });
    const isItachi = this.charId === 'itachi';
    const eyeSpread = isItachi ? 0.078 : 0.15;
    const eyeY = isItachi ? 0.044 : 0.055;
    this.normalEyes = [];
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(isItachi ? 0.05 : 0.065, 12, 10), eyeWhite);
      eye.position.set(side * eyeSpread, eyeY, isItachi ? 0.432 : 0.415);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(isItachi ? 0.032 : 0.031, 10, 8), eyeDark);
      pupil.position.set(side * eyeSpread, isItachi ? 0.044 : 0.052, isItachi ? 0.474 : 0.472);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(isItachi ? 0.12 : 0.16, 0.032, 0.045), eyeDark);
      brow.position.set(side * eyeSpread, isItachi ? 0.115 : 0.15, isItachi ? 0.435 : 0.418);
      brow.rotation.z = side * -0.08;
      this.head.add(eye, pupil, brow);
      this.meshParts.push(eye, pupil, brow);
      this.normalEyes.push(eye, pupil);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), skinMat);
    nose.scale.set(0.78, 1.05, 0.75);
    nose.position.set(0, -0.055, 0.455);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.025), mouthMat);
    mouth.position.set(0, -0.19, 0.434);
    this.head.add(nose, mouth);
    this.meshParts.push(nose, mouth);
  }

  // --- BUILD ARTICULATED 3D ARM ---
  buildArm(side, shirtMat, skinMat) {
    const isRight = side === 1;
    const prefix = isRight ? 'right' : 'left';

    // Shoulder Pivot
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.62, 0.72, 0);
    this.torso.add(shoulder);
    this.joints[`${prefix}Shoulder`] = shoulder;

    // Shoulder cloth sleeve
    const sleeve = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), shirtMat);
    sleeve.castShadow = true;
    shoulder.add(sleeve);
    this.meshParts.push(sleeve);

    // Upper Arm
    const upperArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.55, 14), shirtMat);
    upperArmMesh.position.y = -0.28;
    upperArmMesh.castShadow = true;
    shoulder.add(upperArmMesh);
    this.meshParts.push(upperArmMesh);

    // Elbow Pivot
    const elbow = new THREE.Group();
    elbow.position.y = -0.55;
    shoulder.add(elbow);
    this.joints[`${prefix}Elbow`] = elbow;

    // Forearm
    const forearmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.5, 14), skinMat);
    forearmMesh.position.y = -0.25;
    forearmMesh.castShadow = true;
    elbow.add(forearmMesh);
    this.meshParts.push(forearmMesh);

    // 3D Fist / Hand
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.22), skinMat);
    hand.position.set(0, -0.52, 0.02);
    hand.castShadow = true;
    elbow.add(hand);
    this.meshParts.push(hand);
  }

  // --- BUILD ARTICULATED 3D LEG ---
  buildLeg(side, pantsMat, shoeMat) {
    const isRight = side === 1;
    const prefix = isRight ? 'right' : 'left';

    // Hip Pivot
    const hip = new THREE.Group();
    hip.position.set(side * 0.32, -0.15, 0);
    this.pelvis.add(hip);
    this.joints[`${prefix}Hip`] = hip;

    // Thigh (Pants)
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.2, 0.68, 14), pantsMat);
    thigh.position.y = -0.34;
    thigh.castShadow = true;
    hip.add(thigh);
    this.meshParts.push(thigh);

    // Knee Pivot
    const knee = new THREE.Group();
    knee.position.y = -0.68;
    hip.add(knee);
    this.joints[`${prefix}Knee`] = knee;

    // Calf / Lower Leg (Pants cuffs)
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.65, 14), pantsMat);
    calf.position.y = -0.32;
    calf.castShadow = true;
    knee.add(calf);
    this.meshParts.push(calf);

    // 3D Shoe / Sandal (Peshawari / leather brawler footwear)
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.55), shoeMat);
    shoe.position.set(0, -0.68, 0.12);
    shoe.castShadow = true;
    knee.add(shoe);
    this.meshParts.push(shoe);
  }

  // --- FLASH IMPACT MATERIAL ---
  flashHitMaterial() {
    this.hitFlashTimer = 0.12;
    this.meshParts.forEach((m) => {
      if (m.material && m.material.emissive) {
        m.material.emissive.setHex(0xff3333);
        m.material.emissiveIntensity = 1.0;
      }
    });
    if (this.auraLight) this.auraLight.intensity = 3.0;
  }

  restoreMaterials() {
    this.meshParts.forEach((m) => {
      if (m.material && m.material.emissive) {
        m.material.emissive.setHex(0x000000);
        m.material.emissiveIntensity = 0.0;
      }
    });
    if (this.auraLight) this.auraLight.intensity = 1.2;
  }

  // ===================================================================
  // FIGHTKARO-STYLE 3D COMBAT KINEMATICS & ANIMATION LOGIC
  // ===================================================================
  updateAnimation(state, facing, delta, actionTime = 0, superType = null, hitType = 'hit_high', isDead = false) {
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
    if (this.superAura) this.superAura.visible = false;
    if (this.megaBlaster) this.megaBlaster.visible = false;
    if (this.dizzyStars) {
      const showStars = state === 'knockdown' && !!isDead;
      this.dizzyStars.visible = showStars;
      if (showStars) {
        this.dizzyStars.rotation.y += delta * 4.6;
        this.dizzyStars.children.forEach((star, idx) => {
          star.rotation.y += delta * 5.2;
          star.position.y = Math.sin(this.animTime * 6 + idx * 2.1) * 0.045;
        });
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
          if (this.sharinganLeft) this.sharinganLeft.rotation.z += delta * 5.2;
          if (this.sharinganRight) this.sharinganRight.rotation.z += delta * 5.2;
        }
      }
      if (this.eyeLight) {
        this.eyeLight.intensity = !isSharingan ? 0 : (state === 'super_attack' ? 4.8 : (state === 'super_charge' ? 3.4 : 1.4));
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

    // Base facing orientation: 3/4 perspective angle towards camera and opponent (FightKaro style)
    const baseFacingY = facing === 1 ? (Math.PI * 0.28) : (-Math.PI * 0.28);
    this.modelGroup.rotation.y = baseFacingY;

    // Target transforms for joints
    const j = this.joints;
    let pelvisY = 1.45;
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
        lerpSpeed = 0.45;
      }
    }
    // -----------------------------------------------------------------
    else if (state === 'walk_fwd') {
      const stride = Math.sin(this.animTime * 10);
      pelvisY = 1.45 + Math.abs(stride) * 0.08;
      mRot.z = -0.14 * facing; // Natural forward stride lean

      // Alternating leg swings & knee flexes
      lHip.x = stride * 0.75;
      rHip.x = -stride * 0.75;
      lKnee.x = Math.max(0, -stride * 0.85);
      rKnee.x = Math.max(0, stride * 0.85);

      // Alternating arm swings
      lShoulder.x = -0.65 - stride * 0.65;
      rShoulder.x = -0.65 + stride * 0.65;
      lElbow.x = -1.25;
      rElbow.x = -1.25;
      torsoRot.y = stride * 0.15;
    }
    // -----------------------------------------------------------------
    // 3. WALK BACKWARD (Defensive Back-Stepping Retreat)
    // -----------------------------------------------------------------
    else if (state === 'walk_back') {
      const stride = Math.sin(this.animTime * 8);
      pelvisY = 1.45 + Math.abs(stride) * 0.06;
      mRot.z = 0.12 * facing;

      lHip.x = -stride * 0.55;
      rHip.x = stride * 0.55;
      lKnee.x = Math.max(0, stride * 0.65);
      rKnee.x = Math.max(0, -stride * 0.65);

      lElbow.x = -1.75;
      rElbow.x = -1.75;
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
      pelvisY = 0.45 + rise; mPos.y = -0.75 * (1 - rise); mRot.z = facing * 0.9 * (1 - rise);
      lHip.x = -0.8 * (1 - rise); rHip.x = -0.8 * (1 - rise);
      lKnee.x = 1.5 * (1 - rise); rKnee.x = 1.5 * (1 - rise); lerpSpeed = 0.35;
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
      mPos.x = facing * (0.18 + extension * 0.42);
      mPos.y = 0.08 + extension * 0.14;
      lerpSpeed = 0.68;
      if (isFwdLeadL) {
        rHip.x = -0.55 - chamber * 0.45 - extension * 1.45;
        rHip.z = -0.35 - extension * 0.2;
        rKnee.x = 0.75 - extension * 0.68;
        lHip.x = 0.22 + extension * 0.16;
        lKnee.x = 0.35 + extension * 0.32;
        torsoRot.z = 0.12 + extension * 0.38;
        torsoRot.y = -0.18 - extension * 0.36;
        // Counter-balancing arm swing for athletic kick posture
        lShoulder.x = -0.78;
        lElbow.x = -1.88;
        rShoulder.x = -0.25 + extension * 0.78;
        rShoulder.z = 0.28 * extension;
        rElbow.x = -1.15;
      } else {
        lHip.x = -0.55 - chamber * 0.45 - extension * 1.45;
        lHip.z = 0.35 + extension * 0.2;
        lKnee.x = 0.75 - extension * 0.68;
        rHip.x = 0.22 + extension * 0.16;
        rKnee.x = 0.35 + extension * 0.32;
        torsoRot.z = -0.12 - extension * 0.38;
        torsoRot.y = 0.18 + extension * 0.36;
        rShoulder.x = -0.78;
        rElbow.x = -1.88;
        lShoulder.x = -0.25 + extension * 0.78;
        lShoulder.z = -0.28 * extension;
        lElbow.x = -1.15;
      }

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
    // 14. KNOCKDOWN (Tumbles Airborne and Lands Flat on Back)
    // -----------------------------------------------------------------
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
    // -----------------------------------------------------------------
    // 16. SUPER MOVE CHARGE (Power Levitation with Vibration)
    // -----------------------------------------------------------------
    else if (state === 'super_charge') {
      if (superType === 'kamehameha') {
        // Sideways stance with torso coiled away from target, head facing target/camera,
        // and both hands cupped close together at the back hip charging the sphere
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
        lerpSpeed = 0.48;
      } else if (superType === 'amaterasu') {
        // Calm upright shinobi stare: both Sharingan eyes plainly framed toward opponent/camera!
        pelvisY = 1.44; mPos.y = 0.02;
        torsoRot.y = -facing * 0.14; torsoRot.x = 0.04;
        headRot.x = -0.04; headRot.y = facing * 0.1;
        rShoulder.x = -1.16; rShoulder.z = -0.24; rElbow.x = -1.78;
        lShoulder.x = 0.28; lShoulder.z = 0.15; lElbow.x = -0.52;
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
      if (this.auraLight) this.auraLight.intensity = superType === 'amaterasu' ? 1.1 : 3.5;
    }
    else if (state === 'super_attack') {
      if (superType === 'kamehameha') {
        // Sideways forward lunge thrusting both palms straight horizontally toward the opponent
        pelvisY = 1.24; mPos.x = facing * 0.45;
        torsoRot.x = 0.24; torsoRot.y = -facing * 0.12;
        headRot.x = -0.2; headRot.y = facing * 0.12;
        lShoulder.x = -1.56; rShoulder.x = -1.56; lShoulder.z = 0.26; rShoulder.z = -0.26;
        lElbow.x = -0.05; rElbow.x = -0.05;
        lHip.x = -0.62; rHip.x = 0.35; lKnee.x = 0.85; rKnee.x = 0.12; lerpSpeed = 0.85;
      } else if (superType === 'amaterasu') {
        const release = Math.min(1, actionTime / 0.25);
        pelvisY = 1.44;
        lShoulder.x = 0.22; lShoulder.z = 0.18; lElbow.x = -0.58;
        rShoulder.x = -1.28; rShoulder.z = -0.22; rElbow.x = -1.65; // Shinobi hand near eye/temple channeling Amaterasu
        torsoRot.y = -facing * 0.12; torsoRot.x = 0.02;
        headRot.x = -0.02; headRot.y = facing * 0.12;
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
      } else if (superType === 'spicy_slam') {
        pelvisY = 1.15; torsoRot.x = 0.38; mPos.y = -0.14; headRot.x = 0.2;
        lShoulder.x = -0.3; rShoulder.x = -0.3; lElbow.x = -1.1; rElbow.x = -1.1;
        lerpSpeed = 0.24;
      } else {
        pelvisY = 1.1; torsoRot.x = 0.28; mPos.y = -0.16;
        lShoulder.x = -0.2; rShoulder.x = -0.2; lElbow.x = -1.05; rElbow.x = -1.05; headRot.x = 0.25; lerpSpeed = 0.32;
      }
    }

    // Apply Lerping to Motion Group
    this.motionGroup.position.x += (mPos.x - this.motionGroup.position.x) * lerpSpeed;
    this.motionGroup.position.y += (mPos.y - this.motionGroup.position.y) * lerpSpeed;
    this.motionGroup.position.z += (mPos.z - this.motionGroup.position.z) * lerpSpeed;

    this.motionGroup.rotation.x += (mRot.x - this.motionGroup.rotation.x) * lerpSpeed;
    this.motionGroup.rotation.y += (mRot.y - this.motionGroup.rotation.y) * lerpSpeed;
    this.motionGroup.rotation.z += (mRot.z - this.motionGroup.rotation.z) * lerpSpeed;

    // Apply Lerping to Every Joint
    const pelvisTargetY = pelvisY + (this.pelvisRestOffset || 0);
    if (this.pelvis) this.pelvis.position.y += (pelvisTargetY - this.pelvis.position.y) * lerpSpeed;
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
