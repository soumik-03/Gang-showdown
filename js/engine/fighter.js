/**
 * ===================================================================
 *  3D FIGHTER CONTROLLER & FIGHTKARO COMBAT LOGIC
 * ===================================================================
 *  - Full 3D humanoid model animation control
 *  - Airborne flying uppercut knockback physics & tumbling
 *  - Comic speech bubble dialogue system
 *  - Combo counters & Brink-of-Health Critical Rage mechanic
 *  - Post-fight victory dance & celebratory shouts
 * ===================================================================
 */

class Fighter3D {
  constructor(scene3D, config, startX, isPlayer1 = true) {
    this.scene3D = scene3D;
    this.config = config || {};
    this.name = config.name || 'Brawler';
    this.isPlayer1 = isPlayer1;

    // 3D Coordinates
    this.pos = { x: startX, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };

    // Movement & Physics
    this.speed = 5.2;
    this.jumpForce = 9.2;
    this.gravity = 24.0;
    this.isGrounded = true;
    this.facing = isPlayer1 ? 1 : -1;

    // Combat Stats
    const bs = config && config.bossStats;
    this.maxHealth = (bs && bs.maxHealth) || 220;
    this.health = this.maxHealth;
    this.damageMult = (bs && bs.damageMult) || 1.0;
    this.meterMult = (bs && bs.meterMult) || 1.0;
    this.superMeter = 0; // 0 to 100%
    this.isDead = false;
    this.isBlocking = false;
    this.isManualBlocking = false;
    this.isCrouching = false;
    this.comboHits = 0;
    this.comboTimer = 0;

    // Comeback / Rage mechanic flag
    this.rageTriggered = false;

    // State & Animation
    this.state = 'idle';
    this.stateTimer = 0;
    this.hasHitOpponent = false;
    this.actionTime = 0;
    this.currentMove = null;
    this.pendingMove = null;
    this.bufferedAction = null;
    this.bufferTimer = 0;
    this.lastCompletedAttack = null;
    this.comboChainTimer = 0;
    this.shilionPanicFlee = false;
    this.hitReactionType = 'hit_high';
    this.lastAirAction = null;
    this.lastAirActionTime = -1;
    this.susanooCounter = 0;
    this.susanooTimer = 0;
    this.drunkFrenzyTimer = 0;
    this.drunkMoveIndex = 0;
    this.drunkCooldown = 0;
    this.drunkQuoteTimer = 0;
    this.drunkSwagPhase = 0;
    this.dizzyTimer = 0;
    this.ubhamSkinId = null;
    this.ubhamSkinTimer = 0;
    this.ubhamRifleActive = false;
    this.nextRouletteSkin = null;
    this.ubhamVictoryWalking = false;
    this.ubhamPhotoTaken = false;
    this.ubhamPhotoFlashTimer = 0;
    this.shilionScootyActive = false;
    this.shilionDietCokeActive = false;
    this.raphShakerActive = false;
    this.raphBeatTimes = null;
    this.kabirHeartActive = false;
    this.fettaGooTimer = 0;
    this.fettaVomitTimer = 0;
    this.fettaVomitBurstCooldown = 0;
    this.fettaPendingVomit = false;
    this.blackDogForm = false;
    this.malaHybridTimer = 0;
    this.malaWhistleTimer = 0;
    this.malaNextBirdIn = 4.6;
    this.bellyCounterTriggered = false;
    this.isAttackPausedBySuper = false;
    this.deferKOForSuper = false;
    this.pendingSuperKO = false;

    // Comic Speech Bubble State
    this.bubbleText = '';
    this.bubbleTimer = 0;

    // 3D Humanoid Model Instance
    this.model = new HumanoidFighter3D(scene3D.scene, config, isPlayer1);

    // Pooled dynamic energy PointLight illuminating PBR skin, gi folds, and arena floor during charges/Ultimates
    const auraHex = (config.superMove && config.superMove.auraColor) || config.themeColor || '#278cff';
    this.energyLight = (typeof THREE !== 'undefined' && typeof THREE.PointLight === 'function')
      ? new THREE.PointLight(auraHex, 0, 8.5, 2)
      : null;
    this.energyLightTarget = 0;
    this.energyLightExternal = false;
    this.energyLightOffset = { x: 0.48, y: 1.75, z: 0.85 };
    if (this.energyLight && scene3D && scene3D.scene && typeof scene3D.scene.add === 'function') {
      scene3D.scene.add(this.energyLight);
    }

    this.updateModelTransform();
  }

  /**
   * Configures the fighter's pooled energy PointLight (0 intensity fades smoothly back out).
   */
  setEnergyLight(color, intensity = 0, offset = null) {
    if (!this.energyLight) return;
    if (color && this.energyLight.color && typeof this.energyLight.color.set === 'function') {
      this.energyLight.color.set(color);
    }
    this.energyLightTarget = Math.max(0, intensity);
    this.energyLightExternal = this.energyLightTarget > 0;
    if (offset) this.energyLightOffset = offset;
  }

  // --- COMIC SPEECH BUBBLE TRIGGER ---
  sayBubble(text, duration = 2.4) {
    this.bubbleText = text;
    this.bubbleTimer = duration;
  }

  // --- CONTROLS ---

  moveLeft() {
    if (this.canMove()) {
      this.vel.x = -this.speed;
      if (this.isGrounded) {
        this.state = this.facing === -1 ? 'walk_fwd' : 'walk_back';
      }
    }
  }

  moveRight() {
    if (this.canMove()) {
      this.vel.x = this.speed;
      if (this.isGrounded) {
        this.state = this.facing === 1 ? 'walk_fwd' : 'walk_back';
      }
    }
  }

  stopMoving() {
    if (this.canMove() && this.isGrounded) {
      this.vel.x = 0;
      this.state = 'idle';
    }
  }

  jump() {
    if (this.isGrounded && this.canMove()) {
      this.state = 'jump_prepare';
      this.stateTimer = 0.1;
      this.actionTime = 0;
      this.isCrouching = false;
      this.vel.x *= 0.55;
    }
  }

  crouch(isDown) {
    if (!this.isGrounded || this.isDead) return;
    this.isCrouching = isDown;
    if (isDown && this.canMove()) {
      this.state = 'crouch';
      this.vel.x = 0;
    } else if (!isDown && this.state === 'crouch') {
      this.state = 'idle';
    }
  }

  punch() {
    if (!this.canAttack()) { this.bufferAttack('punch'); return; }
    if (!this.isGrounded) return this.startAirAttack('air_punch');
    this.currentMove = this.pendingMove || null; this.pendingMove = null;
    if (this.currentMove && this.currentMove.moveType === 'sweep') return this.startSweep();
    this.actionTime = 0;

    if (this.isCrouching) {
      this.state = 'uppercut';
      this.stateTimer = 0.35;
      this.lastCompletedAttack = null;
      if (Math.random() < 0.4) this.sayBubble("UPPERCUT! 💥", 1.8);
    } else if (this.state === 'punch_2' || (this.lastCompletedAttack === 'punch_2' && this.comboChainTimer > 0)) {
      this.state = 'punch_3';
      this.stateTimer = 0.4;
      this.lastCompletedAttack = null;
    } else if (this.state === 'punch_1' || (this.lastCompletedAttack === 'punch_1' && this.comboChainTimer > 0)) {
      this.state = 'punch_2';
      this.stateTimer = 0.35;
      this.lastCompletedAttack = null;
    } else {
      this.state = 'punch_1';
      this.stateTimer = 0.28;
      this.lastCompletedAttack = null;
    }

    this.hasHitOpponent = false;
    if (this.config && this.config.id === 'itachi') {
      this.susanooCounter++;
      if (this.susanooTimer <= 0 && (this.state === 'punch_3' || this.state === 'uppercut' || this.susanooCounter % 3 === 0)) {
        this.susanooTimer = 5.0;
        if (typeof this.sayBubble === 'function') {
          this.sayBubble("SUSANOO! 🔥", 1.5);
        }
      }
    }
    if (window.soundEngine) window.soundEngine.playWhoosh();
  }

