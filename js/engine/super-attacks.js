/**
 * Data driven Super lifecycle. Register a handler per category/type rather
 * than adding ability-specific branches to the match controller.
 */
class SuperAttackManager {
  constructor(game) {
    this.game = game;
    this.active = null;
    this.handlers = new Map(SuperAttackManager.registeredHandlers);
    this._peacockGlbScene = null;
    this._peacockGlbLoading = false;
    this._peacockGlbWaiters = [];
    this.preloadPeacockGlb();
    this.register('kamehameha', {
      start: run => this.createKamehamehaCharge(run),
      update: (run, delta, progress) => this.updateCharge(run, delta, progress),
      release: run => { this.createKamehamehaShockwave(run); run.owner.executeSuperAttack(run.opponent); },
      cleanup: run => { this.dispose(run.effect); this.dispose(run.shockwave); this.dispose(run.debris); this.dispose(run.beamVisual); }
    });
    this.register('amaterasu', {
      start: run => this.createAmaterasuTarget(run),
      update: (run, delta) => this.updateAmaterasuTarget(run, delta),
      release: run => this.releaseAmaterasu(run),
      cleanup: run => this.dispose(run.effect)
    });
    this.register('mega_blaster', {
      start: run => this.createMegaBlasterCharge(run),
      update: (run, delta, progress) => this.updateMegaBlasterCharge(run, delta, progress),
      release: run => { this.createMegaBlasterShockwave(run); run.owner.executeSuperAttack(run.opponent); },
      cleanup: run => { this.dispose(run.effect); this.dispose(run.shockwave); }
    });
    this.register('cyber_popup', {
      start: run => this.createCyberPopupCharge(run),
      update: (run, delta, progress) => this.updateCyberPopupCharge(run, delta, progress),
      release: run => run.owner.executeSuperAttack(run.opponent),
      cleanup: run => this.dispose(run.effect)
    });
    this.register('gps_drop', {
      start: run => this.createGpsTarget(run),
      update: (run, delta, progress) => this.updateGpsTarget(run, delta, progress),
      release: run => this.releaseGpsDrop(run),
      cleanup: run => { this.dispose(run.effect); this.dispose(run.pinGroup); }
    });
    this.register('spicy_slam', {
      start: run => this.createSpicySlamCharge(run),
      update: (run, delta, progress) => this.updateSpicySlamCharge(run, delta, progress),
      release: run => this.releaseSpicySlam(run),
      cleanup: run => { this.dispose(run.effect); this.dispose(run.geysers); }
    });
    this.register('candy_rush', {
      start: run => this.createCandyRushCharge(run),
      update: (run, delta, progress) => this.updateCandyRushCharge(run, delta, progress),
      release: run => this.releaseCandyRush(run),
      cleanup: run => { this.dispose(run.effect); this.dispose(run.candyStorm); }
    });
    this.register('umang_goli', {
      start: run => this.createUmangGoliCharge(run),
      update: (run, delta, progress) => this.updateUmangGoliCharge(run, delta, progress),
      release: run => this.releaseUmangGoli(run),
      cleanup: run => { this.dispose(run.effect); this.dispose(run.shockwave); }
    });
    this.register('imposter_brahmin', {
      start: run => this.createImposterBrahminCharge(run),
      update: (run, delta, progress) => this.updateImposterBrahminCharge(run, delta, progress),
      release: run => this.releaseImposterBrahmin(run),
      cleanup: run => {
        if (this.game && this.game.scene3D && typeof this.game.scene3D.setInfiniteVoidDomain === 'function') {
          this.game.scene3D.setInfiniteVoidDomain(false);
        }
        this.dispose(run.effect);
        this.dispose(run.shockwave);
      }
    });
    this.register('screenshot_flash', {
      start: run => this.createScreenshotFlashCharge(run),
      update: (run, delta, progress) => this.updateScreenshotFlashCharge(run, delta, progress),
      release: run => this.releaseScreenshotFlash(run),
      cleanup: run => {
        this.dispose(run.effect);
        this.dispose(run.slashBurst);
      }
    });
    this.register('skin_roulette', {
      start: run => this.createSkinRouletteCharge(run),
      update: (run, delta, progress) => this.updateSkinRouletteCharge(run, delta, progress),
      release: run => this.releaseSkinRoulette(run),
      cleanup: run => {
        this.dispose(run.effect);
        this.dispose(run.finisherVfx);
      }
    });
    this.register('activa_crash', {
      start: run => this.createActivaCrashCharge(run),
      update: (run, delta, progress) => this.updateActivaCrash(run, delta, progress),
      release: run => this.beginActivaRideAndDogMorph(run),
      cleanup: run => {
        if (run.owner) {
          run.owner.shilionScootyActive = false;
          run.owner.shilionDietCokeActive = false;
        }
        if (run.opponent) {
          run.opponent.blackDogForm = false;
          run.opponent.shilionPanicFlee = false;
        }
        this.dispose(run.effect);
        this.dispose(run.crashVfx);
      }
    });
    this.register('fetta_cloud', {
      start: run => this.createFettaCloudCharge(run),
      update: (run, delta, progress) => this.updateFettaCloudCharge(run, delta, progress),
      release: run => this.releaseFettaCloud(run),
      cleanup: (run, interrupted) => {
        if (run.owner) run.owner.raphShakerActive = false;
        if (run.opponent && interrupted) {
          run.opponent.fettaGooTimer = 0;
          run.opponent.fettaVomitTimer = 0;
          run.opponent.fettaPendingVomit = false;
        }
        this.dispose(run.effect);
      }
    });
    this.register('love_nuke', {
      start: run => this.createLoveNukeCharge(run),
      update: (run, delta, progress) => this.updateLoveNuke(run, delta, progress),
      release: run => this.releaseLoveNuke(run),
      cleanup: run => {
        if (run.owner) run.owner.kabirHeartActive = false;
        this.dispose(run.effect);
        this.dispose(run.nukeVfx);
      }
    });
    this.register('mayur_hybrid', {
      start: run => this.createMayurHybridCharge(run),
      update: (run, delta, progress) => this.updateMayurHybrid(run, delta, progress),
      release: run => this.releaseMayurHybrid(run),
      cleanup: (run, interrupted) => {
        if (run.owner && interrupted) run.owner.malaHybridTimer = 0;
        this.dispose(run.effect);
      }
    });
    this.register('navi_eywa_spear', {
      start: run => this.createEywaSpearCharge(run),
      update: (run, delta, progress) => this.updateEywaSpear(run, delta, progress),
      release: run => this.releaseEywaSpear(run),
      cleanup: run => {
        this.dispose(run.effect);
      }
    });
  }

  static registerAbility(type, handler) { SuperAttackManager.registeredHandlers.set(type, handler); }
  register(type, handler) { this.handlers.set(type, handler); }

  dispose(object) {
    if (object) this.game.scene3D.disposeEffect(object);
  }

  getDetailTextures() {
    if (this._detailTextures) return this._detailTextures;
    if (typeof document === 'undefined' || !document.createElement || typeof THREE.CanvasTexture !== 'function') {
      return null;
    }

    // 1. Lava Flame Sprite Texture for Pyre Titan's spicy eruption
    const lavaCanvas = document.createElement('canvas');
    lavaCanvas.width = 128; lavaCanvas.height = 192;
    const lctx = lavaCanvas.getContext('2d');
    const lgrad = lctx.createLinearGradient(0, 175, 0, 15);
    lgrad.addColorStop(0, 'rgba(255, 250, 210, 0.98)');
    lgrad.addColorStop(0.32, 'rgba(255, 165, 2, 0.92)');
    lgrad.addColorStop(0.7, 'rgba(255, 55, 35, 0.72)');
    lgrad.addColorStop(1, 'rgba(120, 10, 0, 0)');
    lctx.shadowBlur = 14; lctx.shadowColor = 'rgba(255, 90, 0, 0.85)';
    lctx.beginPath();
    lctx.moveTo(64, 176);
    lctx.bezierCurveTo(10, 130, 24, 64, 58, 16);
    lctx.bezierCurveTo(96, 62, 114, 128, 64, 176);
    lctx.fillStyle = lgrad; lctx.fill();
    const lavaTex = new THREE.CanvasTexture(lavaCanvas);
    lavaTex.userData = { shared: true };

    // 2. Mangekyo Sharingan Pinwheel Emblem for Itachi's eye lock
    const eyeCanvas = document.createElement('canvas');
    eyeCanvas.width = 128; eyeCanvas.height = 128;
    const ectx = eyeCanvas.getContext('2d');
    ectx.beginPath(); ectx.arc(64, 64, 54, 0, Math.PI * 2);
    ectx.fillStyle = '#cc1032'; ectx.fill();
    ectx.lineWidth = 6; ectx.strokeStyle = '#140812'; ectx.stroke();
    ectx.fillStyle = '#0e070e';
    for (let i = 0; i < 3; i++) {
      ectx.save(); ectx.translate(64, 64); ectx.rotate((i * Math.PI * 2) / 3);
      ectx.beginPath();
      ectx.moveTo(0, -10);
      ectx.bezierCurveTo(28, -22, 34, -44, 6, -50);
      ectx.bezierCurveTo(16, -28, 8, -12, 0, -10);
      ectx.fill();
      ectx.restore();
    }
    ectx.beginPath(); ectx.arc(64, 64, 12, 0, Math.PI * 2); ectx.fillStyle = '#0a050a'; ectx.fill();
    const eyeTex = new THREE.CanvasTexture(eyeCanvas);
    eyeTex.userData = { shared: true };

    // 3. Holographic Alert Pop-up Screen for Cyber Mage charge
    const makePopupTex = (title, body, barCol) => {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 160;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#dfe4ea'; ctx.fillRect(0, 0, 256, 160);
      ctx.fillStyle = barCol; ctx.fillRect(0, 0, 256, 36);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 18px monospace'; ctx.fillText(title, 12, 24);
      ctx.fillStyle = '#1e272e'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(body, 128, 95);
      ctx.fillStyle = '#00a8ff'; ctx.fillRect(88, 115, 80, 28);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.fillText('OKAY', 128, 134);
      const tex = new THREE.CanvasTexture(c);
      tex.userData = { shared: true };
      return tex;
    };

    this._detailTextures = {
      lava: lavaTex,
      sharingan: eyeTex,
      popups: [
        makePopupTex('WINDOWS UPDATE', 'INSTALLING 99%...', '#0c2461'),
        makePopupTex('404 ERROR', 'BRAIN NOT FOUND!', '#3742fa'),
        makePopupTex('COOKIE ALERT', 'ACCEPT 9,999?', '#eb2f06')
      ]
    };
    return this._detailTextures;
  }

