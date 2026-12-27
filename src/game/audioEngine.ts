class AudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private lastStepAt = 0;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private rainNode: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenLfo: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenOn = false;

  setEnabled(v: boolean) {
    this.enabled = v;
    if (!v) {
      this.setEngineSpeed(0, false);
      this.setRain(false);
      this.setSiren(false);
    }
  }

  private ensure(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this.ensure();
  }

  playTone(freq: number, dur = 0.12, type: OscillatorType = 'sine', gainVal = 0.12, slideTo?: number) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playStep(sprint = false) {
    const now = performance.now();
    const interval = sprint ? 260 : 410;
    if (now - this.lastStepAt < interval) return;
    this.lastStepAt = now;
    this.playTone(sprint ? 120 : 95, 0.06, 'triangle', 0.04, 48);
  }

  playJump() {
    this.playTone(180, 0.16, 'sine', 0.09, 420);
  }

  playBonk() {
    this.playTone(220, 0.18, 'sawtooth', 0.12, 65);
    this.playTone(110, 0.25, 'triangle', 0.14, 42);
  }

  playCash() {
    this.playTone(880, 0.09, 'sine', 0.12);
    setTimeout(() => this.playTone(1318, 0.22, 'sine', 0.14), 80);
  }

  playHorn() {
    this.playTone(392, 0.28, 'sawtooth', 0.08);
    this.playTone(494, 0.28, 'sawtooth', 0.08);
  }

  playRadioChirp() {
    this.playTone(1950, 0.045, 'square', 0.05, 1650);
    setTimeout(() => this.playTone(2150, 0.055, 'square', 0.04, 1850), 65);
  }

  playBounce() {
    this.playTone(160, 0.1, 'triangle', 0.1, 70);
  }

  playClick() {
    this.playTone(620, 0.04, 'triangle', 0.05);
  }

  setSiren(active: boolean) {
    this.sirenOn = active;
    if (!active || !this.enabled) {
      if (this.sirenGain && this.ctx) {
        this.sirenGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
      return;
    }
    const ctx = this.ensure();
    if (!ctx) return;
    if (!this.sirenOsc || !this.sirenGain || !this.sirenLfo) {
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 820;
      lfo.type = 'sine';
      lfo.frequency.value = 1.6;
      lfoGain.gain.value = 280;
      filter.type = 'bandpass';
      filter.frequency.value = 980;
      filter.Q.value = 1.2;
      g.gain.value = 0;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      osc.start();
      lfo.start();
      this.sirenOsc = osc;
      this.sirenLfo = lfo;
      this.sirenGain = g;
    }
    if (this.sirenOn) {
      this.sirenGain.gain.setTargetAtTime(0.055, ctx.currentTime, 0.05);
    }
  }

  setEngineSpeed(absSpeed: number, active: boolean) {
    if (!active || !this.enabled) {
      if (this.engineGain && this.ctx) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      return;
    }
    const ctx = this.ensure();
    if (!ctx) return;
    if (!this.engineOsc || !this.engineGain) {
      this.engineOsc = ctx.createOscillator();
      this.engineGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(ctx.destination);
      this.engineOsc.start();
    }
    const freq = 52 + Math.min(absSpeed, 36) * 4.2;
    this.engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.08);
    this.engineGain.gain.setTargetAtTime(0.035 + Math.min(absSpeed, 30) * 0.001, ctx.currentTime, 0.08);
  }

  setRain(active: boolean) {
    if (!active || !this.enabled) {
      if (this.rainGain && this.ctx) {
        this.rainGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
      }
      return;
    }
    const ctx = this.ensure();
    if (!ctx) return;
    if (!this.rainNode || !this.rainGain) {
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      src.start();
      this.rainNode = src;
      this.rainGain = g;
    }
    this.rainGain.gain.setTargetAtTime(0.03, ctx.currentTime, 0.4);
  }
}

export const audio = new AudioEngine();
