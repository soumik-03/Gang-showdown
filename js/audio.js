/**
 * ===================================================================
 *  PROCEDURAL ARCADE AUDIO ENGINE (Web Audio API)
 * ===================================================================
 *  Generates all fighting game sound effects dynamically in browser.
 *  Zero external MP3 dependencies - works 100% offline and instantly.
 */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.isMuted = false;
    this.bgmPlaying = false;
    this.bgmTimer = null;
    this.beatStep = 0;
    this.voiceCache = new Map();
    this.rawAudioCache = new Map();
    this.blobUrlCache = new Map();
    this.decodedBuffers = new Map();
    this.rawFetchPromises = new Map();
    this.decodePromises = new Map();
    this.activeVoices = new Set();

    // Unlock AudioContext on first user interaction & preload Goku's Kamehameha MP3 immediately
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      const unlock = () => this.init();
      document.addEventListener('pointerdown', unlock, { passive: true });
      document.addEventListener('keydown', unlock, { passive: true });
    }
    this.preloadVoiceClip('assets/audio/goku_kamehameha.mp3?v=1.0');
    this.preloadVoiceClip('assets/audio/itachi_amaterasu.mp3?v=1.0');
    this.preloadVoiceClip('assets/audio/candymal_umang.mp3?v=1.0');
    this.preloadVoiceClip('assets/audio/fuzan_domain.m4a?v=1.0');
    this.preloadVoiceClip('assets/audio/ubham_gun_pick.ogg?v=1.0');
    this.raphBeatTimes = null;
    this.raphBeatEnds = null;
    this.preloadVoiceClip('assets/audio/raph_fetta.ogg?v=1.0');
    this.kabirBgmHandle = null;
    this.preloadVoiceClip('assets/audio/kabir_entry.mp3?v=1.0');
    this.preloadVoiceClip('assets/audio/mala_peacock.mp3?v=1.0');
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      const res = this.ctx.resume();
      if (res && typeof res.catch === 'function') res.catch(() => {});
    }
    if (this.ctx && typeof this.ctx.decodeAudioData === 'function') {
      this.rawAudioCache.forEach((buf, src) => {
        if (!this.decodedBuffers.has(src) && !this.decodePromises.has(src)) {
          this._decodeBuffer(src, buf);
        }
      });
    }
  }

  preloadVoiceClip(src) {
    if (!src) return null;
    if (this.rawAudioCache.has(src)) {
      if (this.ctx && !this.decodedBuffers.has(src) && !this.decodePromises.has(src)) {
        return this._decodeBuffer(src, this.rawAudioCache.get(src));
      }
      return Promise.resolve(this.decodedBuffers.get(src) || null);
    }
    if (this.rawFetchPromises.has(src)) return this.rawFetchPromises.get(src);
    if (typeof fetch !== 'function') return null;

    const fetchPromise = fetch(src)
      .then((res) => (res && res.ok ? res.arrayBuffer() : null))
      .then((arr) => {
        if (!arr) return null;
        this.rawAudioCache.set(src, arr);
        if (typeof Blob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && !this.blobUrlCache.has(src)) {
          const mime = src.includes('.m4a') ? 'audio/mp4' : (src.includes('.ogg') ? 'audio/ogg' : 'audio/mpeg');
          this.blobUrlCache.set(src, URL.createObjectURL(new Blob([arr], { type: mime })));
        }
        if (this.ctx && typeof this.ctx.decodeAudioData === 'function') {
          return this._decodeBuffer(src, arr);
        }
        return null;
      })
      .catch(() => null);
    this.rawFetchPromises.set(src, fetchPromise);
    return fetchPromise;
  }

  _decodeBuffer(src, arr) {
    if (!this.ctx || typeof this.ctx.decodeAudioData !== 'function' || !arr) return Promise.resolve(null);
    if (this.decodedBuffers.has(src)) return Promise.resolve(this.decodedBuffers.get(src));
    if (this.decodePromises.has(src)) return this.decodePromises.get(src);
    try {
      const copy = arr.slice(0);
      const decPromise = this.ctx.decodeAudioData(copy).then((decoded) => {
        if (decoded) {
          this.decodedBuffers.set(src, decoded);
          if (src.includes('raph_fetta.ogg')) {
            this._analyzeRaphVoiceBeats(decoded);
          }
        }
        return decoded || null;
      }).catch(() => null);
      this.decodePromises.set(src, decPromise);
      return decPromise;
    } catch (_) {
      return Promise.resolve(null);
    }
  }

  _analyzeRaphVoiceBeats(audioBuffer) {
    if (!audioBuffer || typeof audioBuffer.getChannelData !== 'function') return null;
    const ch = audioBuffer.getChannelData(0);
    const sr = audioBuffer.sampleRate || 48000;
    const win = Math.max(1, Math.floor(sr * 0.025));
    const bucketRms = [];
    let peak = 0;
    for (let i = 0; i < ch.length; i += win) {
      let sum = 0;
      const end = Math.min(ch.length, i + win);
      for (let j = i; j < end; j++) sum += ch[j] * ch[j];
      const rms = Math.sqrt(sum / Math.max(1, end - i));
      bucketRms.push(rms);
      if (rms > peak) peak = rms;
    }
    const thresh = Math.max(0.012, peak * 0.14);
    let segments = [];
    let curStart = -1;
    for (let k = 0; k < bucketRms.length; k++) {
      if (bucketRms[k] >= thresh) {
        if (curStart < 0) curStart = k * 0.025;
      } else if (curStart >= 0) {
        const curEnd = k * 0.025;
        if (curEnd - curStart >= 0.065) segments.push({ start: curStart, end: curEnd });
        curStart = -1;
      }
    }
    if (curStart >= 0) {
      const curEnd = bucketRms.length * 0.025;
      if (curEnd - curStart >= 0.065) segments.push({ start: curStart, end: curEnd });
    }
    while (segments.length > 4) {
      let bestIdx = 0;
      let minGap = Infinity;
      for (let i = 0; i < segments.length - 1; i++) {
        const gap = segments[i + 1].start - segments[i].end;
        if (gap < minGap) { minGap = gap; bestIdx = i; }
      }
      segments[bestIdx] = { start: segments[bestIdx].start, end: segments[bestIdx + 1].end };
      segments.splice(bestIdx + 1, 1);
    }
    if (segments.length === 4) {
      this.raphBeatTimes = segments.map(s => Number(s.start.toFixed(3)));
      this.raphBeatEnds = segments.map(s => Number(s.end.toFixed(3)));
    }
    return this.raphBeatTimes;
  }

  getRaphBeatTimes() {
    if (Array.isArray(this.raphBeatTimes) && this.raphBeatTimes.length === 4) {
      return this.raphBeatTimes;
    }
    return [0.05, 0.78, 1.55, 2.95];
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.isMuted) {
      if (this.bgmPlaying) this.stopBGM();
      this.stopKabirEntryBGM();
      this.activeVoices.forEach((entry) => {
        try {
          if (typeof entry.stop === 'function') entry.stop();
          else if (typeof entry.pause === 'function') { entry.pause(); entry.currentTime = 0; }
        } catch (_) {}
      });
      this.activeVoices.clear();
    }
    return this.isMuted;
  }

  _playDecodedBuffer(buffer, gainValue = 1.75) {
    if (this.isMuted || !this.ctx || !buffer || typeof this.ctx.createBufferSource !== 'function') return false;
    const startSource = () => {
      if (this.isMuted) return;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainValue, this.ctx.currentTime);
      source.connect(gain);
      gain.connect(this.ctx.destination);
      this.activeVoices.add(source);
      source.onended = () => { this.activeVoices.delete(source); };
      source.start(0);
    };
    if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      const res = this.ctx.resume();
      if (res && typeof res.then === 'function') { res.then(startSource).catch(() => {}); return true; }
    }
    startSource();
    return true;
  }

  _playHtmlAudio(src, volume = 1.0) {
    if (this.isMuted || !src || typeof Audio !== 'function') return false;
    try {
      const playUrl = this.blobUrlCache.get(src) || src;
      const clip = new Audio(playUrl);
      clip.volume = Math.max(0, Math.min(1, volume));
      this.activeVoices.add(clip);
      clip.onended = () => { this.activeVoices.delete(clip); };
      const p = clip.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return true;
    } catch (_) {
      return false;
    }
  }

  playVoiceClip(src, volume = 1.75) {
    if (this.isMuted || !src) return false;
    this.init();

    // 1. Synchronous Web Audio decoded buffer playback (zero latency, zero HTTP Range issues, gain-boosted)
    const decoded = this.decodedBuffers.get(src);
    if (decoded && this._playDecodedBuffer(decoded, volume)) {
      return true;
    }

    // 2. Synchronous in-memory Blob HTMLAudio playback if fetch finished before decodeAudioData completed/failed
    if (this.blobUrlCache.has(src)) {
      return this._playHtmlAudio(src, Math.min(1, volume));
    }

    // 3. Kick off preload for next time and immediately play via HTMLAudio fallback inside user gesture
    this.preloadVoiceClip(src);
    return this._playHtmlAudio(src, Math.min(1, volume));
  }

  // --- SOUND EFFECTS ---

  playSelect() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.1);
  }

  playPunchLight() {
    if (this.isMuted) return;
    this.init();
    const now = this.ctx.currentTime;
    
    // Quick white noise burst + frequency pitch drop
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.1);
    
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playPunchHeavy() {
    if (this.isMuted) return;
    this.init();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(35, now + 0.18);
    
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playKick() {
    if (this.isMuted) return;
    this.init();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.16);

    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.16);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.16);
  }

  playBlock() {
    if (this.isMuted) return;
    this.init();
    const now = this.ctx.currentTime;

    // High metallic ping
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(750, now);
    osc.frequency.exponentialRampToValueAtTime(300, now + 0.12);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.12);
  }

  playWhoosh() {
    if (this.isMuted) return;
    this.init();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.linearRampToValueAtTime(280, now + 0.06);
    osc.frequency.linearRampToValueAtTime(90, now + 0.12);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.12);
  }

  playJump() {
    if (this.isMuted) return;
    this.init();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.15);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.15);
  }

  playSuperCharge() {
    if (this.isMuted) return;
    this.init();
    const now = this.ctx.currentTime;

    // Dramatic rising energy hum
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.7);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.linearRampToValueAtTime(0.4, now + 0.5);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.75);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.75);
  }

  playKamehamehaCharge() {
    if (this.isMuted) return;
    this.playVoiceClip('assets/audio/goku_kamehameha.mp3?v=1.0', 1.85);
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(); const gain = this.ctx.createGain();
    osc.type = 'triangle'; osc.frequency.setValueAtTime(180, now); osc.frequency.exponentialRampToValueAtTime(720, now + 0.95);
    gain.gain.setValueAtTime(0.015, now); gain.gain.linearRampToValueAtTime(0.06, now + 0.8); gain.gain.exponentialRampToValueAtTime(0.005, now + 1.05);
    osc.connect(gain); gain.connect(this.ctx.destination); osc.start(now); osc.stop(now + 1.05);
  }

  playAmaterasu() {
    if (this.isMuted) return;
    this.playVoiceClip('assets/audio/itachi_amaterasu.mp3?v=1.0', 1.85);
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(); const gain = this.ctx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(92, now); osc.frequency.exponentialRampToValueAtTime(38, now + 0.75);
    gain.gain.setValueAtTime(0.08, now); gain.gain.exponentialRampToValueAtTime(0.005, now + 0.8);
    osc.connect(gain); gain.connect(this.ctx.destination); osc.start(now); osc.stop(now + 0.8);
  }

  playUmangVati() {
    if (this.isMuted) return;
    this.playVoiceClip('assets/audio/candymal_umang.mp3?v=1.0', 1.9);
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(); const gain = this.ctx.createGain();
    osc.type = 'triangle'; osc.frequency.setValueAtTime(140, now); osc.frequency.exponentialRampToValueAtTime(320, now + 0.35);
    gain.gain.setValueAtTime(0.04, now); gain.gain.exponentialRampToValueAtTime(0.004, now + 0.4);
    osc.connect(gain); gain.connect(this.ctx.destination); osc.start(now); osc.stop(now + 0.4);
  }

  playFuzanDomain() {
    if (this.isMuted) return;
    this.playVoiceClip('assets/audio/fuzan_domain.m4a?v=1.0', 1.95);
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(); const gain = this.ctx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(115, now); osc.frequency.exponentialRampToValueAtTime(34, now + 1.1);
    gain.gain.setValueAtTime(0.07, now); gain.gain.exponentialRampToValueAtTime(0.004, now + 1.15);
    osc.connect(gain); gain.connect(this.ctx.destination); osc.start(now); osc.stop(now + 1.15);
  }

  playUbhamGunPick() {
    if (this.isMuted) return false;
    return this.playVoiceClip('assets/audio/ubham_gun_pick.ogg?v=1.0', 1.9);
  }

  playActivaRage() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Crisp 2-note finger whistle to summon the Activa 6G ("fweet-fweeeet!")
    const w1 = this.ctx.createOscillator();
    const w1G = this.ctx.createGain();
    w1.type = 'sine';
    w1.frequency.setValueAtTime(1750, now);
    w1.frequency.exponentialRampToValueAtTime(2480, now + 0.13);
    w1G.gain.setValueAtTime(0.001, now);
    w1G.gain.linearRampToValueAtTime(0.24, now + 0.03);
    w1G.gain.exponentialRampToValueAtTime(0.005, now + 0.15);
    w1.connect(w1G); w1G.connect(this.ctx.destination);
    w1.start(now); w1.stop(now + 0.16);

    const w2 = this.ctx.createOscillator();
    const w2G = this.ctx.createGain();
    const lfo = this.ctx.createOscillator();
    const lfoG = this.ctx.createGain();
    w2.type = 'sine';
    w2.frequency.setValueAtTime(2180, now + 0.18);
    w2.frequency.exponentialRampToValueAtTime(2760, now + 0.34);
    w2.frequency.exponentialRampToValueAtTime(2520, now + 0.56);
    lfo.frequency.setValueAtTime(18, now + 0.18);
    lfoG.gain.setValueAtTime(42, now + 0.18);
    lfo.connect(lfoG); lfoG.connect(w2.frequency);
    w2G.gain.setValueAtTime(0.001, now + 0.18);
    w2G.gain.linearRampToValueAtTime(0.28, now + 0.22);
    w2G.gain.exponentialRampToValueAtTime(0.005, now + 0.58);
    w2.connect(w2G); w2G.connect(this.ctx.destination);
    lfo.start(now + 0.18); lfo.stop(now + 0.59);
    w2.start(now + 0.18); w2.stop(now + 0.59);

    // 2. Incoming Activa 6G scooter purr & brake screech stop (0.35s..1.45s)
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now + 0.35);
    osc.frequency.setValueAtTime(78, now + 0.35);
    osc.frequency.exponentialRampToValueAtTime(158, now + 0.72);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.96);
    osc.frequency.exponentialRampToValueAtTime(185, now + 1.45);
    gain.gain.setValueAtTime(0.005, now + 0.35);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.65);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 1.50);
    osc.connect(lp); lp.connect(gain); gain.connect(this.ctx.destination);
    osc.start(now + 0.35); osc.stop(now + 1.52);
  }

  playDietCokePop() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Crisp Diet Coke aluminum tab snap + fizz effervescence
    const snap = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(1450, now);
    snap.frequency.exponentialRampToValueAtTime(380, now + 0.065);
    sGain.gain.setValueAtTime(0.26, now);
    sGain.gain.exponentialRampToValueAtTime(0.005, now + 0.075);
    snap.connect(sGain); sGain.connect(this.ctx.destination);
    snap.start(now); snap.stop(now + 0.08);

    const bufSize = Math.floor(this.ctx.sampleRate * 0.42);
    const nBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = nBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.45));
    const noise = this.ctx.createBufferSource();
    noise.buffer = nBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'highpass'; filt.frequency.value = 2800;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.24, now + 0.03);
    nGain.gain.exponentialRampToValueAtTime(0.005, now + 0.45);
    noise.connect(filt); filt.connect(nGain); nGain.connect(this.ctx.destination);
    noise.start(now + 0.03);
  }

  playActivaCrash() {
    if (this.isMuted) return;
    this.playSuperHit();
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Playful cartoon dog yelp + heavy metal scooter thud
    const yelp = this.ctx.createOscillator();
    const yGain = this.ctx.createGain();
    yelp.type = 'triangle';
    yelp.frequency.setValueAtTime(520, now + 0.04);
    yelp.frequency.exponentialRampToValueAtTime(860, now + 0.14);
    yelp.frequency.exponentialRampToValueAtTime(340, now + 0.32);
    yGain.gain.setValueAtTime(0.22, now + 0.04);
    yGain.gain.exponentialRampToValueAtTime(0.005, now + 0.35);
    yelp.connect(yGain); yGain.connect(this.ctx.destination);
    yelp.start(now + 0.04); yelp.stop(now + 0.36);
  }

  playFettaShaker() {
    if (this.isMuted) return;
    this.playVoiceClip('assets/audio/raph_fetta.ogg?v=1.0', 2.0);
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const beats = this.getRaphBeatTimes();
    const b0 = beats[0] || 0.05;
    const b1 = beats[1] || 0.78;
    const b2 = beats[2] || 1.55;
    const b3 = beats[3] || 2.95;

    // Subtle gym protein shaker rattles synced to the 2 short + 2 long voice bursts!
    const pulses = [
      { t: now + b0, dur: 0.14, freq: 1850, amp: 0.08 },
      { t: now + b1, dur: 0.14, freq: 2100, amp: 0.09 },
      { t: now + b2, dur: 0.22, freq: 2300, amp: 0.09 },
      { t: now + b2 + 0.35, dur: 0.22, freq: 2450, amp: 0.08 }
    ];
    pulses.forEach(({ t, dur, freq, amp }) => {
      const bufLen = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let j = 0; j < bufLen; j++) data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (bufLen * 0.55));
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(0.005, t + dur);
      src.connect(bp); bp.connect(g); g.connect(this.ctx.destination);
      src.start(t);
    });

    const popTime = now + b2 + Math.max(0.55, (b3 - b2) * 0.76);
    const popOsc = this.ctx.createOscillator();
    const popGain = this.ctx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(240, popTime);
    popOsc.frequency.exponentialRampToValueAtTime(920, popTime + 0.08);
    popGain.gain.setValueAtTime(0.14, popTime);
    popGain.gain.exponentialRampToValueAtTime(0.005, popTime + 0.10);
    popOsc.connect(popGain); popGain.connect(this.ctx.destination);
    popOsc.start(popTime); popOsc.stop(popTime + 0.11);
  }

  playKabirTagChime() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Dramatic brotherhood entry chord (warm heroic triad)
    [220, 277.18, 329.63, 440].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      gain.gain.setValueAtTime(0.001, now + idx * 0.06);
      gain.gain.linearRampToValueAtTime(0.14, now + idx * 0.06 + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.005, now + 1.35);
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.06); osc.stop(now + 1.38);
    });
  }

  startKabirEntryBGM() {
    this.stopBGM();
    this.stopKabirEntryBGM();
    if (this.isMuted) return false;
    this.init();
    const src = 'assets/audio/kabir_entry.mp3?v=1.0';
    const decoded = this.decodedBuffers.get(src);
    if (decoded && this.ctx && typeof this.ctx.createBufferSource === 'function') {
      const startSource = () => {
        if (this.isMuted) return;
        const source = this.ctx.createBufferSource();
        source.buffer = decoded;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.95, this.ctx.currentTime);
        source.connect(gain);
        gain.connect(this.ctx.destination);
        this.activeVoices.add(source);
        this.kabirBgmHandle = source;
        source.onended = () => {
          this.activeVoices.delete(source);
          if (this.kabirBgmHandle === source) this.kabirBgmHandle = null;
        };
        source.start(0);
      };
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        const res = this.ctx.resume();
        if (res && typeof res.then === 'function') { res.then(startSource).catch(() => {}); return true; }
      }
      startSource();
      return true;
    }

    if (typeof Audio !== 'function') return false;
    try {
      this.preloadVoiceClip(src);
      const playUrl = this.blobUrlCache.get(src) || src;
      const clip = new Audio(playUrl);
      clip.volume = 0.90;
      clip.loop = false;
      this.activeVoices.add(clip);
      this.kabirBgmHandle = clip;
      clip.onended = () => {
        this.activeVoices.delete(clip);
        if (this.kabirBgmHandle === clip) this.kabirBgmHandle = null;
      };
      const p = clip.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return true;
    } catch (_) {
      return false;
    }
  }

  stopKabirEntryBGM() {
    const h = this.kabirBgmHandle;
    if (!h) return;
    this.kabirBgmHandle = null;
    this.activeVoices.delete(h);
    try {
      if (typeof h.stop === 'function') h.stop();
      else if (typeof h.pause === 'function') {
        h.pause();
        h.currentTime = 0;
      }
    } catch (_) {}
  }

  playLoveNuke() {
    if (this.isMuted) return;
    this.playSuperHit();
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Massive low nuclear boom sweep + crackling detonation rumble
    const boom = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    boom.type = 'sawtooth';
    boom.frequency.setValueAtTime(140, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 1.15);
    bGain.gain.setValueAtTime(0.32, now);
    bGain.gain.exponentialRampToValueAtTime(0.004, now + 1.25);
    boom.connect(bGain); bGain.connect(this.ctx.destination);
    boom.start(now); boom.stop(now + 1.28);

    const bufLen = Math.floor(this.ctx.sampleRate * 1.1);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.45));
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 520;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.005, now + 1.1);
    nSrc.connect(lp); lp.connect(nGain); nGain.connect(this.ctx.destination);
    nSrc.start(now);
  }

  playComicVomit() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Cartoonish dizzy wobble + splashy comic gag sound
    const wobble = this.ctx.createOscillator();
    const wGain = this.ctx.createGain();
    wobble.type = 'sawtooth';
    wobble.frequency.setValueAtTime(190, now);
    wobble.frequency.linearRampToValueAtTime(125, now + 0.45);
    wobble.frequency.linearRampToValueAtTime(165, now + 0.75);
    wobble.frequency.linearRampToValueAtTime(110, now + 1.15);
    wGain.gain.setValueAtTime(0.16, now);
    wGain.gain.exponentialRampToValueAtTime(0.01, now + 1.2);
    wobble.connect(wGain); wGain.connect(this.ctx.destination);
    wobble.start(now); wobble.stop(now + 1.22);

    const bufLen = Math.floor(this.ctx.sampleRate * 1.1);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const pulse = 0.55 + 0.45 * Math.sin((i / this.ctx.sampleRate) * 26.0);
      data[i] = (Math.random() * 2 - 1) * pulse * Math.exp(-i / (bufLen * 0.85));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass'; lp.frequency.value = 620;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.20, now);
    nGain.gain.exponentialRampToValueAtTime(0.008, now + 1.1);
    src.connect(lp); lp.connect(nGain); nGain.connect(this.ctx.destination);
    src.start(now);
  }

  playFettaRain() {
    if (this.isMuted) return;
    this.playSuperHit();
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Heavy pouring white froth rainfall noise burst
    const bufLen = Math.floor(this.ctx.sampleRate * 1.35);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const env = Math.sin(Math.min(1, i / (this.ctx.sampleRate * 0.12)) * Math.PI * 0.5) * Math.exp(-i / (bufLen * 0.85));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = 1400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.01, now + 1.35);
    src.connect(filt); filt.connect(g); g.connect(this.ctx.destination);
    src.start(now);
  }

  playBoing() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.32);
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.34);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  playSuperHit() {
    if (this.isMuted) return;
    this.init();
    const now = this.ctx.currentTime;

    // Deep sub-bass boom + distortion
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.6);

    gain.gain.setValueAtTime(0.8, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.65);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.65);
  }

  playKOBell() {
    if (this.isMuted) return;
    this.init();
    const now = this.ctx.currentTime;

    // Triple arcade bell chime
    [0, 0.14, 0.28].forEach((delay) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now + delay);
      
      gain.gain.setValueAtTime(0.4, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.5);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now + delay);
      osc.stop(now + delay + 0.5);
    });
  }

  // --- RETRO BACKGROUND BEAT (SYNTHESIS) ---
  startBGM() {
    if (this.isMuted || this.bgmPlaying) return;
    this.init();
    this.bgmPlaying = true;
    this.beatStep = 0;

    const bassNotes = [110, 110, 130, 110, 146, 130, 110, 98];
    const tempoMs = 150; // ~100 BPM 16th notes

    this.bgmTimer = setInterval(() => {
      if (!this.bgmPlaying || this.isMuted) return;
      const now = this.ctx.currentTime;
      const note = bassNotes[this.beatStep % bassNotes.length];

      // Bass note
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(note / 2, now);
      
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.13);

      // Hi-hat rhythm every alternate step
      if (this.beatStep % 2 === 0) {
        const hOsc = this.ctx.createOscillator();
        const hGain = this.ctx.createGain();
        hOsc.type = 'square';
        hOsc.frequency.setValueAtTime(1400, now);
        hGain.gain.setValueAtTime(0.03, now);
        hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        hOsc.connect(hGain);
        hGain.connect(this.ctx.destination);
        hOsc.start(now);
        hOsc.stop(now + 0.04);
      }

      this.beatStep++;
    }, tempoMs);
  }

  stopBGM() {
    this.bgmPlaying = false;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  playBirdWhistle() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1750, now);
    osc.frequency.exponentialRampToValueAtTime(2650, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(2050, now + 0.24);
    osc.frequency.exponentialRampToValueAtTime(2950, now + 0.38);
    g.gain.setValueAtTime(0.005, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.005, now + 0.42);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.44);

    [0.44, 0.56, 0.69].forEach((d, idx) => {
      const c = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      c.type = 'triangle';
      const base = 3100 + idx * 320;
      c.frequency.setValueAtTime(base, now + d);
      c.frequency.exponentialRampToValueAtTime(base * 1.25, now + d + 0.06);
      cg.gain.setValueAtTime(0.11, now + d);
      cg.gain.exponentialRampToValueAtTime(0.003, now + d + 0.09);
      c.connect(cg); cg.connect(this.ctx.destination);
      c.start(now + d); c.stop(now + d + 0.10);
    });
  }

  playMayurCall() {
    if (this.isMuted) return;
    this.playVoiceClip('assets/audio/mala_peacock.mp3?v=1.0', 2.0);
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [293.66, 440, 587.33, 739.99].forEach((freq, idx) => {
      const s = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      s.type = 'sine';
      s.frequency.setValueAtTime(freq, now + 0.14 + idx * 0.04);
      sg.gain.setValueAtTime(0.002, now + 0.14 + idx * 0.04);
      sg.gain.linearRampToValueAtTime(0.08, now + 0.24 + idx * 0.04);
      sg.gain.exponentialRampToValueAtTime(0.003, now + 1.25);
      s.connect(sg); sg.connect(this.ctx.destination);
      s.start(now + 0.14 + idx * 0.04); s.stop(now + 1.28);
    });
  }

  playAvatarAwaken() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [196.0, 293.66, 392.0, 587.33, 783.99].forEach((freq, idx) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = idx % 2 === 0 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(freq, now + idx * 0.08);
      g.gain.setValueAtTime(0.002, now + idx * 0.08);
      g.gain.linearRampToValueAtTime(0.14, now + idx * 0.08 + 0.14);
      g.gain.exponentialRampToValueAtTime(0.004, now + 1.85);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(now + idx * 0.08); o.stop(now + 1.9);
    });
  }

  playEywaSpearThrow() {
    if (this.isMuted) return;
    this.playSuperHit();
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.08, 0.16].forEach((d, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(640 + i * 160, now + d);
      o.frequency.exponentialRampToValueAtTime(190, now + d + 0.22);
      g.gain.setValueAtTime(0.16, now + d);
      g.gain.exponentialRampToValueAtTime(0.004, now + d + 0.24);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(now + d); o.stop(now + d + 0.25);
    });
  }

  playFeatherThrow() {
    if (this.isMuted) return;
    this.playSuperHit();
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.09, 0.18].forEach((d, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(1600 + i * 240, now + d);
      o.frequency.exponentialRampToValueAtTime(420, now + d + 0.14);
      g.gain.setValueAtTime(0.18, now + d);
      g.gain.exponentialRampToValueAtTime(0.004, now + d + 0.16);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(now + d); o.stop(now + d + 0.17);
    });
  }
}

window.soundEngine = new SoundEngine();