  createKamehamehaCharge(run) {
    const group = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), new THREE.MeshBasicMaterial({ color: 0x167aff, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.042, 8, 32), new THREE.MeshBasicMaterial({ color: 0x73eaff, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending }));
    const ringTwo = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.028, 6, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.76, blending: THREE.AdditiveBlending }));
    const ringThree = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.022, 6, 32), new THREE.MeshBasicMaterial({ color: 0x35b6ff, transparent: true, opacity: 0.64, blending: THREE.AdditiveBlending }));
    ring.rotation.y = Math.PI / 2;
    ringTwo.rotation.x = Math.PI / 2.5;
    ringThree.rotation.y = Math.PI / 4;
    ringThree.rotation.x = -Math.PI / 5;
    group.add(outer, core, ring, ringTwo, ringThree);

    const sparks = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const angle = i / 16 * Math.PI * 2;
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.035 + (i % 3) * 0.012, 6, 5), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xc9fbff : 0x4d9cff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending }));
      spark.position.set(Math.cos(angle) * 0.95, Math.sin(angle) * 0.95, (i % 4 - 2) * 0.08);
      sparks.add(spark);
    }
    group.add(sparks);

    // Crackling blue electric lightning bolts snapping around the Kamehameha sphere
    const bolts = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const bolt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.028, 0.85, 6),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffffff : 0x52dfff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      bolt.rotation.z = (i / 6) * Math.PI * 2;
      bolt.rotation.x = (i % 3) * 0.7;
      bolts.add(bolt);
    }
    group.add(bolts);

    group.userData.core = core; group.userData.ring = ring; group.userData.ringTwo = ringTwo; group.userData.ringThree = ringThree; group.userData.sparks = sparks; group.userData.bolts = bolts;
    this.game.scene3D.scene.add(group); run.effect = group;

    // Rising arena debris rocks around Goku during power-up charge
    const debris = new THREE.Group();
    const ownerX = run.owner.pos ? run.owner.pos.x : 0;
    const ownerY = run.owner.pos ? run.owner.pos.y : 0;
    for (let i = 0; i < 8; i++) {
      const rock = new THREE.Mesh(
        new THREE.ConeGeometry(0.09 + (i % 3) * 0.035, 0.16 + (i % 2) * 0.06, 5),
        new THREE.MeshBasicMaterial({ color: 0x5c5368, transparent: true, opacity: 0.85 })
      );
      const side = (i % 2 === 0 ? 1 : -1) * (0.65 + (i % 4) * 0.25);
      rock.position.set(ownerX + side, ownerY + 0.15 + (i % 3) * 0.28, (i % 3 - 1) * 0.45);
      rock.rotation.x = i * 0.9; rock.rotation.z = i * 1.1;
      rock.userData.riseSpeed = 0.75 + (i % 3) * 0.35;
      debris.add(rock);
    }
    this.game.scene3D.scene.add(debris); run.debris = debris;
  }

  updateCharge(run, delta, progress) {
    const effect = run.effect; if (!effect) return;
    const hands = run.owner.getHandsCenter();
    effect.position.copy(hands);
    const releaseTime = Math.max(0, run.elapsed - run.sequence.charge);
    const scale = run.released ? Math.max(0.05, 1 - releaseTime * 2.8) : 0.68 + progress * 0.9 + Math.sin(run.elapsed * 16) * 0.035;
    effect.scale.setScalar(scale); effect.rotation.y += delta * 2.1;
    effect.userData.ring.rotation.x += delta * 3.4;
    effect.userData.ringTwo.rotation.z -= delta * 4.8;
    if (effect.userData.ringThree) effect.userData.ringThree.rotation.y += delta * 5.2;
    if (effect.userData.bolts) {
      effect.userData.bolts.rotation.z -= delta * 9.5;
      effect.userData.bolts.children.forEach((bolt, i) => {
        bolt.rotation.y += delta * 14 * (i % 2 ? 1 : -1);
        bolt.scale.y = 0.75 + Math.abs(Math.sin(run.elapsed * 32 + i * 2.1)) * 0.75;
      });
    }
    effect.userData.sparks.rotation.z += delta * (3.6 + progress * 4.5);
    effect.userData.sparks.children.forEach((spark, index) => {
      const pulseScale = 0.995 + Math.sin(run.elapsed * 14 + index) * 0.0015;
      spark.position.set(
        spark.position.x * pulseScale,
        spark.position.y * pulseScale,
        spark.position.z * pulseScale
      );
    });
    if (run.debris) {
      run.debris.children.forEach(rock => {
        rock.position.y += delta * (rock.userData.riseSpeed || 0.9);
        rock.rotation.x += delta * 1.8; rock.rotation.z += delta * 1.4;
        if (run.released && rock.material) rock.material.opacity = Math.max(0, rock.material.opacity - delta * 2.5);
      });
    }
    if (!run.released && Math.random() < delta * 18) this.game.scene3D.spawn3DHitSparks(effect.position.clone(), 0x4ddfff, 3);
    if (run.released) effect.children.forEach(child => { if (child.material) child.material.opacity *= Math.max(0.86, 1 - delta * 2.8); });
    if (run.shockwave) {
      run.shockwave.scale.setScalar(1 + releaseTime * 4.4);
      run.shockwave.material.opacity = Math.max(0, 0.85 - releaseTime * 2.1);
    }
    if (run.beamVisual) {
      const beamAnchor = run.owner.getHandsCenter();
      run.beamVisual.position.copy(beamAnchor);
      const extend = Math.min(1, releaseTime / 0.14);
      const fade = releaseTime > run.sequence.flight * 0.72
        ? Math.max(0, 1 - (releaseTime - run.sequence.flight * 0.72) / (run.sequence.recovery || 0.7))
        : 1;
      run.beamVisual.scale.set(extend, fade, fade);
      if (run.beamVisual.userData.rings) {
        const dir = run.owner.facing || 1;
        const span = run.beamVisual.userData.span || 8;
        run.beamVisual.userData.rings.forEach((ringMesh, idx) => {
          const offset = ((idx / 6) + releaseTime * 1.65) % 1;
          ringMesh.position.x = dir * (0.55 + offset * (span - 0.7));
          ringMesh.rotation.x = releaseTime * 4 + idx;
          if (ringMesh.material) ringMesh.material.opacity = (0.78 - offset * 0.25) * fade;
        });
      }
      if (run.beamVisual.userData.coreMats) {
        run.beamVisual.userData.coreMats.forEach((mat, idx) => {
          mat.opacity = (idx === 0 ? 0.94 : 0.58) * fade;
        });
      }
    }
  }

  createKamehamehaShockwave(run) {
    const dir = run.owner.facing || 1;
    const hands = run.owner.getHandsCenter();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.065, 8, 32), new THREE.MeshBasicMaterial({ color: 0x8cecff, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.position.set(hands.x + dir * 0.35, hands.y, hands.z);
    ring.rotation.y = Math.PI / 2.6;
    this.game.scene3D.scene.add(ring); run.shockwave = ring;

    // Continuous full-span sideways Kamehameha beam stream with traveling helix rings
    const oppX = run.opponent && run.opponent.pos ? run.opponent.pos.x : (hands.x + dir * 7);
    const span = Math.max(7.2, Math.abs(oppX - hands.x) + 2.4);
    const beamGroup = new THREE.Group();
    beamGroup.position.copy(hands);

    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x1b8cff, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, depthWrite: false });
    const coreCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, span, 18, 1, true), coreMat);
    const glowCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.58, span, 18, 1, true), glowMat);
    const muzzleCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.72, 1.15, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x8cecff, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    coreCyl.rotation.z = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    glowCyl.rotation.z = coreCyl.rotation.z;
    muzzleCone.rotation.z = coreCyl.rotation.z;
    coreCyl.position.x = dir * (span / 2);
    glowCyl.position.x = dir * (span / 2);
    muzzleCone.position.x = dir * 0.55;
    beamGroup.add(coreCyl, glowCyl, muzzleCone);

    const rings = [];
    for (let i = 0; i < 6; i++) {
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(0.56 + (i % 2) * 0.14, 0.045, 8, 28),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0xcff8ff : 0x3fa9ff, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      torus.rotation.y = Math.PI / 2 + (i % 2 ? 0.28 : -0.28);
      torus.position.x = dir * (0.6 + (i / 6) * (span - 0.8));
      beamGroup.add(torus);
      rings.push(torus);
    }
    beamGroup.userData.span = span;
    beamGroup.userData.rings = rings;
    beamGroup.userData.coreMats = [coreMat, glowMat];
    this.game.scene3D.scene.add(beamGroup);
    run.beamVisual = beamGroup;
  }

  createMegaBlasterCharge(run) {
    const group = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 14), new THREE.MeshBasicMaterial({ color: 0xff2e93, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 8, 28), new THREE.MeshBasicMaterial({ color: 0x00f2fe, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }));
    const ringTwo = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.022, 6, 28), new THREE.MeshBasicMaterial({ color: 0xff77c8, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending }));
    ring.rotation.y = Math.PI / 2;
    ringTwo.rotation.x = Math.PI / 3;
    group.add(outer, core, ring, ringTwo);

    const sparks = new THREE.Group();
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.028, 5, 4), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x00f2fe : 0xff2e93, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
      spark.position.set(Math.cos(angle) * 0.62, Math.sin(angle) * 0.62, (i % 3 - 1) * 0.06);
      sparks.add(spark);
    }
    group.add(sparks);

    // Holographic anime targeting crosshair projecting ahead of the Mega Blaster barrel
    const crosshair = new THREE.Group();
    const lockRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.018, 6, 24), new THREE.MeshBasicMaterial({ color: 0x00f2fe, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending }));
    lockRing.rotation.y = Math.PI / 2;
    crosshair.add(lockRing);
    for (let i = 0; i < 4; i++) {
      const tick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 6), new THREE.MeshBasicMaterial({ color: 0xff2e93, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
      const a = (i * Math.PI) / 2;
      tick.position.set(0, Math.cos(a) * 0.42, Math.sin(a) * 0.42);
      tick.rotation.x = a;
      crosshair.add(tick);
    }
    crosshair.position.x = (run.owner.facing || 1) * 0.55;
    group.add(crosshair);

    group.userData.core = core; group.userData.ring = ring; group.userData.ringTwo = ringTwo; group.userData.sparks = sparks; group.userData.crosshair = crosshair;
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateMegaBlasterCharge(run, delta, progress) {
    const effect = run.effect;
    if (!effect) return;
    const muzzle = run.owner.model && typeof run.owner.model.getBlasterMuzzleWorld === 'function'
      ? run.owner.model.getBlasterMuzzleWorld() : null;
    const anchor = muzzle || run.owner.getHandsCenter();
    effect.position.copy(anchor);
    const releaseTime = Math.max(0, run.elapsed - run.sequence.charge);
    const scale = run.released ? Math.max(0.05, 1.15 - releaseTime * 3.0) : 0.45 + progress * 0.95 + Math.sin(run.elapsed * 18) * 0.04;
    effect.scale.setScalar(scale);
    effect.userData.ring.rotation.x += delta * 4.2;
    effect.userData.ringTwo.rotation.z -= delta * 5.0;
    effect.userData.sparks.rotation.z += delta * (4.0 + progress * 5);
    if (effect.userData.crosshair) {
      effect.userData.crosshair.rotation.x += delta * 4.5;
      effect.userData.crosshair.scale.setScalar(run.released ? 0.1 : (1.35 - progress * 0.55));
    }
    if (!run.released && Math.random() < delta * 18) {
      this.game.scene3D.spawn3DHitSparks(effect.position.clone(), Math.random() < 0.5 ? 0xff2e93 : 0x00f2fe, 3);
    }
    if (run.shockwave) {
      run.shockwave.scale.setScalar(1 + (run.elapsed - run.sequence.charge) * 5.2);
      run.shockwave.material.opacity = Math.max(0, 0.85 - (run.elapsed - run.sequence.charge) * 2.2);
    }
  }

  createMegaBlasterShockwave(run) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.065, 8, 32), new THREE.MeshBasicMaterial({ color: 0xff2e93, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
    const muzzle = run.owner.model && typeof run.owner.model.getBlasterMuzzleWorld === 'function'
      ? run.owner.model.getBlasterMuzzleWorld() : null;
    const anchor = muzzle || run.owner.getHandsCenter();
    ring.position.set(anchor.x + run.owner.facing * 0.3, anchor.y, anchor.z);
    ring.rotation.y = Math.PI / 3.2;
    this.game.scene3D.scene.add(ring);
    run.shockwave = ring;
  }

  createCyberPopupCharge(run) {
    const group = new THREE.Group();
    const spinner = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 24), new THREE.MeshBasicMaterial({ color: 0x00f2fe, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }));
    const geoCtor = THREE.BoxGeometry || THREE.CylinderGeometry;
    const details = this.getDetailTextures();
    const screens = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const mat = details && details.popups
        ? new THREE.MeshBasicMaterial({ map: details.popups[i], transparent: true, opacity: 0.92 })
        : new THREE.MeshBasicMaterial({ color: i === 0 ? 0x1e3799 : (i === 1 ? 0x3742fa : 0xeb2f06), transparent: true, opacity: 0.84 });
      const win = new THREE.Mesh(new geoCtor(0.62, 0.4, 0.04), mat);
      const a = (i / 3) * Math.PI * 2;
      win.position.set(Math.cos(a) * 0.62, 0.3 + Math.sin(a) * 0.35, 0.18 * (i - 1));
      win.rotation.z = (i - 1) * 0.14;
      screens.add(win);
    }
    group.add(spinner, innerRing, screens);
    group.userData.spinner = spinner; group.userData.innerRing = innerRing; group.userData.screens = screens;
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateCyberPopupCharge(run, delta, progress) {
    const effect = run.effect;
    if (!effect) return;
    const hands = typeof run.owner.getHandsCenter === 'function'
      ? run.owner.getHandsCenter()
      : new THREE.Vector3((run.owner.pos ? run.owner.pos.x : 0) + (run.owner.facing || 1) * 0.7, 1.8, 0.3);
    effect.position.copy(hands);
    const scale = run.released ? Math.max(0.05, 1.2 - (run.elapsed - run.sequence.charge) * 3.0) : (0.7 + progress * 0.55);
    effect.scale.setScalar(scale);
    effect.userData.spinner.rotation.z += delta * (5 + progress * 10);
    effect.userData.innerRing.rotation.z -= delta * 7;
    if (effect.userData.screens) {
      effect.userData.screens.children.forEach((win, i) => {
        win.position.y = 0.28 + Math.sin(run.elapsed * 9 + i * 2) * 0.14;
      });
    }
    if (!run.released && Math.random() < delta * 16) {
      this.game.scene3D.spawn3DHitSparks(effect.position.clone(), 0x00f2fe, 3);
    }
  }

  createGpsTarget(run) {
    // 1. Detailed brass compass + cyan radar pulse in Scout's hand
    const handGroup = new THREE.Group();
    const compassRim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.055, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffa502, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending }));
    const dialRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.02, 6, 24), new THREE.MeshBasicMaterial({ color: 0x00d2d3, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }));
    const compassNeedle = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.46, 6), new THREE.MeshBasicMaterial({ color: 0xff3838, transparent: true, opacity: 0.95 }));
    const southNeedle = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.36, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
    southNeedle.rotation.z = Math.PI; southNeedle.position.y = -0.18; compassNeedle.position.y = 0.18;
    handGroup.add(compassRim, dialRing, compassNeedle, southNeedle);
    handGroup.userData.needle = handGroup;
    this.game.scene3D.scene.add(handGroup);
    run.effect = handGroup;

    // 2. Giant Red GPS Map Pin with gold chrome rim + orbital drop beam + concentric sonar rings!
    const pinGroup = new THREE.Group();
    const redMat = new THREE.MeshBasicMaterial({ color: 0xff2e4c, transparent: true, opacity: 0.96 });
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.98 });
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xffd32a, transparent: true, opacity: 0.95 });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.15, 16), redMat);
    tip.rotation.x = Math.PI;
    tip.position.y = 0.65;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 14), redMat);
    head.position.y = 1.32;
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 8, 24), goldMat);
    bezel.position.set(0, 1.32, 0.46);
    const hole = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), whiteMat);
    hole.position.set(0, 1.32, 0.42);
    const dropLaser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.42, 7.5, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffa502, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    dropLaser.position.y = 2.6;
    const groundReticle = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.055, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffa502, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending }));
    groundReticle.rotation.x = Math.PI / 2;
    groundReticle.position.y = -3.0;
    const sonarRing = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.035, 8, 32), new THREE.MeshBasicMaterial({ color: 0x00d2d3, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending }));
    sonarRing.rotation.x = Math.PI / 2;
    sonarRing.position.y = -3.0;
    pinGroup.add(tip, head, bezel, hole, dropLaser, groundReticle, sonarRing);
    pinGroup.userData.reticle = groundReticle;
    pinGroup.userData.sonar = sonarRing;
    pinGroup.userData.dropLaser = dropLaser;
    this.game.scene3D.scene.add(pinGroup);
    run.pinGroup = pinGroup;
  }

  updateGpsTarget(run, delta, progress) {
    if (run.effect) {
      const hands = typeof run.owner.getHandsCenter === 'function' ? run.owner.getHandsCenter() : new THREE.Vector3(run.owner.pos.x, 1.8, 0.3);
      run.effect.position.copy(hands);
      run.effect.rotation.z += delta * (8 + progress * 14);
      run.effect.scale.setScalar(run.released ? Math.max(0.1, 1 - (run.elapsed - run.sequence.charge) * 2.5) : 0.85 + progress * 0.35);
    }
    if (run.pinGroup && run.opponent) {
      const oppX = run.opponent.pos ? run.opponent.pos.x : 0;
      const oppY = run.opponent.pos ? run.opponent.pos.y : 0;
      if (!run.released) {
        const hoverY = 3.1 + Math.sin(run.elapsed * 10) * 0.22;
        run.pinGroup.position.set(oppX, oppY + hoverY, 0.15);
        run.pinGroup.rotation.y += delta * 2.5;
        if (run.pinGroup.userData.reticle) {
          run.pinGroup.userData.reticle.position.y = -hoverY + 0.08;
          run.pinGroup.userData.reticle.scale.setScalar(1.25 - progress * 0.45);
        }
        if (run.pinGroup.userData.sonar) {
          run.pinGroup.userData.sonar.position.y = -hoverY + 0.06;
          run.pinGroup.userData.sonar.scale.setScalar(0.75 + ((run.elapsed * 2) % 1) * 0.9);
        }
      } else {
        const dropT = Math.min(1, (run.elapsed - run.sequence.charge) / 0.14);
        const curY = 3.1 * (1 - dropT) + 0.15 * dropT;
        run.pinGroup.position.set(oppX, oppY + curY, 0.15);
        if (run.pinGroup.userData.dropLaser && run.pinGroup.userData.dropLaser.material) {
          run.pinGroup.userData.dropLaser.material.opacity = 0.65 * (1 - Math.max(0, (run.elapsed - run.sequence.charge - 0.15) * 2.2));
        }
        if (run.pinGroup.userData.reticle) {
          run.pinGroup.userData.reticle.position.y = -curY + 0.08;
          run.pinGroup.userData.reticle.scale.setScalar(0.8 + dropT * 1.6);
        }
        if (run.pinGroup.userData.sonar) {
          run.pinGroup.userData.sonar.position.y = -curY + 0.06;
          run.pinGroup.userData.sonar.scale.setScalar(1.0 + dropT * 2.0);
        }
      }
    }
  }

  releaseGpsDrop(run) {
    const { definition: move, opponent, owner } = run;
    const distance = Math.abs((opponent.pos ? opponent.pos.x : 0) - (owner.pos ? owner.pos.x : 0));
    if (distance > (move.range || 14)) return;
    const blocked = opponent.isBlocking && move.blockable !== false;
    const dmg = blocked ? (move.blockDamage || 26) : (move.damage || 84);
    opponent.takeDamage(dmg, owner, false, false);
    if (!blocked && opponent.applySuperReaction) opponent.applySuperReaction(owner, move.reaction || 'gps_bounce');
    if (this.game.scene3D) {
      const hitPos = new THREE.Vector3(opponent.pos.x, opponent.pos.y + 1.1, 0.2);
      this.game.scene3D.spawn3DHitSparks(hitPos, blocked ? 0x71e9cc : 0xffa502, blocked ? 16 : 36);
      this.game.scene3D.spawnImpactFlash(hitPos, blocked ? 0x71e9cc : 0xff2e4c, blocked ? 'BLOCKED!' : (move.impactLabel || 'YOU HAVE ARRIVED!'));
      this.game.scene3D.triggerShake(blocked ? 0.35 : 0.78);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      blocked ? window.soundEngine.playBlock() : window.soundEngine.playSuperHit();
    }
  }

  createScreenshotFlashCharge(run) {
    const group = new THREE.Group();
    const oppX = run.opponent && run.opponent.pos ? run.opponent.pos.x : 0;
    const oppY = run.opponent && run.opponent.pos ? run.opponent.pos.y : 0;
    group.position.set(oppX, oppY + 1.45, 0.35);

    const frameMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending
    });
    const corners = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
    const cornerGroups = [];
    corners.forEach(([sx, sy]) => {
      const cg = new THREE.Group();
      const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 4), frameMat);
      hBar.rotation.z = Math.PI / 2;
      hBar.position.set(-sx * 0.21, 0, 0);
      const vBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 4), frameMat);
      vBar.position.set(0, -sy * 0.21, 0);
      cg.add(hBar);
      cg.add(vBar);
      cg.position.set(sx * 1.4, sy * 1.6, 0);
      cg.userData = { sx, sy };
      group.add(cg);
      cornerGroups.push(cg);
    });

    const reticle = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.048, 8, 28, Math.PI * 1.35),
      new THREE.MeshBasicMaterial({ color: 0x9333ea, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
    );
    group.add(reticle);

    const crescent = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.055, 8, 28, Math.PI * 1.1),
      new THREE.MeshBasicMaterial({ color: 0xe11d48, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })
    );
    group.add(crescent);

    group.userData = { cornerGroups, reticle, crescent };
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateScreenshotFlashCharge(run, delta, progress) {
    const oppX = run.opponent && run.opponent.pos ? run.opponent.pos.x : 0;
    const oppY = run.opponent && run.opponent.pos ? run.opponent.pos.y : 0;
    if (run.effect) {
      run.effect.position.set(oppX, oppY + 1.45, 0.35);
      const tighten = Math.max(0.56, 1.45 - progress * 0.82);
      if (run.effect.userData.cornerGroups) {
        run.effect.userData.cornerGroups.forEach((cg) => {
          cg.position.set(cg.userData.sx * tighten, cg.userData.sy * (tighten * 1.18), 0);
        });
      }
      if (run.effect.userData.reticle) run.effect.userData.reticle.rotation.z += delta * 4.5;
      if (run.effect.userData.crescent) run.effect.userData.crescent.rotation.z -= delta * 5.8;
      if (run.released) {
        const postT = Math.max(0, run.elapsed - run.sequence.charge);
        run.effect.scale.setScalar(Math.max(0.05, 1.0 - postT * 2.5));
      } else if (Math.random() < delta * 12) {
        const ox = run.owner && run.owner.pos ? run.owner.pos.x : 0;
        const oy = run.owner && run.owner.pos ? run.owner.pos.y : 0;
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox, oy + 1.4, 0.25), 0xc084fc, 2);
      }
    }
    if (run.slashBurst) {
      const burstT = Math.max(0, run.elapsed - run.sequence.charge);
      run.slashBurst.rotation.z += delta * 9.5;
      run.slashBurst.scale.setScalar(1.0 + burstT * 2.6);
      if (run.slashBurst.userData.flashSphere) {
        const flashScale = Math.max(0.1, 1.65 - burstT * 4.2);
        run.slashBurst.userData.flashSphere.scale.setScalar(flashScale);
      }
    }
  }

  releaseScreenshotFlash(run) {
    const { definition: move, opponent, owner } = run;
    const ownerX = owner.pos ? owner.pos.x : 0;
    const oppX = opponent && opponent.pos ? opponent.pos.x : ownerX + (owner.facing || 1) * 3;
    const oppY = opponent && opponent.pos ? opponent.pos.y : 0;

    if (opponent && opponent.pos) {
      const dir = opponent.pos.x >= ownerX ? 1 : -1;
      owner.pos.x = opponent.pos.x - dir * 1.45;
      owner.facing = dir;
      if (typeof owner.updateModelTransform === 'function') owner.updateModelTransform();
    }

    const burst = new THREE.Group();
    burst.position.set(oppX, oppY + 1.42, 0.25);

    const flashSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.92, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfaf5ff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending })
    );
    burst.add(flashSphere);

    const slashSpecs = [
      { r: 1.05, rotZ: 0.45, rotY: 0.35, color: 0xa855f7 },
      { r: 1.32, rotZ: -0.62, rotY: -0.28, color: 0xe11d48 },
      { r: 1.56, rotZ: 1.15, rotY: 0.42, color: 0xc084fc },
      { r: 1.82, rotZ: -1.35, rotY: -0.35, color: 0x7e22ce }
    ];
    slashSpecs.forEach((sp) => {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(sp.r, 0.072, 8, 28, Math.PI * 1.25),
        new THREE.MeshBasicMaterial({ color: sp.color, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
      );
      arc.rotation.z = sp.rotZ;
      arc.rotation.y = sp.rotY;
      burst.add(arc);
    });
    burst.userData = { flashSphere };
    this.game.scene3D.scene.add(burst);
    run.slashBurst = burst;

    const distance = Math.abs(oppX - ownerX);
    if (distance > (move.range || 14.0)) return;
    const blocked = opponent.isBlocking && move.blockable !== false;
    opponent.takeDamage(blocked ? (move.blockDamage || 24) : (move.damage || 82), owner, false, false);
    if (!blocked && opponent.applySuperReaction) opponent.applySuperReaction(owner, move.reaction || 'screenshot_launch');
    if (this.game.scene3D) {
      const hitPos = new THREE.Vector3(oppX, oppY + 1.32, 0.25);
      this.game.scene3D.spawn3DHitSparks(hitPos, blocked ? 0x71e9cc : 0xc084fc, blocked ? 18 : 38);
      this.game.scene3D.spawn3DHitSparks(hitPos, 0xfaf5ff, 18);
      this.game.scene3D.spawnImpactFlash(hitPos, blocked ? 0x71e9cc : 0xc084fc, blocked ? 'SHUTTER BLOCKED!' : (move.impactLabel || 'CAUGHT IN 4K!! 📸🌙'));
      this.game.scene3D.triggerShake(blocked ? 0.34 : 0.86);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      blocked ? window.soundEngine.playBlock() : window.soundEngine.playSuperHit();
    }
  }

  createUmangGoliCharge(run) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x38d96c, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.055, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xf5a623, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
    );
    goldRing.rotation.x = Math.PI / 2;
    const herbRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.04, 6, 28),
      new THREE.MeshBasicMaterial({ color: 0x38d96c, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
    );
    herbRing.rotation.y = Math.PI / 3;
    group.add(core, goldRing, herbRing);
    group.userData.core = core;
    group.userData.goldRing = goldRing;
    group.userData.herbRing = herbRing;
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateUmangGoliCharge(run, delta, progress) {
    if (run.effect) {
      const ox = run.owner.pos ? run.owner.pos.x : 0;
      const oy = run.owner.pos ? run.owner.pos.y : 0;
      // Keep aura ring low around feet so the Umang Vati packet & face remain 100% clear!
      run.effect.position.set(ox, oy + 0.16, 0.2);
      const sc = run.released ? Math.max(0.05, 1.2 - (run.elapsed - run.sequence.charge) * 3.2) : (0.8 + progress * 0.45 + Math.sin(run.elapsed * 16) * 0.04);
      run.effect.scale.setScalar(sc);
      if (run.effect.userData.goldRing) run.effect.userData.goldRing.rotation.z += delta * 5.5;
      if (run.effect.userData.herbRing) run.effect.userData.herbRing.rotation.x += delta * 4.5;
      if (!run.released && Math.random() < delta * 14) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox + (Math.random() - 0.5) * 0.9, oy + 0.45, 0.25), Math.random() < 0.5 ? 0x38d96c : 0xf5a623, 2);
      }
    }
    if (run.shockwave) {
      const expand = 1 + Math.max(0, run.elapsed - run.sequence.charge) * 14;
      run.shockwave.scale.setScalar(expand);
      if (run.shockwave.material) run.shockwave.material.opacity = Math.max(0, 0.85 - Math.max(0, run.elapsed - run.sequence.charge) * 2.2);
    }
  }

  releaseUmangGoli(run) {
    const { definition: move, opponent, owner } = run;
    const ox = owner.pos ? owner.pos.x : 0;
    const oy = owner.pos ? owner.pos.y : 0;

    if (typeof owner.startDrunkFrenzy === 'function') {
      owner.startDrunkFrenzy(move.frenzyDuration || 12.0);
    }

    const shockwave = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.08, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x38d96c, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
    );
    shockwave.rotation.x = Math.PI / 2;
    shockwave.position.set(ox, oy + 1.2, 0.25);
    this.game.scene3D.scene.add(shockwave);
    run.shockwave = shockwave;

    if (this.game.scene3D) {
      const burstPos = new THREE.Vector3(ox, oy + 2.1, 0.25);
      this.game.scene3D.spawn3DHitSparks(burstPos, 0x38d96c, 32);
      this.game.scene3D.spawnImpactFlash(burstPos, 0xf5a623, 'UMANG VATI OVERDRIVE!!');
      this.game.scene3D.triggerShake(0.55);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      window.soundEngine.playSuperHit();
    }

    // Close-range hiccup burp stagger if opponent is nearby as he swallows the goli
    if (opponent && opponent.pos && Math.abs(opponent.pos.x - ox) <= 3.6) {
      const blocked = opponent.isBlocking && move.blockable !== false;
      opponent.takeDamage(blocked ? (move.blockDamage || 5) : 10, owner, false, false);
      if (!blocked && opponent.applySuperReaction) opponent.applySuperReaction(owner, move.reaction || 'drunk_tumble');
    }
  }

  createSpicySlamCharge(run) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.055, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffa502, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }));
    ring.rotation.x = Math.PI / 2;
    group.add(core, ring);
    group.userData.core = core; group.userData.ring = ring;
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateSpicySlamCharge(run, delta, progress) {
    if (run.effect) {
      const ox = run.owner.pos ? run.owner.pos.x : 0;
      const oy = run.owner.pos ? run.owner.pos.y : 0;
      run.effect.position.set(ox, oy + 1.4, 0.2);
      run.effect.scale.setScalar(run.released ? Math.max(0.05, 1.4 - (run.elapsed - run.sequence.charge) * 3) : (0.75 + progress * 0.75 + Math.sin(run.elapsed * 22) * 0.05));
      run.effect.userData.ring.rotation.z += delta * 6;
      if (!run.released && Math.random() < delta * 22) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox + (Math.random() - 0.5) * 0.6, oy + 1.6, 0.25), Math.random() < 0.5 ? 0xff4757 : 0xffa502, 3);
      }
    }
    if (run.geysers) {
      const eruptT = Math.min(1, (run.elapsed - run.sequence.charge) / 0.18);
      const fade = Math.max(0, 1 - Math.max(0, run.elapsed - run.sequence.charge - 0.35) / 0.55);
      run.geysers.children.forEach((item, idx) => {
        if (item.userData.isRock) {
          item.position.y += delta * item.userData.vy;
          item.userData.vy -= 18 * delta;
          item.rotation.x += delta * 5;
        } else if (item.userData.isPlume) {
          const rise = (item.userData.phase + (run.elapsed - run.sequence.charge) * 2.4) % 1;
          item.position.y = 0.25 + rise * 2.15;
          item.position.x = item.userData.baseX + Math.sin(run.elapsed * 16 + idx) * 0.12;
          item.scale.set(item.userData.w * (1.05 - 0.4 * rise) * eruptT, item.userData.h * (0.8 + 0.55 * rise) * eruptT, 1);
          if (item.material) item.material.opacity = Math.sin(rise * Math.PI) * 0.92 * fade;
        } else if (item.userData.isCrater) {
          item.scale.setScalar(0.8 + eruptT * 0.55);
          if (item.material) item.material.opacity = 0.8 * fade;
        }
      });
    }
  }

  releaseSpicySlam(run) {
    const { definition: move, opponent, owner } = run;
    const ownerX = owner.pos ? owner.pos.x : 0;
    const oppX = opponent.pos ? opponent.pos.x : ownerX + (owner.facing || 1) * 3;
    const dir = oppX >= ownerX ? 1 : -1;

    // Erupt realistic billowing molten lava plumes, glowing magma craters & bouncing magma boulders!
    const geysers = new THREE.Group();
    const details = this.getDetailTextures();
    const canSprite = !!(details && details.lava && typeof THREE.Sprite === 'function' && typeof THREE.SpriteMaterial === 'function');
    for (let i = 0; i < 4; i++) {
      const gx = ownerX + dir * (1.2 + i * 1.45);
      const crater = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.06, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xffa502, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      crater.rotation.x = Math.PI / 2; crater.position.set(gx, 0.08, 0.15);
      crater.userData.isCrater = true;
      geysers.add(crater);

      for (let j = 0; j < 4; j++) {
        const w = 0.85 + (j % 2) * 0.25;
        const h = 1.65 + (j % 3) * 0.35;
        const plume = canSprite
          ? new THREE.Sprite(new THREE.SpriteMaterial({ map: details.lava, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }))
          : new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshBasicMaterial({ color: j % 2 ? 0xffa502 : 0xff3b2f, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
        plume.position.set(gx, 0.6, 0.15 + (j % 2 - 0.5) * 0.2);
        plume.userData.isPlume = true;
        plume.userData.baseX = gx + (j - 1.5) * 0.12;
        plume.userData.phase = j / 4;
        plume.userData.w = w;
        plume.userData.h = h;
        geysers.add(plume);
      }
    }
    for (let i = 0; i < 6; i++) {
      const rock = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 6, 5),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff4757 : 0xffa502 })
      );
      rock.position.set(oppX + (Math.random() - 0.5) * 1.6, 0.4, 0.2);
      rock.userData.isRock = true;
      rock.userData.vy = 6.5 + Math.random() * 4.5;
      geysers.add(rock);
    }
    this.game.scene3D.scene.add(geysers);
    run.geysers = geysers;

    const distance = Math.abs(oppX - ownerX);
    if (distance > (move.range || 11)) return;
    const blocked = opponent.isBlocking && move.blockable !== false;
    opponent.takeDamage(blocked ? (move.blockDamage || 28) : (move.damage || 86), owner, false, false);
    if (!blocked && opponent.applySuperReaction) opponent.applySuperReaction(owner, move.reaction || 'spicy_launch');
    if (this.game.scene3D) {
      const hitPos = new THREE.Vector3(oppX, (opponent.pos ? opponent.pos.y : 0) + 1.0, 0.2);
      this.game.scene3D.spawn3DHitSparks(hitPos, blocked ? 0x71e9cc : 0xff4757, blocked ? 18 : 38);
      this.game.scene3D.spawnImpactFlash(hitPos, blocked ? 0x71e9cc : 0xff4757, blocked ? 'BLOCKED!' : (move.impactLabel || 'TOO SPICY!!'));
      this.game.scene3D.triggerShake(blocked ? 0.35 : 0.88);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      blocked ? window.soundEngine.playBlock() : window.soundEngine.playSuperHit();
    }
  }

  createScreenshotFlashCharge(run) {
    const group = new THREE.Group();
    const oppX = run.opponent && run.opponent.pos ? run.opponent.pos.x : 0;
    const oppY = run.opponent && run.opponent.pos ? run.opponent.pos.y : 0;
    group.position.set(oppX, oppY + 1.45, 0.35);

    const frameMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending
    });
    const corners = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
    const cornerGroups = [];
    corners.forEach(([sx, sy]) => {
      const cg = new THREE.Group();
      const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 4), frameMat);
      hBar.rotation.z = Math.PI / 2;
      hBar.position.set(-sx * 0.21, 0, 0);
      const vBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 4), frameMat);
      vBar.position.set(0, -sy * 0.21, 0);
      cg.add(hBar);
      cg.add(vBar);
      cg.position.set(sx * 1.4, sy * 1.6, 0);
      cg.userData = { sx, sy };
      group.add(cg);
      cornerGroups.push(cg);
    });

    const reticle = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.048, 8, 28, Math.PI * 1.35),
      new THREE.MeshBasicMaterial({ color: 0x9333ea, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
    );
    group.add(reticle);

    const crescent = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.055, 8, 28, Math.PI * 1.1),
      new THREE.MeshBasicMaterial({ color: 0xe11d48, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })
    );
    group.add(crescent);

    group.userData = { cornerGroups, reticle, crescent };
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateScreenshotFlashCharge(run, delta, progress) {
    const oppX = run.opponent && run.opponent.pos ? run.opponent.pos.x : 0;
    const oppY = run.opponent && run.opponent.pos ? run.opponent.pos.y : 0;
    if (run.effect) {
      run.effect.position.set(oppX, oppY + 1.45, 0.35);
      const tighten = Math.max(0.56, 1.45 - progress * 0.82);
      if (run.effect.userData.cornerGroups) {
        run.effect.userData.cornerGroups.forEach((cg) => {
          cg.position.set(cg.userData.sx * tighten, cg.userData.sy * (tighten * 1.18), 0);
        });
      }
      if (run.effect.userData.reticle) run.effect.userData.reticle.rotation.z += delta * 4.5;
      if (run.effect.userData.crescent) run.effect.userData.crescent.rotation.z -= delta * 5.8;
      if (run.released) {
        const postT = Math.max(0, run.elapsed - run.sequence.charge);
        run.effect.scale.setScalar(Math.max(0.05, 1.0 - postT * 2.5));
      } else if (Math.random() < delta * 12) {
        const ox = run.owner && run.owner.pos ? run.owner.pos.x : 0;
        const oy = run.owner && run.owner.pos ? run.owner.pos.y : 0;
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox, oy + 1.4, 0.25), 0xc084fc, 2);
      }
    }
    if (run.slashBurst) {
      const burstT = Math.max(0, run.elapsed - run.sequence.charge);
      run.slashBurst.rotation.z += delta * 9.5;
      run.slashBurst.scale.setScalar(1.0 + burstT * 2.6);
      if (run.slashBurst.userData.flashSphere) {
        const flashScale = Math.max(0.1, 1.65 - burstT * 4.2);
        run.slashBurst.userData.flashSphere.scale.setScalar(flashScale);
      }
    }
  }

  releaseScreenshotFlash(run) {
    const { definition: move, opponent, owner } = run;
    const ownerX = owner.pos ? owner.pos.x : 0;
    const oppX = opponent && opponent.pos ? opponent.pos.x : ownerX + (owner.facing || 1) * 3;
    const oppY = opponent && opponent.pos ? opponent.pos.y : 0;

    if (opponent && opponent.pos) {
      const dir = opponent.pos.x >= ownerX ? 1 : -1;
      owner.pos.x = opponent.pos.x - dir * 1.45;
      owner.facing = dir;
      if (typeof owner.updateModelTransform === 'function') owner.updateModelTransform();
    }

    const burst = new THREE.Group();
    burst.position.set(oppX, oppY + 1.42, 0.25);

    const flashSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.92, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfaf5ff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending })
    );
    burst.add(flashSphere);

    const slashSpecs = [
      { r: 1.05, rotZ: 0.45, rotY: 0.35, color: 0xa855f7 },
      { r: 1.32, rotZ: -0.62, rotY: -0.28, color: 0xe11d48 },
      { r: 1.56, rotZ: 1.15, rotY: 0.42, color: 0xc084fc },
      { r: 1.82, rotZ: -1.35, rotY: -0.35, color: 0x7e22ce }
    ];
    slashSpecs.forEach((sp) => {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(sp.r, 0.072, 8, 28, Math.PI * 1.25),
        new THREE.MeshBasicMaterial({ color: sp.color, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
      );
      arc.rotation.z = sp.rotZ;
      arc.rotation.y = sp.rotY;
      burst.add(arc);
    });
    burst.userData = { flashSphere };
    this.game.scene3D.scene.add(burst);
    run.slashBurst = burst;

    const distance = Math.abs(oppX - ownerX);
    if (distance > (move.range || 14.0)) return;
    const blocked = opponent.isBlocking && move.blockable !== false;
    opponent.takeDamage(blocked ? (move.blockDamage || 24) : (move.damage || 82), owner, false, false);
    if (!blocked && opponent.applySuperReaction) opponent.applySuperReaction(owner, move.reaction || 'screenshot_launch');
    if (this.game.scene3D) {
      const hitPos = new THREE.Vector3(oppX, oppY + 1.32, 0.25);
      this.game.scene3D.spawn3DHitSparks(hitPos, blocked ? 0x71e9cc : 0xc084fc, blocked ? 18 : 38);
      this.game.scene3D.spawn3DHitSparks(hitPos, 0xfaf5ff, 18);
      this.game.scene3D.spawnImpactFlash(hitPos, blocked ? 0x71e9cc : 0xc084fc, blocked ? 'SHUTTER BLOCKED!' : (move.impactLabel || 'CAUGHT IN 4K!! 📸🌙'));
      this.game.scene3D.triggerShake(blocked ? 0.34 : 0.86);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      blocked ? window.soundEngine.playBlock() : window.soundEngine.playSuperHit();
    }
  }

  createUmangGoliCharge(run) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x38d96c, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.055, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xf5a623, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
    );
    goldRing.rotation.x = Math.PI / 2;
    const herbRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.04, 6, 28),
      new THREE.MeshBasicMaterial({ color: 0x38d96c, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
    );
    herbRing.rotation.y = Math.PI / 3;
    group.add(core, goldRing, herbRing);
    group.userData.core = core;
    group.userData.goldRing = goldRing;
    group.userData.herbRing = herbRing;
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateUmangGoliCharge(run, delta, progress) {
    if (run.effect) {
      const ox = run.owner.pos ? run.owner.pos.x : 0;
      const oy = run.owner.pos ? run.owner.pos.y : 0;
      // Keep aura ring low around feet so the Umang Vati packet & face remain 100% clear!
      run.effect.position.set(ox, oy + 0.16, 0.2);
      const sc = run.released ? Math.max(0.05, 1.2 - (run.elapsed - run.sequence.charge) * 3.2) : (0.8 + progress * 0.45 + Math.sin(run.elapsed * 16) * 0.04);
      run.effect.scale.setScalar(sc);
      if (run.effect.userData.goldRing) run.effect.userData.goldRing.rotation.z += delta * 5.5;
      if (run.effect.userData.herbRing) run.effect.userData.herbRing.rotation.x += delta * 4.5;
      if (!run.released && Math.random() < delta * 14) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox + (Math.random() - 0.5) * 0.9, oy + 0.45, 0.25), Math.random() < 0.5 ? 0x38d96c : 0xf5a623, 2);
      }
    }
    if (run.shockwave) {
      const expand = 1 + Math.max(0, run.elapsed - run.sequence.charge) * 14;
      run.shockwave.scale.setScalar(expand);
      if (run.shockwave.material) run.shockwave.material.opacity = Math.max(0, 0.85 - Math.max(0, run.elapsed - run.sequence.charge) * 2.2);
    }
  }

  releaseUmangGoli(run) {
    const { definition: move, opponent, owner } = run;
    const ox = owner.pos ? owner.pos.x : 0;
    const oy = owner.pos ? owner.pos.y : 0;

    if (typeof owner.startDrunkFrenzy === 'function') {
      owner.startDrunkFrenzy(move.frenzyDuration || 12.0);
    }

    const shockwave = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.08, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x38d96c, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
    );
    shockwave.rotation.x = Math.PI / 2;
    shockwave.position.set(ox, oy + 1.2, 0.25);
    this.game.scene3D.scene.add(shockwave);
    run.shockwave = shockwave;

    if (this.game.scene3D) {
      const burstPos = new THREE.Vector3(ox, oy + 2.1, 0.25);
      this.game.scene3D.spawn3DHitSparks(burstPos, 0x38d96c, 32);
      this.game.scene3D.spawnImpactFlash(burstPos, 0xf5a623, 'UMANG VATI OVERDRIVE!!');
      this.game.scene3D.triggerShake(0.55);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      window.soundEngine.playSuperHit();
    }

    // Close-range hiccup burp stagger if opponent is nearby as he swallows the goli
    if (opponent && opponent.pos && Math.abs(opponent.pos.x - ox) <= 3.6) {
      const blocked = opponent.isBlocking && move.blockable !== false;
      opponent.takeDamage(blocked ? (move.blockDamage || 5) : 10, owner, false, false);
      if (!blocked && opponent.applySuperReaction) opponent.applySuperReaction(owner, move.reaction || 'drunk_tumble');
    }
  }

  createCandyRushCharge(run) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff6bc9, transparent: true, opacity: 0.52, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.055, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x55e6ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
    );
    ring.rotation.x = Math.PI / 2;
    group.add(core, ring);

    const candyColors = [0xff6bc9, 0x55e6ff, 0xffd32a, 0x7bed9f];
    const candies = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 6),
        new THREE.MeshBasicMaterial({ color: candyColors[i % candyColors.length] })
      );
      orb.position.set(Math.cos(a) * 0.92, (i % 2 ? 0.25 : -0.2), Math.sin(a) * 0.5);
      candies.add(orb);
    }
    group.add(candies);
    group.userData.core = core;
    group.userData.ring = ring;
    group.userData.candies = candies;
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateCandyRushCharge(run, delta, progress) {
    if (run.effect) {
      const ox = run.owner.pos ? run.owner.pos.x : 0;
      const oy = run.owner.pos ? run.owner.pos.y : 0;
      run.effect.position.set(ox, oy + 1.35, 0.2);
      const sc = run.released ? Math.max(0.05, 1.35 - (run.elapsed - run.sequence.charge) * 3.0) : (0.78 + progress * 0.7 + Math.sin(run.elapsed * 20) * 0.05);
      run.effect.scale.setScalar(sc);
      if (run.effect.userData.ring) run.effect.userData.ring.rotation.z += delta * 6.5;
      if (run.effect.userData.candies) run.effect.userData.candies.rotation.y += delta * 5.2;
      if (!run.released && Math.random() < delta * 22) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox + (Math.random() - 0.5) * 0.8, oy + 1.5, 0.25), Math.random() < 0.5 ? 0xff6bc9 : 0x55e6ff, 3);
      }
    }
    if (run.candyStorm) {
      const dropProgress = Math.min(1, Math.max(0, run.elapsed - run.sequence.charge) / 0.25);
      const meteor = run.candyStorm.userData.meteor;
      if (meteor) {
        meteor.position.y = Math.max(0.85, 5.4 - dropProgress * 4.55);
        meteor.rotation.z += delta * 8;
        meteor.rotation.x += delta * 6;
      }
      run.candyStorm.children.forEach(item => {
        if (item.userData.isCandyChunk) {
          item.position.x += delta * item.userData.vx;
          item.position.y += delta * item.userData.vy;
          item.userData.vy -= 18 * delta;
          if (item.position.y < 0.16) {
            item.position.y = 0.16;
            item.userData.vy = Math.abs(item.userData.vy) * 0.55;
          }
          item.rotation.z += delta * 7;
        }
      });
    }
  }

  releaseCandyRush(run) {
    const { definition: move, opponent, owner } = run;
    const ownerX = owner.pos ? owner.pos.x : 0;
    const oppX = opponent.pos ? opponent.pos.x : ownerX + (owner.facing || 1) * 3;
    const storm = new THREE.Group();

    const meteor = new THREE.Group();
    meteor.position.set(oppX, 5.4, 0.15);
    const candyCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff6bc9 })
    );
    const sugarStripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.11, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x55e6ff })
    );
    const sugarStripeTwo = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.09, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd32a })
    );
    sugarStripeTwo.rotation.y = Math.PI / 2;
    meteor.add(candyCore, sugarStripe, sugarStripeTwo);
    storm.add(meteor);
    storm.userData.meteor = meteor;

    const palette = [0xff6bc9, 0x55e6ff, 0xffd32a, 0x7bed9f, 0xff4757];
    for (let i = 0; i < 12; i++) {
      const chunk = new THREE.Mesh(
        new THREE.SphereGeometry(0.18 + (i % 3) * 0.05, 8, 6),
        new THREE.MeshBasicMaterial({ color: palette[i % palette.length] })
      );
      chunk.position.set(oppX + (Math.random() - 0.5) * 1.4, 1.2, 0.2 + (Math.random() - 0.5) * 0.6);
      chunk.userData.isCandyChunk = true;
      chunk.userData.vx = (Math.random() - 0.5) * 7.5;
      chunk.userData.vy = 5.5 + Math.random() * 5.0;
      storm.add(chunk);
    }

    this.game.scene3D.scene.add(storm);
    run.candyStorm = storm;

    const distance = Math.abs(oppX - ownerX);
    if (distance > (move.range || 13)) return;
    const blocked = opponent.isBlocking && move.blockable !== false;
    opponent.takeDamage(blocked ? (move.blockDamage || 26) : (move.damage || 85), owner, false, false);
    if (!blocked && opponent.applySuperReaction) opponent.applySuperReaction(owner, move.reaction || 'sugar_crash');
    if (this.game.scene3D) {
      const hitPos = new THREE.Vector3(oppX, (opponent.pos ? opponent.pos.y : 0) + 1.1, 0.2);
      this.game.scene3D.spawn3DHitSparks(hitPos, blocked ? 0x71e9cc : 0xff6bc9, blocked ? 18 : 38);
      this.game.scene3D.spawnImpactFlash(hitPos, blocked ? 0x71e9cc : 0xff6bc9, blocked ? 'BLOCKED!' : (move.impactLabel || 'SUGAR CRASH!!'));
      this.game.scene3D.triggerShake(blocked ? 0.35 : 0.88);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      blocked ? window.soundEngine.playBlock() : window.soundEngine.playSuperHit();
    }
  }

  createScreenshotFlashCharge(run) {
    const group = new THREE.Group();
    const oppX = run.opponent && run.opponent.pos ? run.opponent.pos.x : 0;
    const oppY = run.opponent && run.opponent.pos ? run.opponent.pos.y : 0;
    group.position.set(oppX, oppY + 1.45, 0.35);

    const frameMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending
    });
    const corners = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
    const cornerGroups = [];
    corners.forEach(([sx, sy]) => {
      const cg = new THREE.Group();
      const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 4), frameMat);
      hBar.rotation.z = Math.PI / 2;
      hBar.position.set(-sx * 0.21, 0, 0);
      const vBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 4), frameMat);
      vBar.position.set(0, -sy * 0.21, 0);
      cg.add(hBar);
      cg.add(vBar);
      cg.position.set(sx * 1.4, sy * 1.6, 0);
      cg.userData = { sx, sy };
      group.add(cg);
      cornerGroups.push(cg);
    });

    const reticle = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.048, 8, 28, Math.PI * 1.35),
      new THREE.MeshBasicMaterial({ color: 0x9333ea, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
    );
    group.add(reticle);

    const crescent = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.055, 8, 28, Math.PI * 1.1),
      new THREE.MeshBasicMaterial({ color: 0xe11d48, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })
    );
    group.add(crescent);

    group.userData = { cornerGroups, reticle, crescent };
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateScreenshotFlashCharge(run, delta, progress) {
    const oppX = run.opponent && run.opponent.pos ? run.opponent.pos.x : 0;
    const oppY = run.opponent && run.opponent.pos ? run.opponent.pos.y : 0;
    if (run.effect) {
      run.effect.position.set(oppX, oppY + 1.45, 0.35);
      const tighten = Math.max(0.56, 1.45 - progress * 0.82);
      if (run.effect.userData.cornerGroups) {
        run.effect.userData.cornerGroups.forEach((cg) => {
          cg.position.set(cg.userData.sx * tighten, cg.userData.sy * (tighten * 1.18), 0);
        });
      }
      if (run.effect.userData.reticle) run.effect.userData.reticle.rotation.z += delta * 4.5;
      if (run.effect.userData.crescent) run.effect.userData.crescent.rotation.z -= delta * 5.8;
      if (run.released) {
        const postT = Math.max(0, run.elapsed - run.sequence.charge);
        run.effect.scale.setScalar(Math.max(0.05, 1.0 - postT * 2.5));
      } else if (Math.random() < delta * 12) {
        const ox = run.owner && run.owner.pos ? run.owner.pos.x : 0;
        const oy = run.owner && run.owner.pos ? run.owner.pos.y : 0;
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox, oy + 1.4, 0.25), 0xc084fc, 2);
      }
    }
    if (run.slashBurst) {
      const burstT = Math.max(0, run.elapsed - run.sequence.charge);
      run.slashBurst.rotation.z += delta * 9.5;
      run.slashBurst.scale.setScalar(1.0 + burstT * 2.6);
      if (run.slashBurst.userData.flashSphere) {
        const flashScale = Math.max(0.1, 1.65 - burstT * 4.2);
        run.slashBurst.userData.flashSphere.scale.setScalar(flashScale);
      }
    }
  }

  releaseScreenshotFlash(run) {
    const { definition: move, opponent, owner } = run;
    const ownerX = owner.pos ? owner.pos.x : 0;
    const oppX = opponent && opponent.pos ? opponent.pos.x : ownerX + (owner.facing || 1) * 3;
    const oppY = opponent && opponent.pos ? opponent.pos.y : 0;

    if (opponent && opponent.pos) {
      const dir = opponent.pos.x >= ownerX ? 1 : -1;
      owner.pos.x = opponent.pos.x - dir * 1.45;
      owner.facing = dir;
      if (typeof owner.updateModelTransform === 'function') owner.updateModelTransform();
    }

    const burst = new THREE.Group();
    burst.position.set(oppX, oppY + 1.42, 0.25);

    const flashSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.92, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfaf5ff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending })
    );
    burst.add(flashSphere);

    const slashSpecs = [
      { r: 1.05, rotZ: 0.45, rotY: 0.35, color: 0xa855f7 },
      { r: 1.32, rotZ: -0.62, rotY: -0.28, color: 0xe11d48 },
      { r: 1.56, rotZ: 1.15, rotY: 0.42, color: 0xc084fc },
      { r: 1.82, rotZ: -1.35, rotY: -0.35, color: 0x7e22ce }
    ];
    slashSpecs.forEach((sp) => {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(sp.r, 0.072, 8, 28, Math.PI * 1.25),
        new THREE.MeshBasicMaterial({ color: sp.color, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
      );
      arc.rotation.z = sp.rotZ;
      arc.rotation.y = sp.rotY;
      burst.add(arc);
    });
    burst.userData = { flashSphere };
    this.game.scene3D.scene.add(burst);
    run.slashBurst = burst;

    const distance = Math.abs(oppX - ownerX);
    if (distance > (move.range || 14.0)) return;
    const blocked = opponent.isBlocking && move.blockable !== false;
    opponent.takeDamage(blocked ? (move.blockDamage || 24) : (move.damage || 82), owner, false, false);
    if (!blocked && opponent.applySuperReaction) opponent.applySuperReaction(owner, move.reaction || 'screenshot_launch');
    if (this.game.scene3D) {
      const hitPos = new THREE.Vector3(oppX, oppY + 1.32, 0.25);
      this.game.scene3D.spawn3DHitSparks(hitPos, blocked ? 0x71e9cc : 0xc084fc, blocked ? 18 : 38);
      this.game.scene3D.spawn3DHitSparks(hitPos, 0xfaf5ff, 18);
      this.game.scene3D.spawnImpactFlash(hitPos, blocked ? 0x71e9cc : 0xc084fc, blocked ? 'SHUTTER BLOCKED!' : (move.impactLabel || 'CAUGHT IN 4K!! 📸🌙'));
      this.game.scene3D.triggerShake(blocked ? 0.34 : 0.86);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      blocked ? window.soundEngine.playBlock() : window.soundEngine.playSuperHit();
    }
  }

  createUmangGoliCharge(run) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x38d96c, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.055, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xf5a623, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
    );
    goldRing.rotation.x = Math.PI / 2;
    const herbRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.04, 6, 28),
      new THREE.MeshBasicMaterial({ color: 0x38d96c, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
    );
    herbRing.rotation.y = Math.PI / 3;
    group.add(core, goldRing, herbRing);
    group.userData.core = core;
    group.userData.goldRing = goldRing;
    group.userData.herbRing = herbRing;
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateUmangGoliCharge(run, delta, progress) {
    if (run.effect) {
      const ox = run.owner.pos ? run.owner.pos.x : 0;
      const oy = run.owner.pos ? run.owner.pos.y : 0;
      // Keep aura ring low around feet so the Umang Vati packet & face remain 100% clear!
      run.effect.position.set(ox, oy + 0.16, 0.2);
      const sc = run.released ? Math.max(0.05, 1.2 - (run.elapsed - run.sequence.charge) * 3.2) : (0.8 + progress * 0.45 + Math.sin(run.elapsed * 16) * 0.04);
      run.effect.scale.setScalar(sc);
      if (run.effect.userData.goldRing) run.effect.userData.goldRing.rotation.z += delta * 5.5;
      if (run.effect.userData.herbRing) run.effect.userData.herbRing.rotation.x += delta * 4.5;
      if (!run.released && Math.random() < delta * 14) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox + (Math.random() - 0.5) * 0.9, oy + 0.45, 0.25), Math.random() < 0.5 ? 0x38d96c : 0xf5a623, 2);
      }
    }
    if (run.shockwave) {
      const expand = 1 + Math.max(0, run.elapsed - run.sequence.charge) * 14;
      run.shockwave.scale.setScalar(expand);
      if (run.shockwave.material) run.shockwave.material.opacity = Math.max(0, 0.85 - Math.max(0, run.elapsed - run.sequence.charge) * 2.2);
    }
  }

  releaseUmangGoli(run) {
    const { definition: move, opponent, owner } = run;
    const ox = owner.pos ? owner.pos.x : 0;
    const oy = owner.pos ? owner.pos.y : 0;

    if (typeof owner.startDrunkFrenzy === 'function') {
      owner.startDrunkFrenzy(move.frenzyDuration || 12.0);
    }

    const shockwave = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.08, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x38d96c, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
    );
    shockwave.rotation.x = Math.PI / 2;
    shockwave.position.set(ox, oy + 1.2, 0.25);
    this.game.scene3D.scene.add(shockwave);
    run.shockwave = shockwave;

    if (this.game.scene3D) {
      const burstPos = new THREE.Vector3(ox, oy + 2.1, 0.25);
      this.game.scene3D.spawn3DHitSparks(burstPos, 0x38d96c, 32);
      this.game.scene3D.spawnImpactFlash(burstPos, 0xf5a623, 'UMANG VATI OVERDRIVE!!');
      this.game.scene3D.triggerShake(0.55);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      window.soundEngine.playSuperHit();
    }

    // Close-range hiccup burp stagger if opponent is nearby as he swallows the goli
    if (opponent && opponent.pos && Math.abs(opponent.pos.x - ox) <= 3.6) {
      const blocked = opponent.isBlocking && move.blockable !== false;
      opponent.takeDamage(blocked ? (move.blockDamage || 5) : 10, owner, false, false);
      if (!blocked && opponent.applySuperReaction) opponent.applySuperReaction(owner, move.reaction || 'drunk_tumble');
    }
  }

  buildLitCigaretteSpoke(scale = 1.0) {
    const spoke = new THREE.Group();
    const filter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036 * scale, 0.036 * scale, 0.16 * scale, 8),
      new THREE.MeshBasicMaterial({ color: 0xc67c3e })
    );
    filter.position.y = 0.08 * scale;

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034 * scale, 0.034 * scale, 0.36 * scale, 8),
      new THREE.MeshBasicMaterial({ color: 0xdfe4ea })
    );
    barrel.position.y = 0.34 * scale;

    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.052 * scale, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xe61400 })
    );
    ember.position.y = 0.54 * scale;

    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.082 * scale, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2800, transparent: true, opacity: 0.42 })
    );
    glow.position.y = 0.54 * scale;

    // Curling ash-grey smoke puffs rising outward beyond the lit ember tip
    const puffs = [];
    for (let s = 0; s < 3; s++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry((0.05 + s * 0.024) * scale, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.48 - s * 0.10 })
      );
      puff.position.set(Math.sin(s * 1.4) * 0.06 * scale, (0.68 + s * 0.16) * scale, 0);
      spoke.add(puff);
      puffs.push(puff);
    }

    spoke.add(filter, barrel, ember, glow);
    spoke.userData.puffs = puffs;
    return spoke;
  }

  createImposterBrahminCharge(run) {
    // Expand Gojo Satoru "Infinite Void" cosmic Domain Expansion background around arena
    if (this.game && this.game.scene3D && typeof this.game.scene3D.setInfiniteVoidDomain === 'function') {
      this.game.scene3D.setInfiniteVoidDomain(true, run.owner.pos ? run.owner.pos.x : 0);
    }
    // 2D flat circular aura ring of 16 lit cigarettes spinning slowly behind Fuzan's back & arching over his head!
    const group = new THREE.Group();
    const ringTrack = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.022, 6, 42),
      new THREE.MeshBasicMaterial({ color: 0xb0bac8, transparent: true, opacity: 0.28 })
    );
    const emberHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.48, 0.032, 6, 42),
      new THREE.MeshBasicMaterial({ color: 0xd9381e, transparent: true, opacity: 0.22 })
    );
    group.add(ringTrack, emberHalo);

    const spokes = [];
    const count = 16;
    const baseRadius = 0.96;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const spoke = this.buildLitCigaretteSpoke(1.0);
      spoke.position.set(Math.cos(angle) * baseRadius, Math.sin(angle) * baseRadius, 0);
      spoke.rotation.z = angle - Math.PI / 2; // point radially outward around the 2D circle
      spoke.userData.baseAngle = angle;
      group.add(spoke);
      spokes.push(spoke);
    }
    group.userData.spokes = spokes;
    group.userData.ringTrack = ringTrack;
    group.userData.emberHalo = emberHalo;
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateImposterBrahminCharge(run, delta, progress) {
    if (this.game && this.game.scene3D && typeof this.game.scene3D.updateInfiniteVoidDomain === 'function') {
      this.game.scene3D.updateInfiniteVoidDomain(run.released ? 1.0 : progress, delta);
    }
    const ox = run.owner.pos ? run.owner.pos.x : 0;
    const oy = run.owner.pos ? run.owner.pos.y : 0;
    const oppX = run.opponent && run.opponent.pos ? run.opponent.pos.x : ox + (run.owner.facing || 1) * 3;
    const oppY = run.opponent && run.opponent.pos ? run.opponent.pos.y : 0;

    if (!run.released && run.effect) {
      // Positioned directly behind his upper back / shoulders while Fuzan delivers Part 1 of dialogue
      run.effect.position.set(ox, oy + 2.95, -0.45);
      run.effect.rotation.x = 0;
      run.effect.scale.setScalar(0.78 + progress * 0.28);
      run.effect.rotation.z -= delta * 0.65;
      if (run.effect.userData.spokes) {
        run.effect.userData.spokes.forEach((sp, idx) => {
          if (sp.userData.puffs) {
            sp.userData.puffs.forEach((pf, pi) => {
              pf.position.x = Math.sin(run.elapsed * 4.5 + idx + pi * 1.3) * 0.07;
            });
          }
        });
      }
      if (Math.random() < delta * 14) {
        const a = Math.random() * Math.PI * 2;
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox + Math.cos(a) * 1.4, oy + 2.95 + Math.sin(a) * 1.4, -0.35), Math.random() < 0.6 ? 0xff4500 : 0xdbeafe, 2);
      }
      return;
    }

    // Release phase: hurl the exact spinning aura circle straight at the opponent while voice completes!
    const t = Math.max(0, run.elapsed - run.sequence.charge);
    const flyDur = Math.min(0.45, Math.max(0.22, (run.sequence.flight || 1.95) * 0.25));
    const flyFrac = Math.min(1, t / flyDur);
    if (run.effect) {
      const startX = typeof run.throwStartX === 'number' ? run.throwStartX : ox;
      const startY = typeof run.throwStartY === 'number' ? run.throwStartY : (oy + 2.95);
      const tgtX = oppX;
      const tgtY = oppY + 1.45;
      const curX = startX + (tgtX - startX) * flyFrac;
      const arcLift = Math.sin(flyFrac * Math.PI) * 0.55;
      const curY = startY + (tgtY - startY) * flyFrac + arcLift;
      const curZ = -0.45 + Math.min(1, flyFrac * 1.4) * 0.72;
      run.effect.position.set(curX, curY, curZ);
      run.effect.rotation.z -= delta * (flyFrac < 1 ? 8.5 : 5.2);
      run.effect.rotation.x = Math.sin(flyFrac * Math.PI * 0.5) * 0.32;
      const sc = flyFrac < 1 ? (1.06 + flyFrac * 0.16) : (1.22 + Math.sin((t - flyDur) * 6.0) * 0.08);
      run.effect.scale.setScalar(sc);
      if (Math.random() < delta * 24) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(curX, curY, curZ + 0.1), Math.random() < 0.5 ? 0xff5500 : 0x38e8ff, 2);
      }
    }

    if (!run.throwHitApplied && flyFrac >= 1) {
      this.applyImposterBrahminAuraHit(run);
    }
  }

  releaseImposterBrahmin(run) {
    const owner = run.owner;
    if (!owner) return;
    run.throwStartX = owner.pos ? owner.pos.x : 0;
    run.throwStartY = (owner.pos ? owner.pos.y : 0) + 2.95;
    run.throwHitApplied = false;
    if (typeof owner.sayBubble === 'function') {
      owner.sayBubble("CHAKRA AURA THROW!! 🚬⭕🔥", 2.1);
    }
    if (typeof window !== 'undefined' && window.soundEngine && typeof window.soundEngine.playWhoosh === 'function') {
      window.soundEngine.playWhoosh();
    }
  }

  applyImposterBrahminAuraHit(run) {
    if (!run || run.throwHitApplied) return;
    run.throwHitApplied = true;
    const { definition: move, opponent, owner } = run;
    if (!owner || !opponent) return;
    const ownerX = owner.pos ? owner.pos.x : 0;
    const oppX = opponent.pos ? opponent.pos.x : ownerX + (owner.facing || 1) * 3;

    const distance = Math.abs(oppX - ownerX);
    if (distance > (move.range || 14.0)) return;
    const blocked = opponent.isBlocking && move.blockable !== false;
    opponent.takeDamage(blocked ? (move.blockDamage || 25) : (move.damage || 84), owner, false, false);
    if (!blocked && opponent.applySuperReaction) opponent.applySuperReaction(owner, move.reaction || 'brahmin_expose');
    if (this.game.scene3D) {
      const hitPos = new THREE.Vector3(oppX, (opponent.pos ? opponent.pos.y : 0) + 1.35, 0.2);
      this.game.scene3D.spawn3DHitSparks(hitPos, blocked ? 0x71e9cc : 0xff4500, blocked ? 18 : 38);
      this.game.scene3D.spawn3DHitSparks(hitPos, 0xcbd5e1, 16);
      this.game.scene3D.spawnImpactFlash(hitPos, blocked ? 0x71e9cc : 0xff5500, blocked ? 'MANTRA BLOCKED!' : (move.impactLabel || 'IMPOSTER BRAHMIN!! 🚬🔥'));
      this.game.scene3D.triggerShake(blocked ? 0.34 : 0.88);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      blocked ? window.soundEngine.playBlock() : window.soundEngine.playSuperHit();
    }
  }

  createScreenshotFlashCharge(run) {
    const group = new THREE.Group();
    const oppX = run.opponent && run.opponent.pos ? run.opponent.pos.x : 0;
    const oppY = run.opponent && run.opponent.pos ? run.opponent.pos.y : 0;
    group.position.set(oppX, oppY + 1.45, 0.35);

    const frameMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending
    });
    const corners = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
    const cornerGroups = [];
    corners.forEach(([sx, sy]) => {
      const cg = new THREE.Group();
      const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 4), frameMat);
      hBar.rotation.z = Math.PI / 2;
      hBar.position.set(-sx * 0.21, 0, 0);
      const vBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 4), frameMat);
      vBar.position.set(0, -sy * 0.21, 0);
      cg.add(hBar);
      cg.add(vBar);
      cg.position.set(sx * 1.4, sy * 1.6, 0);
      cg.userData = { sx, sy };
      group.add(cg);
      cornerGroups.push(cg);
    });

    const reticle = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.048, 8, 28, Math.PI * 1.35),
      new THREE.MeshBasicMaterial({ color: 0x9333ea, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
    );
    group.add(reticle);

    const crescent = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.055, 8, 28, Math.PI * 1.1),
      new THREE.MeshBasicMaterial({ color: 0xe11d48, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })
    );
    group.add(crescent);

    group.userData = { cornerGroups, reticle, crescent };
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateScreenshotFlashCharge(run, delta, progress) {
    const oppX = run.opponent && run.opponent.pos ? run.opponent.pos.x : 0;
    const oppY = run.opponent && run.opponent.pos ? run.opponent.pos.y : 0;
    if (run.effect) {
      run.effect.position.set(oppX, oppY + 1.45, 0.35);
      const tighten = Math.max(0.56, 1.45 - progress * 0.82);
      if (run.effect.userData.cornerGroups) {
        run.effect.userData.cornerGroups.forEach((cg) => {
          cg.position.set(cg.userData.sx * tighten, cg.userData.sy * (tighten * 1.18), 0);
        });
      }
      if (run.effect.userData.reticle) run.effect.userData.reticle.rotation.z += delta * 4.5;
      if (run.effect.userData.crescent) run.effect.userData.crescent.rotation.z -= delta * 5.8;
      if (run.released) {
        const postT = Math.max(0, run.elapsed - run.sequence.charge);
        run.effect.scale.setScalar(Math.max(0.05, 1.0 - postT * 2.5));
      } else if (Math.random() < delta * 12) {
        const ox = run.owner && run.owner.pos ? run.owner.pos.x : 0;
        const oy = run.owner && run.owner.pos ? run.owner.pos.y : 0;
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox, oy + 1.4, 0.25), 0xc084fc, 2);
      }
    }
    if (run.slashBurst) {
      const burstT = Math.max(0, run.elapsed - run.sequence.charge);
      run.slashBurst.rotation.z += delta * 9.5;
      run.slashBurst.scale.setScalar(1.0 + burstT * 2.6);
      if (run.slashBurst.userData.flashSphere) {
        const flashScale = Math.max(0.1, 1.65 - burstT * 4.2);
        run.slashBurst.userData.flashSphere.scale.setScalar(flashScale);
      }
    }
  }

  releaseScreenshotFlash(run) {
    const { definition: move, opponent, owner } = run;
    const ownerX = owner.pos ? owner.pos.x : 0;
    const oppX = opponent && opponent.pos ? opponent.pos.x : ownerX + (owner.facing || 1) * 3;
    const oppY = opponent && opponent.pos ? opponent.pos.y : 0;

    if (opponent && opponent.pos) {
      const dir = opponent.pos.x >= ownerX ? 1 : -1;
      owner.pos.x = opponent.pos.x - dir * 1.45;
      owner.facing = dir;
      if (typeof owner.updateModelTransform === 'function') owner.updateModelTransform();
    }

    const burst = new THREE.Group();
    burst.position.set(oppX, oppY + 1.42, 0.25);

    const flashSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.92, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfaf5ff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending })
    );
    burst.add(flashSphere);

    const slashSpecs = [
      { r: 1.05, rotZ: 0.45, rotY: 0.35, color: 0xa855f7 },
      { r: 1.32, rotZ: -0.62, rotY: -0.28, color: 0xe11d48 },
      { r: 1.56, rotZ: 1.15, rotY: 0.42, color: 0xc084fc },
      { r: 1.82, rotZ: -1.35, rotY: -0.35, color: 0x7e22ce }
    ];
    slashSpecs.forEach((sp) => {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(sp.r, 0.072, 8, 28, Math.PI * 1.25),
        new THREE.MeshBasicMaterial({ color: sp.color, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
      );
      arc.rotation.z = sp.rotZ;
      arc.rotation.y = sp.rotY;
      burst.add(arc);
    });
    burst.userData = { flashSphere };
    this.game.scene3D.scene.add(burst);
    run.slashBurst = burst;

    const distance = Math.abs(oppX - ownerX);
    if (distance > (move.range || 14.0)) return;
    const blocked = opponent.isBlocking && move.blockable !== false;
    opponent.takeDamage(blocked ? (move.blockDamage || 24) : (move.damage || 82), owner, false, false);
    if (!blocked && opponent.applySuperReaction) opponent.applySuperReaction(owner, move.reaction || 'screenshot_launch');
    if (this.game.scene3D) {
      const hitPos = new THREE.Vector3(oppX, oppY + 1.32, 0.25);
      this.game.scene3D.spawn3DHitSparks(hitPos, blocked ? 0x71e9cc : 0xc084fc, blocked ? 18 : 38);
      this.game.scene3D.spawn3DHitSparks(hitPos, 0xfaf5ff, 18);
      this.game.scene3D.spawnImpactFlash(hitPos, blocked ? 0x71e9cc : 0xc084fc, blocked ? 'SHUTTER BLOCKED!' : (move.impactLabel || 'CAUGHT IN 4K!! 📸🌙'));
      this.game.scene3D.triggerShake(blocked ? 0.34 : 0.86);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      blocked ? window.soundEngine.playBlock() : window.soundEngine.playSuperHit();
    }
  }

  buildMiniValorantGun(bodyHex, accentHex, glowHex) {
    const gun = new THREE.Group();
    const BoxGeo = THREE.BoxGeometry || THREE.CylinderGeometry;
    const bMat = new THREE.MeshBasicMaterial({ color: bodyHex });
    const aMat = new THREE.MeshBasicMaterial({ color: accentHex });
    const gMat = new THREE.MeshBasicMaterial({ color: glowHex });
    const rec = new THREE.Mesh(new BoxGeo(0.46, 0.14, 0.08), bMat);
    const stock = new THREE.Mesh(new BoxGeo(0.22, 0.11, 0.07), aMat);
    stock.position.set(-0.28, -0.02, 0);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 6), aMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(0.36, 0.02, 0);
    const mag = new THREE.Mesh(new BoxGeo(0.09, 0.22, 0.06), gMat);
    mag.position.set(0.06, -0.14, 0);
    mag.rotation.z = 0.25;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), gMat);
    tip.position.set(0.54, 0.02, 0);
    gun.add(rec, stock, barrel, mag, tip);
    return gun;
  }

  getWeaponCutoutTexture(path) {
    if (!this._weaponTexCache) this._weaponTexCache = {};
    if (this._weaponTexCache[path]) return this._weaponTexCache[path];
    if (typeof THREE === 'undefined' || typeof THREE.TextureLoader !== 'function') return null;
    const loader = new THREE.TextureLoader();
    const tex = loader.load(path);
    if (tex && typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
    this._weaponTexCache[path] = tex;
    return tex;
  }

  buildSkinLabelTexture(text, hexColor) {
    if (typeof document === 'undefined' || !document.createElement || typeof THREE.CanvasTexture !== 'function') return null;
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const ctx = c.getContext('2d');
    const colHex = '#' + (hexColor & 0xffffff).toString(16).padStart(6, '0');
    ctx.fillStyle = 'rgba(10, 12, 22, 0.90)';
    ctx.fillRect(8, 12, 496, 104);
    ctx.lineWidth = 6;
    ctx.strokeStyle = colHex;
    ctx.strokeRect(8, 12, 496, 104);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66);
    const tex = new THREE.CanvasTexture(c);
    if (typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  createSkinRouletteCharge(run) {
    const pool = [
      { id: 'reaver', shortName: 'REAVER', title: 'REAVER VANDAL', img: 'assets/weapons/01_Reaver_cutout.png?v=1.0', mainColor: 0x9333ea, accentColor: 0xe879f9, gunBody: 0x1e132d, reaction: 'roulette_reaver', impactLabel: 'REAVER FINISHER!! 💜👻' },
      { id: 'kuronami', shortName: 'KURONAMI', title: 'KURONAMI STORM', img: 'assets/weapons/02_Kuronami_cutout.png?v=1.0', mainColor: 0x38bdf8, accentColor: 0xe0f2fe, gunBody: 0x162636, reaction: 'roulette_kuronami', impactLabel: 'KURONAMI TEMPEST!! ⛈️⚡' },
      { id: 'blackthorn', shortName: 'BLACKTHORN', title: 'BLACKTHORN ROSE', img: 'assets/weapons/03_Blackthorn_cutout.png?v=1.0', mainColor: 0xdc2626, accentColor: 0xfda4af, gunBody: 0x1b0b0e, reaction: 'roulette_blackthorn', impactLabel: 'BLACKTHORN BLOOM!! 🌹🩸' },
      { id: 'mystbloom', shortName: 'MYSTBLOOM', title: 'MYSTBLOOM LOTUS', img: 'assets/weapons/04_Mystbloom_cutout.png?v=1.0', mainColor: 0xf472b6, accentColor: 0xfef08a, gunBody: 0x361b2e, reaction: 'roulette_mystbloom', impactLabel: 'MYSTBLOOM PETALS!! 🌸✨' },
      { id: 'ayakashi', shortName: 'AYAKASHI', title: 'AYAKASHI KITSUNE', img: 'assets/weapons/05_Ayakashi_cutout.png?v=1.0', mainColor: 0xe11d48, accentColor: 0xf8fafc, gunBody: 0x1a151c, reaction: 'roulette_ayakashi', impactLabel: 'AYAKASHI MOON!! 🦊🩸' },
      { id: 'ora', shortName: 'ORA DJ', title: 'ORA BASS FINISHER', img: 'assets/weapons/06_Ora_DJ_cutout.png?v=1.0', mainColor: 0x4ade80, accentColor: 0xd9f99d, gunBody: 0x16261d, reaction: 'roulette_ora', impactLabel: 'ORA DJ DROP!! 🎧💚' },
      { id: 'dolmir', shortName: "DOLMIR'S", title: "DOLMIR'S REVENGE", img: 'assets/weapons/07_Dolmirs_Revenge_cutout.png?v=1.0', mainColor: 0xd946ef, accentColor: 0xf5d0fe, gunBody: 0x291a2e, reaction: 'roulette_dolmir', impactLabel: "DOLMIR'S GOLEM!! 🪨💜" },
      { id: 'champions', shortName: 'CHAMPIONS 25', title: 'CHAMPIONS 2025', img: 'assets/weapons/08_Champions_2025_cutout.png?v=1.0', mainColor: 0xfacc15, accentColor: 0xfef9c3, gunBody: 0x1a1610, reaction: 'roulette_champions', impactLabel: 'CHAMPIONS 2025!! 🏆✨' }
    ];
    const forcedId = run.owner && run.owner.nextRouletteSkin;
    const pickedIdx = forcedId
      ? Math.max(0, pool.findIndex(s => s.id === forcedId))
      : Math.floor(Math.random() * pool.length);
    run.pickedIdx = pickedIdx;
    run.pickedSkin = pool[pickedIdx];
    run.lockedIn = false;

    const wheelGroup = new THREE.Group();
    const ox = run.owner && run.owner.pos ? run.owner.pos.x : 0;
    const oy = run.owner && run.owner.pos ? run.owner.pos.y : 0;
    const facing = (run.owner && run.owner.facing) || 1;
    wheelGroup.position.set(ox + facing * 1.48, oy + 1.66, 0.55);
    wheelGroup.scale.setScalar(1.04);

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.34, 0.052, 8, 44),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
    );
    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.036, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
    );
    wheelGroup.add(outerRing, innerRing);

    const SpriteGeo = THREE.PlaneGeometry || THREE.BoxGeometry || THREE.CylinderGeometry;
    const dblSide = typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2;

    const spinner = new THREE.Group();
    const gunSlots = [];
    pool.forEach((skin, idx) => {
      const ang = (idx / pool.length) * Math.PI * 2;
      const slot = new THREE.Group();
      const rad = 0.96;
      slot.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, 0.05);

      // Dark backing disc so detailed gun cutouts pop crisply over busy arena backgrounds
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.35, 0.015, 20),
        new THREE.MeshBasicMaterial({ color: 0x0c0e1a, transparent: true, opacity: 0.82 })
      );
      disc.rotation.x = Math.PI / 2;
      slot.add(disc);

      const badgeRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.36, 0.034, 6, 22),
        new THREE.MeshBasicMaterial({ color: skin.mainColor, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending })
      );
      slot.add(badgeRing);

      const tex = this.getWeaponCutoutTexture(skin.img);
      if (tex && THREE.PlaneGeometry) {
        const gunSprite = new THREE.Mesh(
          new THREE.PlaneGeometry(0.86, 0.43),
          new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: dblSide })
        );
        gunSprite.position.z = 0.04;
        slot.add(gunSprite);
      } else {
        const gunModel = this.buildMiniValorantGun(skin.gunBody, skin.mainColor, skin.accentColor);
        gunModel.scale.setScalar(0.5);
        slot.add(gunModel);
      }

      const lblTex = this.buildSkinLabelTexture(skin.shortName, skin.mainColor);
      if (lblTex && THREE.PlaneGeometry) {
        const lblMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(0.66, 0.165),
          new THREE.MeshBasicMaterial({ map: lblTex, transparent: true, side: dblSide })
        );
        lblMesh.position.set(0, -0.34, 0.05);
        slot.add(lblMesh);
      }

      const spoke = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.84, 4),
        new THREE.MeshBasicMaterial({ color: skin.accentColor, transparent: true, opacity: 0.48 })
      );
      const midAng = ang + Math.PI / pool.length;
      spoke.position.set(Math.cos(midAng) * 0.90, Math.sin(midAng) * 0.90, 0);
      spoke.rotation.z = midAng - Math.PI / 2;
      spinner.add(spoke);

      spinner.add(slot);
      gunSlots.push(slot);
    });
    wheelGroup.add(spinner);

    // Stage 02 Prominent Showcase Card highlighting the rolled Valorant skin artwork & title cleanly
    const lockShowcase = new THREE.Group();
    lockShowcase.position.set(0, 0.96, 0.24);
    lockShowcase.visible = false;
    const pSkin = run.pickedSkin;
    const cardBg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, 0.02, 24),
      new THREE.MeshBasicMaterial({ color: 0x090b16, transparent: true, opacity: 0.88 })
    );
    cardBg.rotation.x = Math.PI / 2;
    cardBg.scale.set(1.22, 1.0, 0.65);
    lockShowcase.add(cardBg);

    const cardRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.045, 8, 28),
      new THREE.MeshBasicMaterial({ color: pSkin.mainColor, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending })
    );
    cardRing.scale.set(1.24, 0.68, 1);
    lockShowcase.add(cardRing);

    const pickedTex = this.getWeaponCutoutTexture(pSkin.img);
    if (pickedTex && THREE.PlaneGeometry) {
      const heroGun = new THREE.Mesh(
        new THREE.PlaneGeometry(1.52, 0.76),
        new THREE.MeshBasicMaterial({ map: pickedTex, transparent: true, alphaTest: 0.08, side: dblSide })
      );
      heroGun.position.z = 0.06;
      lockShowcase.add(heroGun);
    }
    const heroLblTex = this.buildSkinLabelTexture(`PULL: ${pSkin.shortName}`, pSkin.mainColor);
    if (heroLblTex && THREE.PlaneGeometry) {
      const heroLbl = new THREE.Mesh(
        new THREE.PlaneGeometry(1.18, 0.295),
        new THREE.MeshBasicMaterial({ map: heroLblTex, transparent: true, side: dblSide })
      );
      heroLbl.position.set(0, 0.56, 0.08);
      lockShowcase.add(heroLbl);
    }
    wheelGroup.add(lockShowcase);

    const reticleGroup = new THREE.Group();
    reticleGroup.position.set(0, 0.96, 0.28);
    const lockMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending });
    const cornerGroups = [];
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sy]) => {
      const cg = new THREE.Group();
      const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 4), lockMat);
      hBar.rotation.z = Math.PI / 2; hBar.position.set(-sx * 0.17, 0, 0);
      const vBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 4), lockMat);
      vBar.position.set(0, -sy * 0.17, 0);
      cg.add(hBar, vBar);
      cg.position.set(sx * 0.78, sy * 0.44, 0);
      cg.userData = { sx, sy };
      reticleGroup.add(cg);
      cornerGroups.push(cg);
    });
    wheelGroup.add(reticleGroup);

    wheelGroup.userData = { outerRing, innerRing, spinner, gunSlots, reticleGroup, lockShowcase, cornerGroups, lockMat, count: pool.length };
    this.game.scene3D.scene.add(wheelGroup);
    run.effect = wheelGroup;
  }

  updateSkinRouletteCharge(run, delta, progress) {
    const ox = run.owner && run.owner.pos ? run.owner.pos.x : 0;
    const oy = run.owner && run.owner.pos ? run.owner.pos.y : 0;
    const facing = (run.owner && run.owner.facing) || 1;
    const oppX = run.opponent && run.opponent.pos ? run.opponent.pos.x : ox + facing * 3;
    const picked = run.pickedSkin;

    if (run.effect) {
      const ud = run.effect.userData;
      run.effect.position.set(ox + facing * 1.48, oy + 1.66, 0.55);
      const isLockPhase = progress >= 0.54;

      if (!isLockPhase) {
        ud.spinner.rotation.z += delta * (12.0 - progress * 6.0);
        ud.gunSlots.forEach((slot) => { slot.rotation.z = -ud.spinner.rotation.z; });
        ud.reticleGroup.visible = false;
        if (ud.lockShowcase) ud.lockShowcase.visible = false;
      } else {
        const count = ud.count || 8;
        const targetSpin = (Math.PI / 2) - (run.pickedIdx * ((Math.PI * 2) / count));
        ud.spinner.rotation.z += (targetSpin - ud.spinner.rotation.z) * Math.min(1, delta * 18);
        ud.gunSlots.forEach((slot, idx) => {
          slot.rotation.z = -ud.spinner.rotation.z;
          const isWin = idx === run.pickedIdx;
          if (slot.scale && slot.scale.setScalar) slot.scale.setScalar(isWin ? 1.35 : 0.68);
        });
        if (ud.lockShowcase) {
          ud.lockShowcase.visible = true;
          const popT = Math.min(1, (progress - 0.54) / 0.14);
          if (ud.lockShowcase.scale && ud.lockShowcase.scale.setScalar) ud.lockShowcase.scale.setScalar(0.6 + popT * 0.52);
        }
        ud.reticleGroup.visible = true;
        ud.reticleGroup.position.set(0, 0.96, 0.28);
        const squeeze = Math.max(0.42, 0.85 - (progress - 0.54) * 0.95);
        ud.cornerGroups.forEach((cg) => {
          cg.position.set(cg.userData.sx * squeeze, cg.userData.sy * (squeeze * 0.58), 0);
        });

        if (!run.lockedIn && picked) {
          run.lockedIn = true;
          if (ud.outerRing && ud.outerRing.material && ud.outerRing.material.color && ud.outerRing.material.color.setHex) {
            ud.outerRing.material.color.setHex(picked.mainColor);
          }
          if (ud.lockMat && ud.lockMat.color && ud.lockMat.color.setHex) {
            ud.lockMat.color.setHex(picked.accentColor);
          }
          if (run.owner && typeof run.owner.setUbhamRouletteSkin === 'function') {
            run.owner.setUbhamRouletteSkin(picked.id, 10.5, true);
          }
          if (run.owner && typeof run.owner.sayBubble === 'function') {
            run.owner.sayBubble(`LOCKED IN: ${picked.shortName}!! 🔫🔥`, 1.9);
          }
          if (typeof document !== 'undefined') {
            const shout = document.getElementById('superMoveShout');
            if (shout) shout.textContent = `"LOCKED IN: ${picked.title}!! 🎯🔫"`;
          }
          this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox + facing * 1.28, oy + 1.56, 0.5), picked.mainColor, 24);
          if (typeof window !== 'undefined' && window.soundEngine) {
            if (typeof window.soundEngine.playUbhamGunPick === 'function') window.soundEngine.playUbhamGunPick();
            else window.soundEngine.playSuperCharge();
          }
        }
        // Smooth tactical backstep after Lock-In to open a wide rifle shootout gap
        if (!run.released && run.owner && run.owner.pos && run.opponent && run.opponent.pos) {
          const curGap = Math.abs(run.opponent.pos.x - run.owner.pos.x);
          if (curGap < 5.6) {
            const stepAmt = delta * 5.2;
            run.owner.pos.x = Math.max(-7.8, Math.min(7.8, run.owner.pos.x - facing * stepAmt * 0.65));
            run.opponent.pos.x = Math.max(-7.8, Math.min(7.8, run.opponent.pos.x + facing * stepAmt * 0.35));
            if (typeof run.owner.updateModelTransform === 'function') run.owner.updateModelTransform();
            if (typeof run.opponent.updateModelTransform === 'function') run.opponent.updateModelTransform();
          }
        }
      }

      if (run.released) {
        const postT = Math.max(0, run.elapsed - run.sequence.charge);
        run.effect.scale.setScalar(Math.max(0.01, 1.0 - postT * 6.5));
        if (postT > 0.16) run.effect.visible = false;
      } else if (Math.random() < delta * 14 && picked) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox + facing * 0.4, oy + 1.45, 0.3), picked.mainColor, 2);
      }
    }

    if (run.finisherVfx) {
      const ft = Math.max(0, run.elapsed - run.sequence.charge);
      const vud = run.finisherVfx.userData;
      if (vud.vortexGroup) {
        vud.vortexGroup.rotation.z -= delta * (vud.staticMonument ? 0.6 : 6.2);
        vud.vortexGroup.scale.setScalar(0.85 + Math.min(0.45, ft * 1.4));
      }
      if (vud.monumentSpin) {
        vud.monumentSpin.rotation.y += delta * 2.8;
      }
      if (vud.beamGroup) {
        const pulse = 0.85 + Math.sin(ft * 28) * 0.22;
        vud.beamGroup.scale.set(1, pulse, pulse);
      }
      if (vud.tracers) {
        vud.tracers.forEach((tr) => {
          const cycle = ((ft * 4.5 + tr.userData.phase) % 1.0);
          tr.position.x = vud.startX + vud.facing * (vud.span * cycle);
        });
      }
      if (vud.muzzleFlash) {
        vud.muzzleFlash.scale.setScalar(Math.max(0.2, 1.25 - ft * 2.2) + Math.sin(ft * 42) * 0.15);
      }
      if (vud.shards) {
        vud.shards.forEach((sh) => {
          sh.rotation.z += delta * 6.5;
          sh.position.x += Math.cos(sh.userData.ang) * delta * 2.8;
          sh.position.y += Math.sin(sh.userData.ang) * delta * 2.8;
        });
      }
      if (Math.random() < delta * 18 && picked) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(oppX, (run.opponent.pos ? run.opponent.pos.y : 0) + 1.35, 0.25), picked.accentColor, 3);
      }
    }
  }

  buildValorantFinisherMonument(picked, vortexGroup) {
    const BoxGeo = THREE.BoxGeometry || THREE.CylinderGeometry;
    const monument = new THREE.Group();
    const id = picked.id;

    if (id === 'blackthorn') {
      // Giant Crimson-Black Thorny Rose + coiled dark vines rising from ground
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.85, 8), new THREE.MeshBasicMaterial({ color: 0x2b090e }));
      stem.position.y = -0.35;
      monument.add(stem);
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.65, 5), new THREE.MeshBasicMaterial({ color: p % 2 ? 0xdc2626 : 0x991b1b }));
        petal.position.set(Math.cos(a) * 0.26, 0.68, Math.sin(a) * 0.26);
        petal.rotation.z = -Math.cos(a) * 0.65;
        petal.rotation.x = Math.sin(a) * 0.65;
        monument.add(petal);
      }
      const vineRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 6, 24), new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.78 }));
      vineRing.rotation.x = Math.PI / 2; vineRing.position.y = -0.95;
      monument.add(vineRing);
    } else if (id === 'mystbloom') {
      // Glowing Pink Cherry Lotus Blossom + golden heart + falling petal halo
      const bud = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending }));
      bud.position.y = 0.25;
      monument.add(bud);
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 5), new THREE.MeshBasicMaterial({ color: p % 2 ? 0xf472b6 : 0xfbcfe8, transparent: true, opacity: 0.9 }));
        petal.position.set(Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55);
        petal.rotation.z = -Math.cos(a) * 1.05;
        petal.rotation.x = Math.sin(a) * 1.05;
        monument.add(petal);
      }
    } else if (id === 'ayakashi') {
      // Giant Lunar Full Moon + Red-Eyed Kitsune Demon Fox Mask towering above target
      const moon = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 14), new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.34 }));
      moon.position.set(0, 0.55, -0.35);
      const mask = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.05, 6), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
      mask.rotation.x = Math.PI; mask.position.set(0, 0.62, 0.05);
      const earL = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.48, 4), new THREE.MeshBasicMaterial({ color: 0xe11d48 }));
      earL.position.set(-0.34, 1.24, 0.05); earL.rotation.z = 0.3;
      const earR = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.48, 4), new THREE.MeshBasicMaterial({ color: 0xe11d48 }));
      earR.position.set(0.34, 1.24, 0.05); earR.rotation.z = -0.3;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff1122 }));
      eyeL.position.set(-0.18, 0.72, 0.34);
      const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff1122 }));
      eyeR.position.set(0.18, 0.72, 0.34);
      monument.add(moon, mask, earL, earR, eyeL, eyeR);
    } else if (id === 'ora') {
      // Levitating Holographic DJ Deck + 6 Pulsing Subwoofer Speakers
      const deck = new THREE.Mesh(new BoxGeo(1.15, 0.14, 0.55), new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.88 }));
      deck.position.y = 0.65;
      monument.add(deck);
      [[-0.95, 1.15], [0.95, 1.15], [-1.05, 0.55], [1.05, 0.55], [-0.95, -0.05], [0.95, -0.05]].forEach(([sx, sy]) => {
        const spk = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 6, 16), new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.9 }));
        spk.position.set(sx, sy, 0.05);
        monument.add(spk);
      });
    } else if (id === 'dolmir') {
      // Floating Amethyst Crystal-Rock Golem
      const torso = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), new THREE.MeshBasicMaterial({ color: 0xd946ef, transparent: true, opacity: 0.9 }));
      torso.position.y = 0.55;
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.52, 5), new THREE.MeshBasicMaterial({ color: 0x2e1065 }));
      head.position.y = 1.25;
      const armL = new THREE.Mesh(new BoxGeo(0.28, 0.68, 0.28), new THREE.MeshBasicMaterial({ color: 0x3b0764 }));
      armL.position.set(-0.82, 0.45, 0); armL.rotation.z = 0.35;
      const armR = new THREE.Mesh(new BoxGeo(0.28, 0.68, 0.28), new THREE.MeshBasicMaterial({ color: 0x3b0764 }));
      armR.position.set(0.82, 0.45, 0); armR.rotation.z = -0.35;
      monument.add(torso, head, armL, armR);
    } else if (id === 'champions') {
      // Champions 2025 Golden Prism Pillar
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.95, 2.6, 6), new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending }));
      pillar.position.y = 0.65;
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 6, 24), new THREE.MeshBasicMaterial({ color: 0xfef08a, blending: THREE.AdditiveBlending }));
      crown.rotation.x = Math.PI / 2; crown.position.y = -0.35;
      monument.add(pillar, crown);
    } else {
      // Reaver / Kuronami Vortex Storm Core
      const stormCone = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.4, 12), new THREE.MeshBasicMaterial({ color: picked.mainColor, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending }));
      stormCone.rotation.x = Math.PI; stormCone.position.y = 0.55;
      monument.add(stormCone);
    }
    vortexGroup.add(monument);
    return monument;
  }

  releaseSkinRoulette(run) {
    const { definition: move, opponent, owner } = run;
    const picked = run.pickedSkin || { id: 'reaver', mainColor: 0x9333ea, accentColor: 0xe879f9, reaction: 'roulette_reaver', impactLabel: 'REAVER FINISHER!! 💜👻' };
    let ownerX = owner.pos ? owner.pos.x : 0;
    const facing = owner.facing || (opponent && opponent.pos && opponent.pos.x >= ownerX ? 1 : -1);

    // Ensure tactical gunfire shootout separation (~5.6m) within arena bounds so shooter, rifle tracers & finisher all read clearly
    const minShootGap = 5.6;
    if (opponent && opponent.pos && owner.pos && Math.abs(opponent.pos.x - owner.pos.x) < minShootGap) {
      const mid = (owner.pos.x + opponent.pos.x) * 0.5;
      owner.pos.x = Math.max(-7.8, Math.min(7.8, mid - facing * (minShootGap * 0.52)));
      opponent.pos.x = Math.max(-7.8, Math.min(7.8, owner.pos.x + facing * minShootGap));
      if (Math.abs(opponent.pos.x - owner.pos.x) < minShootGap) {
        owner.pos.x = Math.max(-7.8, Math.min(7.8, opponent.pos.x - facing * minShootGap));
      }
      ownerX = owner.pos.x;
      if (typeof owner.updateModelTransform === 'function') owner.updateModelTransform();
      if (typeof opponent.updateModelTransform === 'function') opponent.updateModelTransform();
    }

    const oppX = opponent && opponent.pos ? opponent.pos.x : ownerX + facing * minShootGap;
    const oppY = opponent && opponent.pos ? opponent.pos.y : 0;

    if (owner && typeof owner.setUbhamRouletteSkin === 'function') {
      owner.setUbhamRouletteSkin(picked.id, 10.5, true);
    }

    const finisher = new THREE.Group();
    const startX = ownerX + facing * 1.45;
    const span = Math.max(3.2, Math.abs(oppX - startX));

    // Rifle Muzzle Flash + Slim Gunfire Tracer Beam spanning from barrel -> opponent
    const muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      new THREE.MeshBasicMaterial({ color: picked.accentColor, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending })
    );
    muzzleFlash.position.set(startX, oppY + 1.48, 0.24);
    finisher.add(muzzleFlash);

    const beamGroup = new THREE.Group();
    beamGroup.position.set(startX + facing * (span * 0.5), oppY + 1.46, 0.22);

    const beamMat = new THREE.MeshBasicMaterial({ color: picked.mainColor, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending });
    const coreMat = new THREE.MeshBasicMaterial({ color: picked.accentColor, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending });

    const outerBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, span, 10), beamMat);
    outerBeam.rotation.z = Math.PI / 2;
    const innerBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.03, span, 8), coreMat);
    innerBeam.rotation.z = Math.PI / 2;
    beamGroup.add(outerBeam, innerBeam);
    finisher.add(beamGroup);

    const tracers = [];
    for (let t = 0; t < 4; t++) {
      const tr = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.85, 6),
        new THREE.MeshBasicMaterial({ color: t % 2 === 0 ? 0xffffff : picked.accentColor, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending })
      );
      tr.rotation.z = Math.PI / 2;
      tr.position.set(startX + facing * (span * (t / 4)), oppY + 1.46 + (t % 2 === 0 ? 0.06 : -0.06), 0.25);
      tr.userData = { phase: t / 4 };
      finisher.add(tr);
      tracers.push(tr);
    }

    const vortexGroup = new THREE.Group();
    vortexGroup.position.set(oppX, oppY + 1.38, 0.25);

    const monumentSpin = this.buildValorantFinisherMonument(picked, vortexGroup);

    [1.48, 1.08, 0.72].forEach((r, idx) => {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.085 - idx * 0.015, 8, 28),
        new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? picked.mainColor : picked.accentColor, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending })
      );
      rMesh.rotation.x = (idx - 1) * 0.22;
      rMesh.rotation.y = idx * 0.18;
      vortexGroup.add(rMesh);
    });

    const coreSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 14, 12),
      new THREE.MeshBasicMaterial({ color: picked.accentColor, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending })
    );
    vortexGroup.add(coreSphere);

    const shards = [];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const sh = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.52, 5),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? picked.mainColor : picked.accentColor, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
      );
      sh.position.set(Math.cos(ang) * 0.55, Math.sin(ang) * 0.55, 0);
      sh.rotation.z = ang - Math.PI / 2;
      sh.userData.ang = ang;
      vortexGroup.add(sh);
      shards.push(sh);
    }

    finisher.add(vortexGroup);
    finisher.userData = { beamGroup, vortexGroup, monumentSpin, muzzleFlash, tracers, startX, facing, span, staticMonument: true, shards };
    this.game.scene3D.scene.add(finisher);
    run.finisherVfx = finisher;

    const distance = Math.abs(oppX - ownerX);
    if (distance > (move.range || 14.5)) return;
    const blocked = opponent.isBlocking && move.blockable !== false;
    opponent.takeDamage(blocked ? (move.blockDamage || 26) : (move.damage || 86), owner, false, false);
    if (!blocked && opponent.applySuperReaction) opponent.applySuperReaction(owner, picked.reaction || move.reaction || 'roulette_blast');
    if (this.game.scene3D) {
      const hitPos = new THREE.Vector3(oppX, oppY + 1.38, 0.25);
      this.game.scene3D.spawn3DHitSparks(hitPos, blocked ? 0x71e9cc : picked.mainColor, blocked ? 18 : 42);
      this.game.scene3D.spawn3DHitSparks(hitPos, picked.accentColor, 20);
      this.game.scene3D.spawnImpactFlash(hitPos, blocked ? 0x71e9cc : picked.mainColor, blocked ? 'SKIN BLOCKED!' : picked.impactLabel);
      this.game.scene3D.triggerShake(blocked ? 0.36 : 0.92);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      blocked ? window.soundEngine.playBlock() : window.soundEngine.playSuperHit();
    }
  }

  spawnThrownValorantGun(run) {
    if (!run || !run.owner || !run.opponent || !this.game || !this.game.scene3D) return;
    const owner = run.owner;
    const opponent = run.opponent;
    const picked = run.pickedSkin || { id: 'reaver', shortName: 'REAVER', img: 'assets/weapons/01_Reaver_cutout.png?v=1.0', mainColor: 0x9333ea, accentColor: 0xe879f9, gunBody: 0x1e132d };
    const ownerX = owner.pos ? owner.pos.x : 0;
    const ownerY = owner.pos ? owner.pos.y : 0;
    const oppX = opponent.pos ? opponent.pos.x : ownerX + (owner.facing || 1) * 4;
    const oppY = opponent.pos ? opponent.pos.y : 0;
    const dir = oppX >= ownerX ? 1 : -1;
    owner.facing = dir;
    owner.ubhamRifleActive = false;

    const projGroup = new THREE.Group();
    const gunCore = this.buildMiniValorantGun(picked.gunBody || 0x1e132d, picked.mainColor, picked.accentColor);
    gunCore.scale.setScalar(1.15);
    projGroup.add(gunCore);

    const tex = picked.img ? this.getWeaponCutoutTexture(picked.img) : null;
    if (tex && typeof THREE.PlaneGeometry === 'function') {
      const dblSide = typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2;
      const sprite = new THREE.Mesh(
        new THREE.PlaneGeometry(1.55, 0.78),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: dblSide })
      );
      sprite.scale.x = dir;
      sprite.position.z = 0.05;
      projGroup.add(sprite);
    }

    const auraHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.045, 6, 20),
      new THREE.MeshBasicMaterial({ color: picked.mainColor, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })
    );
    projGroup.add(auraHalo);

    const startX = ownerX + dir * 0.95;
    const startY = ownerY + 1.55;
    projGroup.position.set(startX, startY, 0.25);
    if (this.game.scene3D.scene && typeof this.game.scene3D.scene.add === 'function') {
      this.game.scene3D.scene.add(projGroup);
    }

    const flightT = Math.max(0.22, Math.abs(oppX - startX) / 16.5);
    const vy = Math.max(-2.5, Math.min(4.5, ((oppY + 1.32) - startY) / flightT));
    if (Array.isArray(this.game.scene3D.projectiles3D)) {
      this.game.scene3D.projectiles3D.push({
        mesh: projGroup,
        owner,
        vel: new THREE.Vector3(dir * 16.5, vy, 0),
        spin: 12.5,
        damage: 18,
        hitRadius: 1.75,
        color: picked.mainColor,
        hitLabel: 'GUN YEET!! 🔫💥',
        reaction: 'roulette_blast',
        blockable: true,
        life: 1.25
      });
    }

    if (typeof owner.sayBubble === 'function') {
      owner.sayBubble("OUT OF AMMO — CATCH THIS!! 🔫💨", 1.7);
    }
    if (typeof window !== 'undefined' && window.soundEngine && typeof window.soundEngine.playWhoosh === 'function') {
      window.soundEngine.playWhoosh();
    }
  }

  createActivaCrashCharge(run) {
    const owner = run.owner;
    const opponent = run.opponent;
    if (owner) {
      owner.shilionScootyActive = true;
      owner.shilionDietCokeActive = false; // Appears in hand right after flip-mounting the Activa 6G!
      if (typeof owner.sayBubble === 'function') {
        owner.sayBubble("*FWEET!* 😙🎶 AJA MERI ACTIVA!! 🛵💨", 0.86);
      }
    }
    const fleeDir = (opponent && opponent.pos && owner && owner.pos && opponent.pos.x >= owner.pos.x) ? 1 : -1;
    run.oppFleeDir = fleeDir;
    run.oppFarX = fleeDir > 0 ? 9.2 : -9.2;
    run.oppReachedFar = false;
    if (opponent) {
      opponent.blackDogForm = false;
      opponent.shilionPanicFlee = true;
      opponent.vel.x = 0;
      opponent.isCrouching = false;
      opponent.facing = fleeDir;
      opponent.state = 'walk_fwd';
      opponent.stateTimer = 0;
      if (typeof opponent.sayBubble === 'function') {
        opponent.sayBubble("Bapre SONU AAGAYA BHAGOOOO!! 🏃💨😱", 3.1);
      }
    }
    run.flipAnnounced = false;
    run.satAnnounced = false;
    run.caughtCoke = false;
    run.crashed = false;
    run.flightElapsed = 0;
    run.crashElapsed = 0;
    run.dogReverted = false;

    const group = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.065, 8, 28), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);

    const flameMat = new THREE.MeshBasicMaterial({ color: 0xff6b35, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending });
    const angerRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 8, 24), flameMat);
    angerRing.position.y = 1.45;
    group.add(angerRing);

    group.userData = { ring, angerRing };
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  beginActivaRideAndDogMorph(run) {
    const owner = run.owner;
    const opponent = run.opponent;
    if (!owner || !opponent) return;

    owner.shilionDietCokeActive = true;
    const facing = (opponent.pos.x >= owner.pos.x) ? 1 : -1;
    owner.facing = facing;
    if (Math.abs(opponent.pos.x - owner.pos.x) < 6.2) {
      owner.pos.x = Math.max(-7.6, Math.min(7.6, opponent.pos.x - facing * 6.2));
      if (Math.abs(opponent.pos.x - owner.pos.x) < 5.0) {
        opponent.pos.x = Math.max(-9.2, Math.min(9.2, owner.pos.x + facing * 5.2));
      }
      if (typeof owner.updateModelTransform === 'function') owner.updateModelTransform();
      if (typeof opponent.updateModelTransform === 'function') opponent.updateModelTransform();
    }

    run.rideStartX = owner.pos.x;
    run.rideFacing = facing;
    run.flightElapsed = 0;

    // Opponent transforms into panicked Black Dog at the far edge as Activa gives chase!
    opponent.shilionPanicFlee = false;
    opponent.blackDogForm = true;
    opponent.vel.x = 0;
    opponent.isCrouching = false;
    opponent.state = 'idle';
    opponent.facing = -facing;
    if (typeof opponent.sayBubble === 'function') {
      opponent.sayBubble("WOOF?! ARRE MAIN KAALA KUTTA KAISE BAN GAYA?! 🐕😱", 2.1);
    }
    if (typeof owner.sayBubble === 'function') {
      owner.sayBubble("DIET COKE IN HAND — ACTIVA FULL THROTTLE!! 🛵🥤💨", 2.0);
    }
    if (this.game.scene3D) {
      const oppPos = new THREE.Vector3(opponent.pos.x, opponent.pos.y + 0.9, 0.2);
      this.game.scene3D.spawn3DHitSparks(oppPos, 0x111216, 28);
      this.game.scene3D.spawn3DHitSparks(oppPos, 0xef4444, 18);
      this.game.scene3D.spawnImpactFlash(oppPos, 0x18181b, 'POOF! BLACK DOG!! 🐕💨');
    }
  }

  triggerActivaDogCrashImpact(run) {
    if (run.crashed) return;
    run.crashed = true;
    run.crashElapsed = 0;
    const owner = run.owner;
    const opponent = run.opponent;
    const move = run.definition || {};
    const facing = run.rideFacing || (owner ? owner.facing : 1);

    const oppX = opponent && opponent.pos ? opponent.pos.x : owner.pos.x + facing * 1.2;
    const oppY = opponent && opponent.pos ? opponent.pos.y : 0;

    // Create dramatic Diet Coke Fizz + Activa Crash Shockwave VFX
    const crashGroup = new THREE.Group();
    crashGroup.position.set(oppX, oppY + 0.85, 0.24);
    const waveMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending });
    const shockRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.11, 8, 28), waveMat);
    const fizzBlast = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), innerMat);
    crashGroup.add(shockRing);
    crashGroup.add(fizzBlast);

    const droplets = [];
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const drop = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 6),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf8fafc : 0xdc2626, transparent: true, opacity: 0.92 })
      );
      drop.position.set(Math.cos(ang) * 0.45, Math.sin(ang) * 0.45, 0);
      drop.userData = { vx: Math.cos(ang) * 4.8, vy: Math.sin(ang) * 3.8 + 2.5 };
      crashGroup.add(drop);
      droplets.push(drop);
    }
    crashGroup.userData = { shockRing, fizzBlast, droplets };
    this.game.scene3D.scene.add(crashGroup);
    run.crashVfx = crashGroup;

    const blocked = opponent.isBlocking && move.blockable !== false;
    opponent.takeDamage(blocked ? (move.blockDamage || 25) : (move.damage || 86), owner, false, true);
    if (!blocked && opponent.applySuperReaction) {
      opponent.applySuperReaction(owner, move.reaction || 'activa_dog_crash');
    }
    if (this.game.scene3D) {
      const hitPos = new THREE.Vector3(oppX, oppY + 0.95, 0.28);
      this.game.scene3D.spawn3DHitSparks(hitPos, 0xef4444, blocked ? 18 : 42);
      this.game.scene3D.spawn3DHitSparks(hitPos, 0xffffff, 26);
      this.game.scene3D.spawnImpactFlash(hitPos, blocked ? 0x94a3b8 : 0xef4444, blocked ? 'SCOOTY BLOCKED!' : (move.impactLabel || 'DOG CRASHED!! 🛵💥🐕'));
      this.game.scene3D.triggerShake(blocked ? 0.38 : 0.95);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      if (blocked) window.soundEngine.playBlock();
      else if (typeof window.soundEngine.playActivaCrash === 'function') window.soundEngine.playActivaCrash();
      else window.soundEngine.playSuperHit();
    }
    if (owner && typeof owner.sayBubble === 'function') {
      owner.sayBubble("CRASH!! HATT SAAMNE SE!! 🛵💥", 1.75);
    }
  }

  updateActivaCrash(run, delta, progress) {
    const owner = run.owner;
    const opponent = run.opponent;
    if (!owner) return;

    if (run.effect) {
      run.effect.position.set(owner.pos.x, owner.pos.y, 0.12);
      if (run.effect.userData && run.effect.userData.ring) {
        run.effect.userData.ring.rotation.z += delta * (4.0 + progress * 5.0);
        const sc = 0.85 + Math.sin(run.elapsed * 16.0) * 0.12 + progress * 0.25;
        run.effect.userData.ring.scale.setScalar(sc);
      }
      if (run.effect.userData && run.effect.userData.angerRing) {
        run.effect.userData.angerRing.rotation.z -= delta * 6.5;
        run.effect.userData.angerRing.visible = !run.released;
      }
    }

    if (!run.released) {
      // Panicked opponent sprints away to the farthest edge of the stage while focus stays on Shi Lion!
      if (opponent && opponent.shilionPanicFlee && opponent.pos) {
        const farX = typeof run.oppFarX === 'number' ? run.oppFarX : (run.oppFleeDir > 0 ? 9.2 : -9.2);
        const fleeDir = run.oppFleeDir || (farX >= opponent.pos.x ? 1 : -1);
        const rem = farX - opponent.pos.x;
        if (Math.abs(rem) > 0.14) {
          opponent.pos.x += Math.sign(rem) * Math.min(Math.abs(rem), 9.6 * delta);
          opponent.facing = fleeDir;
          opponent.state = 'walk_fwd';
          if (typeof opponent.updateModelTransform === 'function') opponent.updateModelTransform();
          if (Math.random() < delta * 18 && this.game && this.game.scene3D && typeof this.game.scene3D.spawnGroundDust === 'function') {
            this.game.scene3D.spawnGroundDust(opponent.pos.x, -fleeDir, 3);
          }
        } else if (!run.oppReachedFar) {
          run.oppReachedFar = true;
          opponent.pos.x = farX;
          opponent.facing = owner && owner.pos && owner.pos.x >= farX ? 1 : -1;
          opponent.state = 'idle';
          opponent.vel.x = 0;
          if (typeof opponent.updateModelTransform === 'function') opponent.updateModelTransform();
        }
      }
      // Beat 1 (0.12s..0.88s): Activa 6G rolls/glides in after the whistle with tire trail sparks
      if (run.elapsed >= 0.12 && run.elapsed < 0.88 && Math.random() < delta * 20) {
        const arriveP = Math.min(1, (run.elapsed - 0.12) / 0.76);
        const scootyZ = -3.8 * (1 - (1 - Math.pow(1 - arriveP, 3)));
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x + owner.facing * scootyZ, owner.pos.y + 0.18, 0.18), 0xe2e8f0, 2);
      }
      // Beat 2 (0.88s..1.54s): Acrobatic 360-deg frontflip mount onto the Activa 6G!
      if (run.elapsed >= 0.88 && !run.flipAnnounced) {
        run.flipAnnounced = true;
        if (typeof owner.sayBubble === 'function') owner.sayBubble("HUP!! *FLIP* 🤸‍♂️🔥", 0.62);
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x, owner.pos.y + 0.35, 0.45), 0xfef08a, 14);
      }
      if (run.elapsed >= 1.54 && !run.satAnnounced) {
        run.satAnnounced = true;
        if (typeof owner.sayBubble === 'function') owner.sayBubble("SITS ON ACTIVA 6G!! 🛵🔥", 0.45);
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x, owner.pos.y + 0.25, 0.22), 0xffffff, 16);
      }
      // Beat 3 (1.72s..2.52s): Cinematic Diet Coke sky-drop & catch!
      if (run.elapsed >= 1.72 && !owner.shilionDietCokeActive) {
        owner.shilionDietCokeActive = true;
        if (owner) { owner.bubbleText = ''; owner.bubbleTimer = 0; }
      }
      if (run.elapsed >= 1.72 && run.elapsed < 2.52 && Math.random() < delta * 24) {
        const dropP = 1 - (run.elapsed - 1.72) / 0.80;
        const fxY = owner.pos.y + 1.62 + Math.pow(Math.max(0, dropP), 1.25) * 1.65;
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x + owner.facing * 0.48, fxY, 0.28), Math.random() < 0.5 ? 0xffffff : 0xef4444, 2);
      }
      if (run.elapsed >= 2.52 && !run.caughtCoke) {
        run.caughtCoke = true;
        if (typeof owner.sayBubble === 'function') owner.sayBubble("CAUGHT IT!! DIET COKE POWER!! 🥤✨", 0.88);
        const catchPos = new THREE.Vector3(owner.pos.x + owner.facing * 0.48, owner.pos.y + 1.62, 0.28);
        this.game.scene3D.spawn3DHitSparks(catchPos, 0xffffff, 26);
        this.game.scene3D.spawn3DHitSparks(catchPos, 0xef4444, 16);
        this.game.scene3D.spawnImpactFlash(catchPos, 0xef4444, 'DIET COKE CATCH!! 🥤✨');
        if (typeof window !== 'undefined' && window.soundEngine && typeof window.soundEngine.playDietCokePop === 'function') {
          window.soundEngine.playDietCokePop();
        }
      }
      if (Math.random() < delta * 18) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x, owner.pos.y + 1.85, 0.25), 0xef4444, 2);
      }
      return;
    }

    run.flightElapsed = (run.flightElapsed || 0) + delta;

    if (!run.crashed) {
      // Wait 0.90s during Black Dog flash-cut reveal so player sees the opponent transform into Black Dog before Activa rides across!
      if (run.flightElapsed < 0.90) return;

      const driveT = run.flightElapsed - 0.90;
      const targetX = opponent && opponent.pos ? opponent.pos.x : owner.pos.x + (run.rideFacing || 1) * 5.5;
      const facing = run.rideFacing || owner.facing || 1;
      owner.facing = facing;
      const desiredStop = targetX - facing * 1.15;
      const dir = desiredStop >= owner.pos.x ? 1 : -1;
      const totalSpan = Math.abs(targetX - (typeof run.rideStartX === 'number' ? run.rideStartX : owner.pos.x));
      const speed = Math.max(9.6, totalSpan / 1.05) + Math.min(4.5, driveT * 4.0);
      owner.pos.x = Math.max(-9.2, Math.min(9.2, owner.pos.x + dir * speed * delta));
      if (typeof owner.updateModelTransform === 'function') owner.updateModelTransform();

      if (Math.random() < delta * 24) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x - facing * 0.85, owner.pos.y + 0.3, 0.18), 0xe2e8f0, 2);
      }

      if (Math.abs(owner.pos.x - targetX) <= 1.28 || driveT >= 1.15) {
        this.triggerActivaDogCrashImpact(run);
      }
    } else {
      run.crashElapsed = (run.crashElapsed || 0) + delta;
      // Slight post-crash scooter skid slowdown
      const skidDir = run.rideFacing || owner.facing || 1;
      const skidVel = Math.max(0, 3.2 * (1.0 - run.crashElapsed / 0.55));
      owner.pos.x = Math.max(-9.2, Math.min(9.2, owner.pos.x + skidDir * skidVel * delta));
      if (typeof owner.updateModelTransform === 'function') owner.updateModelTransform();

      // Keep Black Dog transformed through the crash bounce (~0.85s) so impact reads clearly, then poof back to normal
      if (!run.dogReverted && run.crashElapsed >= 0.85 && opponent) {
        run.dogReverted = true;
        opponent.blackDogForm = false;
        if (this.game.scene3D) {
          this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(opponent.pos.x, opponent.pos.y + 1.0, 0.2), 0xffffff, 18);
        }
      }

      if (run.crashVfx && run.crashVfx.userData) {
        const { shockRing, fizzBlast, droplets } = run.crashVfx.userData;
        const sc = 1.0 + run.crashElapsed * 3.8;
        if (shockRing && shockRing.scale && shockRing.scale.setScalar) shockRing.scale.setScalar(sc);
        if (shockRing && shockRing.material) shockRing.material.opacity = Math.max(0, 0.92 - run.crashElapsed * 1.15);
        if (fizzBlast && fizzBlast.material) fizzBlast.material.opacity = Math.max(0, 0.95 - run.crashElapsed * 1.6);
        if (droplets) {
          droplets.forEach((d) => {
            d.position.x += d.userData.vx * delta;
            d.position.y += d.userData.vy * delta;
            d.userData.vy -= 9.5 * delta;
          });
        }
      }
    }
  }

  createFettaCloudCharge(run) {
    const owner = run.owner;
    const beats = (typeof window !== 'undefined' && window.soundEngine && typeof window.soundEngine.getRaphBeatTimes === 'function')
      ? window.soundEngine.getRaphBeatTimes()
      : [0.05, 0.78, 1.55, 2.95];
    run.raphBeats = beats;
    run.beatFlags = [false, false, false, false];
    if (run.sequence && run.sequence.charge >= 2.5 && typeof beats[3] === 'number' && beats[3] >= 2.2) {
      run.sequence.charge = Math.max(2.4, Math.min(3.5, beats[3]));
      if (this.game && this.game.superCinematic) {
        this.game.superCinematic.timer = run.sequence.charge + run.sequence.flight + run.sequence.recovery;
      }
    }
    if (owner) {
      owner.raphShakerActive = true;
      owner.raphBeatTimes = beats;
      if (typeof owner.sayBubble === 'function') {
        owner.sayBubble("BRRRA!! (1) 🥤💪", 0.7);
      }
    }
    run.extrovertHyped = false;
    run.capPopped = false;
    const group = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.06, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);

    const frothOrbit = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.04, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending })
    );
    frothOrbit.position.y = 1.85;
    group.add(frothOrbit);
    group.userData = { ring, frothOrbit };
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateFettaCloudCharge(run, delta, progress) {
    const owner = run.owner;
    if (!owner) return;
    const beats = run.raphBeats || [0.05, 0.78, 1.55, 2.95];
    const flags = run.beatFlags || (run.beatFlags = [false, false, false, false]);
    const b0 = beats[0] || 0.05;
    const b1 = beats[1] || 0.78;
    const b2 = beats[2] || 1.55;
    const b3 = (run.sequence && run.sequence.charge) || beats[3] || 2.95;

    if (run.effect) {
      run.effect.position.set(owner.pos.x, owner.pos.y, 0.14);
      const isBursting = !run.released && run.elapsed >= b2;
      if (run.effect.userData && run.effect.userData.ring) {
        run.effect.userData.ring.rotation.z += delta * (isBursting ? 9.5 : 4.2);
      }
      if (run.effect.userData && run.effect.userData.frothOrbit) {
        run.effect.userData.frothOrbit.rotation.y += delta * (isBursting ? 9.0 : 4.5);
        run.effect.userData.frothOrbit.rotation.x = Math.sin(run.elapsed * 8.0) * 0.48;
        run.effect.userData.frothOrbit.visible = !run.released;
      }
    }
    if (!run.released && !flags[0] && run.elapsed >= b0) {
      flags[0] = true;
      if (typeof owner.sayBubble === 'function') owner.sayBubble("BRRRA!! (1) 🥤💪", 0.65);
      this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x, owner.pos.y + 2.35, 0.25), 0xffffff, 14);
    }
    if (!run.released && !flags[1] && run.elapsed >= b1) {
      flags[1] = true;
      if (typeof owner.sayBubble === 'function') owner.sayBubble("BRRRA!! BRRRA!! (2) 🔥🥤", 0.7);
      this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x, owner.pos.y + 2.45, 0.25), 0xffffff, 16);
    }
    if (!run.released && !flags[2] && run.elapsed >= b2) {
      flags[2] = true;
      run.extrovertHyped = true;
      if (typeof owner.sayBubble === 'function') {
        owner.sayBubble("BRRRRRRRA!! OVERHEAD SHAKER!! 🥤🌀🔥", 1.2);
      }
      this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x, owner.pos.y + 2.50, 0.25), 0xffffff, 20);
    }
    const popStart = b2 + Math.max(0.35, (b3 - b2) * 0.72);
    if (!run.released && run.elapsed >= popStart && !run.capPopped) {
      run.capPopped = true;
      if (typeof owner.sayBubble === 'function') {
        owner.sayBubble("LID POPPED!! FETTA CLOUD INCOMING!! ☁️🥛💥", 1.1);
      }
      this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x, owner.pos.y + 2.65, 0.25), 0xffffff, 24);
    }
    if (!run.released && run.elapsed >= b2 && Math.random() < delta * 24) {
      this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x + (Math.random() - 0.5) * 0.65, owner.pos.y + 2.45 + Math.random() * 0.5, 0.28), 0xffffff, 2);
    }
  }

  releaseFettaCloud(run) {
    const { definition: move, owner, opponent } = run;
    if (!owner || !opponent) return;
    owner.raphShakerActive = false;
    if (run.beatFlags) run.beatFlags[3] = true;
    const oppX = opponent.pos ? opponent.pos.x : owner.pos.x + (owner.facing || 1) * 3.5;
    const oppY = opponent.pos ? opponent.pos.y : 0;

    if (this.game.scene3D && typeof this.game.scene3D.spawnFettaCloudAndRain === 'function') {
      this.game.scene3D.spawnFettaCloudAndRain(oppX, 3.45, 1.25);
    }
    if (typeof owner.sayBubble === 'function') {
      owner.sayBubble("BRRRRRRRRRRA!! FETTA CLOUD STORM!! ☁️🥛🌧️", 2.1);
    }

    const distance = Math.abs(oppX - owner.pos.x);
    if (distance > (move.range || 15.5)) return;
    const blocked = opponent.isBlocking && move.blockable !== false;
    opponent.takeDamage(blocked ? (move.blockDamage || 24) : (move.damage || 84), owner, false, false);
    if (!blocked && opponent.applySuperReaction) {
      opponent.applySuperReaction(owner, move.reaction || 'fetta_soak');
    }
    if (this.game.scene3D) {
      const hitPos = new THREE.Vector3(oppX, oppY + 1.45, 0.25);
      this.game.scene3D.spawn3DHitSparks(hitPos, 0xffffff, blocked ? 18 : 42);
      this.game.scene3D.spawnImpactFlash(hitPos, blocked ? 0x94a3b8 : 0xf8fafc, blocked ? 'RAIN BLOCKED!' : (move.impactLabel || 'WHITE GOO COVERED!! ☁️🥛'));
      this.game.scene3D.triggerShake(blocked ? 0.35 : 0.72);
    }
    if (typeof window !== 'undefined' && window.soundEngine) {
      if (blocked) window.soundEngine.playBlock();
      else if (typeof window.soundEngine.playFettaRain === 'function') window.soundEngine.playFettaRain();
      else window.soundEngine.playSuperHit();
    }
  }

  buildLoveSignMesh(scale = 1.0) {
    const grp = new THREE.Group();
    const heartMat = new THREE.MeshBasicMaterial({ color: 0xdc0928 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xff2442, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending });
    if (typeof THREE.Shape === 'function' && typeof THREE.ExtrudeGeometry === 'function') {
      const s = new THREE.Shape();
      s.moveTo(0, 0.25);
      s.bezierCurveTo(0, 0.25, -0.05, 0.45, -0.28, 0.45);
      s.bezierCurveTo(-0.58, 0.45, -0.58, 0.08, -0.58, 0.08);
      s.bezierCurveTo(-0.58, -0.18, -0.34, -0.42, 0, -0.62);
      s.bezierCurveTo(0.34, -0.42, 0.58, -0.18, 0.58, 0.08);
      s.bezierCurveTo(0.58, 0.08, 0.58, 0.45, 0.28, 0.45);
      s.bezierCurveTo(0.05, 0.45, 0, 0.25, 0, 0.25);
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.04, bevelThickness: 0.04 });
      if (typeof geo.center === 'function') geo.center();
      const mesh = new THREE.Mesh(geo, heartMat);
      grp.add(mesh);
    } else {
      const lobeL = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), heartMat);
      lobeL.position.set(-0.22, 0.14, 0);
      const lobeR = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), heartMat);
      lobeR.position.set(0.22, 0.14, 0);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.62, 10), heartMat);
      tip.rotation.z = Math.PI;
      tip.position.set(0, -0.18, 0);
      grp.add(lobeL, lobeR, tip);
    }
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.048, 8, 28), glowMat);
    const haloRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.032, 6, 32), glowMat);
    haloRing2.rotation.x = Math.PI * 0.35;
    grp.add(haloRing, haloRing2);
    if (grp.scale && typeof grp.scale.setScalar === 'function') grp.scale.setScalar(scale);
    return grp;
  }

  createLoveNukeCharge(run) {
    const owner = run.owner;
    if (owner) {
      owner.kabirHeartActive = true;
      if (typeof owner.sayBubble === 'function') {
        owner.sayBubble("PREETI... YE DIL LEKE JA!! ❤️💔", 1.15);
      }
    }
    run.threwToSky = false;
    run.nukeHitApplied = false;
    run.nukeElapsed = 0;

    const group = new THREE.Group();
    const skyHeart = this.buildLoveSignMesh(0.42);
    skyHeart.visible = false;
    group.add(skyHeart);

    const reticle = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.065, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending })
    );
    reticle.rotation.x = Math.PI / 2;
    reticle.position.y = 0.06;
    group.add(reticle);

    const chargeRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.05, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
    );
    chargeRing.rotation.x = Math.PI / 2;
    chargeRing.position.set(owner && owner.pos ? owner.pos.x : 0, 0.08, 0.12);
    group.add(chargeRing);

    group.userData = { skyHeart, reticle, chargeRing };
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateLoveNuke(run, delta, progress) {
    const owner = run.owner;
    const opp = run.opponent;
    if (!owner || !run.effect) return;
    const ox = owner.pos ? owner.pos.x : 0;
    const oy = owner.pos ? owner.pos.y : 0;
    const oppX = opp && opp.pos ? opp.pos.x : ox + (owner.facing || 1) * 3.5;
    const { skyHeart, reticle, chargeRing } = run.effect.userData;
    const skyMidX = (ox + oppX) * 0.5;

    if (!run.released) {
      if (chargeRing) {
        chargeRing.position.set(ox, oy + 0.08, 0.12);
        chargeRing.rotation.z += delta * 5.2;
      }
      // Late charge (t >= 1.05s): Kabir throws the Love Sign upward into the middle of the sky!
      if (progress >= 0.68 && !run.threwToSky) {
        run.threwToSky = true;
        owner.kabirHeartActive = false;
        if (typeof owner.sayBubble === 'function') {
          owner.sayBubble("LO PAKDO SKY LOVE NUKE!! ❤️🚀", 1.3);
        }
        if (skyHeart) skyHeart.visible = true;
      }
      if (run.threwToSky && skyHeart) {
        const liftT = Math.min(1, Math.max(0, (progress - 0.68) / 0.32));
        skyHeart.position.set(ox + (skyMidX - ox) * liftT, oy + 1.85 + liftT * 2.85, 0.18);
        skyHeart.rotation.y += delta * 7.5;
        skyHeart.scale.setScalar(0.45 + liftT * 0.40);
        if (Math.random() < delta * 26) {
          this.game.scene3D.spawn3DHitSparks(skyHeart.position.clone(), 0xef4444, 3);
        }
      }
      return;
    }

    if (chargeRing) chargeRing.visible = false;
    const flightDur = (run.sequence && run.sequence.flight) || 2.85;
    const t = Math.max(0, run.elapsed - run.sequence.charge);
    const growEnd = Math.min(1.45, flightDur * 0.48);
    const hitTime = Math.min(flightDur - 0.35, growEnd + Math.min(0.48, flightDur * 0.18));

    if (t < growEnd) {
      // Beat 2: Love Sign hovers in the middle sky above arena & swells MASSIVELY HUGE!
      const growT = t / Math.max(0.1, growEnd);
      const easeGrow = 1 - Math.pow(1 - growT, 2);
      const driftX = skyMidX + (oppX - skyMidX) * (growT * 0.65);
      if (skyHeart) {
        skyHeart.visible = true;
        skyHeart.position.set(driftX, 4.75 + Math.sin(t * 5.0) * 0.12, 0.22);
        skyHeart.rotation.y += delta * 4.5;
        skyHeart.scale.setScalar(0.85 + easeGrow * 2.15);
      }
      if (reticle) {
        reticle.position.set(oppX, 0.08, 0.15);
        reticle.rotation.z += delta * 4.5;
        if (reticle.material) reticle.material.opacity = 0.35 + growT * 0.55;
        reticle.scale.setScalar(0.85 + Math.sin(t * 14.0) * 0.15);
      }
      if (skyHeart && Math.random() < delta * 22) {
        this.game.scene3D.spawn3DHitSparks(
          new THREE.Vector3(skyHeart.position.x + (Math.random() - 0.5) * 2.2, skyHeart.position.y + (Math.random() - 0.5) * 1.4, 0.3),
          0xfb7185,
          3
        );
      }
    } else if (t < hitTime) {
      // Beat 3a: Colossal Love Sign plunges straight down onto opponent like a nuclear missile!
      const dropT = (t - growEnd) / Math.max(0.08, hitTime - growEnd);
      const easeDrop = dropT * dropT;
      if (skyHeart) {
        skyHeart.visible = true;
        skyHeart.position.set(oppX, 4.75 - easeDrop * 4.10, 0.22);
        skyHeart.rotation.y += delta * 8.0;
        skyHeart.scale.setScalar(3.0);
      }
      if (reticle) {
        reticle.position.set(oppX, 0.08, 0.15);
        if (reticle.material) reticle.material.opacity = 0.92;
      }
    } else {
      // Beat 3b: NUCLEAR DETONATION!!
      if (skyHeart) skyHeart.visible = false;
      if (reticle && reticle.material) reticle.material.opacity = 0;
      if (!run.nukeHitApplied) {
        this.detonateLoveNuke(run);
      }
      if (run.nukeVfx && run.nukeVfx.userData) {
        run.nukeElapsed += delta;
        const { dome, shockRing, stem, cap, cloudCap } = run.nukeVfx.userData;
        const k = Math.min(1, run.nukeElapsed / 0.85);
        if (dome) {
          dome.scale.setScalar(0.8 + k * 4.8);
          if (dome.material) dome.material.opacity = Math.max(0, 0.82 * (1 - k * 0.72));
        }
        if (shockRing) {
          shockRing.scale.setScalar(0.8 + k * 6.5);
          if (shockRing.material) shockRing.material.opacity = Math.max(0, 0.94 * (1 - k));
        }
        if (stem) {
          stem.scale.set(1 + k * 0.8, 0.4 + k * 2.4, 1 + k * 0.8);
          stem.position.y = 0.8 + k * 2.6;
          if (stem.material) stem.material.opacity = Math.max(0, 0.76 * (1 - k * 0.55));
        }
        if (cap) {
          cap.position.y = 1.6 + k * 4.6;
          cap.scale.set(1 + k * 2.4, 0.7 + k * 1.1, 1 + k * 2.4);
          if (cap.material) cap.material.opacity = Math.max(0, 0.85 * (1 - k * 0.55));
        }
        if (cloudCap) {
          cloudCap.position.y = 2.0 + k * 4.9;
          cloudCap.scale.setScalar(0.8 + k * 2.1);
          cloudCap.rotation.y += delta * 2.2;
        }
      }
    }
  }

  releaseLoveNuke(run) {
    const owner = run.owner;
    if (!owner) return;
    owner.kabirHeartActive = false;
    if (run.effect && run.effect.userData && run.effect.userData.skyHeart) {
      run.effect.userData.skyHeart.visible = true;
    }
    if (typeof owner.sayBubble === 'function') {
      owner.sayBubble("YE DIL ASMAAN SE BARSEGA!! ❤️☢️", 1.8);
    }
    if (typeof window !== 'undefined' && window.soundEngine && typeof window.soundEngine.playWhoosh === 'function') {
      window.soundEngine.playWhoosh();
    }
  }

  detonateLoveNuke(run) {
    if (!run || run.nukeHitApplied) return;
    run.nukeHitApplied = true;
    const { definition: move, owner, opponent } = run;
    if (!owner || !opponent) return;
    const oppX = opponent.pos ? opponent.pos.x : (owner.pos ? owner.pos.x + (owner.facing || 1) * 3.5 : 0);

    // Towering Love Nuke mushroom detonation visuals!
    const nukeVfx = new THREE.Group();
    nukeVfx.position.set(oppX, 0, 0.20);
    const domeMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 12), domeMat);
    dome.position.y = 0.25;
    nukeVfx.add(dome);

    const shockRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.4, 0.14, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending })
    );
    shockRing.rotation.x = Math.PI / 2;
    shockRing.position.y = 0.18;
    nukeVfx.add(shockRing);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.85, 2.2, 12),
      new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.76, blending: THREE.AdditiveBlending })
    );
    stem.position.y = 1.1;
    nukeVfx.add(stem);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85 })
    );
    cap.position.y = 2.6;
    nukeVfx.add(cap);

    const cloudCap = this.buildLoveSignMesh(1.35);
    cloudCap.position.y = 3.0;
    nukeVfx.add(cloudCap);

    nukeVfx.userData = { dome, shockRing, stem, cap, cloudCap };
    this.game.scene3D.scene.add(nukeVfx);
    run.nukeVfx = nukeVfx;

    const distance = Math.abs(oppX - (owner.pos ? owner.pos.x : 0));
    if (distance <= (move.range || 16.0)) {
      const blocked = opponent.isBlocking && move.blockable !== false;
      opponent.takeDamage(blocked ? (move.blockDamage || 26) : (move.damage || 88), owner, false, false);
      if (!blocked && opponent.applySuperReaction) {
        opponent.applySuperReaction(owner, move.reaction || 'love_nuke_blast');
      }
      if (this.game.scene3D) {
        const hitPos = new THREE.Vector3(oppX, (opponent.pos ? opponent.pos.y : 0) + 1.45, 0.25);
        this.game.scene3D.spawn3DHitSparks(hitPos, blocked ? 0xfda4af : 0xef4444, blocked ? 20 : 54);
        this.game.scene3D.spawn3DHitSparks(hitPos, 0xfef08a, 24);
        this.game.scene3D.spawnImpactFlash(hitPos, blocked ? 0xfda4af : 0xef4444, blocked ? 'NUKE GUARDED!' : (move.impactLabel || 'DIL SE NUKE HO GAYA!! ❤️☢️💥'));
        this.game.scene3D.triggerShake(blocked ? 0.45 : 1.05);
      }
      if (typeof window !== 'undefined' && window.soundEngine) {
        if (blocked) window.soundEngine.playBlock();
        else if (typeof window.soundEngine.playLoveNuke === 'function') window.soundEngine.playLoveNuke();
        else window.soundEngine.playSuperHit();
      }
    }
  }

  preloadPeacockGlb() {
    if (this._peacockGlbScene || this._peacockGlbLoading) return;
    if (typeof THREE === 'undefined' || typeof THREE.GLTFLoader !== 'function') return;
    this._peacockGlbLoading = true;
    const loader = new THREE.GLTFLoader();
    const StdCtor = typeof THREE.MeshStandardMaterial === 'function' ? THREE.MeshStandardMaterial : THREE.MeshBasicMaterial;
    const PhysCtor = typeof THREE.MeshPhysicalMaterial === 'function' ? THREE.MeshPhysicalMaterial : StdCtor;
    const dbl = typeof THREE.DoubleSide !== 'undefined' ? THREE.DoubleSide : 2;
    loader.load(
      'assets/models/peacock.glb?v=2.1',
      (gltf) => {
        this._peacockGlbLoading = false;
        if (!gltf || !gltf.scene) return;
        if (typeof gltf.scene.traverse === 'function') {
          gltf.scene.traverse((child) => {
            if (!child.isMesh) return;
            child.frustumCulled = false;
            child.castShadow = true;
            child.receiveShadow = true;
            const src = child.material || {};
            const cName = child.name || '';
            const isFanDome = cName.includes('Tail_Dome');
            const isWingOrLeg = cName.includes('Wing_') || cName.includes('Leg_');
            const maps = {};
            if (src.map) {
              if (typeof THREE.SRGBColorSpace !== 'undefined') src.map.colorSpace = THREE.SRGBColorSpace;
              else if (typeof THREE.sRGBEncoding !== 'undefined') src.map.encoding = THREE.sRGBEncoding;
              src.map.needsUpdate = true;
              maps.map = src.map;
            }
            if (src.normalMap) {
              if (typeof THREE.LinearSRGBColorSpace !== 'undefined') src.normalMap.colorSpace = THREE.LinearSRGBColorSpace;
              else if (typeof THREE.LinearEncoding !== 'undefined') src.normalMap.encoding = THREE.LinearEncoding;
              maps.normalMap = src.normalMap;
            }
            if (src.roughnessMap) {
              if (typeof THREE.LinearSRGBColorSpace !== 'undefined') src.roughnessMap.colorSpace = THREE.LinearSRGBColorSpace;
              else if (typeof THREE.LinearEncoding !== 'undefined') src.roughnessMap.encoding = THREE.LinearEncoding;
              maps.roughnessMap = src.roughnessMap;
            }
            child.material = new PhysCtor({
              color: 0xffffff,
              roughness: isWingOrLeg ? 0.78 : (isFanDome ? 0.62 : 0.48),
              metalness: isWingOrLeg ? 0.08 : (isFanDome ? 0.24 : 0.36),
              clearcoat: isWingOrLeg ? 0.06 : 0.38,
              clearcoatRoughness: 0.22,
              side: dbl,
              ...(isFanDome ? { alphaTest: 0.14, transparent: false } : {}),
              ...maps
            });
          });
        }
        this._peacockGlbScene = gltf.scene;
        const waiters = this._peacockGlbWaiters || [];
        this._peacockGlbWaiters = [];
        waiters.forEach(w => this._bindPeacockGlbInstance(gltf.scene, w.grp, w.bodyGrp, w.mirrorSign));
      },
      undefined,
      (err) => {
        this._peacockGlbLoading = false;
        this._peacockGlbWaiters = [];
        if (typeof console !== 'undefined' && console.warn) console.warn('Peacock GLB load failed, using fallback:', err);
      }
    );
  }

  _bindPeacockGlbInstance(sceneRoot, grp, bodyGrp, mirrorSign) {
    if (!sceneRoot || !grp) return;
    const inst = typeof sceneRoot.clone === 'function' ? sceneRoot.clone(true) : sceneRoot;
    const findNode = (target, name) => {
      if (!target) return null;
      if (typeof target.getObjectByName === 'function') return target.getObjectByName(name);
      let found = null;
      if (typeof target.traverse === 'function') target.traverse((c) => { if (!found && c.name === name) found = c; });
      return found;
    };
    if (inst.scale && typeof inst.scale.set === 'function') inst.scale.set(1.42, 1.42, 1.42);
    if (inst.rotation) inst.rotation.y = mirrorSign * -0.58;
    if (bodyGrp) bodyGrp.visible = false;
    grp.add(inst);
    if (!grp.userData) grp.userData = {};
    grp.userData.glbScene = inst;
    grp.userData.glbNodes = {
      body: findNode(inst, 'Peacock_Body'),
      neck: findNode(inst, 'Peacock_Neck'),
      head: findNode(inst, 'Peacock_Head'),
      tail: findNode(inst, 'Peacock_Tail'),
      wingL: findNode(inst, 'Peacock_Wing_L'),
      wingR: findNode(inst, 'Peacock_Wing_R'),
      legL: findNode(inst, 'Peacock_Leg_L'),
      legR: findNode(inst, 'Peacock_Leg_R')
    };
  }

  buildPeacockActorMesh(mirrorSign = 1) {
    const grp = new THREE.Group();
    const greenMat = new THREE.MeshBasicMaterial({ color: 0x059669, transparent: true, opacity: 0.75 });
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.75 });
    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 });

    // Articulated fallback pivots (hidden automatically as soon as 3D peacock.glb binds)
    const bodyGrp = new THREE.Group();
    const headGrp = new THREE.Group();
    headGrp.position.set(0.15 * mirrorSign, 1.65, 0.04);
    bodyGrp.add(headGrp);

    const legL = new THREE.Group();
    legL.position.set(-0.12, 0.12, 0.02);
    const legR = new THREE.Group();
    legR.position.set(0.12, 0.12, -0.02);
    grp.add(legL, legR, bodyGrp);

    const tail = new THREE.Group();
    tail.position.set(0, 0.52, -0.04);
    const fanTex = this.getWeaponCutoutTexture('assets/textures/peacock_fan.png?v=1.0');
    if (fanTex && THREE.PlaneGeometry) {
      const fanPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(3.25, 2.95),
        new THREE.MeshBasicMaterial({
          map: fanTex,
          transparent: true,
          alphaTest: 0.12,
          side: THREE.DoubleSide
        })
      );
      fanPlane.position.y = 1.05;
      fanPlane.scale.x = mirrorSign;
      tail.add(fanPlane);
    } else {
      const BoxGeo = THREE.BoxGeometry || THREE.CylinderGeometry;
      for (let i = 0; i < 7; i++) {
        const ang = ((i / 6) - 0.5) * Math.PI * 0.90;
        const twig = new THREE.Group();
        const stem = new THREE.Mesh(new BoxGeo(0.028, 1.12, 0.02), greenMat);
        stem.position.y = 0.56;
        const rim = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), goldMat);
        rim.position.y = 1.14;
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), cyanMat);
        eye.position.set(0, 1.14, 0.022);
        twig.add(stem, rim, eye);
        twig.rotation.z = -ang * mirrorSign;
        tail.add(twig);
      }
    }
    bodyGrp.add(tail);
    grp.userData = { tail, bodyGrp, headGrp, legL, legR, glbScene: null, glbNodes: null };

    if (this._peacockGlbScene) {
      this._bindPeacockGlbInstance(this._peacockGlbScene, grp, bodyGrp, mirrorSign);
    } else if (typeof THREE !== 'undefined' && typeof THREE.GLTFLoader === 'function') {
      if (!this._peacockGlbWaiters) this._peacockGlbWaiters = [];
      this._peacockGlbWaiters.push({ grp, bodyGrp, mirrorSign });
      this.preloadPeacockGlb();
    }
    return grp;
  }

  buildSharpFeatherProjectileMesh(scale = 1.0) {
    const feather = new THREE.Group();
    const BoxGeo = THREE.BoxGeometry || THREE.CylinderGeometry;
    const stemMat = new THREE.MeshBasicMaterial({ color: 0x064e3b });
    const emeraldMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const skyMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending });

    const feTex = this.getWeaponCutoutTexture('assets/textures/peacock_feather.png?v=1.0');
    if (feTex && THREE.PlaneGeometry) {
      const fPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(1.32, 0.88),
        new THREE.MeshBasicMaterial({ map: feTex, transparent: true, alphaTest: 0.12, side: THREE.DoubleSide })
      );
      feather.add(fPlane);
    } else {
      const stem = new THREE.Mesh(new BoxGeo(0.88, 0.038, 0.032), stemMat);
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 8), emeraldMat);
      blade.rotation.z = -Math.PI / 2;
      blade.scale.set(1.0, 1.0, 0.22);
      blade.position.set(0.22, 0, 0);
      const goldEye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), goldMat);
      goldEye.scale.set(1.35, 1.0, 0.28);
      goldEye.position.set(0.20, 0, 0.02);
      const blueEye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), skyMat);
      blueEye.scale.set(1.30, 0.95, 0.34);
      blueEye.position.set(0.22, 0, 0.032);
      feather.add(stem, blade, goldEye, blueEye);
    }
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), glowMat);
    halo.scale.set(1.15, 0.72, 0.25);
    halo.position.set(0.16, 0, 0);
    feather.add(halo);
    if (feather.scale && typeof feather.scale.setScalar === 'function') feather.scale.setScalar(scale);
    return feather;
  }

  _animateDancingPeacock(peacock, t, sideSign) {
    if (!peacock) return;
    const danceStep = t * 7.8 + (sideSign < 0 ? 0 : Math.PI * 0.5);
    const hop = Math.abs(Math.sin(danceStep)) * 0.18;
    const { tail, bodyGrp, headGrp, legL, legR, glbNodes } = peacock.userData || {};
    if (bodyGrp) {
      bodyGrp.position.y = hop;
      bodyGrp.rotation.z = Math.sin(danceStep * 0.5) * 0.14;
    }
    if (tail) {
      tail.rotation.z = Math.sin(t * 6.5 + sideSign) * 0.18;
      if (tail.scale && typeof tail.scale.set === 'function') {
        tail.scale.set(1.0 + Math.sin(t * 22.0) * 0.06, 1.0 + Math.cos(t * 14.0) * 0.04, 1.0);
      }
    }
    if (headGrp) {
      headGrp.rotation.y = Math.sin(t * 5.2 + sideSign) * 0.36;
      headGrp.rotation.x = Math.sin(t * 10.4) * 0.16;
    }
    if (legL && legR) {
      legL.position.y = 0.22 + Math.max(0, Math.sin(danceStep)) * 0.20;
      legR.position.y = 0.22 + Math.max(0, -Math.sin(danceStep)) * 0.20;
    }
    if (glbNodes) {
      if (glbNodes.body) {
        glbNodes.body.position.y = 0.60 + hop * 0.55;
        glbNodes.body.rotation.z = Math.sin(danceStep * 0.5) * 0.12;
        glbNodes.body.rotation.y = Math.sin(t * 4.4 + sideSign) * 0.16;
      }
      if (glbNodes.neck) {
        glbNodes.neck.rotation.x = Math.sin(t * 8.4) * 0.18;
        glbNodes.neck.rotation.z = Math.sin(danceStep * 0.5) * 0.08;
      }
      if (glbNodes.head) {
        glbNodes.head.rotation.y = Math.sin(t * 5.2 + sideSign) * 0.34;
        glbNodes.head.rotation.x = -Math.sin(t * 8.4) * 0.12;
      }
      if (glbNodes.wingL) glbNodes.wingL.rotation.z = -0.08 - Math.abs(Math.sin(t * 10.5)) * 0.24;
      if (glbNodes.wingR) glbNodes.wingR.rotation.z = 0.08 + Math.abs(Math.sin(t * 10.5)) * 0.24;
      if (glbNodes.tail) {
        glbNodes.tail.rotation.z = Math.sin(t * 7.2 + sideSign) * 0.18;
        glbNodes.tail.rotation.x = -0.10 + Math.sin(t * 16.0) * 0.07;
        if (glbNodes.tail.scale && typeof glbNodes.tail.scale.set === 'function') {
          glbNodes.tail.scale.set(1.0 + Math.sin(t * 24.0) * 0.05, 1.0 + Math.cos(t * 14.0) * 0.04, 1.0);
        }
      }
      if (glbNodes.legL) {
        glbNodes.legL.position.y = 0.52 + Math.max(0, Math.sin(danceStep)) * 0.06;
        glbNodes.legL.rotation.x = Math.max(0, Math.sin(danceStep)) * 0.36;
      }
      if (glbNodes.legR) {
        glbNodes.legR.position.y = 0.52 + Math.max(0, -Math.sin(danceStep)) * 0.06;
        glbNodes.legR.rotation.x = Math.max(0, -Math.sin(danceStep)) * 0.36;
      }
    }
  }

  _fireMayurFeatherVolley(run, count = 4, speedBase = 17.5) {
    const owner = run.owner;
    if (!owner || !owner.pos || !this.game || !this.game.scene3D || !this.game.scene3D.scene) return;
    const facing = owner.facing || 1;
    const move = run.definition || {};
    for (let i = 0; i < count; i++) {
      const fMesh = this.buildSharpFeatherProjectileMesh(1.08);
      const spreadY = ((i / Math.max(1, count - 1)) - 0.5) * 1.15;
      const startY = (owner.pos.y || 0) + 1.55 + spreadY * 0.45;
      const startX = owner.pos.x + facing * 0.72;
      fMesh.position.set(startX, startY, (i % 2 === 0 ? 0.16 : -0.16));
      if (fMesh.scale && typeof fMesh.scale.set === 'function') fMesh.scale.set(facing * 1.08, 1.08, 1.08);
      this.game.scene3D.scene.add(fMesh);
      this.game.scene3D.projectiles3D.push({
        mesh: fMesh,
        vel: new THREE.Vector3(facing * (speedBase + i * 1.1), spreadY * 0.85, 0),
        owner,
        damage: move.damage || 18,
        life: 1.45,
        hitRadius: 1.25,
        blockable: move.blockable !== false,
        color: i % 2 === 0 ? 0x10b981 : 0x38bdf8,
        isPeacockFeather: true,
        facing,
        reaction: move.reaction || 'mayur_feather_slice',
        hitLabel: move.impactLabel || 'MAYUR FEATHER SLASH!! 🦚🗡️'
      });
    }
    this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x + facing * 0.75, (owner.pos.y || 0) + 1.65, 0.22), 0x10b981, 22);
    this.game.scene3D.triggerShake(0.45);
  }

  createMayurHybridCharge(run) {
    const owner = run.owner;
    if (owner && typeof owner.sayBubble === 'function') {
      owner.sayBubble("AAJA MERE DO MAYUR!! 🦚✨", 1.25);
    }
    if (!run.peacockSoundPlayed && typeof window !== 'undefined' && window.soundEngine && typeof window.soundEngine.playMayurCall === 'function') {
      run.peacockSoundPlayed = true;
      window.soundEngine.playMayurCall();
    }
    run.hybridTransformed = false;
    run.volley2Fired = false;

    const group = new THREE.Group();
    const ox = owner && owner.pos ? owner.pos.x : 0;
    const oy = owner && owner.pos ? owner.pos.y : 0;
    group.position.set(ox, oy, 0);

    const peacockL = this.buildPeacockActorMesh(-1);
    const peacockR = this.buildPeacockActorMesh(1);
    peacockL.position.set(-0.25, 0.2, -0.55);
    peacockR.position.set(0.25, 0.2, -0.55);
    if (peacockL.scale && typeof peacockL.scale.setScalar === 'function') peacockL.scale.setScalar(0.15);
    if (peacockR.scale && typeof peacockR.scale.setScalar === 'function') peacockR.scale.setScalar(0.15);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.06, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    group.add(peacockL, peacockR, ring);
    group.userData = { peacockL, peacockR, ring };
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateMayurHybrid(run, delta, progress) {
    const owner = run.owner;
    if (!owner || !run.effect) return;
    const ox = owner.pos ? owner.pos.x : 0;
    const oy = owner.pos ? owner.pos.y : 0;
    const facing = owner.facing || 1;
    const { peacockL, peacockR, ring } = run.effect.userData || {};

    run.effect.position.set(ox, oy, 0);
    if (ring) {
      ring.rotation.z += delta * 5.8;
      ring.visible = !run.released;
    }

    if (!run.released) {
      const emergeT = Math.min(1, progress / 0.42);
      const easeEmerge = 1 - Math.pow(1 - emergeT, 2);
      if (peacockL) {
        peacockL.position.set(-facing * 0.45 - easeEmerge * 1.45, 0.04 + easeEmerge * 0.06, -0.78);
        if (peacockL.scale && peacockL.scale.setScalar) peacockL.scale.setScalar(0.35 + easeEmerge * 1.08);
        peacockL.rotation.y = Math.sin(run.elapsed * 3.4) * 0.22;
        this._animateDancingPeacock(peacockL, run.elapsed, -1);
      }
      if (peacockR) {
        peacockR.position.set(-facing * 0.45 + easeEmerge * 1.45, 0.04 + easeEmerge * 0.06, -0.78);
        if (peacockR.scale && peacockR.scale.setScalar) peacockR.scale.setScalar(0.35 + easeEmerge * 1.08);
        peacockR.rotation.y = -Math.sin(run.elapsed * 3.4) * 0.22;
        this._animateDancingPeacock(peacockR, run.elapsed, 1);
      }
      if (run.elapsed >= 1.15 && !run.hybridTransformed) {
        run.hybridTransformed = true;
        owner.malaHybridTimer = 6.5;
        if (typeof owner.sayBubble === 'function') {
          owner.sayBubble("HUMAN-PEACOCK HYBRID POWER!! 🦚⚡👑", 1.55);
        }
        if (this.game.scene3D) {
          const burstPos = new THREE.Vector3(ox, oy + 1.65, 0.2);
          this.game.scene3D.spawn3DHitSparks(burstPos, 0x10b981, 30);
          this.game.scene3D.spawn3DHitSparks(burstPos, 0xfacc15, 22);
          this.game.scene3D.spawnImpactFlash(burstPos, 0x0ea5e9, 'MAYUR HYBRID!! 🦚⚡');
          this.game.scene3D.triggerShake(0.45);
        }
        if (typeof window !== 'undefined' && window.soundEngine && typeof window.soundEngine.playMayurCall === 'function') {
          window.soundEngine.playMayurCall();
        }
      }
      if (Math.random() < delta * 22) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox + (Math.random() - 0.5) * 2.2, oy + 1.4 + Math.random() * 1.2, -0.2), Math.random() < 0.5 ? 0x10b981 : 0xfacc15, 2);
      }
      return;
    }

    const relT = Math.max(0, run.elapsed - run.sequence.charge);
    const keepScale = Math.max(0.95, 1.48 - relT * 0.18);
    if (peacockL) {
      if (peacockL.scale && peacockL.scale.setScalar) peacockL.scale.setScalar(keepScale);
      peacockL.rotation.y = Math.sin(run.elapsed * 3.8) * 0.25;
      this._animateDancingPeacock(peacockL, run.elapsed, -1);
    }
    if (peacockR) {
      if (peacockR.scale && peacockR.scale.setScalar) peacockR.scale.setScalar(keepScale);
      peacockR.rotation.y = -Math.sin(run.elapsed * 3.8) * 0.25;
      this._animateDancingPeacock(peacockR, run.elapsed, 1);
    }
    if (!run.volley2Fired && relT >= 0.28) {
      run.volley2Fired = true;
      this._fireMayurFeatherVolley(run, 4, 20.5);
    }
  }

  buildPandoraSpearProjectileMesh() {
    const grp = new THREE.Group();
    const BoxGeo = THREE.BoxGeometry || THREE.CylinderGeometry;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 1.55, 8), new THREE.MeshBasicMaterial({ color: 0x6b4423 }));
    shaft.rotation.z = -Math.PI * 0.5;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.20, 8), new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
    collar.rotation.z = -Math.PI * 0.5;
    collar.position.x = 0.68;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.62, 6), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    blade.rotation.z = -Math.PI * 0.5;
    blade.scale.set(1.0, 1.0, 0.35);
    blade.position.x = 1.02;
    const glow = new THREE.Mesh(
      new BoxGeo(1.95, 0.16, 0.16),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending })
    );
    glow.position.x = 0.35;
    grp.add(shaft, collar, blade, glow);
    return grp;
  }

  _fireEywaSpearVolley(run, count = 4, speedBase = 21.0) {
    const owner = run.owner;
    if (!owner || !owner.pos || !this.game || !this.game.scene3D || !this.game.scene3D.scene) return;
    const facing = owner.facing || 1;
    const move = run.definition || {};
    for (let i = 0; i < count; i++) {
      const sMesh = this.buildPandoraSpearProjectileMesh();
      const spreadY = ((i / Math.max(1, count - 1)) - 0.5) * 1.15;
      const startY = (owner.pos.y || 0) + 1.65 + spreadY * 0.45;
      const startX = owner.pos.x + facing * 0.85;
      sMesh.position.set(startX, startY, (i % 2 === 0 ? 0.18 : -0.18));
      if (sMesh.scale && typeof sMesh.scale.set === 'function') sMesh.scale.set(facing * 1.15, 1.15, 1.15);
      this.game.scene3D.scene.add(sMesh);
      this.game.scene3D.projectiles3D.push({
        mesh: sMesh,
        vel: new THREE.Vector3(facing * (speedBase + i * 1.4), spreadY * 0.72, 0),
        owner,
        damage: move.damage || 20,
        life: 1.45,
        hitRadius: 1.35,
        blockable: move.blockable !== false,
        color: 0x00e5ff,
        isEywaSpear: true,
        facing,
        reaction: move.reaction || 'navi_spear_impale',
        hitLabel: move.impactLabel || 'PANDORA SPEAR IMPALE!! 🔵🔱'
      });
    }
    this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(owner.pos.x + facing * 0.85, (owner.pos.y || 0) + 1.75, 0.22), 0x00e5ff, 26);
    this.game.scene3D.triggerShake(0.48);
  }

  createEywaSpearCharge(run) {
    const owner = run.owner;
    if (owner && typeof owner.sayBubble === 'function') {
      owner.sayBubble("EYWA GUIDES MY SPEAR!! 🔵🌿", 1.35);
    }
    run.volley2Fired = false;
    const group = new THREE.Group();
    const ox = owner && owner.pos ? owner.pos.x : 0;
    const oy = owner && owner.pos ? owner.pos.y : 0;
    group.position.set(ox, oy, 0);

    const eywaRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.065, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })
    );
    eywaRing.rotation.x = Math.PI / 2;
    eywaRing.position.y = 0.12;

    const spores = [];
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 8, 8),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xe0f2fe : 0x38bdf8, transparent: true, opacity: 0.90, blending: THREE.AdditiveBlending })
      );
      orb.position.set(Math.cos(ang) * 1.4, 0.7 + (i % 4) * 0.55, Math.sin(ang) * 1.2);
      orb.userData.ang = ang;
      orb.userData.baseY = 0.7 + (i % 4) * 0.55;
      group.add(orb);
      spores.push(orb);
    }
    group.add(eywaRing);
    group.userData = { eywaRing, spores };
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateEywaSpear(run, delta, progress) {
    const owner = run.owner;
    if (!owner || !run.effect) return;
    const ox = owner.pos ? owner.pos.x : 0;
    const oy = owner.pos ? owner.pos.y : 0;
    run.effect.position.set(ox, oy, 0);
    const { eywaRing, spores } = run.effect.userData || {};
    if (eywaRing) {
      eywaRing.rotation.z += delta * 6.5;
      if (eywaRing.scale && typeof eywaRing.scale.setScalar === 'function') eywaRing.scale.setScalar(0.85 + Math.sin(run.elapsed * 8.0) * 0.18);
    }
    if (spores) {
      spores.forEach((sp, idx) => {
        const a = sp.userData.ang + run.elapsed * (2.6 + (idx % 3) * 0.4);
        const r = 1.45 - Math.min(0.65, progress * 0.65);
        sp.position.set(Math.cos(a) * r, sp.userData.baseY + Math.sin(run.elapsed * 4.5 + idx) * 0.25, Math.sin(a) * r * 0.8);
      });
    }
    if (!run.released) {
      if (Math.random() < delta * 24) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(ox + (Math.random() - 0.5) * 2.0, oy + 1.2 + Math.random() * 1.4, 0.2), 0x00e5ff, 2);
      }
      return;
    }
    const relT = Math.max(0, run.elapsed - run.sequence.charge);
    if (!run.volley2Fired && relT >= 0.30) {
      run.volley2Fired = true;
      this._fireEywaSpearVolley(run, 3, 23.0);
    }
  }

  releaseEywaSpear(run) {
    const owner = run.owner;
    if (!owner) return;
    if (typeof owner.sayBubble === 'function') {
      owner.sayBubble("I SEE YOU!! PANDORA SPEAR BARRAGE!! 🔵🔱💥", 1.85);
    }
    if (typeof window !== 'undefined' && window.soundEngine && typeof window.soundEngine.playEywaSpearThrow === 'function') {
      window.soundEngine.playEywaSpearThrow();
    }
    this._fireEywaSpearVolley(run, 4, 20.5);
  }

  releaseMayurHybrid(run) {
    const owner = run.owner;
    if (!owner) return;
    owner.malaHybridTimer = Math.max(owner.malaHybridTimer || 0, 5.5);
    if (typeof owner.sayBubble === 'function') {
      owner.sayBubble("FLY!! SHARP MAYUR FEATHERS!! 🦚🗡️💥", 1.85);
    }
    if (typeof window !== 'undefined' && window.soundEngine && typeof window.soundEngine.playFeatherThrow === 'function') {
      window.soundEngine.playFeatherThrow();
    }
    this._fireMayurFeatherVolley(run, 5, 18.0);
  }

  createAmaterasuTarget(run) {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.06, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0x050208, transparent: true, opacity: 0.0 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.06;
    group.add(ring);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.04, 6, 36),
      new THREE.MeshBasicMaterial({ color: 0xff1a3c, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.08;
    group.add(halo);

    const cinders = new THREE.Group();
    const emberMats = [];
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * Math.PI * 2;
      const isBlackFlame = i % 3 !== 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isBlackFlame ? 0x040207 : 0xff1e3a,
        transparent: true,
        opacity: 0.0
      });
      emberMats.push(mat);
      const tongue = new THREE.Mesh(new THREE.ConeGeometry(isBlackFlame ? 0.14 : 0.06, isBlackFlame ? 0.72 : 0.35, 6), mat);
      tongue.position.set(Math.cos(angle) * 0.68, 0.35 + (i % 3) * 0.32, Math.sin(angle) * 0.42);
      cinders.add(tongue);
    }
    group.add(cinders);

    this.game.scene3D.scene.add(group);
    run.effect = group;
    run.effect.userData.ring = ring;
    run.effect.userData.halo = halo;
    run.effect.userData.cinders = cinders;
    run.effect.userData.emberMats = emberMats;
  }

  updateAmaterasuTarget(run, delta) {
    if (!run.effect) return;
    const targetX = run.opponent.pos.x;
    const targetY = run.opponent.pos.y + 1.25;
    const targetZ = 0.15;

    run.effect.position.set(targetX, run.opponent.pos.y, targetZ);
    const ringPulse = 0.94 + Math.sin(run.elapsed * 14) * 0.08;
    const eruptAlpha = run.released ? 1.0 : 0.0;

    if (run.effect.userData.ring) {
      run.effect.userData.ring.rotation.z += delta * 1.8;
      run.effect.userData.ring.scale.setScalar(ringPulse);
      if (run.effect.userData.ring.material) run.effect.userData.ring.material.opacity = 0.92 * eruptAlpha;
    }
    if (run.effect.userData.halo) {
      run.effect.userData.halo.rotation.z -= delta * 2.6;
      run.effect.userData.halo.scale.setScalar(ringPulse);
      if (run.effect.userData.halo.material) run.effect.userData.halo.material.opacity = 0.78 * eruptAlpha;
    }
    if (run.effect.userData.cinders) {
      run.effect.userData.cinders.rotation.y += delta * 3.4;
      const flameBob = 1.0 + Math.sin(run.elapsed * 20) * 0.16;
      run.effect.userData.cinders.scale.set(1, flameBob, 1);
    }
    if (run.effect.userData.emberMats) {
      run.effect.userData.emberMats.forEach(mat => { mat.opacity = 0.94 * eruptAlpha; });
    }

    // Spawn bright crimson Sharingan sparks around Itachi's eyes during charge, then dark soot/crimson sparks on target upon release
    const progress = Math.min(1, run.elapsed / (run.sequence.charge || 1));
    if (!run.released && progress > 0.35 && Math.random() < delta * 14) {
      const eyes = (run.owner.model && typeof run.owner.model.getEyeWorldPositions === 'function')
        ? run.owner.model.getEyeWorldPositions()
        : null;
      if (eyes && eyes.center) {
        this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(eyes.center.x, eyes.center.y, (eyes.center.z || 0.25) + 0.06), 0xff0a2e, 2);
      }
    } else if (run.released && Math.random() < delta * 14) {
      this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(targetX, targetY, 0.22), Math.random() < 0.6 ? 0x050208 : 0xff1a3c, 3);
    }
  }

  createUniversalCharge(run) {
    const move = run.definition;
    const color = new THREE.Color(move.auraColor || '#ffd43b');
    const group = new THREE.Group();
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshBasicMaterial({ color: color.getHex(), transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false }));
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.045, 8, 28), new THREE.MeshBasicMaterial({ color: color.getHex(), transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending }));
    const ringTwo = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.025, 6, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending }));
    ringTwo.rotation.x = Math.PI / 2;
    group.add(orb, inner, ring, ringTwo);

    const orbit = new THREE.Group();
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * Math.PI * 2;
      const mote = new THREE.Mesh(new THREE.SphereGeometry(0.04, 5, 4), new THREE.MeshBasicMaterial({ color: i % 2 ? color.getHex() : 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
      mote.position.set(Math.cos(angle) * (0.78 + (i % 3) * 0.12), Math.sin(angle) * 0.78, Math.sin(angle) * 0.25);
      orbit.add(mote);
    }
    group.add(orbit);
    group.userData.orb = orb; group.userData.inner = inner; group.userData.ring = ring; group.userData.ringTwo = ringTwo; group.userData.orbit = orbit;
    this.game.scene3D.scene.add(group);
    run.effect = group;
  }

  updateUniversalCharge(run, delta, progress) {
    const effect = run.effect;
    if (!effect) return;
    const position = typeof run.owner.getHandsCenter === 'function'
      ? run.owner.getHandsCenter()
      : new THREE.Vector3(
          (run.owner.pos ? run.owner.pos.x : 0) + ((run.owner.facing || 1) * 0.75),
          run.owner.pos ? run.owner.pos.y + 1.4 : 1.4,
          0.35
        );
    effect.position.copy(position);
    const pulse = 1 + Math.sin(run.elapsed * 18) * 0.08 + progress * 0.65;
    effect.scale.setScalar(run.released ? Math.max(0.05, pulse * (1 - (run.elapsed - run.sequence.charge) * 2.5)) : pulse);
    effect.userData.ring.rotation.z += delta * (2.4 + progress * 4);
    effect.userData.ringTwo.rotation.x += delta * 3.1;
    effect.userData.orbit.rotation.z -= delta * (3.4 + progress * 3);
    effect.userData.orb.material.opacity = 0.38 + progress * 0.42;
    if (!run.released && Math.random() < delta * 22) {
      this.game.scene3D.spawn3DHitSparks(effect.position.clone(), new THREE.Color(run.definition.auraColor || '#ffd43b').getHex(), 3);
    }
  }

  start(owner, opponent) {
    if (this.active || !owner || !opponent || owner.isDead) return false;
    const definition = owner.config.superMove || {};
    const meterCost = Math.max(1, definition.meterCost || 100);
    if (owner.superMeter < meterCost) return false;
    const timing = definition.cinematic || {};
    const sequence = { charge: 1.15, flight: 1.1, recovery: 0.7, zoom: 1.12, ...timing };
    this.active = { owner, opponent, definition, handler: this.handlers.get(definition.type), sequence, elapsed: 0, released: false };
    owner.superMeter = Math.max(0, owner.superMeter - meterCost); owner.state = 'super_charge'; owner.stateTimer = 0;
    owner.actionTime = 0; owner.vel.x = 0; owner.currentMove = null;

    // Pause only opponent attacks while the caster performs an ultimate (movement & physics stay normal!)
    this.pauseOpponentAttacks(opponent);
    if (opponent && typeof opponent.sayBubble === 'function' && !opponent.bubbleText) {
      const surpriseQuotes = [
        "BAAP RE! 😱",
        "HAYE RABBA! ⚡",
        "NANI?! 💥",
        "OH BHAI! 🛑",
        "WHAT POWER?! 🌪️"
      ];
      opponent.sayBubble(surpriseQuotes[Math.floor(Math.random() * surpriseQuotes.length)], 1.4);
    }

    // Clear input triggers
    if (typeof window !== 'undefined' && window.inputController) {
      if (window.inputController.p1) {
        const p1 = window.inputController.p1;
        p1.punch = false; p1.kick = false; p1.grab = false; p1.super = false;
        p1.up = false; p1.down = false; p1.left = false; p1.right = false; p1.block = false;
      }
      if (window.inputController.p2) {
        const p2 = window.inputController.p2;
        p2.punch = false; p2.kick = false; p2.grab = false; p2.super = false;
        p2.up = false; p2.down = false; p2.left = false; p2.right = false; p2.block = false;
      }
    }

    this.game.superCinematic.active = true; this.game.superCinematic.fighter = owner;
    this.game.superCinematic.timer = sequence.charge + sequence.flight + sequence.recovery;
    const banner = document.getElementById('superBanner');
    const title = document.getElementById('superMoveTitle');
    const shout = document.getElementById('superMoveShout');
    if (title) title.textContent = `⚡ ${definition.name || 'SUPER'} ⚡`;
    if (shout) shout.textContent = `"${definition.shout || ''}"`;
    if (banner) { banner.classList.remove('hidden'); setTimeout(() => banner.classList.add('hidden'), 1300); }

    const bars = document.getElementById('cinematicBars');
    if (bars) {
      bars.classList.remove('hidden');
      if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(() => bars.classList.add('active'));
      else bars.classList.add('active');
    }

    if (typeof window !== 'undefined' && window.soundEngine) {
      if (definition.type === 'kamehameha') window.soundEngine.playKamehamehaCharge();
      else if (definition.type === 'amaterasu') window.soundEngine.playAmaterasu();
      else if (definition.type === 'umang_goli' && typeof window.soundEngine.playUmangVati === 'function') window.soundEngine.playUmangVati();
      else if (definition.type === 'imposter_brahmin' && typeof window.soundEngine.playFuzanDomain === 'function') window.soundEngine.playFuzanDomain();
      else if (definition.type === 'activa_crash' && typeof window.soundEngine.playActivaRage === 'function') window.soundEngine.playActivaRage();
      else if (definition.type === 'fetta_cloud' && typeof window.soundEngine.playFettaShaker === 'function') window.soundEngine.playFettaShaker();
      else if (definition.type === 'mayur_hybrid' && typeof window.soundEngine.playMayurCall === 'function') {
        if (this.active && !this.active.peacockSoundPlayed) {
          this.active.peacockSoundPlayed = true;
          window.soundEngine.playMayurCall();
        }
      }
      else if (definition.type === 'navi_eywa_spear' && typeof window.soundEngine.playAvatarAwaken === 'function') window.soundEngine.playAvatarAwaken();
      else window.soundEngine.playSuperCharge();
    }
    this.game.scene3D.setSuperLighting(definition.auraColor || '#ffd43b', 1.8, owner.pos, owner);
    if (typeof owner.setEnergyLight === 'function') {
      owner.setEnergyLight(definition.auraColor || '#278cff', 2.4, { x: 0.58, y: 1.72, z: 0.85 });
    }
    if (this.active.handler && this.active.handler.start) {
      this.active.handler.start(this.active);
    } else {
      this.createUniversalCharge(this.active);
    }
    return true;
  }

  update(delta) {
    const run = this.active;
    if (!run) { this.game.scene3D.updateSuperLighting(delta); return; }
    if (!run.released && run.owner.state !== 'super_charge') { this.finish(true); return; }

    // Keep opponent's attacks paused while the ultimate attack runs
    this.pauseOpponentAttacks(run.opponent);

    // Continuously track opponent position during charge so released ultimates follow wherever the target moved
    if (!run.released && run.owner && run.opponent && run.opponent.pos && run.owner.pos) {
      const dx = run.opponent.pos.x - run.owner.pos.x;
      if (Math.abs(dx) > 0.12) run.owner.facing = dx >= 0 ? 1 : -1;
    }

    run.elapsed += delta;
    this.game.superCinematic.timer = Math.max(0, run.sequence.charge + run.sequence.flight + run.sequence.recovery - run.elapsed);
    const charge = Math.min(1, run.elapsed / run.sequence.charge);
    if (run.handler && run.handler.update) {
      run.handler.update(run, delta, charge);
    } else {
      this.updateUniversalCharge(run, delta, charge);
    }
    this.game.scene3D.setSuperLighting(run.definition.auraColor || '#ffd43b', 0.4 + charge * 1.8, run.owner.pos, run.owner);
    if (typeof run.owner.setEnergyLight === 'function') {
      run.owner.setEnergyLight(
        run.definition.auraColor || '#278cff',
        run.released ? 3.8 : (1.6 + charge * 2.4),
        { x: run.released ? 1.05 : 0.62, y: 1.75, z: 0.9 }
      );
    }
    if (!run.released && run.elapsed >= run.sequence.charge) {
      if (run.owner.isDead || ['hit','knockdown','swept_fall'].includes(run.owner.state)) { this.finish(true); return; }
      run.released = true; run.owner.state = 'super_attack'; run.owner.actionTime = 0;
      if (run.owner.model) run.owner.model.updateAnimation('super_attack', run.owner.facing, 0, 0, run.definition.type);
      if (run.handler && run.handler.update) run.handler.update(run, 0, 1);
      if (run.handler && run.handler.release) run.handler.release(run);
      else run.owner.executeSuperAttack(run.opponent);
    }
    if (run.elapsed >= run.sequence.charge + run.sequence.flight + run.sequence.recovery) this.finish(false);
    this.game.scene3D.updateSuperLighting(delta);
  }

  releaseAmaterasu(run) {
    const { definition: move, opponent, owner } = run;
    const distance = Math.abs(opponent.pos.x - owner.pos.x);
    if (distance > (move.range || 14.0)) return;
    const blocked = opponent.isBlocking;
    const dot = blocked ? null : {
      damage: move.tickDamage || 7, interval: move.tickInterval || 0.55,
      duration: move.duration || 3.6, initialDamage: move.damage || 22
    };
    opponent.takeDamage(blocked ? (move.blockDamage || 8) * 4 : (move.damage || 22), owner, false, false);
    if (!blocked && dot && !opponent.isDead) this.game.scene3D.applyBlackFlames(opponent, dot);
    if (this.game.scene3D) {
      this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(opponent.pos.x, opponent.pos.y + 1.25, 0.2), blocked ? 0x705080 : 0x050208, blocked ? 14 : 24);
      this.game.scene3D.spawnImpactFlash(new THREE.Vector3(opponent.pos.x, opponent.pos.y + 1.35, 0.2), blocked ? 0xff7a9d : 0x26081a, blocked ? 'FLAMES BLOCKED!' : 'AMATERASU!');
      this.game.scene3D.triggerShake(blocked ? 0.22 : 0.45);
    }
    if (window.soundEngine) blocked ? window.soundEngine.playBlock() : window.soundEngine.playSuperHit();
  }

  cameraState() {
    if (!this.active) return false;
    const projectile = (this.active.owner.scene3D && this.active.owner.scene3D.projectiles3D)
      ? this.active.owner.scene3D.projectiles3D.find(item => item.owner === this.active.owner)
      : null;
    return {
      active: true,
      owner: this.active.owner,
      opponent: this.active.opponent,
      projectile,
      phase: this.active.released ? 'release' : 'charge',
      zoom: this.active.sequence.zoom,
      elapsed: this.active.elapsed,
      chargeTime: this.active.sequence.charge
    };
  }

  finish(interrupted = false) {
    const run = this.active;
    if (!run) return;
    if (run.owner.state === 'super_attack' || run.owner.state === 'super_charge') {
      run.owner.state = 'super_recovery'; run.owner.stateTimer = 0.48; run.owner.actionTime = 0;
    }
    if (run.handler && run.handler.cleanup) {
      run.handler.cleanup(run, interrupted);
    } else {
      this.dispose(run.effect);
    }
    this.game.superCinematic.active = false; this.game.superCinematic.fighter = null;
    this.game.scene3D.setSuperLighting('#ffffff', 0, run.owner.pos);
    if (run.owner && typeof run.owner.setEnergyLight === 'function') {
      run.owner.setEnergyLight(null, 0);
    }
    const banner = document.getElementById('superBanner');
    if (banner) banner.classList.add('hidden');
    const bars = document.getElementById('cinematicBars');
    if (bars) {
      bars.classList.remove('active');
      setTimeout(() => bars.classList.add('hidden'), 320);
    }
    const opponent = run.opponent;
    const resolvePendingKO = !interrupted && opponent && opponent.pendingSuperKO && !opponent.isDead;
    if (opponent) {
      opponent.isAttackPausedBySuper = false;
      opponent.deferKOForSuper = false;
      opponent.pendingSuperKO = false;
    }
    const shouldThrowGun = !interrupted && !resolvePendingKO && opponent && !opponent.isDead && run.owner && !run.owner.isDead && run.definition && run.definition.type === 'skin_roulette';
    if (run.definition && run.definition.type === 'skin_roulette' && run.owner) {
      run.owner.ubhamRifleActive = false;
    }
    this.active = null;
    if (shouldThrowGun) {
      this.spawnThrownValorantGun(run);
    }
    if (resolvePendingKO && typeof opponent.die === 'function') {
      opponent.die();
    }
  }

  pauseOpponentAttacks(opponent) {
    if (!opponent) return;
    opponent.isAttackPausedBySuper = true;
    opponent.deferKOForSuper = true;
    opponent.bufferedAction = null;
    opponent.pendingMove = null;
    opponent.hasHitOpponent = false;
    if (typeof opponent.isAttackState === 'function' && opponent.isAttackState()) {
      opponent.state = 'idle';
      opponent.stateTimer = 0;
      opponent.actionTime = 0;
    }
  }
}

SuperAttackManager.registeredHandlers = new Map();
window.SuperAttackManager = SuperAttackManager;
