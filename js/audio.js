export class SoundManager {
  constructor() {
    this.muted = false;
    this.sounds = {};
    this.audioCtx = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.sirenLfo = null;
    this.sirenActive = false;

    const files = {
      pickup: 'assets/sounds/pickup.wav',
      spray: 'assets/sounds/spray.wav',
      crash: 'assets/sounds/crash.wav',
      extinguish: 'assets/sounds/extinguish.wav',
      levelcomplete: 'assets/sounds/levelcomplete.wav',
      gameover: 'assets/sounds/gameover.wav',
    };

    for (const [key, src] of Object.entries(files)) {
      const audio = new Audio(src);
      audio.preload = 'auto';
      audio.volume = 0.5;
      this.sounds[key] = audio;
    }

    this.lastSprayAt = 0;
  }

  unlock() {
    if (!this.audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.audioCtx = new AudioContext();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
  }

  play(name) {
    if (this.muted) return;
    const base = this.sounds[name];
    if (!base) return;

    if (name === 'spray') {
      const now = performance.now();
      if (now - this.lastSprayAt < 140) return;
      this.lastSprayAt = now;
    }

    try {
      const instance = base.cloneNode();
      instance.volume = name === 'spray' ? 0.25 : 0.5;
      instance.play().catch(() => {});
    } catch {
      // Ignore autoplay errors before user gesture
    }
  }

  startSiren() {
    this.unlock();
    if (this.muted || this.sirenActive || !this.audioCtx) return;

    try {
      const ctx = this.audioCtx;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const masterGain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.value = 720;

      lfo.type = 'sine';
      lfo.frequency.value = 1.6;
      lfoGain.gain.value = 140;

      masterGain.gain.value = 0.035;

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(masterGain);
      masterGain.connect(ctx.destination);

      osc.start();
      lfo.start();

      this.sirenOsc = osc;
      this.sirenLfo = lfo;
      this.sirenGain = masterGain;
      this.sirenActive = true;
    } catch {
      // Ignore Web Audio errors
    }
  }

  stopSiren() {
    if (!this.sirenActive) return;
    try {
      this.sirenOsc?.stop();
      this.sirenLfo?.stop();
      this.sirenOsc?.disconnect();
      this.sirenLfo?.disconnect();
      this.sirenGain?.disconnect();
    } catch {
      // Ignore cleanup errors
    }
    this.sirenOsc = null;
    this.sirenLfo = null;
    this.sirenGain = null;
    this.sirenActive = false;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopSiren();
    }
    return this.muted;
  }
}
