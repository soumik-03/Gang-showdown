/**
 * ===================================================================
 *  MAIN 3D GAME APP & ORCHESTRATOR (FightKaro Style)
 * ===================================================================
 *  - 3D scene orchestration with festive arena & tracking camera
 *  - Real-time comic speech bubble projection over 3D fighter heads
 *  - Dynamic combo hit counter & "Grout Bhardiya" knockout announcements
 *  - Golden health bars with round win dots & Shakti super meter
 *  - Post-fight victory dance celebration
 * ===================================================================
 */

class GameApp3D {
  constructor() {
    this.container = document.getElementById('gameContainer');
    this.clock = new THREE.Clock();

    // 1. Initialize 3D Scene
    this.scene3D = new GameScene3D(this.container);

    this.state = 'TITLE'; // TITLE, SELECT, FIGHT, KO, VICTORY
    this.isPaused = false;

    // Selection Data
    this.activeSelectSlot = 'p1';
    this.p1Char = window.CHARACTERS[0];
    this.p2Char = window.CHARACTERS[1];
    this.gameMode = 'cpu';
    this.aiDifficulty = 'medium';
    this.selectedArena = 'disco';

    // Active Fighters
    this.p1 = new Fighter3D(this.scene3D, this.p1Char, -2.8, true);
    this.p2 = new Fighter3D(this.scene3D, this.p2Char, 2.8, false);
    this.ai = null;

    this.matchTime = 60;
    this.winner = null;
    this.loser = null;
    this.raphStage2Used = { p1: false, p2: false };
    this.tagStage = null;
    this.stateTimer = 0;
    this.hitStopTimer = 0;

    // Smooth Health Lag Bars
    this.p1LagHealth = 100;
    this.p2LagHealth = 100;

    // Super Cinematic State
    this.superCinematic = {
      active: false,
      fighter: null,
      timer: 0
    };
    this.superManager = new SuperAttackManager(this);

    this.initUI();
    this.initLoop();
  }