  kick() {
    if (!this.canAttack()) { this.bufferAttack('kick'); return; }
    if (!this.isGrounded) {
      const move = this.pendingMove; this.pendingMove = null;
      return this.startAirAttack(move && move.airType || 'air_kick', move);
    }
    this.currentMove = this.pendingMove || null; this.pendingMove = null;
    if (this.currentMove && this.currentMove.moveType === 'sweep') return this.startSweep();
    this.actionTime = 0;

    if (this.isCrouching) {
      this.state = 'kick_2';
      this.stateTimer = 0.4;
      if (Math.random() < 0.4) this.sayBubble("SWEEP! 🌪️", 1.8);
    } else if (
      this.config &&
      this.config.id === 'candymal' &&
      (this.state === 'walk_fwd' || this.state === 'kick_1' || (this.lastCompletedAttack === 'kick_1' && this.comboChainTimer > 0))
    ) {
      return this.startCannonballSlam();
    } else {
      this.state = 'kick_1';
      this.stateTimer = 0.36;
    }

    this.hasHitOpponent = false;
    if (window.soundEngine) window.soundEngine.playWhoosh();
  }

  startSweep() {
    this.state = 'sweep'; this.stateTimer = 0.72; this.actionTime = 0;
    this.hasHitOpponent = false; this.isCrouching = false;
    if (window.soundEngine) window.soundEngine.playWhoosh();
  }

  startAirAttack(state, move = null) {
    if (this.isGrounded || this.isDead) return;
    const now = performance.now() / 1000;
    if (this.lastAirAction && !state.includes('combo') && this.lastAirAction !== state && now - this.lastAirActionTime < 0.52) {
      state = state.includes('kick') ? 'air_combo_kick' : 'air_combo_punch';
    }
    this.lastAirAction = state; this.lastAirActionTime = now;
    this.state = state; this.currentMove = move; this.stateTimer = 0.48;
    this.actionTime = 0; this.hasHitOpponent = false;
    if (window.soundEngine) window.soundEngine.playWhoosh();
  }

  bufferAttack(action) {
    if (this.isAttackState()) { this.bufferedAction = action; this.bufferTimer = Math.max(0.24, this.stateTimer + 0.06); }
  }

  isAttackState() {
    return ['punch_1','punch_2','punch_3','uppercut','kick_1','kick_2','sweep','air_punch','air_kick','air_forward_kick','air_dive_kick','air_combo_kick','air_combo_punch','grab','grab_throw','belly_rebound','cannonball_slam','belly_pat_recovery','drunk_windmill','drunk_belly','drunk_flurry','drunk_spinkick','drunk_uppercut'].includes(this.state);
  }

  startBellyRebound() {
    this.state = 'belly_rebound';
    this.stateTimer = 0.88;
    this.actionTime = 0;
    this.hasHitOpponent = false;
    this.bellyCounterTriggered = false;
    this.isCrouching = false;
    this.vel.x *= 0.2;
    this.sayBubble("TAP TAP! BELLY READY! 🫃", 1.2);
    if (window.soundEngine) window.soundEngine.playWhoosh();
  }

  startCannonballSlam() {
    this.state = 'cannonball_slam';
    this.stateTimer = 0.95;
    this.actionTime = 0;
    this.hasHitOpponent = false;
    this.isCrouching = false;
    this.isGrounded = false;
    this.vel.y = 8.4;
    this.vel.x = this.facing * 7.2;
    this.lastCompletedAttack = null;
    this.sayBubble("CANNONBALL ROLL!! 🌀", 1.4);
    if (window.soundEngine) window.soundEngine.playJump();
  }

  resolveCannonballImpact(opponent) {
    this.hasHitOpponent = true;
    this.pos.y = 0;
    this.vel.y = 0;
    this.vel.x = 0;
    this.isGrounded = true;

    if (this.scene3D) {
      const impactPos = new THREE.Vector3(this.pos.x + this.facing * 0.4, 0.35, 0.2);
      this.scene3D.spawn3DHitSparks(impactPos, 0xffd32a, 28);
      this.scene3D.spawnImpactFlash(impactPos, 0xffa502, 'KABOOM!! SKADOOSH!');
      if (this.scene3D.spawnGroundDust) {
        this.scene3D.spawnGroundDust(this.pos.x, -1, 14);
        this.scene3D.spawnGroundDust(this.pos.x, 1, 14);
      }
      this.scene3D.triggerShake(0.75);
    }
    if (window.soundEngine) window.soundEngine.playSuperHit();

    if (opponent && !opponent.isDead && Math.abs(this.pos.x - opponent.pos.x) <= 2.85) {
      const blocked = opponent.isBlocking;
      const pushDir = opponent.pos.x >= this.pos.x ? 1 : -1;
      opponent.takeDamage(blocked ? 9 : 28, this, false, false, 'hit_heavy');
      if (!blocked && !opponent.isDead) {
        opponent.vel.x = pushDir * 5.8;
        opponent.vel.y = 6.2;
        opponent.isGrounded = false;
        opponent.isCrouching = false;
        opponent.state = 'knockdown';
        opponent.stateTimer = 0.85;
        opponent.actionTime = 0;
        opponent.dizzyTimer = 3.0;
        opponent.sayBubble("SKADOOSH'D!! 😵💫", 1.8);
      }
    }

    this.state = 'belly_pat_recovery';
    this.stateTimer = 0.56;
    this.actionTime = 0;
    this.sayBubble("SKADOOSH!! 😌🫃", 1.5);
  }

  startDrunkFrenzy(duration = 12.0) {
    this.drunkFrenzyTimer = Math.max(0.5, duration);
    this.drunkMoveIndex = 0;
    this.drunkCooldown = 0.08;
    this.drunkQuoteTimer = 0.5;
    this.drunkSwagPhase = 0;
    this.sayBubble("HIC!! UMANG KHA LIYA!! 🌿😵‍💫", 2.2);
  }

  triggerNextDrunkMove(opponent = null) {
    const cycle = [
      { state: 'drunk_windmill', timer: 0.44, lunge: 4.8 },
      { state: 'drunk_belly', timer: 0.36, lunge: 5.5 },
      { state: 'drunk_flurry', timer: 0.42, lunge: 4.6 },
      { state: 'drunk_spinkick', timer: 0.46, lunge: 5.2 },
      { state: 'drunk_uppercut', timer: 0.40, lunge: 4.2 }
    ];
    if (opponent && opponent.pos && Math.abs(opponent.pos.x - this.pos.x) > 0.12) {
      this.facing = opponent.pos.x >= this.pos.x ? 1 : -1;
    }
    const move = cycle[this.drunkMoveIndex % cycle.length];
    this.drunkMoveIndex++;
    this.state = move.state;
    this.stateTimer = move.timer;
    this.actionTime = 0;
    this.hasHitOpponent = false;
    this.isCrouching = false;
    this.vel.x = this.facing * move.lunge;
    if (window.soundEngine) window.soundEngine.playWhoosh();
  }

  grab() {
    if (!this.canAttack()) { this.bufferAttack('grab'); return; }
    if (this.config && this.config.id === 'candymal' && this.isGrounded) {
      return this.startBellyRebound();
    }
    this.state = 'grab';
    this.stateTimer = 0.42;
    this.actionTime = 0;
    this.hasHitOpponent = false;
    if (window.soundEngine) window.soundEngine.playWhoosh();
  }

  triggerSuper() {
    if (this.superMeter < 100 || !this.canAttack() || this.isDead) return;
    if (window.gameInstance) window.gameInstance.triggerSuperCinematic(this);
  }

