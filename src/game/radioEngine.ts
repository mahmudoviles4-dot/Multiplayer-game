export interface RadioStation {
  id: string;
  freq: string;
  name: string;
  genre: string;
  trackTitle: string;
  bpm: number;
  color: string;
  rootMidi: number;
  scale: number[];
  chords: number[][]; // semitone offsets relative to rootMidi
  bassPattern: number[]; // 16-step pattern (-1 rest, else scale index)
  melodyPattern: number[]; // 16-step pattern (-1 rest, else scale index)
  kickPattern: number[]; // 16-step 0/1
  snarePattern: number[]; // 16-step 0/1
  hatPattern: number[]; // 16-step 0/1
  leadWave: OscillatorType;
  bassWave: OscillatorType;
  swing: number;
}

export const RADIO_STATIONS: RadioStation[] = [
  {
    id: 'sunset_pop',
    freq: '101.5',
    name: 'Sunset Pop FM',
    genre: 'Nu-Disco Pop',
    trackTitle: 'Golden Boulevard',
    bpm: 118,
    color: '#f59e0b',
    rootMidi: 57, // A3
    scale: [0, 2, 4, 7, 9, 12, 14, 16], // Major pentatonic
    chords: [
      [0, 4, 7, 11],
      [-3, 0, 4, 7],
      [5, 9, 12, 16],
      [7, 11, 14, 17],
    ],
    bassPattern: [0, -1, 0, 2, -1, 0, 3, -1, 4, -1, 2, -1, 0, -1, 4, 2],
    melodyPattern: [5, -1, 4, 5, -1, 7, 5, -1, 4, -1, 2, 4, -1, 5, 4, 2],
    kickPattern: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    snarePattern: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hatPattern: [0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1],
    leadWave: 'triangle',
    bassWave: 'sawtooth',
    swing: 0.02,
  },
  {
    id: 'tashkent_drive',
    freq: '98.2',
    name: 'Tashkent Drive',
    genre: 'Dance Fusion',
    trackTitle: 'Silk Road Lights',
    bpm: 124,
    color: '#10b981',
    rootMidi: 55, // G3
    scale: [0, 1, 4, 5, 7, 8, 10, 12], // Hijaz/Phrygian dominant vibe
    chords: [
      [0, 4, 7],
      [1, 5, 8],
      [0, 4, 7],
      [-2, 2, 5],
    ],
    bassPattern: [0, 0, -1, 0, 4, -1, 0, 3, 1, -1, 1, 4, 0, -1, 3, 1],
    melodyPattern: [7, 6, 4, -1, 5, 4, 2, -1, 4, 5, 6, 7, 6, 4, 2, 0],
    kickPattern: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    snarePattern: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1],
    hatPattern: [1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1],
    leadWave: 'sawtooth',
    bassWave: 'sawtooth',
    swing: 0.0,
  },
  {
    id: 'turbo_electro',
    freq: '106.7',
    name: 'Turbo Electro',
    genre: 'Street House',
    trackTitle: 'Apex Midnight',
    bpm: 128,
    color: '#8b5cf6',
    rootMidi: 52, // E3
    scale: [0, 3, 5, 7, 10, 12, 15, 17], // Minor pentatonic
    chords: [
      [0, 3, 7],
      [-4, 0, 3],
      [-2, 2, 5],
      [-5, -2, 2],
    ],
    bassPattern: [0, -1, 0, -1, 0, -1, 3, -1, 4, -1, 4, -1, 2, -1, 3, 2],
    melodyPattern: [5, 5, -1, 6, 5, -1, 3, 5, 7, -1, 6, 5, 3, -1, 5, 3],
    kickPattern: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    snarePattern: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
    hatPattern: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1],
    leadWave: 'square',
    bassWave: 'sawtooth',
    swing: 0.0,
  },
  {
    id: 'funky_plaza',
    freq: '94.4',
    name: 'Funky Plaza',
    genre: 'City Groove',
    trackTitle: 'Shopping Cart Boogie',
    bpm: 112,
    color: '#ec4899',
    rootMidi: 53, // F3
    scale: [0, 2, 3, 5, 7, 9, 10, 12],
    chords: [
      [0, 3, 7, 10],
      [5, 9, 12, 15],
      [0, 3, 7, 10],
      [7, 10, 14, 17],
    ],
    bassPattern: [0, 0, -1, 3, 4, -1, 2, -1, 0, -1, 4, 5, -1, 3, 2, -1],
    melodyPattern: [-1, 4, 5, -1, 7, -1, 5, 4, -1, 3, 2, -1, 4, 2, 0, -1],
    kickPattern: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0],
    snarePattern: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0],
    hatPattern: [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0],
    leadWave: 'triangle',
    bassWave: 'square',
    swing: 0.04,
  },
  {
    id: 'metro_lofi',
    freq: '89.9',
    name: 'Metro Lo-Fi',
    genre: 'Cruise Chill',
    trackTitle: 'Rain on the Windshield',
    bpm: 88,
    color: '#0ea5e9',
    rootMidi: 58, // Bb3
    scale: [0, 2, 4, 7, 9, 12, 14, 16],
    chords: [
      [0, 4, 7, 11],
      [-5, -1, 2, 7],
      [2, 5, 9, 12],
      [-3, 0, 4, 9],
    ],
    bassPattern: [0, -1, -1, -1, 0, -1, 2, -1, 3, -1, -1, -1, 4, -1, 2, -1],
    melodyPattern: [5, -1, -1, 4, -1, 2, -1, -1, 4, -1, 5, -1, 7, -1, 4, -1],
    kickPattern: [1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0],
    snarePattern: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hatPattern: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
    leadWave: 'sine',
    bassWave: 'sine',
    swing: 0.06,
  },
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface RadioState {
  playing: boolean;
  stationIndex: number;
  volume: number; // 0..1
  autoPlayInCar: boolean;
}