  initUI() {
    // Populate Character Select Grid
    const grid = document.getElementById('charGrid');
    if (grid) {
      grid.innerHTML = '';
      window.CHARACTERS.forEach((char) => {
        const card = document.createElement('div');
        card.className = 'char-card';
        card.dataset.id = char.id;
        card.innerHTML = `
          <div class="char-avatar-preview" style="background-color: ${char.themeColor}">
            <img src="${char.avatar}" alt="${char.name}" onerror="this.style.display='none'">
          </div>
          <div class="char-name">${char.name}</div>
          <div class="char-nick">"${char.nickname}"</div>
        `;
        card.addEventListener('click', () => this.selectCharacter(char));
        grid.appendChild(card);
      });
      this.updateCharacterPreview();
    }

    // Touch controls binding
    if (window.inputController) {
      window.inputController.bindTouchButton('btnLeft', 'left');
      window.inputController.bindTouchButton('btnRight', 'right');
      window.inputController.bindTouchButton('btnJump', 'up');
      window.inputController.bindTouchButton('btnCrouch', 'down');
      window.inputController.bindTouchButton('btnPunch', 'punch');
      window.inputController.bindTouchButton('btnKick', 'kick');
      window.inputController.bindTouchButton('btnGrab', 'grab');
      window.inputController.bindTouchButton('btnBlock', 'block');
      window.inputController.bindTouchButton('btnSuper', 'super');
    }

    // Audio Mute Toggle
    const muteBtn = document.getElementById('btnMute');
    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        const isMuted = window.soundEngine.toggleMute();
        muteBtn.textContent = isMuted ? '🔇 SOUND OFF' : '🔊 SOUND ON';
      });
    }
  }

  selectCharacter(char) {
    if (this.activeSelectSlot === 'p1') {
      this.p1Char = char;
      if (this.p2Char.id === char.id) {
        this.p2Char = window.CHARACTERS.find(c => c.id !== char.id) || char;
      }
      this.activeSelectSlot = 'p2';

      if (this.p1) this.p1.destroy();
      this.p1 = new Fighter3D(this.scene3D, this.p1Char, -2.8, true);
    } else {
      this.p2Char = char;
      this.activeSelectSlot = 'p1';

      if (this.p2) this.p2.destroy();
      this.p2 = new Fighter3D(this.scene3D, this.p2Char, 2.8, false);
    }
    this.updateCharacterPreview();
    if (window.soundEngine) window.soundEngine.playSelect();
  }

  updateCharacterPreview() {
    const cards = document.querySelectorAll('.char-card');
    cards.forEach(card => {
      card.classList.remove('selected-p1', 'selected-p2');
      if (card.dataset.id === this.p1Char.id) card.classList.add('selected-p1');
      if (card.dataset.id === this.p2Char.id) card.classList.add('selected-p2');
    });

    const infoP1 = document.getElementById('infoP1');
    if (infoP1) {
      infoP1.innerHTML = `
        <div class="slot-side p1-side ${this.activeSelectSlot === 'p1' ? 'slot-active' : ''}" onclick="window.gameInstance.activeSelectSlot = 'p1'; window.gameInstance.updateCharacterPreview();">
          <div class="slot-badge">🔴 P1 (YOU)</div>
          <h3>${this.p1Char.name} <span>"${this.p1Char.nickname}"</span></h3>
          <div class="super-info">
            <strong>⚡ Super:</strong> ${this.p1Char.superMove.name}
          </div>
        </div>

        <div class="slot-vs">VS</div>

        <div class="slot-side p2-side ${this.activeSelectSlot === 'p2' ? 'slot-active' : ''}" onclick="window.gameInstance.activeSelectSlot = 'p2'; window.gameInstance.updateCharacterPreview();">
          <div class="slot-badge">🔵 P2 / CPU</div>
          <h3>${this.p2Char.name} <span>"${this.p2Char.nickname}"</span></h3>
          <div class="super-info" style="border-left-color: #3742fa; background: rgba(55, 66, 250, 0.15);">
            <strong>⚡ Super:</strong> ${this.p2Char.superMove.name}
          </div>
        </div>
      `;
    }
  }

  setArena(arenaType) {
    this.selectedArena = arenaType || 'disco';
    if (this.scene3D && typeof this.scene3D.setArena === 'function') {
      this.scene3D.setArena(this.selectedArena);
    }
  }

  startFight() {
    if (this.superManager && this.superManager.active) this.superManager.finish(true);
    if (this.tagStage) {
      if (this.tagStage.kabirFighter && this.tagStage.kabirFighter !== this.p1 && this.tagStage.kabirFighter !== this.p2) {
        this.tagStage.kabirFighter.destroy();
      }
      this.tagStage = null;
    }
    this.raphStage2Used = { p1: false, p2: false };
    this.scene3D.clearStatusEffects();
    const arenaSelect = document.getElementById('selectArena');
    const chosenArena = arenaSelect ? arenaSelect.value : this.selectedArena;
    this.setArena(chosenArena);
    this.isPaused = false;
    document.getElementById('screenTitle').classList.add('hidden');
    document.getElementById('screenSelect').classList.add('hidden');
    document.getElementById('screenVictory').classList.add('hidden');
    document.getElementById('mobileControls').classList.remove('hidden');
    document.getElementById('gameHUD').classList.remove('hidden');

    const topControls = document.querySelector('.top-controls');
    if (topControls) topControls.classList.add('hidden');

    const koOverlay = document.getElementById('koOverlayText');
    if (koOverlay) koOverlay.classList.add('hidden');

    // Reset fighters to battle positions with full HP
    if (this.p1) this.p1.destroy();
    if (this.p2) this.p2.destroy();

    this.p1 = new Fighter3D(this.scene3D, this.p1Char, -3.5, true);
    this.p2 = new Fighter3D(this.scene3D, this.p2Char, 3.5, false);
    this.superCinematic.active = false;
    this.superCinematic.fighter = null;

    if (this.gameMode === 'cpu') {
      this.ai = new FighterAI(this.p2, this.p1, this.aiDifficulty);
    } else {
      this.ai = null;
    }

    this.matchTime = 60;
    this.winner = null;
    this.loser = null;
    this.state = 'INTRO';
    this.introTimer = 2.85;
    this.introStage = 1;

    // HUD Names & Avatars
    document.getElementById('hudP1Name').textContent = `${this.p1.name}`;
    document.getElementById('hudP2Name').textContent = `${this.p2.name}`;

    const av1 = document.getElementById('hudP1Avatar');
    if (av1 && this.p1Char.avatar) av1.style.backgroundImage = `url(${this.p1Char.avatar})`;
    const av2 = document.getElementById('hudP2Avatar');
    if (av2 && this.p2Char.avatar) av2.style.backgroundImage = `url(${this.p2Char.avatar})`;

    // Trigger Player 1's signature entrance animation & intro line first
    this.p1.state = 'intro';
    this.p1.stateTimer = 1.25;
    this.p1.actionTime = 0;
    this.p1.sayBubble(this.p1.config.quotes.intro, 2.0);
    if (this.scene3D && this.p1Char.themeColor) {
      this.scene3D.spawn3DHitSparks(new THREE.Vector3(this.p1.pos.x, 1.35, 0.25), new THREE.Color(this.p1Char.themeColor).getHex(), 18);
    }

    if (window.soundEngine) {
      window.soundEngine.startBGM();
    }
  }

  triggerSuperCinematic(fighter) {
    return this.superManager.start(fighter, fighter === this.p1 ? this.p2 : this.p1);
  }

  onFighterKilled(loser) {
    if (this.superManager && this.superManager.active) this.superManager.finish(true);
    if (loser && loser.config && loser.config.id === 'raph') {
      const slot = loser === this.p1 ? 'p1' : 'p2';
      if (!this.raphStage2Used[slot]) {
        this.raphStage2Used[slot] = true;
        this.startRaphStage2TagIn(loser, loser === this.p1);
        return;
      }
    }
    this.state = 'KO';
    this.loser = loser;
    this.winner = loser === this.p1 ? this.p2 : this.p1;
    const isUbhamWin = !!(this.winner && this.winner.config && this.winner.config.id === 'ubham');
    this.stateTimer = isUbhamWin ? 3.85 : 2.8;

    // Winner celebrates! Screenshot Ubham holsters his gun, walks up to the fallen body, and snaps a photo on his phone!
    this.winner.state = 'victory_dance';
    this.winner.stateTimer = 999;
    this.winner.actionTime = 0;
    if (isUbhamWin) {
      this.winner.ubhamRifleActive = false;
      if (this.winner.ubhamSkinId) {
        this.winner.ubhamSkinTimer = Math.max(this.winner.ubhamSkinTimer || 0, 12.0);
      }
      this.winner.ubhamVictoryWalking = true;
      this.winner.ubhamPhotoTaken = false;
      this.winner.ubhamPhotoFlashTimer = 0;
      this.winner.sayBubble("HOLD STILL FOR THE STORY!! 📱🚶", 1.8);
    } else {
      this.winner.sayBubble(this.winner.config.quotes.win || "BALLE BALLE! 🏆", 3.2);
    }

    // Special Defeat Passive for Fatta Master Raph: on KO defeat, unleash a Farewell Fetta Cloud & White Fatta Rain!
    if (loser && loser.config && loser.config.id === 'raph') {
      if (this.scene3D && typeof this.scene3D.spawnFettaCloudAndRain === 'function' && loser.pos) {
        this.scene3D.spawnFettaCloudAndRain(loser.pos.x, 3.0, 1.3);
      }
      if (typeof loser.sayBubble === 'function') {
        loser.sayBubble("MERA PROTEIN... KHATAM!! FETTA CLOUD RELEASE!! ☁️🥛💀", 2.8);
      }
      if (window.soundEngine && typeof window.soundEngine.playFettaRain === 'function') {
        window.soundEngine.playFettaRain();
      }
    }

    // Show big bold K.O. Announcement
    const koText = document.getElementById('koOverlayText');
    if (koText) {
      koText.textContent = "GROUT BHARDIYA!";
      koText.classList.remove('hidden');
    }
  }

  startRaphStage2TagIn(defeatedRaph, loserIsP1) {
    const survivor = loserIsP1 ? this.p2 : this.p1;
    const kabirCfg = typeof window.getCharacterById === 'function' ? window.getCharacterById('kabir') : null;
    if (!kabirCfg) {
      this.state = 'KO';
      return;
    }
    // Keep defeated Raph upright in a bowed-head, defeated posture staring at the floor!
    defeatedRaph.isDead = false;
    defeatedRaph.health = 0;
    defeatedRaph.vel.x = 0;
    defeatedRaph.vel.y = 0;
    defeatedRaph.pos.y = 0;
    defeatedRaph.isGrounded = true;
    defeatedRaph.isCrouching = false;
    defeatedRaph.fettaGooTimer = 0;
    defeatedRaph.fettaVomitTimer = 0;
    defeatedRaph.fettaPendingVomit = false;
    defeatedRaph.pos.x = Math.max(-6.4, Math.min(6.4, defeatedRaph.pos.x));
    defeatedRaph.facing = loserIsP1 ? 1 : -1;
    defeatedRaph.state = 'raph_defeat_slump';
    defeatedRaph.stateTimer = 99;
    defeatedRaph.actionTime = 0;
    defeatedRaph.sayBubble("I lost... mera protein sab khatam... 😔", 2.4);

    if (this.scene3D && typeof this.scene3D.spawnFettaCloudAndRain === 'function') {
      this.scene3D.spawnFettaCloudAndRain(defeatedRaph.pos.x, 2.8, 1.15);
    }
    if (window.soundEngine && typeof window.soundEngine.playFettaRain === 'function') {
      window.soundEngine.playFettaRain();
    }

    if (survivor) {
      survivor.state = 'idle';
      survivor.stateTimer = 0;
      survivor.vel.x = 0;
      survivor.pos.x = loserIsP1 ? Math.max(2.6, survivor.pos.x) : Math.min(-2.6, survivor.pos.x);
    }

    const spawnX = loserIsP1 ? -8.6 : 8.6;
    const targetX = Math.max(-7.8, Math.min(7.8, defeatedRaph.pos.x + (loserIsP1 ? -1.45 : 1.45)));
    const kabirFighter = new Fighter3D(this.scene3D, kabirCfg, spawnX, loserIsP1);
    kabirFighter.facing = defeatedRaph.pos.x >= spawnX ? 1 : -1;
    kabirFighter.state = 'walk_fwd';
    kabirFighter.superMeter = 45;
    kabirFighter.sayBubble("Bro...", 1.5);

    const koText = document.getElementById('koOverlayText');
    if (koText) {
      koText.textContent = "STAGE 2 INCOMING!! 🔥";
      koText.classList.remove('hidden');
    }

    this.state = 'STAGE2_TAG';
    this.tagStage = {
      defeatedRaph,
      survivor,
      kabirFighter,
      loserIsP1,
      spawnX,
      targetX,
      walkEnd: 1.55,
      comfortEnd: 4.35,
      elapsed: 0,
      spokenComfort: false
    };
  }

  updateRaphStage2Tag(delta) {
    const ts = this.tagStage;
    if (!ts) return;
    ts.elapsed += delta;
    const { defeatedRaph, survivor, kabirFighter } = ts;

    // Keep defeated Raph looking down sadly throughout walk & comfort
    if (defeatedRaph) {
      defeatedRaph.state = 'raph_defeat_slump';
      defeatedRaph.vel.x = 0;
      defeatedRaph.vel.y = 0;
      defeatedRaph.update(survivor || kabirFighter, delta);
    }
    if (survivor) {
      survivor.state = 'idle';
      survivor.vel.x = 0;
      survivor.update(kabirFighter, delta);
    }

    if (ts.elapsed < ts.walkEnd) {
      const walkT = Math.min(1, ts.elapsed / ts.walkEnd);
      kabirFighter.pos.x = ts.spawnX + (ts.targetX - ts.spawnX) * walkT;
      kabirFighter.pos.y = 0;
      kabirFighter.state = 'walk_fwd';
      kabirFighter.facing = defeatedRaph.pos.x >= kabirFighter.pos.x ? 1 : -1;
      kabirFighter.update(defeatedRaph, delta);
    } else if (ts.elapsed < ts.comfortEnd) {
      kabirFighter.pos.x = ts.targetX;
      kabirFighter.vel.x = 0;
      kabirFighter.facing = defeatedRaph.pos.x >= kabirFighter.pos.x ? 1 : -1;
      kabirFighter.state = 'kabir_comfort';
      if (!ts.spokenComfort) {
        ts.spokenComfort = true;
        const koText = document.getElementById('koOverlayText');
        if (koText) koText.classList.add('hidden');
        kabirFighter.sayBubble("Don't worry brother, I am still here... we are in same path!! 🩺❤️", 2.75);
        defeatedRaph.sayBubble("Kabir bhai... 🙏😔", 2.4);
        if (window.soundEngine && typeof window.soundEngine.playKabirTagChime === 'function') {
          window.soundEngine.playKabirTagChime();
        }
      }
      kabirFighter.update(defeatedRaph, delta);
    } else {
      this.completeRaphStage2TagIn();
      return;
    }

    this.scene3D.updateProjectiles([kabirFighter, survivor || defeatedRaph], delta);
    this.scene3D.updateStatusEffects([kabirFighter, survivor || defeatedRaph], delta);
    const focusX = ts.elapsed < ts.walkEnd
      ? (kabirFighter.pos.x * 0.55 + defeatedRaph.pos.x * 0.45)
      : ((kabirFighter.pos.x + defeatedRaph.pos.x) * 0.5);
    this.scene3D.updateCamera(
      kabirFighter.pos,
      defeatedRaph.pos,
      { intro: true, focusPos: { x: focusX, y: 0 }, facing: kabirFighter.facing },
      delta
    );
    this.updateHUD();
    this.updateSpeechBubbles();
  }

  completeRaphStage2TagIn() {
    const ts = this.tagStage;
    if (!ts) return;
    const { defeatedRaph, survivor, kabirFighter, loserIsP1 } = ts;
    if (defeatedRaph && typeof defeatedRaph.destroy === 'function') {
      defeatedRaph.destroy();
    }
    kabirFighter.state = 'idle';
    kabirFighter.stateTimer = 0;
    kabirFighter.actionTime = 0;
    kabirFighter.health = kabirFighter.maxHealth;
    kabirFighter.vel.x = 0;
    if (survivor && survivor.pos) {
      kabirFighter.facing = survivor.pos.x >= kabirFighter.pos.x ? 1 : -1;
    }

    if (loserIsP1) {
      this.p1 = kabirFighter;
      this.p1Char = kabirFighter.config;
      this.p1LagHealth = 100;
      const nm = document.getElementById('hudP1Name');
      if (nm) nm.textContent = kabirFighter.name;
      const av = document.getElementById('hudP1Avatar');
      if (av && kabirFighter.config.avatar) av.style.backgroundImage = `url(${kabirFighter.config.avatar})`;
    } else {
      this.p2 = kabirFighter;
      this.p2Char = kabirFighter.config;
      this.p2LagHealth = 100;
      const nm = document.getElementById('hudP2Name');
      if (nm) nm.textContent = kabirFighter.name;
      const av = document.getElementById('hudP2Avatar');
      if (av && kabirFighter.config.avatar) av.style.backgroundImage = `url(${kabirFighter.config.avatar})`;
    }

    if (this.ai) {
      if (loserIsP1) this.ai.opponent = kabirFighter;
      else this.ai.fighter = kabirFighter;
    }

    this.matchTime = Math.max(this.matchTime, 45);
    const koText = document.getElementById('koOverlayText');
    if (koText) {
      koText.textContent = "STAGE 2: KABIR SINGH!! 🔥";
      setTimeout(() => { if (koText) koText.classList.add('hidden'); }, 950);
    }
    this.tagStage = null;
    this.state = 'FIGHT';
    if (window.soundEngine) window.soundEngine.playKOBell();
  }

  togglePause() {
    if (this.state === 'INTRO') {
      this.introTimer -= delta;

      // Skip intro cleanly if player presses punch/kick
      const p1In = window.inputController ? window.inputController.p1 : null;
      if (p1In && (p1In.punch || p1In.kick || p1In.super)) {
        p1In.punch = false; p1In.kick = false; p1In.super = false;
        this.introTimer = 0;
      }

      if (this.introStage === 1 && this.introTimer <= 1.55) {
        this.introStage = 2;
        if (this.p1.state === 'intro') { this.p1.state = 'idle'; this.p1.stateTimer = 0; }
        this.p2.state = 'intro';
        this.p2.stateTimer = 1.25;
        this.p2.actionTime = 0;
        this.p2.sayBubble(this.p2.config.quotes.intro, 2.0);
        if (this.scene3D && this.p2Char.themeColor) {
          this.scene3D.spawn3DHitSparks(new THREE.Vector3(this.p2.pos.x, 1.35, 0.25), new THREE.Color(this.p2Char.themeColor).getHex(), 18);
        }
      }

      const focus = this.introStage === 1 ? this.p1 : this.p2;
      this.p1.update(this.p2, delta);
      this.p2.update(this.p1, delta);
      this.scene3D.updateProjectiles([this.p1, this.p2], delta);
      this.scene3D.updateCamera(this.p1.pos, this.p2.pos, this.introTimer > 0.35 ? { intro: true, focusPos: focus.pos, facing: focus.facing } : false, delta);
      this.updateHUD();
      this.updateSpeechBubbles();

      const koText = document.getElementById('koOverlayText');
      if (this.introTimer <= 0.45 && this.introTimer > 0 && koText) {
        koText.textContent = "FIGHT!! 🔥";
        koText.classList.remove('hidden');
      }

      if (this.introTimer <= 0) {
        this.p1.state = 'idle'; this.p1.stateTimer = 0;
        this.p2.state = 'idle'; this.p2.stateTimer = 0;
        if (koText) koText.classList.add('hidden');
        this.state = 'FIGHT';
        if (window.soundEngine) window.soundEngine.playKOBell();
      }
      this.scene3D.render();
      return;
    }

    if (this.state === 'FIGHT') {
      this.isPaused = !this.isPaused;
      const pauseBtn = document.getElementById('btnPause');
      if (pauseBtn) pauseBtn.textContent = this.isPaused ? '▶' : '||';
    }
  }

  showVictoryScreen() {
    this.state = 'VICTORY';
    this.isPaused = false;
    if (window.soundEngine) window.soundEngine.stopBGM();

    document.getElementById('screenVictory').classList.remove('hidden');
    document.getElementById('mobileControls').classList.add('hidden');
    document.getElementById('gameHUD').classList.add('hidden');

    const topControls = document.querySelector('.top-controls');
    if (topControls) topControls.classList.remove('hidden');

    document.getElementById('vicWinnerTitle').textContent = `🏆 ${this.winner.name} WINS! 🏆`;
    document.getElementById('vicQuote').textContent = `"${this.winner.config.quotes.win}"`;
    document.getElementById('vicRoast').textContent = `Roast: "${this.winner.config.quotes.roast}"`;
  }

  // --- COMIC SPEECH BUBBLES FLOATING OVER FIGHTERS IN 3D ---
  updateSpeechBubbles() {
    const bubble1 = document.getElementById('speechBubbleP1');
    const bubble2 = document.getElementById('speechBubbleP2');
    const ts = this.state === 'STAGE2_TAG' ? this.tagStage : null;
    const f1 = ts ? (ts.loserIsP1 ? (ts.kabirFighter.bubbleText && ts.kabirFighter.bubbleTimer > 0 ? ts.kabirFighter : ts.defeatedRaph) : ts.survivor) : this.p1;
    const f2 = ts ? (!ts.loserIsP1 ? (ts.kabirFighter.bubbleText && ts.kabirFighter.bubbleTimer > 0 ? ts.kabirFighter : ts.defeatedRaph) : ts.survivor) : this.p2;

    if (f1 && bubble1) {
      if (f1.bubbleText && f1.bubbleTimer > 0) {
        const screenPos = this.scene3D.toScreenPosition(
          new THREE.Vector3(f1.pos.x, f1.pos.y + 3.2, 0)
        );
        bubble1.style.left = `${screenPos.x}px`;
        bubble1.style.top = `${screenPos.y}px`;
        bubble1.textContent = f1.bubbleText;
        bubble1.classList.remove('hidden');
      } else {
        bubble1.classList.add('hidden');
      }
    }

    if (f2 && bubble2) {
      if (f2.bubbleText && f2.bubbleTimer > 0) {
        const screenPos = this.scene3D.toScreenPosition(
          new THREE.Vector3(f2.pos.x, f2.pos.y + 3.2, 0)
        );
        bubble2.style.left = `${screenPos.x}px`;
        bubble2.style.top = `${screenPos.y}px`;
        bubble2.textContent = f2.bubbleText;
        bubble2.classList.remove('hidden');
      } else {
        bubble2.classList.add('hidden');
      }
    }
  }

  // --- COMBO HIT COUNTER ---
  updateCombo() {
    const comboEl = document.getElementById('hudCombo');
    if (!comboEl) return;

    if (this.p1 && this.p1.comboHits >= 2 && this.p1.comboTimer > 0) {
      comboEl.textContent = `${this.p1.comboHits} HITS! 🔥`;
      comboEl.classList.remove('hidden');
    } else if (this.p2 && this.p2.comboHits >= 2 && this.p2.comboTimer > 0) {
      comboEl.textContent = `${this.p2.comboHits} HITS! ⚡`;
      comboEl.classList.remove('hidden');
    } else {
      comboEl.classList.add('hidden');
    }
  }

  updateCinematicDefense(delta) {
    // Pause ONLY attacks from the defending fighter while the other fighter executes an Ultimate
    const run = this.superManager.active;
    if (!run) return;
    const defender = run.opponent;

    // Discard only attack triggers so neither side can interrupt with punches/kicks/supers; allow movement/blocking normally
    if (window.inputController) {
      if (window.inputController.p1) {
        const p1 = window.inputController.p1;
        p1.punch = false; p1.kick = false; p1.grab = false; p1.super = false;
      }
      if (window.inputController.p2) {
        const p2 = window.inputController.p2;
        p2.punch = false; p2.kick = false; p2.grab = false; p2.super = false;
      }
    }

    if (this.superManager && typeof this.superManager.pauseOpponentAttacks === 'function') {
      this.superManager.pauseOpponentAttacks(defender);
    } else if (defender) {
      defender.isAttackPausedBySuper = true;
      defender.bufferedAction = null;
      defender.pendingMove = null;
      if (typeof defender.isAttackState === 'function' && defender.isAttackState()) {
        defender.state = 'idle';
        defender.stateTimer = 0;
        defender.actionTime = 0;
      }
    }
  }

  separateFighters() {
    if (!this.p1 || !this.p2 || !this.p1.isGrounded || !this.p2.isGrounded ||
        this.p1.isDead || this.p2.isDead || this.p1.state === 'swept_ground' || this.p2.state === 'swept_ground') return;
    const minDistance = 1.05;
    const distance = this.p2.pos.x - this.p1.pos.x;
    if (Math.abs(distance) >= minDistance) return;
    const direction = distance === 0 ? 1 : Math.sign(distance);
    const correction = (minDistance - Math.abs(distance)) * 0.5;
    this.p1.pos.x = Math.max(-9.5, Math.min(9.5, this.p1.pos.x - direction * correction));
    this.p2.pos.x = Math.max(-9.5, Math.min(9.5, this.p2.pos.x + direction * correction));
    this.p1.updateModelTransform();
    this.p2.updateModelTransform();
  }

  // --- IMPACT HIT-STOP (2-3 FRAME CRUNCH) ---
  triggerHitStop(duration = 0.048) {
    this.hitStopTimer = Math.max(this.hitStopTimer || 0, duration);
  }

  applyFighterMovement(fighter, input, canExecuteAttack) {
    if (!fighter || !input) return;
    // Always sync block state even during active block so releasing H/V/B never locks movement
    fighter.isManualBlocking = !!input.block;
    fighter.isBlocking = fighter.isManualBlocking ||
      (fighter.facing === 1 && !!input.left && !input.down) ||
      (fighter.facing === -1 && !!input.right && !input.down);

    if (fighter.canMove()) {
      fighter.crouch(!!input.down);
      if (!fighter.isCrouching) {
        if (input.left && input.right) {
          if (input.lastHoriz === -1) fighter.moveLeft();
          else if (input.lastHoriz === 1) fighter.moveRight();
          else fighter.stopMoving();
        } else if (input.left) {
          fighter.moveLeft();
        } else if (input.right) {
          fighter.moveRight();
        } else {
          fighter.stopMoving();
        }
      }
      if (input.up) fighter.jump();
    }

    if (canExecuteAttack) {
      if (input.punch) {
        fighter.pendingMove = fighter.isGrounded && input.down ? { moveType:'sweep', name:'Sweep', damage:20, range:2.45 } : null;
        fighter.punch();
        input.punch = false;
      }
      if (input.kick) {
        fighter.pendingMove = fighter.isGrounded && input.down
          ? { moveType:'sweep', name:'Sweep', damage:20, range:2.45 }
          : (!fighter.isGrounded ? { airType: input.down ? 'air_dive_kick' : ((input.left && fighter.facing === -1 || input.right && fighter.facing === 1) ? 'air_forward_kick' : 'air_kick') } : null);
        fighter.kick();
        input.kick = false;
      }
      if (input.grab) { fighter.grab(); input.grab = false; }
      if (input.super) { fighter.triggerSuper(); input.super = false; }
    } else {
      input.punch = false; input.kick = false; input.grab = false; input.super = false;
    }
  }

  // --- MAIN LOOP ---
  update() {
    const delta = Math.min(this.clock.getDelta(), 0.05);

    if (this.state === 'INTRO') {
      this.introTimer -= delta;

      // Skip intro cleanly if player presses punch/kick
      const p1In = window.inputController ? window.inputController.p1 : null;
      if (p1In && (p1In.punch || p1In.kick || p1In.super)) {
        p1In.punch = false; p1In.kick = false; p1In.super = false;
        this.introTimer = 0;
      }

      if (this.introStage === 1 && this.introTimer <= 1.55) {
        this.introStage = 2;
        if (this.p1.state === 'intro') { this.p1.state = 'idle'; this.p1.stateTimer = 0; }
        this.p2.state = 'intro';
        this.p2.stateTimer = 1.25;
        this.p2.actionTime = 0;
        this.p2.sayBubble(this.p2.config.quotes.intro, 2.0);
        if (this.scene3D && this.p2Char.themeColor) {
          this.scene3D.spawn3DHitSparks(new THREE.Vector3(this.p2.pos.x, 1.35, 0.25), new THREE.Color(this.p2Char.themeColor).getHex(), 18);
        }
      }

      const focus = this.introStage === 1 ? this.p1 : this.p2;
      this.p1.update(this.p2, delta);
      this.p2.update(this.p1, delta);
      this.scene3D.updateProjectiles([this.p1, this.p2], delta);
      this.scene3D.updateCamera(this.p1.pos, this.p2.pos, this.introTimer > 0.35 ? { intro: true, focusPos: focus.pos, facing: focus.facing } : false, delta);
      this.updateHUD();
      this.updateSpeechBubbles();

      const koText = document.getElementById('koOverlayText');
      if (this.introTimer <= 0.45 && this.introTimer > 0 && koText) {
        koText.textContent = "FIGHT!! 🔥";
        koText.classList.remove('hidden');
      }

      if (this.introTimer <= 0) {
        this.p1.state = 'idle'; this.p1.stateTimer = 0;
        this.p2.state = 'idle'; this.p2.stateTimer = 0;
        if (koText) koText.classList.add('hidden');
        this.state = 'FIGHT';
        if (window.soundEngine) window.soundEngine.playKOBell();
      }
      this.scene3D.render();
      return;
    }

    if (this.state === 'FIGHT') {
      if (this.isPaused) {
        this.scene3D.render();
        return;
      }
      if (this.hitStopTimer > 0 && !this.superCinematic.active) {
        this.hitStopTimer -= delta;
        this.scene3D.updateCamera(this.p1.pos, this.p2.pos, this.superManager.cameraState() || false, delta);
        this.scene3D.render();
        return;
      }
      if (!this.superCinematic.active) {
        this.matchTime -= delta;
        if (this.matchTime <= 0) {
          this.matchTime = 0;
          if (this.p1.health > this.p2.health) this.onFighterKilled(this.p2);
          else this.onFighterKilled(this.p1);
          return;
        }
      } else {
        this.updateCinematicDefense(delta);
      }

      // Movement & block controls run throughout the fight; attacks are paused only on the defending fighter during an Ultimate
      this.applyFighterMovement(this.p1, window.inputController.p1, !this.superCinematic.active && !this.p1.isAttackPausedBySuper);

      if (this.gameMode === 'local2p') {
        this.applyFighterMovement(this.p2, window.inputController.p2, !this.superCinematic.active && !this.p2.isAttackPausedBySuper);
      } else if (this.ai) {
        this.ai.update(delta);
      }

      this.p1.update(this.p2, delta);
      this.p2.update(this.p1, delta);
      this.separateFighters();
      this.superManager.update(delta);
      this.scene3D.updateProjectiles([this.p1, this.p2], delta);
      this.scene3D.updateStatusEffects([this.p1, this.p2], delta);
      this.scene3D.updateCamera(this.p1.pos, this.p2.pos, this.superManager.cameraState() || false, delta);
      this.updateHUD();
      this.updateSpeechBubbles();
      this.updateCombo();
    } else if (this.state === 'STAGE2_TAG') {
      this.updateRaphStage2Tag(delta);
    } else if (this.state === 'KO') {
      this.stateTimer -= delta;
      if (this.p1 && this.p2) {
        this.p1.update(this.p2, delta);
        this.p2.update(this.p1, delta);
        this.scene3D.updateProjectiles([this.p1, this.p2], delta);
        this.scene3D.updateStatusEffects([this.p1, this.p2], delta);
        this.scene3D.updateCamera(this.p1.pos, this.p2.pos, true, delta);
        this.updateSpeechBubbles();
      }
      if (this.stateTimer <= 0) {
        this.showVictoryScreen();
      }
    } else {
      // In TITLE or SELECT screens: keep fighters breathing & animated on stage!
      if (this.p1 && this.p2) {
        this.p1.update(this.p2, delta);
        this.p2.update(this.p1, delta);
        this.scene3D.updateCamera(this.p1.pos, this.p2.pos, false, delta);
      }
    }

    this.scene3D.render();
  }

  updateHUD() {
    if (!this.p1 || !this.p2) return;

    // Calculate Health Percentages
    const p1Pct = Math.max(0, (this.p1.health / this.p1.maxHealth) * 100);
    const p2Pct = Math.max(0, (this.p2.health / this.p2.maxHealth) * 100);

    this.p1LagHealth += (p1Pct - this.p1LagHealth) * 0.08;
    this.p2LagHealth += (p2Pct - this.p2LagHealth) * 0.08;

    document.getElementById('hudP1Health').style.width = `${p1Pct}%`;
    document.getElementById('hudP1Lag').style.width = `${this.p1LagHealth}%`;

    document.getElementById('hudP2Health').style.width = `${p2Pct}%`;
    document.getElementById('hudP2Lag').style.width = `${this.p2LagHealth}%`;

    document.getElementById('hudP1Super').style.width = `${this.p1.superMeter}%`;
    document.getElementById('hudP2Super').style.width = `${this.p2.superMeter}%`;

    document.getElementById('hudTimer').textContent = Math.ceil(this.matchTime);

    // Shakti Super / Rage Status Indicator
    const p1SuperBadge = document.getElementById('hudP1SuperText');
    if (this.p1.rageTriggered && this.p1.superMeter >= 100) {
      p1SuperBadge.textContent = '🔥 CRITICAL SHAKTI! PRESS SPACE / L!';
      p1SuperBadge.classList.add('glow');
    } else if (this.p1.superMeter >= 100) {
      p1SuperBadge.textContent = '🔥 SHAKTI READY! (Space / L)';
      p1SuperBadge.classList.add('glow');
    } else {
      p1SuperBadge.textContent = `SHAKTI: ${Math.round(this.p1.superMeter)}%`;
      p1SuperBadge.classList.remove('glow');
    }

    const p2SuperBadge = document.getElementById('hudP2SuperText');
    if (p2SuperBadge) {
      p2SuperBadge.textContent = this.p2.superMeter >= 100 ? 'SHAKTI 100%' : `SHAKTI: ${Math.round(this.p2.superMeter)}%`;
    }
  }

  initLoop() {
    const animate = () => {
      this.update();
      requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.gameInstance = new GameApp3D();
});
