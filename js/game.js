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
    this.fuzanStage2Used = { p1: false, p2: false };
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
      if (this.tagStage.avatarFighter && this.tagStage.avatarFighter !== this.p1 && this.tagStage.avatarFighter !== this.p2) {
        this.tagStage.avatarFighter.destroy();
      }
      this.tagStage = null;
    }
    this.raphStage2Used = { p1: false, p2: false };
    this.fuzanStage2Used = { p1: false, p2: false };
    this.scene3D.clearStatusEffects();
    if (window.soundEngine && typeof window.soundEngine.stopKabirEntryBGM === 'function') {
      window.soundEngine.stopKabirEntryBGM();
    }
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

    // Reset fighters to battle positions with full HP (always restore base character if Stage-2 partner swapped in)
    if (this.p1Char && this.p1Char.isTagPartner && this.p1Char.parentCharacterId && typeof window.getCharacterById === 'function') {
      this.p1Char = window.getCharacterById(this.p1Char.parentCharacterId);
    }
    if (this.p2Char && this.p2Char.isTagPartner && this.p2Char.parentCharacterId && typeof window.getCharacterById === 'function') {
      this.p2Char = window.getCharacterById(this.p2Char.parentCharacterId);
    }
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
    if (loser && loser.config && loser.config.id === 'fuzan') {
      const slot = loser === this.p1 ? 'p1' : 'p2';
      if (!this.fuzanStage2Used[slot]) {
        this.fuzanStage2Used[slot] = true;
        this.startFuzanStage2TagIn(loser, loser === this.p1);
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
    defeatedRaph.pos.x = Math.max(-5.8, Math.min(5.8, defeatedRaph.pos.x));
    defeatedRaph.facing = loserIsP1 ? 1 : -1;
    defeatedRaph.state = 'raph_defeat_slump';
    defeatedRaph.stateTimer = 99;
    defeatedRaph.actionTime = 0;
    defeatedRaph.sayBubble("Sab khatam ho gaya... mera protein... mera sapna... 😔", 3.2);

    if (this.scene3D && typeof this.scene3D.spawnFettaCloudAndRain === 'function') {
      this.scene3D.spawnFettaCloudAndRain(defeatedRaph.pos.x, 3.0, 1.3);
    }
    if (window.soundEngine) {
      if (typeof window.soundEngine.startKabirEntryBGM === 'function') {
        window.soundEngine.startKabirEntryBGM();
      }
      if (typeof window.soundEngine.playFettaRain === 'function') {
        window.soundEngine.playFettaRain();
      }
    }

    if (survivor) {
      survivor.state = 'idle';
      survivor.stateTimer = 0;
      survivor.vel.x = 0;
      survivor.pos.x = loserIsP1 ? Math.max(3.6, survivor.pos.x) : Math.min(-3.6, survivor.pos.x);
      survivor.facing = loserIsP1 ? -1 : 1;
    }

    const spawnX = loserIsP1 ? -11.4 : 11.4;
    const comfortX = Math.max(-7.5, Math.min(7.5, defeatedRaph.pos.x + (loserIsP1 ? -1.25 : 1.25)));
    const fightX = Math.max(-5.0, Math.min(5.0, defeatedRaph.pos.x + (loserIsP1 ? 1.15 : -1.15)));
    const kabirFighter = new Fighter3D(this.scene3D, kabirCfg, spawnX, loserIsP1);
    kabirFighter.facing = defeatedRaph.pos.x >= spawnX ? 1 : -1;
    kabirFighter.state = 'kabir_walk_slow';
    kabirFighter.superMeter = 50;
    if (kabirFighter.model && kabirFighter.model.root) {
      kabirFighter.model.root.visible = false;
    }

    const koText = document.getElementById('koOverlayText');
    if (koText) {
      koText.textContent = "STAGE 2: BROTHERHOOD... 🔥";
      koText.classList.remove('hidden');
    }
    const comboEl = document.getElementById('hudCombo');
    if (comboEl) comboEl.classList.add('hidden');

    // 32.0s dramatic Stage-2 cinema synced to the 13s-45s Bekhayali entry track
    this.state = 'STAGE2_TAG';
    this.tagStage = {
      defeatedRaph,
      survivor,
      kabirFighter,
      loserIsP1,
      spawnX,
      comfortX,
      fightX,
      raphOriginX: defeatedRaph.pos.x,
      act1End: 4.5,
      walkEnd: 12.0,
      comfortEnd: 20.5,
      igniteEnd: 27.5,
      cinemaDuration: 32.0,
      elapsed: 0,
      beats: {}
    };
  }

  updateRaphStage2Tag(delta) {
    const ts = this.tagStage;
    if (!ts) return;
    ts.elapsed += delta;
    const { defeatedRaph, survivor, kabirFighter, loserIsP1, beats } = ts;
    const dir = loserIsP1 ? 1 : -1;
    const el = ts.elapsed;

    // Hide initial overlay after 1.7s so faces & dialogue stay crystal clear during the cinema
    if (!beats.hideIntroText && el >= 1.75) {
      beats.hideIntroText = true;
      const koText = document.getElementById('koOverlayText');
      if (koText) koText.classList.add('hidden');
    }

    if (survivor) {
      survivor.state = 'idle';
      survivor.vel.x = 0;
      survivor.update(kabirFighter, delta);
    }

    let act = 1;
    if (el < ts.act1End) {
      // ACT 1 (0.0s - 4.5s): Solemn aftermath on bowed Fatta Master Raph under Fetta Rain
      act = 1;
      defeatedRaph.state = 'raph_defeat_slump';
      defeatedRaph.vel.x = 0;
      defeatedRaph.update(survivor || kabirFighter, delta);
      if (!beats.raphLine2 && el >= 2.65) {
        beats.raphLine2 = true;
        defeatedRaph.sayBubble("Kya ab koi saath nahi dega...? 💔😔", 2.4);
      }
    } else if (el < ts.walkEnd) {
      // ACT 2 (4.5s - 12.0s): Slow dramatic walk-in by Kabir Singh toward fallen brother
      act = 2;
      if (kabirFighter.model && kabirFighter.model.root) kabirFighter.model.root.visible = true;
      const walkT = Math.min(1, (el - ts.act1End) / (ts.walkEnd - ts.act1End));
      const easeWalk = 1 - Math.pow(1 - walkT, 1.4);
      kabirFighter.pos.x = ts.spawnX + (ts.comfortX - ts.spawnX) * easeWalk;
      kabirFighter.pos.y = 0;
      kabirFighter.facing = dir;
      kabirFighter.state = 'kabir_walk_slow';
      kabirFighter.update(defeatedRaph, delta);

      defeatedRaph.state = 'raph_defeat_slump';
      defeatedRaph.update(survivor || kabirFighter, delta);

      if (!beats.kabirApproach && el >= 6.4) {
        beats.kabirApproach = true;
        kabirFighter.sayBubble("Ruk ja mere bhai... abhi kahani baaki hai... 🩺", 3.6);
      }
    } else if (el < ts.comfortEnd) {
      // ACT 3 (12.0s - 20.5s): Emotional brotherhood interaction & shoulder comfort
      act = 3;
      kabirFighter.pos.x = ts.comfortX;
      kabirFighter.vel.x = 0;
      kabirFighter.facing = dir;
      kabirFighter.state = 'kabir_comfort';
      kabirFighter.update(defeatedRaph, delta);

      if (!beats.comfortStart) {
        beats.comfortStart = true;
        kabirFighter.sayBubble("Don't worry brother, I am still here... 🩺❤️", 3.2);
        if (this.scene3D) {
          this.scene3D.spawn3DHitSparks(new THREE.Vector3(defeatedRaph.pos.x, 1.65, 0.25), 0xfbbf24, 18);
        }
        if (window.soundEngine && typeof window.soundEngine.playKabirTagChime === 'function') {
          window.soundEngine.playKabirTagChime();
        }
      }
      if (!beats.raphLooksUp && el >= 15.6) {
        beats.raphLooksUp = true;
        defeatedRaph.sayBubble("Kabir bhai... aap aa gaye?! 😔🙏", 2.8);
      }
      if (!beats.kabirSamePath && el >= 18.0) {
        beats.kabirSamePath = true;
        kabirFighter.sayBubble("We are in same path, bhai... tera dard mera dard hai!! ❤️‍🔥", 3.2);
      }
      defeatedRaph.state = beats.raphLooksUp ? 'raph_look_kabir' : 'raph_defeat_slump';
      defeatedRaph.update(survivor || kabirFighter, delta);
    } else if (el < ts.igniteEnd) {
      // ACT 4 (20.5s - 27.5s): Passing the torch & Love Sign ignition facing the opponent
      act = 4;
      if (!beats.raphHope) {
        beats.raphHope = true;
        defeatedRaph.sayBubble("Chhodna mat inhe bhai... dikha do asli junoon!! 💪🔥", 2.8);
      }
      defeatedRaph.state = 'raph_look_kabir';
      defeatedRaph.update(survivor || kabirFighter, delta);

      const stepT = Math.min(1, (el - ts.comfortEnd) / 1.4);
      kabirFighter.pos.x = ts.comfortX + (ts.fightX - ts.comfortX) * stepT;
      kabirFighter.facing = dir;
      kabirFighter.kabirHeartActive = true;
      if (stepT < 1) {
        kabirFighter.state = 'kabir_walk_slow';
      } else {
        kabirFighter.state = 'kabir_ignite';
        if (!beats.igniteLine) {
          beats.igniteLine = true;
          kabirFighter.sayBubble("Jisne mere bhai ko rulaaya... AB USKI BAARI HAI!! ❤️☢️🔥", 3.6);
          if (this.scene3D) {
            this.scene3D.spawn3DHitSparks(new THREE.Vector3(kabirFighter.pos.x, 1.55, 0.25), 0xdc0928, 28);
            this.scene3D.triggerShake(0.35);
          }
        }
        if (this.scene3D && Math.random() < delta * 18) {
          this.scene3D.spawn3DHitSparks(new THREE.Vector3(kabirFighter.pos.x + (Math.random() - 0.5) * 0.9, 1.5 + Math.random() * 0.7, 0.25), 0xef4444, 2);
        }
      }
      kabirFighter.update(survivor, delta);
    } else if (el < ts.cinemaDuration) {
      // ACT 5 (27.5s - 32.0s): Raph steps away cleanly & Kabir locks into Stage-2 battle stance
      act = 5;
      const exitT = Math.min(1, (el - ts.igniteEnd) / 3.0);
      defeatedRaph.pos.x = ts.raphOriginX - dir * exitT * 6.5;
      defeatedRaph.facing = -dir;
      defeatedRaph.state = exitT < 0.98 ? 'kabir_walk_slow' : 'raph_defeat_slump';
      if (defeatedRaph.model && defeatedRaph.model.root && exitT >= 0.95) {
        defeatedRaph.model.root.visible = false;
      }
      defeatedRaph.update(survivor || kabirFighter, delta);

      kabirFighter.pos.x = ts.fightX;
      kabirFighter.facing = dir;
      if (el >= 30.2) {
        kabirFighter.kabirHeartActive = false;
        kabirFighter.state = 'idle';
      } else {
        kabirFighter.state = 'kabir_ignite';
      }
      if (!beats.finalReady && el >= 28.4) {
        beats.finalReady = true;
        kabirFighter.sayBubble("AAJA... STAGE 2 SHURU KARTE HAIN!! 🩺💥", 3.2);
      }
      if (!beats.bannerReady && el >= 30.7) {
        beats.bannerReady = true;
        const koText = document.getElementById('koOverlayText');
        if (koText) {
          koText.textContent = "STAGE 2: KABIR SINGH!! 🔥";
          koText.classList.remove('hidden');
        }
      }
      kabirFighter.update(survivor, delta);
    } else {
      this.completeRaphStage2TagIn();
      return;
    }

    this.scene3D.updateProjectiles([kabirFighter, survivor || defeatedRaph], delta);
    this.scene3D.updateStatusEffects([kabirFighter, survivor || defeatedRaph], delta);
    this.scene3D.updateCamera(
      kabirFighter.pos,
      defeatedRaph.pos,
      {
        stage2Cinema: true,
        act,
        elapsed: el,
        raphPos: defeatedRaph.pos,
        kabirPos: kabirFighter.pos,
        oppPos: survivor ? survivor.pos : null,
        kabirFacing: dir
      },
      delta
    );
    this.updateHUD();
    this.updateSpeechBubbles();
  }

  completeRaphStage2TagIn() {
    const ts = this.tagStage;
    if (!ts) return;
    const { defeatedRaph, survivor, kabirFighter, loserIsP1 } = ts;
    // Stop Bekhayali entry BGM immediately when it's time to fight!
    if (window.soundEngine && typeof window.soundEngine.stopKabirEntryBGM === 'function') {
      window.soundEngine.stopKabirEntryBGM();
    }
    if (defeatedRaph && typeof defeatedRaph.destroy === 'function') {
      defeatedRaph.destroy();
    }
    kabirFighter.kabirHeartActive = false;
    kabirFighter.state = 'idle';
    kabirFighter.stateTimer = 0;
    kabirFighter.actionTime = 0;
    kabirFighter.health = kabirFighter.maxHealth;
    kabirFighter.vel.x = 0;
    if (kabirFighter.model && kabirFighter.model.root) kabirFighter.model.root.visible = true;
    if (survivor && survivor.pos) {
      kabirFighter.facing = survivor.pos.x >= kabirFighter.pos.x ? 1 : -1;
    }

    if (loserIsP1) {
      this.p1 = kabirFighter;
      this.p1LagHealth = 100;
      const nm = document.getElementById('hudP1Name');
      if (nm) nm.textContent = kabirFighter.name;
      const av = document.getElementById('hudP1Avatar');
      if (av && kabirFighter.config.avatar) av.style.backgroundImage = `url(${kabirFighter.config.avatar})`;
    } else {
      this.p2 = kabirFighter;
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
      koText.textContent = "STAGE 2: FIGHT!! 🔥";
      koText.classList.remove('hidden');
      setTimeout(() => { if (koText) koText.classList.add('hidden'); }, 950);
    }
    this.tagStage = null;
    this.state = 'FIGHT';
    if (window.soundEngine) {
      window.soundEngine.playKOBell();
      window.soundEngine.startBGM();
    }
  }

  startFuzanStage2TagIn(defeatedFuzan, loserIsP1) {
    const survivor = loserIsP1 ? this.p2 : this.p1;
    const avatarCfg = typeof window.getCharacterById === 'function' ? window.getCharacterById('fuzan_avatar') : null;
    if (!avatarCfg) {
      this.state = 'KO';
      return;
    }
    defeatedFuzan.isDead = false;
    defeatedFuzan.health = 0;
    defeatedFuzan.vel.x = 0;
    defeatedFuzan.vel.y = 0;
    defeatedFuzan.pos.y = 0;
    defeatedFuzan.isGrounded = true;
    defeatedFuzan.state = 'fuzan_defeat_slump';
    defeatedFuzan.stateTimer = 999;
    defeatedFuzan.actionTime = 0;
    defeatedFuzan.facing = loserIsP1 ? 1 : -1;
    defeatedFuzan.sayBubble("Wait... EYWA IS CALLING MY AVATAR FORM!! 🔵🌿", 2.1);

    if (survivor) {
      survivor.vel.x = 0;
      survivor.vel.y = 0;
      survivor.state = 'idle';
      survivor.pos.x = loserIsP1 ? Math.max(3.8, survivor.pos.x) : Math.min(-3.8, survivor.pos.x);
      survivor.facing = loserIsP1 ? -1 : 1;
    }

    const avatarFighter = new Fighter3D(this.scene3D, avatarCfg, defeatedFuzan.pos.x, loserIsP1);
    avatarFighter.facing = survivor ? (survivor.pos.x >= defeatedFuzan.pos.x ? 1 : -1) : (loserIsP1 ? 1 : -1);
    avatarFighter.state = 'fuzan_avatar_awaken';
    avatarFighter.superMeter = 70;
    if (avatarFighter.model && avatarFighter.model.root) avatarFighter.model.root.visible = false;

    const koText = document.getElementById('koOverlayText');
    if (koText) {
      koText.textContent = "STAGE 2: PANDORA AWAKENS!! 🔵🌿";
      koText.classList.remove('hidden');
    }
    const comboEl = document.getElementById('hudCombo');
    if (comboEl) comboEl.classList.add('hidden');
    if (window.soundEngine && typeof window.soundEngine.playAvatarAwaken === 'function') {
      window.soundEngine.playAvatarAwaken();
    }

    this.state = 'STAGE2_TAG';
    this.tagStage = {
      mode: 'fuzan_avatar',
      defeatedFuzan,
      survivor,
      avatarFighter,
      loserIsP1,
      awakened: false,
      elapsed: 0,
      cinemaDuration: 6.2,
      beats: {}
    };
  }

  updateFuzanStage2Tag(delta) {
    const ts = this.tagStage;
    if (!ts) return;
    ts.elapsed += delta;
    const { defeatedFuzan, survivor, avatarFighter, loserIsP1, beats } = ts;
    const dir = loserIsP1 ? 1 : -1;
    const el = ts.elapsed;

    if (!beats.hideIntroText && el >= 1.65) {
      beats.hideIntroText = true;
      const koText = document.getElementById('koOverlayText');
      if (koText) koText.classList.add('hidden');
    }
    if (survivor) {
      survivor.state = 'idle';
      survivor.vel.x = 0;
      survivor.update(avatarFighter, delta);
    }

    if (el < 2.2) {
      defeatedFuzan.state = 'fuzan_defeat_slump';
      defeatedFuzan.update(survivor || avatarFighter, delta);
      if (this.scene3D && Math.random() < delta * 18) {
        this.scene3D.spawn3DHitSparks(new THREE.Vector3(defeatedFuzan.pos.x + (Math.random() - 0.5) * 1.4, 0.8 + Math.random() * 1.8, 0.25), 0x00e5ff, 3);
      }
    } else if (el < ts.cinemaDuration) {
      if (!ts.awakened) {
        ts.awakened = true;
        if (defeatedFuzan.model && defeatedFuzan.model.root) defeatedFuzan.model.root.visible = false;
        if (avatarFighter.model && avatarFighter.model.root) avatarFighter.model.root.visible = true;
        avatarFighter.pos.x = defeatedFuzan.pos.x;
        avatarFighter.state = 'fuzan_avatar_awaken';
        avatarFighter.actionTime = 0;
        avatarFighter.sayBubble("I SEE YOU!! PANDORA AVATAR AWAKENED!! 🔵🔱", 2.8);
        if (survivor) survivor.sayBubble("HE BECAME A BLUE NA'VI GIANT?! 😱🔵", 2.2);
        if (this.scene3D) {
          this.scene3D.spawnImpactFlash(new THREE.Vector3(avatarFighter.pos.x, 1.8, 0.2), 0x00e5ff, "NA'VI AWAKENING!! 🔵🌿");
          this.scene3D.spawn3DHitSparks(new THREE.Vector3(avatarFighter.pos.x, 1.6, 0.2), 0x38bdf8, 36);
          this.scene3D.triggerShake(0.65);
        }
        if (window.soundEngine && typeof window.soundEngine.playAvatarAwaken === 'function') {
          window.soundEngine.playAvatarAwaken();
        }
      }
      if (!beats.bannerReady && el >= 4.4) {
        beats.bannerReady = true;
        const koText = document.getElementById('koOverlayText');
        if (koText) {
          koText.textContent = "STAGE 2: FUZAN AVATAR!! 🔵🔱";
          koText.classList.remove('hidden');
        }
      }
      avatarFighter.state = 'fuzan_avatar_awaken';
      avatarFighter.update(survivor, delta);
      if (this.scene3D && Math.random() < delta * 14) {
        this.scene3D.spawn3DHitSparks(new THREE.Vector3(avatarFighter.pos.x + (Math.random() - 0.5) * 1.8, 0.5 + Math.random() * 2.4, 0.2), 0x22d3ee, 2);
      }
    } else {
      this.completeFuzanStage2TagIn();
      return;
    }

    this.scene3D.updateProjectiles([avatarFighter, survivor || defeatedFuzan], delta);
    this.scene3D.updateStatusEffects([avatarFighter, survivor || defeatedFuzan], delta);
    this.scene3D.updateCamera(
      avatarFighter.pos,
      survivor ? survivor.pos : defeatedFuzan.pos,
      {
        stage2Cinema: true,
        act: ts.awakened ? 4 : 1,
        elapsed: el,
        raphPos: defeatedFuzan.pos,
        kabirPos: avatarFighter.pos,
        oppPos: survivor ? survivor.pos : null,
        kabirFacing: dir
      },
      delta
    );
    this.updateHUD();
    this.updateSpeechBubbles();
  }

  completeFuzanStage2TagIn() {
    const ts = this.tagStage;
    if (!ts) return;
    const { defeatedFuzan, survivor, avatarFighter, loserIsP1 } = ts;
    if (defeatedFuzan && typeof defeatedFuzan.destroy === 'function') {
      defeatedFuzan.destroy();
    }
    avatarFighter.state = 'idle';
    avatarFighter.stateTimer = 0;
    avatarFighter.actionTime = 0;
    avatarFighter.health = avatarFighter.maxHealth;
    avatarFighter.vel.x = 0;
    if (avatarFighter.model && avatarFighter.model.root) avatarFighter.model.root.visible = true;
    if (survivor && survivor.pos) avatarFighter.facing = survivor.pos.x >= avatarFighter.pos.x ? 1 : -1;

    if (loserIsP1) {
      this.p1 = avatarFighter;
      this.p1LagHealth = 100;
      const nm = document.getElementById('hudP1Name');
      if (nm) nm.textContent = avatarFighter.name;
      const av = document.getElementById('hudP1Avatar');
      if (av && avatarFighter.config.avatar) av.style.backgroundImage = `url(${avatarFighter.config.avatar})`;
    } else {
      this.p2 = avatarFighter;
      this.p2LagHealth = 100;
      const nm = document.getElementById('hudP2Name');
      if (nm) nm.textContent = avatarFighter.name;
      const av = document.getElementById('hudP2Avatar');
      if (av && avatarFighter.config.avatar) av.style.backgroundImage = `url(${avatarFighter.config.avatar})`;
    }
    if (this.ai) {
      if (loserIsP1) this.ai.opponent = avatarFighter;
      else this.ai.fighter = avatarFighter;
    }

    this.matchTime = Math.max(this.matchTime, 45);
    const koText = document.getElementById('koOverlayText');
    if (koText) {
      koText.textContent = "STAGE 2: FIGHT!! 🔵🔱";
      koText.classList.remove('hidden');
      setTimeout(() => { if (koText) koText.classList.add('hidden'); }, 950);
    }
    this.tagStage = null;
    this.state = 'FIGHT';
    if (window.soundEngine) {
      window.soundEngine.playKOBell();
      window.soundEngine.startBGM();
    }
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
    if (window.soundEngine) {
      window.soundEngine.stopBGM();
      if (typeof window.soundEngine.stopKabirEntryBGM === 'function') window.soundEngine.stopKabirEntryBGM();
    }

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
    const f1 = ts ? (ts.mode === 'fuzan_avatar' ? (ts.awakened ? ts.avatarFighter : ts.defeatedFuzan) : ts.defeatedRaph) : this.p1;
    const f2 = ts ? (ts.mode === 'fuzan_avatar' ? ts.survivor : ts.kabirFighter) : this.p2;

    const bubbleHeight = ts ? 2.68 : 3.2;

    if (f1 && bubble1) {
      if (f1.bubbleText && f1.bubbleTimer > 0) {
        const screenPos = this.scene3D.toScreenPosition(
          new THREE.Vector3(f1.pos.x, f1.pos.y + bubbleHeight, 0)
        );
        const clampX = f1.shilionPanicFlee && typeof window !== 'undefined'
          ? Math.max(130, Math.min((window.innerWidth || 1280) - 130, screenPos.x))
          : screenPos.x;
        bubble1.style.left = `${clampX}px`;
        bubble1.style.top = `${(ts || f1.shilionPanicFlee) ? Math.max(115, screenPos.y) : screenPos.y}px`;
        bubble1.textContent = f1.bubbleText;
        bubble1.classList.remove('hidden');
      } else {
        bubble1.classList.add('hidden');
      }
    }

    if (f2 && bubble2) {
      if (f2.bubbleText && f2.bubbleTimer > 0) {
        const screenPos = this.scene3D.toScreenPosition(
          new THREE.Vector3(f2.pos.x, f2.pos.y + bubbleHeight, 0)
        );
        const clampX = f2.shilionPanicFlee && typeof window !== 'undefined'
          ? Math.max(130, Math.min((window.innerWidth || 1280) - 130, screenPos.x))
          : screenPos.x;
        bubble2.style.left = `${clampX}px`;
        bubble2.style.top = `${(ts || f2.shilionPanicFlee) ? Math.max(115, screenPos.y) : screenPos.y}px`;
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

      // Movement & block controls run throughout the fight; attacks & panicked-flee targets stay automated
      if (!this.p1.shilionPanicFlee) {
        this.applyFighterMovement(this.p1, window.inputController.p1, !this.superCinematic.active && !this.p1.isAttackPausedBySuper);
      }

      if (this.gameMode === 'local2p') {
        if (!this.p2.shilionPanicFlee) {
          this.applyFighterMovement(this.p2, window.inputController.p2, !this.superCinematic.active && !this.p2.isAttackPausedBySuper);
        }
      } else if (this.ai && !this.p2.shilionPanicFlee) {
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
      if (this.tagStage && this.tagStage.mode === 'fuzan_avatar') {
        this.updateFuzanStage2Tag(delta);
      } else {
        this.updateRaphStage2Tag(delta);
      }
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