type StateListener = (s: RadioState) => void;

class RadioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timer: number | null = null;
  private step = 0;
  private bar = 0;
  private nextStepTime = 0;
  private freqData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(32));

  private state: RadioState = {
    playing: false,
    stationIndex: 0,
    volume: 0.45,
    autoPlayInCar: true,
  };
  private listeners = new Set<StateListener>();

  getState(): RadioState {
    return { ...this.state };
  }

  getCurrentStation(): RadioStation {
    return RADIO_STATIONS[this.state.stationIndex % RADIO_STATIONS.length];
  }

  onChange(fn: StateListener): () => void {
    this.listeners.add(fn);
    fn(this.getState());
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const snap = this.getState();
    for (const fn of this.listeners) fn(snap);
  }

  private ensureAudio(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 4;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.state.volume * 0.55;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.masterGain.connect(comp);
      comp.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      // Shared white-noise buffer for snares & hi-hats
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolume(v: number) {
    this.state.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.state.volume * 0.55, this.ctx.currentTime, 0.04);
    }
    this.emit();
  }

  setAutoPlayInCar(v: boolean) {
    this.state.autoPlayInCar = v;
    this.emit();
  }

  play(stationIdx?: number) {
    if (typeof stationIdx === 'number') {
      this.state.stationIndex = ((stationIdx % RADIO_STATIONS.length) + RADIO_STATIONS.length) % RADIO_STATIONS.length;
      this.step = 0;
      this.bar = 0;
    }
    const ctx = this.ensureAudio();
    if (!ctx) return;
    this.state.playing = true;
    this.nextStepTime = ctx.currentTime + 0.04;
    if (this.timer === null) {
      this.timer = window.setInterval(() => this.scheduler(), 35);
    }
    this.emit();
  }

  pause() {
    this.state.playing = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.emit();
  }

  toggle() {
    if (this.state.playing) this.pause();
    else this.play();
  }

  nextStation() {
    this.play(this.state.stationIndex + 1);
  }

  prevStation() {
    this.play(this.state.stationIndex - 1);
  }

  selectStation(index: number) {
    this.play(index);
  }

  getVisualizerBars(count = 16): number[] {
    if (!this.state.playing || !this.analyser) {
      return Array.from({ length: count }, () => 0.06);
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      const idx = Math.floor((i / count) * (this.freqData.length * 0.8));
      out.push(Math.max(0.08, this.freqData[idx] / 255));
    }
    return out;
  }

  private scheduler() {
    if (!this.state.playing || !this.ctx || !this.masterGain) return;
    const station = this.getCurrentStation();
    const stepDur = 60 / station.bpm / 4; // 16th note duration

    while (this.nextStepTime < this.ctx.currentTime + 0.14) {
      const swingOffset = this.step % 2 === 1 ? stepDur * station.swing : 0;
      const t = this.nextStepTime + swingOffset;
      this.triggerStep(station, this.step, this.bar, t, stepDur);

      this.nextStepTime += stepDur;
      this.step += 1;
      if (this.step >= 16) {
        this.step = 0;
        this.bar = (this.bar + 1) % 8;
      }
    }
  }

  private triggerStep(st: RadioStation, step: number, bar: number, time: number, stepDur: number) {
    const ctx = this.ctx!;
    const out = this.masterGain!;

    // Kick
    if (st.kickPattern[step]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.13);
      g.gain.setValueAtTime(0.62, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      osc.connect(g);
      g.connect(out);
      osc.start(time);
      osc.stop(time + 0.24);
    }

    // Snare / clap
    if (st.snarePattern[step] && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1850;
      filter.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.28, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      src.start(time);
      src.stop(time + 0.16);
    }

    // Crisp hi-hat
    if (st.hatPattern[step] && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 6500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(step % 4 === 2 ? 0.12 : 0.065, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      src.start(time);
      src.stop(time + 0.055);
    }

    // Chord pad stabs on beat 1 (and syncopated beat 11)
    const chord = st.chords[bar % st.chords.length];
    if (step === 0 || (st.id === 'sunset_pop' && step === 10)) {
      const chordDur = step === 0 ? stepDur * 10 : stepDur * 4;
      for (const offset of chord) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = st.id === 'metro_lofi' ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(st.rootMidi + offset), time);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(st.id === 'metro_lofi' ? 950 : 1900, time);
        g.gain.setValueAtTime(0.001, time);
        g.gain.linearRampToValueAtTime(0.065, time + 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, time + chordDur);
        osc.connect(filter);
        filter.connect(g);
        g.connect(out);
        osc.start(time);
        osc.stop(time + chordDur + 0.02);
      }
    }

    // Groovy bassline
    const bassDeg = st.bassPattern[step];
    if (bassDeg >= 0) {
      const shift = chord[0] ?? 0;
      const midi = st.rootMidi - 12 + st.scale[bassDeg % st.scale.length] + (bar % 2 === 1 ? Math.floor(shift / 2) : 0);
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = st.bassWave;
      osc.frequency.setValueAtTime(midiToFreq(midi), time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, time);
      filter.frequency.exponentialRampToValueAtTime(220, time + stepDur * 1.4);
      g.gain.setValueAtTime(0.24, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 1.5);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(time);
      osc.stop(time + stepDur * 1.6);
    }

    // Upbeat evolving melody lead (alternates subtle variations across bars)
    const melDeg = st.melodyPattern[step];
    if (melDeg >= 0 && (bar % 4 !== 3 || step % 2 === 0)) {
      const octaveBoost = bar >= 4 ? 12 : 0;
      const variation = bar % 2 === 1 && step === 12 ? 1 : 0;
      const idx = (melDeg + variation) % st.scale.length;
      const midi = st.rootMidi + 12 + st.scale[idx] + octaveBoost;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = st.leadWave;
      osc.frequency.setValueAtTime(midiToFreq(midi), time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(st.id === 'metro_lofi' ? 1400 : 2800, time);
      g.gain.setValueAtTime(0.001, time);
      g.gain.linearRampToValueAtTime(st.leadWave === 'square' ? 0.085 : 0.13, time + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 1.85);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(time);
      osc.stop(time + stepDur * 2.0);
    }
  }
}

export const radio = new RadioEngine();