  callSmallBirdAssist(opponent) {
    if (!this.scene3D || typeof this.scene3D.spawnSmallBirdSwarm !== 'function') return false;
    this.malaWhistleTimer = 0.65;
    this.vel.x = 0;
    if (opponent && opponent.pos) {
      this.facing = opponent.pos.x >= this.pos.x ? 1 : -1;
    }
    const lines = [
      "*FWEET-TWEEET!* 😗🐦 TINY BIRDS ATTACK!!",
      "*WHISTLE!* 🐦💨 CHOTA PANCHI SQUAD, PECK HIM!!",
      "AJA MERE CHOTE KABOOTARS!! *TWEET!* 🦜⚡"
    ];
    const line = lines[Math.floor(Math.random() * lines.length)];
    if (typeof this.sayBubble === 'function') this.sayBubble(line, 1.85);
    if (typeof window !== 'undefined' && window.soundEngine && typeof window.soundEngine.playBirdWhistle === 'function') {
      window.soundEngine.playBirdWhistle();
    }
    this.scene3D.spawnSmallBirdSwarm(this, opponent);
    return true;
  }

  getHandsCenter() {
    const joints = this.model && this.model.joints;
    const leftElbow = joints && joints.leftElbow;
    const rightElbow = joints && joints.rightElbow;
    if (leftElbow && rightElbow && leftElbow.localToWorld && rightElbow.localToWorld) {
      const left = leftElbow.localToWorld(new THREE.Vector3(0, -0.52, 0.02));
      const right = rightElbow.localToWorld(new THREE.Vector3(0, -0.52, 0.02));
      return new THREE.Vector3((left.x + right.x) / 2, (left.y + right.y) / 2, (left.z + right.z) / 2);
    }
    return new THREE.Vector3(this.pos.x + this.facing * 0.75, this.pos.y + 1.4, 0.35);
  }

