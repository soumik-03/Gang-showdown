/**
 * Data driven Super lifecycle. Register a handler per category/type rather
 * than adding ability-specific branches to the match controller.
 */
class SuperAttackManager {
  constructor(game) {
    this.game = game;
    this.active = null;
    this.handlers = new Map(SuperAttackManager.registeredHandlers);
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
  }

  static registerAbility(type, handler) { SuperAttackManager.registeredHandlers.set(type, handler); }
  register(type, handler) { this.handlers.set(type, handler); }

  dispose(object) {
    if (object) this.game.scene3D.disposeEffect(object);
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
    group.userData.core = core; group.userData.ring = ring; group.userData.ringTwo = ringTwo; group.userData.ringThree = ringThree; group.userData.sparks = sparks;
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
    coreCyl.rotation.z = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    glowCyl.rotation.z = coreCyl.rotation.z;
    coreCyl.position.x = dir * (span / 2);
    glowCyl.position.x = dir * (span / 2);
    beamGroup.add(coreCyl, glowCyl);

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
    group.userData.core = core; group.userData.ring = ring; group.userData.ringTwo = ringTwo; group.userData.sparks = sparks;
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

  createAmaterasuTarget(run) {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.035, 8, 32), new THREE.MeshBasicMaterial({ color: 0x9e344e, transparent: true, opacity: 0.74, blending: THREE.AdditiveBlending }));
    ring.rotation.x = Math.PI / 2; group.add(ring);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.022, 6, 36), new THREE.MeshBasicMaterial({ color: 0xff315f, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending }));
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 1.35;
    group.add(halo);
    const cinders = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const angle = i / 10 * Math.PI * 2;
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.025, 5, 4), new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0xffb13b : 0xff315f, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending }));
      ember.position.set(Math.cos(angle) * 0.9, 1.35 + Math.sin(angle) * 0.55, 0.12);
      cinders.add(ember);
    }
    group.add(cinders);
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.035, 8, 24), new THREE.MeshBasicMaterial({ color: 0xd73d55, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
    eye.position.set(0, 1.45, 0.3); group.add(eye);
    const rayOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.1, 1, 10),
      new THREE.MeshBasicMaterial({ color: 0x6b173d, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    const rayCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.035, 1, 8),
      new THREE.MeshBasicMaterial({ color: 0xff315f, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    group.add(rayOuter);
    group.add(rayCore);
    this.game.scene3D.scene.add(group); run.effect = group;
    run.effect.userData.eye = eye;
    run.effect.userData.rayOuter = rayOuter;
    run.effect.userData.rayCore = rayCore;
    run.effect.userData.halo = halo;
    run.effect.userData.cinders = cinders;
  }

  updateAmaterasuTarget(run, delta) {
    if (!run.effect) return;
    const targetX = run.opponent.pos.x;
    const targetY = run.opponent.pos.y + 1.35;
    const sourceX = run.owner.pos.x + run.owner.facing * 0.35;
    const sourceY = run.owner.pos.y + 2.15;
    run.effect.position.set(targetX, run.opponent.pos.y, 0.15);
    run.effect.children[0].rotation.z += delta * 1.1;
    run.effect.scale.setScalar(0.88 + Math.sin(run.elapsed * 12) * 0.06);
    run.effect.userData.halo.rotation.z -= delta * 1.8;
    run.effect.userData.cinders.rotation.z += delta * 2.4;
    run.effect.userData.eye.position.set(sourceX - targetX, sourceY - run.opponent.pos.y, 0.25);
    run.effect.userData.eye.rotation.z += delta * 1.3;
    const rayX = (sourceX - targetX) / 2;
    const rayY = (sourceY - run.opponent.pos.y + targetY - run.opponent.pos.y) / 2;
    const rayLength = Math.hypot(sourceX - targetX, sourceY - targetY);
    [run.effect.userData.rayOuter, run.effect.userData.rayCore].forEach(ray => {
      ray.position.set(rayX, rayY, 0.2);
      ray.scale.y = rayLength;
      ray.rotation.z = Math.atan2(targetX - sourceX, targetY - sourceY);
    });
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

    // Immediately freeze and lockout opponent - cannot fight or use any moves!
    if (opponent) {
      if (typeof opponent.stopMoving === 'function') opponent.stopMoving();
      if (opponent.vel) opponent.vel.x = 0;
      opponent.isBlocking = false;
      opponent.bufferedAction = null;
      opponent.pendingMove = null;
      if (opponent.state === 'walk' || opponent.state === 'crouch' || (typeof opponent.isAttackState === 'function' && opponent.isAttackState())) {
        opponent.state = 'idle';
        opponent.stateTimer = 0;
        opponent.actionTime = 0;
      }
      if (typeof opponent.sayBubble === 'function' && !opponent.bubbleText) {
        const surpriseQuotes = [
          "BAAP RE! 😱",
          "HAYE RABBA! ⚡",
          "NANI?! 💥",
          "OH BHAI! 🛑",
          "WHAT POWER?! 🌪️"
        ];
        opponent.sayBubble(surpriseQuotes[Math.floor(Math.random() * surpriseQuotes.length)], 1.4);
      }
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
      else window.soundEngine.playSuperCharge();
    }
    this.game.scene3D.setSuperLighting(definition.auraColor || '#ffd43b', 1.8, owner.pos);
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

    // Keep opponent completely locked out throughout the ultimate attack
    if (run.opponent) {
      if (typeof run.opponent.stopMoving === 'function') run.opponent.stopMoving();
      if (run.opponent.vel) run.opponent.vel.x = 0;
      run.opponent.isBlocking = false;
      run.opponent.bufferedAction = null;
      run.opponent.pendingMove = null;
      if (run.opponent.state === 'walk' || run.opponent.state === 'crouch' || (typeof run.opponent.isAttackState === 'function' && run.opponent.isAttackState())) {
        run.opponent.state = 'idle';
        run.opponent.stateTimer = 0;
        run.opponent.actionTime = 0;
      }
    }

    run.elapsed += delta;
    this.game.superCinematic.timer = Math.max(0, run.sequence.charge + run.sequence.flight + run.sequence.recovery - run.elapsed);
    const charge = Math.min(1, run.elapsed / run.sequence.charge);
    if (run.handler && run.handler.update) {
      run.handler.update(run, delta, charge);
    } else {
      this.updateUniversalCharge(run, delta, charge);
    }
    this.game.scene3D.setSuperLighting(run.definition.auraColor || '#ffd43b', 0.4 + charge * 1.8, run.owner.pos);
    if (!run.released && run.elapsed >= run.sequence.charge) {
      if (run.owner.isDead || ['hit','knockdown','swept_fall'].includes(run.owner.state)) { this.finish(true); return; }
      run.released = true; run.owner.state = 'super_attack'; run.owner.actionTime = 0;
      if (run.owner.model) run.owner.model.updateAnimation('super_attack', run.owner.facing, 0, 0, run.definition.type);
      if (run.handler && run.handler.release) run.handler.release(run);
      else run.owner.executeSuperAttack(run.opponent);
    }
    if (run.elapsed >= run.sequence.charge + run.sequence.flight + run.sequence.recovery) this.finish(false);
    this.game.scene3D.updateSuperLighting(delta);
  }

  releaseAmaterasu(run) {
    const { definition: move, opponent, owner } = run;
    const distance = Math.abs(opponent.pos.x - owner.pos.x);
    if (distance > (move.range || 8.5)) return;
    const blocked = opponent.isBlocking;
    const dot = blocked ? null : {
      damage: move.tickDamage || 7, interval: move.tickInterval || 0.55,
      duration: move.duration || 2.8, initialDamage: move.damage || 22
    };
    opponent.takeDamage(blocked ? (move.blockDamage || 8) * 4 : (move.damage || 22), owner, false, false);
    if (!blocked && dot && !opponent.isDead) this.game.scene3D.applyBlackFlames(opponent, dot);
    if (this.game.scene3D) {
      this.game.scene3D.spawn3DHitSparks(new THREE.Vector3(opponent.pos.x, opponent.pos.y + 1.25, 0.2), blocked ? 0x705080 : 0x27172e, blocked ? 18 : 30);
      this.game.scene3D.spawnImpactFlash(new THREE.Vector3(opponent.pos.x, opponent.pos.y + 1.35, 0.2), blocked ? 0xff7a9d : 0x5a183c, blocked ? 'FLAMES BLOCKED!' : 'AMATERASU!');
      this.game.scene3D.triggerShake(blocked ? 0.22 : 0.42);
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
    const banner = document.getElementById('superBanner');
    if (banner) banner.classList.add('hidden');
    const bars = document.getElementById('cinematicBars');
    if (bars) {
      bars.classList.remove('active');
      setTimeout(() => bars.classList.add('hidden'), 320);
    }
    this.active = null;
  }
}

SuperAttackManager.registeredHandlers = new Map();
window.SuperAttackManager = SuperAttackManager;