  executeSuperAttack(opponent) {
    const s = this.config.superMove;
    if (s.type === 'amaterasu' || s.type === 'gps_drop' || s.type === 'spicy_slam' || s.type === 'imposter_brahmin' || s.type === 'screenshot_flash' || s.type === 'skin_roulette' || s.type === 'activa_crash' || s.type === 'fetta_cloud' || s.type === 'love_nuke' || s.type === 'mayur_hybrid') return;
    const isMegaBlaster = s.type === 'mega_blaster';
    const isCyberPopup = s.type === 'cyber_popup';
    const blasterMuzzle = isMegaBlaster && this.model && typeof this.model.getBlasterMuzzleWorld === 'function'
      ? this.model.getBlasterMuzzleWorld() : null;
    const handOrigin = blasterMuzzle || this.getHandsCenter();
    const spawnX = handOrigin.x;
    const spawnY = handOrigin.y;
    const beam = s.type === 'kamehameha' || isMegaBlaster;
    const beamLength = isMegaBlaster ? 5.6 : (beam ? 5.2 : 0);
    const projectile = new THREE.Group();
    const aura = new THREE.Color(s.auraColor || '#ffd43b');
    if (isCyberPopup) {
      const popupGeoCtor = THREE.BoxGeometry || THREE.CylinderGeometry;
      const messages = ['404 BRAIN NOT FOUND!', 'ACCEPT 9,999 COOKIES!', 'UPDATING 99%...'];
      const colors = [0x00f2fe, 0x3742fa, 0xff4757];
      for (let i = 0; i < 3; i++) {
        let cardMat;
        if (typeof document !== 'undefined' && document.createElement && typeof THREE.CanvasTexture === 'function') {
          const canvas = document.createElement('canvas');
          canvas.width = 256; canvas.height = 160;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#dfe4ea'; ctx.fillRect(0, 0, 256, 160);
          ctx.fillStyle = i === 0 ? '#0c2461' : (i === 1 ? '#3742fa' : '#eb2f06');
          ctx.fillRect(0, 0, 256, 36);
          ctx.fillStyle = '#ffffff'; ctx.font = 'bold 18px monospace';
          ctx.fillText('SYSTEM ALERT  [X]', 12, 24);
          ctx.fillStyle = '#1e272e'; ctx.font = 'bold 17px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(messages[i], 128, 92);
          ctx.fillStyle = '#00a8ff'; ctx.fillRect(88, 114, 80, 28);
          ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif';
          ctx.fillText('OK :(', 128, 134);
          cardMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas) });
        } else {
          cardMat = new THREE.MeshBasicMaterial({ color: colors[i] });
        }
        const card = new THREE.Mesh(new popupGeoCtor(1.05, 0.68, 0.08), cardMat);
        card.position.set((i - 1) * 0.28, (i === 1 ? 0.32 : -0.18), (i - 1) * 0.25);
        card.rotation.z = (i - 1) * 0.22;
        projectile.add(card);
      }
      const spinRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.055, 8, 28), new THREE.MeshBasicMaterial({ color: 0x00f2fe, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
      projectile.add(spinRing);
    } else if (s.type === 'projectile_swarm') {
      projectile.add(new THREE.Mesh(new THREE.SphereGeometry(0.7, 20, 16), new THREE.MeshBasicMaterial({ color: aura, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 8, 28), new THREE.MeshBasicMaterial({ color: 0x7df9ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
      ring.rotation.x = 0.75; projectile.add(ring);
    } else if (s.type === 'ground_slam') {
      const wave = new THREE.Mesh(new THREE.SphereGeometry(0.9, 18, 12), new THREE.MeshBasicMaterial({ color: aura, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false }));
      wave.scale.set(1.25, 0.22, 0.65); projectile.add(wave);
    } else {
      const colors = isMegaBlaster
        ? [0xff2e93, 0x00f2fe, 0xffffff]
        : (beam ? [0x006dff, 0x00aaff, 0xe9fcff] : [aura.getHex()]);
      colors.forEach((color, index) => {
        const radius = isMegaBlaster
          ? [0.85, 0.54, 0.26][index]
          : (beam ? [0.72, 0.46, 0.22][index] : 0.45);
        const geometry = beam ? new THREE.CylinderGeometry(radius * 0.82, radius, beamLength, 24, 1, true) : new THREE.SphereGeometry(radius, 18, 14);
        const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: index === 0 ? 0.72 : 0.96, blending: THREE.AdditiveBlending, depthWrite: false });
        const layer = new THREE.Mesh(geometry, material);
        if (beam) {
          layer.rotation.z = this.facing === 1 ? -Math.PI / 2 : Math.PI / 2;
          layer.position.x = this.facing * (beamLength / 2);
        }
        projectile.add(layer);
      });
    }
    projectile.position.set(spawnX, spawnY, handOrigin.z);
    this.scene3D.scene.add(projectile);
    const speed = s.speed || 18;
    const projectileLife = s.range ? Math.min(s.duration || 1.15, s.range / speed) : (s.duration || 1.15);
    this.scene3D.projectiles3D.push({ mesh: projectile, vel: new THREE.Vector3(this.facing * speed, 0, 0), owner: this,
      damage: s.damage || 78, life: projectileLife, hitRadius: beam ? (s.width || 1.25) : (isCyberPopup ? 1.5 : (s.type === 'ground_slam' ? 1.6 : 1.25)),
      blockable: s.blockable !== false, color: new THREE.Color(s.auraColor || '#45aaff').getHex(),
      spin: isCyberPopup ? 6.5 : 0,
      collisionOffset: beam ? new THREE.Vector3(this.facing * beamLength / 2, 0, 0) : null,
      isBeam: beam, beamLength, beamOriginX: this.pos.x + this.facing * 0.25, facing: this.facing,
      reaction: s.reaction || 'solar_launch', hitLabel: s.impactLabel || (beam ? 'KAMEHAMEHA!' : 'SUPER HIT!') });
    this.scene3D.spawn3DHitSparks(new THREE.Vector3(spawnX, s.type === 'ground_slam' ? 0.28 : spawnY, handOrigin.z), isMegaBlaster ? 0xff47a3 : (beam ? 0x52dfff : aura.getHex()), beam ? 36 : 25);
    this.scene3D.triggerShake(isMegaBlaster ? 0.85 : (beam ? 0.75 : 0.5));
  }

  applySuperReaction(attacker, reaction) {
    const pushDir = attacker ? (this.pos.x >= attacker.pos.x ? 1 : -1) : -this.facing;
    const launchProfiles = {
      mega_blast: { vx: 12.5, vy: 7.4, timer: 1.25, bubble: 'WHOAAA!! 🚀💥' },
      cyber_glitch: { vx: 7.8, vy: 6.2, timer: 1.05, bubble: 'MY RAM IS FULL!! 💻💀' },
      gps_bounce: { vx: 6.8, vy: 9.6, timer: 1.15, bubble: 'WRONG TURN!! 📍😵' },
      spicy_launch: { vx: 9.2, vy: 9.0, timer: 1.2, bubble: 'TOO SPICY!! 🌶️😭' },
      sugar_crash: { vx: 11.2, vy: 8.8, timer: 1.2, bubble: 'TOO SWEET!! 🍭💥' },
      drunk_tumble: { vx: 7.4, vy: 5.2, timer: 0.75, bubble: 'BHANG EFFECT?! 🌿😵' },
      brahmin_expose: { vx: 10.2, vy: 9.4, timer: 1.22, bubble: 'IMPOSTER CAUGHT!! 🚨🕉️' },
      screenshot_launch: { vx: 10.6, vy: 8.6, timer: 1.15, bubble: 'CAUGHT IN 4K!! 📸😭' },
      roulette_reaver: { vx: 5.8, vy: 8.8, timer: 1.22, bubble: 'REAVER VORTEX!! 💜👻' },
      roulette_kuronami: { vx: 5.4, vy: 9.4, timer: 1.24, bubble: 'CAUGHT IN KURONAMI!! ⛈️⚡' },
      roulette_blackthorn: { vx: 5.2, vy: 9.0, timer: 1.22, bubble: 'BLACKTHORN PIERCE!! 🌹🩸' },
      roulette_mystbloom: { vx: 5.2, vy: 9.2, timer: 1.22, bubble: 'MYSTBLOOM LOTUS!! 🌸✨' },
      roulette_ayakashi: { vx: 5.8, vy: 9.0, timer: 1.24, bubble: 'AYAKASHI CURSE!! 🦊🌕' },
      roulette_ora: { vx: 5.6, vy: 9.2, timer: 1.22, bubble: 'ORA BASS DROP!! 🎧🔊' },
      roulette_dolmir: { vx: 5.6, vy: 9.0, timer: 1.24, bubble: 'DOLMIR SMASHED!! 🪨💜' },
      roulette_champions: { vx: 6.0, vy: 9.2, timer: 1.25, bubble: 'CHAMPIONS 2025 DIFF!! 🏆✨' },
      roulette_blast: { vx: 5.6, vy: 8.8, timer: 1.20, bubble: 'SKIN DIFFED!! 🔫😭' },
      activa_dog_crash: { vx: 9.8, vy: 9.4, timer: 1.25, bubble: 'WOOF CRASHED!! 🐕💥🛵' },
      love_nuke_blast: { vx: 11.4, vy: 10.6, timer: 1.35, bubble: 'DIL SE NUKE HO GAYA!! ❤️☢️😭' },
      mayur_feather_slice: { vx: 10.4, vy: 8.8, timer: 1.26, bubble: 'MAYUR FEATHERS SLICED ME!! 🦚🗡️😭' },
      navi_spear_impale: { vx: 11.2, vy: 9.8, timer: 1.32, bubble: 'EYWA SPEAR IMPALED ME!! 🔵🔱😭' },
      solar_launch: { vx: 8.5, vy: 5.4, timer: 0.95, bubble: '' }
    };
    if (reaction === 'fetta_soak') {
      this.vel.x = 0;
      this.vel.y = 0;
      this.pos.y = 0;
      this.isGrounded = true;
      this.isCrouching = false;
      this.fettaGooTimer = 3.0;
      this.fettaVomitTimer = 0;
      this.fettaVomitBurstCooldown = 0;
      this.fettaPendingVomit = true;
      this.state = 'fetta_goo';
      this.stateTimer = 0;
      this.actionTime = 0;
      if (!this.isDead && typeof this.sayBubble === 'function') {
        this.sayBubble('UGH!! COVERED IN WHITE GOO!! ☁️🥛😵', 2.85);
      }
      return;
    }
    const profile = launchProfiles[reaction];
    if (!profile) return;
    this.vel.x = pushDir * profile.vx;
    this.vel.y = profile.vy;
    this.isGrounded = false;
    this.isCrouching = false;
    this.state = 'knockdown';
    this.stateTimer = this.isDead ? 999 : profile.timer;
    this.actionTime = 0;
    if (profile.bubble && !this.isDead && typeof this.sayBubble === 'function') {
      this.sayBubble(profile.bubble, 1.8);
    }
  }

  canMove() {
    if (this.pendingSuperKO || this.fettaGooTimer > 0 || this.fettaVomitTimer > 0 || this.shilionPanicFlee) return false;
    return !['intro','jump_prepare','landing_recovery','swept_fall','swept_ground','getup','block','low_block','punch_1','punch_2','punch_3','uppercut','kick_1','kick_2','sweep','air_punch','air_kick','air_forward_kick','air_dive_kick','air_combo_kick','air_combo_punch','grab','belly_rebound','cannonball_slam','belly_pat_recovery','hit','knockdown','fetta_goo','fetta_vomit','raph_defeat_slump','raph_look_kabir','kabir_walk_slow','kabir_comfort','kabir_ignite','fuzan_defeat_slump','fuzan_avatar_awaken','super_charge','super_attack','super_recovery','victory_dance','drunk_windmill','drunk_belly','drunk_flurry','drunk_spinkick','drunk_uppercut'].includes(this.state) && !this.isDead;
  }

  canAttack() {
    if (this.isAttackPausedBySuper || this.pendingSuperKO || this.fettaGooTimer > 0 || this.fettaVomitTimer > 0 || this.shilionPanicFlee) return false;
    return !this.isAttackState() && !['intro','jump_prepare','landing_recovery','swept_fall','swept_ground','getup','block','low_block','hit','knockdown','fetta_goo','fetta_vomit','raph_defeat_slump','raph_look_kabir','kabir_walk_slow','kabir_comfort','kabir_ignite','fuzan_defeat_slump','fuzan_avatar_awaken','super_charge','super_attack','super_recovery','victory_dance'].includes(this.state) && !this.isDead;
  }

  // --- AIRBORNE FLYING LAUNCH (FIGHTKARO UPPERCUT PHYSICS) ---
  launchAirborne(facingDir) {
    this.state = 'knockdown';
    this.stateTimer = 0.95;
    this.vel.y = 10.5; // High vertical launch
    this.vel.x = -facingDir * 6.5; // Flying backward across the arena
    this.isGrounded = false;
    if (this.scene3D) this.scene3D.triggerShake(0.65);
    if (Math.random() < 0.5) this.sayBubble("AAARGH! 💥", 1.8);
  }

  // --- DAMAGE & IMPACT ---
  takeDamage(amount, attacker, isSuper = false, isUppercut = false, hitType = 'hit_high') {
    if (this.isDead) return;
    // Ultimate Super Armor: ongoing ultimates cannot be interrupted or cancelled by normal hits or projectiles
    if ((this.state === 'super_charge' || this.state === 'super_attack') && !isSuper) return;

    // Candy MAL's The Thundering Belly Rebound: absorbs 100% incoming impact and springs attacker back!
    if (this.state === 'belly_rebound' && !isSuper && this.actionTime >= 0.14 && this.actionTime <= 0.72) {
      this.bellyCounterTriggered = true;
      this.hasHitOpponent = true;
      this.superMeter = Math.min(100, this.superMeter + 18);
      this.sayBubble("BOIING!! 🥁🫃", 1.5);
      if (window.soundEngine && typeof window.soundEngine.playBoing === 'function') window.soundEngine.playBoing();
      const bellyPos = new THREE.Vector3(this.pos.x + this.facing * 0.45, this.pos.y + 1.25, 0.25);
      if (this.scene3D) {
        this.scene3D.spawn3DHitSparks(bellyPos, 0xffd32a, 24);
        this.scene3D.spawnImpactFlash(bellyPos, 0xffa502, 'BOIING!!');
        if (this.scene3D.spawnGroundDust) this.scene3D.spawnGroundDust(this.pos.x, this.facing, 10);
        this.scene3D.triggerShake(0.45);
      }
      if (attacker && !attacker.isDead && attacker !== this && Math.abs(this.pos.x - attacker.pos.x) <= 3.6) {
        const reboundDir = attacker.pos.x >= this.pos.x ? 1 : -1;
        attacker.takeDamage(24, this, false, false, 'hit_heavy');
        if (!attacker.isDead) {
          attacker.vel.x = reboundDir * 10.2;
          attacker.vel.y = 6.8;
          attacker.isGrounded = false;
          attacker.isCrouching = false;
          attacker.state = 'knockdown';
          attacker.stateTimer = 0.85;
          attacker.actionTime = 0;
          attacker.sayBubble("BOINGED AWAY!! 💫", 1.6);
        }
      }
      return;
    }

    if (this.isBlocking && !isSuper) {
      this.health = Math.max(0, this.health - (amount * 0.25));
      this.superMeter = Math.min(100, this.superMeter + 8);
      this.state = this.isCrouching ? 'low_block' : 'block';
      this.stateTimer = 0.18; this.actionTime = 0;
      this.vel.x = -this.facing * 0.35;
      if (this.scene3D) {
        this.scene3D.spawn3DHitSparks(new THREE.Vector3(this.pos.x, this.pos.y + 1.4, 0), 0x00d2d3, 10);
      }
      if (window.soundEngine) window.soundEngine.playBlock();
      this.handleZeroHealth();
      return;
    }

    this.health = Math.max(0, this.health - amount);
    // While in Umang Vati drunken overdrive, shrug through light normal hits without breaking combos
    if (this.drunkFrenzyTimer > 0 && !isSuper && !isUppercut && amount <= 25) {
      if (attacker) {
        attacker.superMeter = Math.min(100, attacker.superMeter + 10);
        attacker.comboHits++;
        attacker.comboTimer = 75;
      }
      this.handleZeroHealth();
      return;
    }
    this.hitReactionType = hitType || 'hit_high';
    this.actionTime = 0;

    // Uppercuts launch opponent high into the air!
    if (isUppercut) {
      this.launchAirborne(attacker.facing);
    } else {
      const isHeavyKnockdown = amount > 25;
      const isHeavyHit = !isHeavyKnockdown && this.hitReactionType === 'hit_heavy';
      this.state = isHeavyKnockdown ? 'knockdown' : 'hit';
      this.stateTimer = isHeavyKnockdown ? 0.65 : (isHeavyHit ? 0.36 : (this.hitReactionType === 'hit_body' ? 0.31 : 0.28));
      this.vel.x = -this.facing * (isHeavyKnockdown ? 5.5 : (isHeavyHit ? 4.2 : (this.hitReactionType === 'hit_body' ? 1.8 : 2.5)));
    }

    // Super Meter Gain
    this.superMeter = Math.min(100, this.superMeter + Math.round(16 * (this.meterMult || 1)));
    if (attacker) {
      attacker.superMeter = Math.min(100, attacker.superMeter + Math.round(14 * (attacker.meterMult || 1)));
      attacker.comboHits++;
      attacker.comboTimer = 75;
    }

    // BRINK OF HEALTH / CRITICAL RAGE COMEBACK:
    if (!this.rageTriggered && this.health <= (this.maxHealth * 0.38) && this.health > 0) {
      this.rageTriggered = true;
      this.superMeter = 100;
      this.sayBubble("SHAKTI OVERLOAD!! ⚡⚡", 2.5);
      if (this.scene3D) {
        this.scene3D.triggerShake(0.5);
        this.scene3D.spawn3DHitSparks(new THREE.Vector3(this.pos.x, this.pos.y + 1.2, 0), 0xff3838, 25);
      }
      if (window.soundEngine) window.soundEngine.playSuperCharge();
    }

    this.handleZeroHealth();
  }

  /**
   * Resolves zero-HP KO immediately unless an enemy ultimate attack is active,
   * in which case KO waits until the ultimate sequence completes.
   */
  handleZeroHealth() {
    if (this.health > 0) return;
    if (this.deferKOForSuper) {
      this.pendingSuperKO = true;
      return;
    }
    this.die();
  }

  die() {
    this.pendingSuperKO = false;
    this.deferKOForSuper = false;
    this.health = 0;
    this.isDead = true;
    this.susanooTimer = 0;
    this.drunkFrenzyTimer = 0;
    this.dizzyTimer = 0;
    this.fettaGooTimer = 0;
    this.fettaVomitTimer = 0;
    this.fettaPendingVomit = false;
    this.state = 'knockdown';
    this.stateTimer = 999;
    const isRaphKO = !!(this.config && this.config.id === 'raph');
    this.sayBubble(isRaphKO ? "MERA PROTEIN... KHATAM!! FETTA CLOUD RELEASE!! ☁️🥛💀" : "GROUT BHARDIYA... 😵", 3.0);
    if (window.soundEngine) window.soundEngine.playKOBell();
    if (this.scene3D) this.scene3D.triggerShake(0.85);
    if (window.gameInstance) window.gameInstance.onFighterKilled(this);
    else if (isRaphKO && this.scene3D && typeof this.scene3D.spawnFettaCloudAndRain === 'function') {
      this.scene3D.spawnFettaCloudAndRain(this.pos.x, 3.0, 1.3);
    }
  }

  update(opponent, delta) {
    if (this.susanooTimer > 0 && !this.isDead) {
      this.susanooTimer = Math.max(0, this.susanooTimer - delta);
    }
    if (this.dizzyTimer > 0 && !this.isDead) {
      this.dizzyTimer = Math.max(0, this.dizzyTimer - delta);
      if (this.isGrounded && this.canMove()) {
        this.vel.x *= 0.65;
      }
    }
    if (!this.isDead && this.fettaGooTimer > 0) {
      this.fettaGooTimer = Math.max(0, this.fettaGooTimer - delta);
      this.state = 'fetta_goo';
      this.stateTimer = 0;
      this.vel.x *= 0.5;
      if (this.fettaGooTimer === 0 && this.fettaPendingVomit) {
        this.fettaPendingVomit = false;
        this.fettaVomitTimer = 3.0;
        this.fettaVomitBurstCooldown = 0;
        this.state = 'fetta_vomit';
        this.actionTime = 0;
        this.sayBubble("BLEEEH!! HEAD SPINNING!! 🤢🌀🤮", 2.95);
        if (this.scene3D) {
          this.scene3D.spawn3DHitSparks(new THREE.Vector3(this.pos.x, this.pos.y + 1.45, 0.25), 0xffffff, 28);
          this.scene3D.spawnImpactFlash(new THREE.Vector3(this.pos.x, this.pos.y + 1.85, 0.25), 0x84cc16, 'DIZZY NAUSEA!! 🤢🌀');
        }
        if (typeof window !== 'undefined' && window.soundEngine && typeof window.soundEngine.playComicVomit === 'function') {
          window.soundEngine.playComicVomit();
        }
      }
    } else if (!this.isDead && this.fettaVomitTimer > 0) {
      this.fettaVomitTimer = Math.max(0, this.fettaVomitTimer - delta);
      this.state = 'fetta_vomit';
      this.stateTimer = 0;
      this.vel.x *= 0.5;
      this.fettaVomitBurstCooldown -= delta;
      if (this.fettaVomitBurstCooldown <= 0) {
        this.fettaVomitBurstCooldown = 0.24;
        if (this.scene3D) {
          this.scene3D.spawn3DHitSparks(new THREE.Vector3(this.pos.x + this.facing * 0.35, this.pos.y + 1.45, 0.26), 0x84cc16, 4);
        }
      }
      if (this.fettaVomitTimer === 0 && !this.pendingSuperKO) {
        this.state = 'idle';
        this.actionTime = 0;
      }
    }
    if (this.drunkFrenzyTimer > 0 && !this.isDead) {
      this.drunkFrenzyTimer = Math.max(0, this.drunkFrenzyTimer - delta);
      this.drunkSwagPhase += delta;
      if (this.drunkFrenzyTimer === 0) {
        this.sayBubble("Whew... bhaang utar gayi 😅", 1.8);
      } else {
        this.drunkQuoteTimer -= delta;
        if (this.drunkQuoteTimer <= 0) {
          this.drunkQuoteTimer = 2.3;
          const drunkQuotes = ["HIC! 😵‍💫🌿", "SAB GOL GOL GHUM RAHA HAI! 🌀", "BHANG POWER!! 💥", "WAIT... DO-DO DIKH RAHE HAIN! 🤪"];
          this.sayBubble(drunkQuotes[this.drunkMoveIndex % drunkQuotes.length], 1.7);
        }
        // Continuously track & chase opponent wherever they move during the entire drunken rampage!
        if (opponent && opponent.pos && !['knockdown', 'swept_fall', 'swept_ground', 'hit'].includes(this.state)) {
          const dx = opponent.pos.x - this.pos.x;
          if (Math.abs(dx) > 0.15) {
            this.facing = dx >= 0 ? 1 : -1;
          }
          if (this.isGrounded && !['super_charge', 'super_attack'].includes(this.state)) {
            const chaseSpeed = Math.abs(dx) > 1.35 ? this.facing * 5.6 : (this.facing * 2.2 + Math.sin(this.drunkSwagPhase * 5.2) * 1.6);
            this.vel.x += (chaseSpeed - this.vel.x) * Math.min(1, delta * 9);
          }
        }
        if (!this.isAttackPausedBySuper && !['super_charge','super_attack'].includes(this.state)) {
          this.drunkCooldown -= delta;
          if (this.drunkCooldown <= 0 && this.canAttack() && this.isGrounded) {
            this.triggerNextDrunkMove(opponent);
            this.drunkCooldown = 0.08;
          }
        }
      }
    }
    if (this.malaHybridTimer > 0) {
      this.malaHybridTimer = Math.max(0, this.malaHybridTimer - delta);
    }
    if (this.malaWhistleTimer > 0) {
      this.malaWhistleTimer = Math.max(0, this.malaWhistleTimer - delta);
    }
    if (this.config && this.config.id === 'mala' && !this.isDead && !this.shilionPanicFlee &&
        opponent && !opponent.isDead && !opponent.isAttackPausedBySuper &&
        (typeof window === 'undefined' || !window.gameInstance || window.gameInstance.state === 'FIGHT') &&
        !['super_charge', 'super_attack', 'super_recovery', 'knockdown', 'hit', 'swept_fall', 'swept_ground', 'intro', 'victory_dance'].includes(this.state)) {
      this.malaNextBirdIn -= delta;
      if (this.malaNextBirdIn <= 0) {
        this.callSmallBirdAssist(opponent);
        this.malaNextBirdIn = 5.4 + Math.random() * 2.8;
      }
    }
    if (this.isAttackPausedBySuper) {
      this.bufferedAction = null;
      this.pendingMove = null;
      if (this.isAttackState()) {
        this.state = 'idle';
        this.stateTimer = 0;
        this.actionTime = 0;
        this.hasHitOpponent = false;
      }
    }
    if (this.ubhamPhotoFlashTimer > 0) {
      this.ubhamPhotoFlashTimer = Math.max(0, this.ubhamPhotoFlashTimer - delta);
    }
    // Screenshot Ubham Victory: walk right up to fallen opponent and snap a smartphone photo!
    if (this.state === 'victory_dance' && !this.isDead && this.config && this.config.id === 'ubham' && opponent && opponent.pos) {
      const dx = opponent.pos.x - this.pos.x;
      if (Math.abs(dx) > 0.1) this.facing = dx >= 0 ? 1 : -1;
      const stopGap = 1.42;
      if (Math.abs(dx) > stopGap) {
        this.ubhamVictoryWalking = true;
        this.vel.x = this.facing * 4.8;
      } else {
        this.ubhamVictoryWalking = false;
        this.vel.x = 0;
        if (!this.ubhamPhotoTaken && this.actionTime >= 0.35) {
          this.ubhamPhotoTaken = true;
          this.ubhamPhotoFlashTimer = 0.42;
          this.sayBubble("SNAP!! CAUGHT IN 4K!! 📸😭", 2.4);
          if (this.scene3D) {
            const flashPos = new THREE.Vector3(this.pos.x + this.facing * 0.65, this.pos.y + 1.65, 0.35);
            this.scene3D.spawn3DHitSparks(flashPos, 0xffffff, 26);
            this.scene3D.spawnImpactFlash(new THREE.Vector3(opponent.pos.x, 1.15, 0.25), 0xfaf5ff, 'SNAP!! 4K RECEIPT 📸');
          }
          if (typeof window !== 'undefined' && window.soundEngine && typeof window.soundEngine.playSuperHit === 'function') {
            window.soundEngine.playSuperHit();
          }
        }
      }
    }
    if (this.isManualBlocking && this.isGrounded && (this.canMove() || this.state === 'block' || this.state === 'low_block')) {
      this.state = this.isCrouching ? 'low_block' : 'block';
      this.vel.x = 0;
    } else if (!this.isManualBlocking && (this.state === 'block' || this.state === 'low_block') && this.stateTimer <= 0) {
      this.state = 'idle';
    }
    if (this.canMove()) {
      this.facing = opponent.pos.x > this.pos.x ? 1 : -1;
    }

    this.pos.x += this.vel.x * delta;
    this.pos.y += this.vel.y * delta;

    // Airborne Gravity & Ground Impact Bounce
    if (!this.isGrounded) {
      this.vel.y -= this.gravity * delta;
      if (this.pos.y <= 0) {
        this.pos.y = 0;
        if (this.state === 'knockdown') {
          // Ground impact bounce
          if (Math.abs(this.vel.y) > 4.5) {
            this.vel.y = -this.vel.y * 0.35; // Bounce off the floor
            if (this.scene3D) {
              this.scene3D.triggerShake(0.35);
              this.scene3D.spawn3DHitSparks(new THREE.Vector3(this.pos.x, 0.2, 0), 0xbdc3c7, 12);
            }
          } else {
            this.vel.y = 0;
            this.isGrounded = true;
            if (!this.isDead && !this.pendingSuperKO) {
              this.state = 'getup'; this.stateTimer = 0.48; this.actionTime = 0;
            }
          }
        } else if (this.state === 'cannonball_slam') {
          this.resolveCannonballImpact(opponent);
        } else if (this.state === 'swept_fall') {
          this.vel.y = 0; this.isGrounded = true; this.vel.x *= 0.2;
          this.state = 'swept_ground'; this.stateTimer = 0.42; this.actionTime = 0;
        } else {
          this.vel.y = 0;
          this.isGrounded = true;
          if (this.state.startsWith('air_') || this.state === 'jump') {
            this.state = 'landing_recovery'; this.stateTimer = 0.2; this.actionTime = 0;
            this.currentMove = null; this.bufferedAction = null;
          }
        }
      }
    }

    // Platform Boundary Limits
    this.pos.x = Math.max(-9.5, Math.min(9.5, this.pos.x));

    if (this.isGrounded && !this.state.startsWith('walk') && !(this.drunkFrenzyTimer > 0 && this.state.startsWith('drunk_')) && !(this.state === 'victory_dance' && this.ubhamVictoryWalking)) {
      this.vel.x *= 0.78;
    }

    // Comic Speech Bubble Timer
    if (this.bubbleTimer > 0) {
      this.bubbleTimer -= delta;
      if (this.bubbleTimer <= 0) {
        this.bubbleText = '';
      }
    }

    // State Timer
    if (this.stateTimer > 0) {
      this.stateTimer -= delta;

      if (this.state === 'super_charge' && this.stateTimer <= 0) {
        this.executeSuperAttack(opponent);
        this.state = 'idle';
      }

      if (this.state === 'jump_prepare' && this.stateTimer <= 0) {
        this.vel.y = this.jumpForce; this.isGrounded = false; this.state = 'jump'; this.actionTime = 0;
        if (window.soundEngine) window.soundEngine.playJump();
      }

      if (this.state === 'belly_rebound' && this.actionTime >= 0.50 && !this.hasHitOpponent && !this.bellyCounterTriggered && opponent && !opponent.isDead) {
        const dist = Math.abs(this.pos.x - opponent.pos.x);
        const inFront = (this.facing === 1 && opponent.pos.x >= this.pos.x - 0.35) || (this.facing === -1 && opponent.pos.x <= this.pos.x + 0.35);
        if (inFront && dist <= 2.35 && Math.abs(this.pos.y - opponent.pos.y) < 1.5) {
          this.hasHitOpponent = true;
          const blocked = opponent.isBlocking;
          const pushDir = opponent.pos.x >= this.pos.x ? 1 : -1;
          opponent.takeDamage(blocked ? 6 : 18, this, false, false, 'hit_heavy');
          if (!blocked && !opponent.isDead) {
            opponent.vel.x = pushDir * 7.8;
            opponent.vel.y = 5.4;
            opponent.isGrounded = false;
            opponent.state = 'knockdown';
            opponent.stateTimer = 0.72;
            opponent.actionTime = 0;
          }
          if (this.scene3D) {
            const bPos = new THREE.Vector3((this.pos.x + opponent.pos.x) / 2, this.pos.y + 1.25, 0.2);
            this.scene3D.spawn3DHitSparks(bPos, 0xffd32a, 20);
            this.scene3D.spawnImpactFlash(bPos, 0xffa502, blocked ? 'BLOCKED!' : 'BOIING!!');
            this.scene3D.triggerShake(0.38);
          }
          if (window.soundEngine && typeof window.soundEngine.playBoing === 'function') window.soundEngine.playBoing();
        }
      }

      if (this.state === 'cannonball_slam' && this.isGrounded && this.actionTime >= 0.45 && !this.hasHitOpponent) {
        this.resolveCannonballImpact(opponent);
      }

      const windows = { punch_1:[0.12,0.22], punch_2:[0.15,0.27], punch_3:[0.15,0.28], uppercut:[0.15,0.28], kick_1:[0.16,0.31], kick_2:[0.16,0.3], sweep:[0.22,0.4], air_punch:[0.08,0.25], air_kick:[0.1,0.3], air_forward_kick:[0.12,0.32], air_dive_kick:[0.08,0.3], air_combo_kick:[0.13,0.34], air_combo_punch:[0.1,0.32], grab:[0.15,0.32], drunk_windmill:[0.08,0.36], drunk_belly:[0.08,0.28], drunk_flurry:[0.06,0.34], drunk_spinkick:[0.10,0.38], drunk_uppercut:[0.10,0.32] };
      const active = windows[this.state];
      if (!this.isAttackPausedBySuper && active && this.actionTime >= active[0] && this.actionTime <= active[1] && !this.hasHitOpponent) this.checkAttackCollision(opponent);

      if (this.stateTimer <= 0 && !this.isDead && !this.pendingSuperKO && this.state !== 'victory_dance') {
        if (this.state === 'knockdown') { if (this.isGrounded) { this.state='getup'; this.stateTimer=0.48; this.actionTime=0; } }
        else if (this.state === 'swept_fall') { /* gravity completes the fall */ }
        else if (this.state === 'swept_ground') { this.state='getup'; this.stateTimer=0.42; this.actionTime=0; }
        else if (this.state === 'getup') { this.state='idle'; this.currentMove=null; }
        else if (this.state.startsWith('air_')) { this.state = this.isGrounded ? 'landing_recovery' : 'jump'; this.stateTimer = this.isGrounded ? 0.18 : 0; this.actionTime=0; this.currentMove=null; }
        else if (this.state === 'jump') this.stateTimer=0;
        else if (this.state === 'landing_recovery') { this.state='idle'; this.currentMove=null; }
        else {
          if (['punch_1','punch_2','punch_3','kick_1'].includes(this.state)) {
            this.lastCompletedAttack = this.state;
            this.comboChainTimer = 0.35;
          }
          this.state = 'idle'; this.currentMove=null;
        }
      }
    }

    if (this.comboChainTimer > 0) {
      this.comboChainTimer -= delta;
      if (this.comboChainTimer <= 0) this.lastCompletedAttack = null;
    }

    if (this.bufferedAction) {
      this.bufferTimer -= delta;
      if (this.bufferTimer <= 0 || this.isDead || this.isAttackPausedBySuper) this.bufferedAction = null;
      else if (this.canAttack()) {
        const action = this.bufferedAction; this.bufferedAction = null;
        if (this.isGrounded) this[action](); else this.startAirAttack(action === 'punch' ? 'air_punch' : 'air_kick');
      }
    }
    this.actionTime += delta;
    if (this.ubhamSkinTimer > 0) {
      this.ubhamSkinTimer -= delta;
      if (this.ubhamSkinTimer <= 0) {
        this.ubhamSkinTimer = 0;
        this.ubhamSkinId = null;
        this.ubhamRifleActive = false;
      }
    }
    if (this.energyLight) {
      const auraColor = (this.config.superMove && this.config.superMove.auraColor) || this.config.themeColor || '#278cff';
      if (!this.energyLightExternal) {
        if (this.state === 'super_charge') {
          this.energyLightTarget = 2.6;
          if (this.energyLight.color && typeof this.energyLight.color.set === 'function') this.energyLight.color.set(auraColor);
        } else if (this.state === 'super_attack') {
          this.energyLightTarget = 3.6;
        } else if (!this.isDead && this.drunkFrenzyTimer > 0) {
          this.energyLightTarget = 2.1 + Math.sin(this.actionTime * 11) * 0.5;
          if (this.energyLight.color && typeof this.energyLight.color.set === 'function') this.energyLight.color.set('#38d96c');
        } else if (!this.isDead && this.superMeter >= 100) {
          this.energyLightTarget = 0.75 + Math.sin(this.actionTime * 7.5) * 0.25;
          if (this.energyLight.color && typeof this.energyLight.color.set === 'function') this.energyLight.color.set(auraColor);
        } else {
          this.energyLightTarget = 0;
        }
      }
      const lightBlend = Math.min(1, delta * (this.energyLightTarget > 0 ? 10 : 7));
      this.energyLight.intensity += (this.energyLightTarget - this.energyLight.intensity) * lightBlend;
      this.energyLight.position.set(
        this.pos.x + this.facing * this.energyLightOffset.x,
        this.pos.y + this.energyLightOffset.y,
        (this.pos.z || 0) + this.energyLightOffset.z
      );
    }
    this.model.updateAnimation(
      this.state,
      this.facing,
      delta,
      this.actionTime,
      this.config.superMove && this.config.superMove.type,
      this.hitReactionType,
      this.isDead,
      {
        vx: this.vel.x,
        vy: this.vel.y,
        susanoo: this.susanooTimer > 0 && !this.isDead && !['super_charge', 'super_attack'].includes(this.state),
        susanooPunch: this.susanooTimer > 0 && (this.state.startsWith('punch') || this.state === 'uppercut'),
        susanooTimeLeft: this.susanooTimer,
        drunk: this.drunkFrenzyTimer > 0 && !this.isDead,
        drunkTimeLeft: this.drunkFrenzyTimer,
        dizzy: this.dizzyTimer > 0 && !this.isDead,
        bellyCounter: this.bellyCounterTriggered,
        ubhamSkinId: this.ubhamSkinId,
        ubhamRifle: this.ubhamRifleActive && !this.isDead,
        ubhamVictoryWalking: !!(this.state === 'victory_dance' && this.ubhamVictoryWalking),
        ubhamPhotoFlash: this.ubhamPhotoFlashTimer > 0,
        ubhamPhonePose: !!(this.state === 'victory_dance' && this.config && this.config.id === 'ubham' && !this.isDead),
        shilionScooty: !!this.shilionScootyActive && !this.isDead,
        shilionDietCoke: !!this.shilionDietCokeActive && !this.isDead,
        raphShaker: !!this.raphShakerActive && !this.isDead,
        raphBeatTimes: this.raphBeatTimes,
        kabirHeart: !!this.kabirHeartActive && !this.isDead,
        fettaGoo: !this.isDead && this.fettaGooTimer > 0,
        fettaGooTimeLeft: this.fettaGooTimer,
        fettaNausea: !this.isDead && this.fettaVomitTimer > 0,
        fettaNauseaTimeLeft: this.fettaVomitTimer,
        blackDogForm: !!this.blackDogForm && !this.isDead,
        malaWhistle: this.malaWhistleTimer > 0 && !this.isDead,
        malaHybrid: !this.isDead && (this.malaHybridTimer > 0 || (this.config && this.config.superMove && this.config.superMove.type === 'mayur_hybrid' && ((this.state === 'super_charge' && this.actionTime >= 1.15) || this.state === 'super_attack' || this.state === 'super_recovery')))
      }
    );
    this.updateModelTransform();

    if (this.comboTimer > 0) {
      this.comboTimer--;
      if (this.comboTimer === 0) this.comboHits = 0;
    }
  }

  checkAttackCollision(opponent) {
    const dist = Math.abs(this.pos.x - opponent.pos.x);
    const heightDiff = Math.abs(this.pos.y - opponent.pos.y);

    const isPunch = this.state.startsWith('punch') || this.state === 'uppercut' || this.state.startsWith('drunk_');
    const isGrab = this.state === 'grab';
    const aerial = this.state.startsWith('air_');
    const sweep = this.state === 'sweep';
    if (sweep && (!opponent.isGrounded || opponent.pos.y > 0.12)) return;
    if (aerial && (this.isGrounded || this.pos.y < 0.25)) return;
    const isSusanooPunch = isPunch && this.susanooTimer > 0;
    const isDrunkMove = this.state.startsWith('drunk_');
    const ranges = { air_punch:1.65, air_kick:1.95, air_forward_kick:2.45, air_dive_kick:2.05, air_combo_kick:2.3, air_combo_punch:1.9, drunk_windmill:2.45, drunk_belly:2.35, drunk_flurry:2.40, drunk_spinkick:2.65, drunk_uppercut:2.35 };
    const range = isGrab ? 1.6 : (ranges[this.state] || (sweep ? 2.45 : (isSusanooPunch ? 2.85 : (isPunch ? 1.85 : 2.2))));

    const inFront = (this.facing === 1 && opponent.pos.x > this.pos.x) || (this.facing === -1 && opponent.pos.x < this.pos.x);

    const opponentBottom = opponent.pos.y;
    const opponentTop = opponent.pos.y + (opponent.isCrouching ? 1.05 : (opponent.isGrounded ? 2.55 : 2.25));
    const attackBottom = sweep ? this.pos.y + 0.04 : (aerial && this.state === 'air_dive_kick' ? this.pos.y - 0.42 : this.pos.y + 0.45);
    const attackTop = sweep ? this.pos.y + 0.82 : (aerial && this.state === 'air_dive_kick' ? this.pos.y + 1.0 : this.pos.y + 2.15);
    const lowOverlap = attackBottom < opponentTop && attackTop > opponentBottom;
    const verticalReach = aerial ? ({ air_punch:1.35, air_kick:1.55, air_forward_kick:1.5, air_dive_kick:1.9, air_combo_kick:1.75, air_combo_punch:1.5 }[this.state] || 1.5) : 1.4;
    if (inFront && dist < range && heightDiff < verticalReach && lowOverlap) {
      this.hasHitOpponent = true;
      let damage = 10;
      let isUppercut = false;
      let hitType = 'hit_high';

      if (this.state === 'punch_2') {
        damage = 16;
        hitType = 'hit_body';
      }
      if (this.state === 'punch_3') {
        damage = 22;
        hitType = 'hit_heavy';
      }
      if (this.state === 'uppercut') {
        damage = 24;
        isUppercut = true;
        hitType = 'hit_heavy';
      }
      if (this.state === 'kick_1') {
        damage = 18;
        hitType = 'hit_heavy';
      }
      if (this.state === 'kick_2') {
        damage = 15;
        hitType = 'hit_body';
      }
      if (sweep) {
        damage = 20;
        hitType = 'hit_heavy';
      }
      if (aerial) {
        damage = ({ air_punch:12, air_kick:16, air_forward_kick:20, air_dive_kick:18, air_combo_kick:24, air_combo_punch:18 }[this.state] || 14);
        hitType = damage >= 18 ? 'hit_heavy' : 'hit_high';
      }
      if (this.state === 'grab') {
        damage = 25;
        hitType = 'hit_heavy';
      }

      if (isSusanooPunch) {
        damage += 7;
        hitType = 'hit_heavy';
      }
      if (isDrunkMove) {
        damage = this.state === 'drunk_uppercut' || this.state === 'drunk_spinkick' ? 18 : 14;
        isUppercut = this.state === 'drunk_uppercut';
        hitType = this.state === 'drunk_belly' ? 'hit_body' : 'hit_heavy';
      }
      if (this.damageMult && this.damageMult !== 1) {
        damage = Math.round(damage * this.damageMult);
      }

      if (sweep && !opponent.isBlocking) {
        opponent.takeDamage(damage, this, false, false, 'hit_heavy');
        if (!opponent.isDead) {
          opponent.state='swept_fall'; opponent.stateTimer=0.95; opponent.actionTime=0;
          opponent.vel.x=-this.facing*3.5; opponent.vel.y=2.9; opponent.isGrounded=false;
          opponent.isCrouching=false;
        }
      } else {
        opponent.takeDamage(damage, this, false, isUppercut, hitType);
        if (sweep && opponent.isBlocking && !opponent.isDead) {
          opponent.state = 'low_block'; opponent.stateTimer = 0.24; opponent.actionTime = 0;
          opponent.vel.x = -this.facing * 0.6;
        }
      }

      const impactY = hitType === 'hit_body' ? this.pos.y + 1.08 : (hitType === 'hit_heavy' ? this.pos.y + 1.48 : this.pos.y + 1.65);
      const hitPos = new THREE.Vector3((this.pos.x + opponent.pos.x) / 2, impactY, 0.12);
      if (this.scene3D) {
        const isSusanoo = isSusanooPunch;
        const isHeavyImpact = !opponent.isBlocking && (hitType === 'hit_heavy' || isUppercut || sweep || isSusanoo);
        const sparkColor = isSusanoo ? 0xff3b1f : (isHeavyImpact ? 0xffd32a : (this.isPlayer1 ? 0xff4757 : 0x3742fa));
        this.scene3D.spawn3DHitSparks(hitPos, sparkColor, isSusanoo ? 32 : (isHeavyImpact ? 26 : 18));
        if (isHeavyImpact) {
          this.scene3D.spawn3DHitSparks(hitPos, isSusanoo ? 0xff8a2b : 0x00d2d3, 12);
          if (this.scene3D.spawnGroundDust) this.scene3D.spawnGroundDust(opponent.pos.x, -this.facing);
        }
        this.scene3D.triggerShake(isUppercut ? 0.55 : (isSusanoo ? 0.52 : (isHeavyImpact ? 0.44 : (isPunch ? 0.26 : 0.38))));
      }
      if (!opponent.isBlocking && typeof window !== 'undefined' && window.gameInstance && typeof window.gameInstance.triggerHitStop === 'function') {
        if (hitType === 'hit_heavy' || isUppercut || sweep) window.gameInstance.triggerHitStop(0.048);
        else if (hitType === 'hit_body') window.gameInstance.triggerHitStop(0.028);
      }

      if (window.soundEngine) {
        if (isPunch) {
          if (damage > 18) window.soundEngine.playPunchHeavy();
          else window.soundEngine.playPunchLight();
        } else {
          window.soundEngine.playKick();
        }
      }
    }
  }

  setUbhamRouletteSkin(skinId, duration = 10.0, withRifle = true) {
    this.ubhamSkinId = skinId || null;
    this.ubhamSkinTimer = skinId ? duration : 0;
    this.ubhamRifleActive = !!withRifle;
  }

  updateModelTransform() {
    this.model.root.position.set(this.pos.x, this.pos.y, this.pos.z);
  }

  destroy() {
    if (this.energyLight && this.scene3D && this.scene3D.scene && typeof this.scene3D.scene.remove === 'function') {
      this.scene3D.scene.remove(this.energyLight);
    }
    this.model.destroy();
  }
}

window.Fighter3D = Fighter3D;
