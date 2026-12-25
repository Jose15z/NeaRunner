import { Howl, Howler } from 'howler';
import { SFX_DEFS, render, toWavDataUri } from './synth';
import { ZONES, type ZoneId } from '../data/levels';
import { Random } from '../core/Random';

/**
 * Audio: Howler plays synthesized SFX (several variants + random pitch each), while an
 * original dembow-style track is sequenced live with the Web Audio API so it can change
 * per zone and react to danger. Music and SFX have independent volumes.
 */
class AudioManagerImpl {
  private sfx = new Map<string, Howl[]>();
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private bar = 0;
  private zone: ZoneId = 'centro';
  private intensity = 0; // 0 menu .. 1 full
  private danger = 0;
  private melody: number[] = [];
  private musicVol = 0.55;
  private sfxVol = 0.8;
  private voices = true;
  private ready = false;
  private moto: { osc: OscillatorNode; osc2: OscillatorNode; gain: GainNode; lfo: OscillatorNode } | null = null;
  private lastPlay = new Map<string, number>();

  /** Must be called from a user gesture (browser autoplay policies). */
  init() {
    if (this.ready) {
      this.ctx?.resume();
      return;
    }
    this.ready = true;
    for (const [name, def] of Object.entries(SFX_DEFS)) {
      const variants = name === 'coin' || name === 'land' || name === 'hit' || name === 'lane' ? 3 : 1;
      const list: Howl[] = [];
      for (let v = 0; v < variants; v++) {
        list.push(new Howl({ src: [toWavDataUri(render(def()))], format: ['wav'], volume: this.sfxVol, preload: true }));
      }
      this.sfx.set(name, list);
    }
    // Howler creates its AudioContext lazily; touching .ctx after a Howl exists is safe
    this.ctx = Howler.ctx ?? null;
    if (this.ctx) {
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVol * 0.5;
      this.musicGain.connect(Howler.masterGain ?? this.ctx.destination);
      const len = this.ctx.sampleRate * 0.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.ctx.resume();
      this.setZone(this.zone);
      this.startSequencer();
    }
  }

  setVolumes(music: number, sfx: number, voices: boolean) {
    this.musicVol = music;
    this.sfxVol = sfx;
    this.voices = voices;
    if (this.musicGain && this.ctx) this.musicGain.gain.setTargetAtTime(music * 0.5, this.ctx.currentTime, 0.1);
    for (const list of this.sfx.values()) for (const h of list) h.volume(sfx);
    if (!voices && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }

  play(name: string, opts: { rate?: number; volume?: number; minGap?: number } = {}) {
    const list = this.sfx.get(name);
    if (!list || this.sfxVol <= 0) return;
    const now = performance.now();
    if (opts.minGap && now - (this.lastPlay.get(name) ?? 0) < opts.minGap) return;
    this.lastPlay.set(name, now);
    const h = list[Math.floor(Math.random() * list.length)];
    const id = h.play();
    h.rate((opts.rate ?? 1) * (0.94 + Math.random() * 0.12), id);
    if (opts.volume !== undefined) h.volume(this.sfxVol * opts.volume, id);
  }

  setZone(zone: ZoneId) {
    this.zone = zone;
    const rng = new Random(zone.length * 977 + zone.charCodeAt(0) * 31);
    const scale = ZONES[zone].music.scale;
    // two-bar motif of 16 steps each, -1 = rest
    this.melody = [];
    for (let i = 0; i < 32; i++) {
      const on = i % 4 === 0 ? rng.chance(0.85) : i % 2 === 0 ? rng.chance(0.45) : rng.chance(0.15);
      this.melody.push(on ? scale[rng.int(0, scale.length - 1)] + (rng.chance(0.25) ? 12 : 0) : -1);
    }
  }

  setIntensity(v: number) {
    this.intensity = v;
  }

  private rainGain: GainNode | null = null;
  /** Steady shower: low-passed noise that fades in and out. */
  rain(on: boolean) {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuf || (!on && !this.rainGain)) return;
    if (!this.rainGain) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 2600;
      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0;
      src.connect(f).connect(this.rainGain).connect(Howler.masterGain ?? ctx.destination);
      src.start();
    }
    this.rainGain.gain.setTargetAtTime(on ? this.sfxVol * 0.1 : 0, ctx.currentTime, 1.2);
  }

  setDanger(v: number) {
    this.danger = v;
  }

  private startSequencer() {
    if (!this.ctx || this.timer !== null) return;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || ctx.state !== 'running') return;
    const z = ZONES[this.zone].music;
    const bpm = z.bpm + this.danger * 6;
    const stepDur = 60 / bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime, stepDur);
      this.nextTime += stepDur;
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this.bar++;
    }
  }

  private midi(n: number) {
    return 440 * Math.pow(2, (n - 69) / 12);
  }

  private playStep(step: number, t: number, stepDur: number) {
    const z = ZONES[this.zone].music;
    const full = this.intensity > 0.5;
    const prog = [0, 8, 3, 10]; // i – VI – III – VII
    const chordRoot = z.root + prog[this.bar % 4];
    // drums: dembow — kick on every beat, snare on 3, 6, 11, 14
    if (full || this.bar % 2 === 1) {
      if (step % 4 === 0) this.kick(t);
    }
    if (full && (step === 3 || step === 6 || step === 11 || step === 14)) this.snare(t, 0.32);
    if (step % 2 === 0) this.hat(t, step % 4 === 2 ? 0.09 : 0.05);
    if (full && this.danger > 0.55 && step % 2 === 1) this.hat(t, 0.04);
    // timbal fill on the last bar of 8
    if (full && this.bar % 8 === 7 && step >= 12) this.tom(t, 200 + (step - 12) * 40);
    // bass
    if (step === 0 || step === 3 || step === 8 || step === 11) {
      this.tone(this.midi(chordRoot - 12), t, stepDur * (step % 8 === 0 ? 2.5 : 1.5), 'sawtooth', 0.16, 500);
    }
    // pad chord (soft)
    if (step === 0) {
      for (const iv of [0, 3, 7]) this.tone(this.midi(chordRoot + 12 + iv), t, stepDur * 15, 'triangle', 0.035, 1800, 0.15);
    }
    // lead / marimba-ish melody
    const m = this.melody[(this.bar % 2) * 16 + step];
    if (m >= 0 && (full || step % 4 === 0)) {
      this.tone(this.midi(z.root + 24 + m), t, stepDur * 1.6, z.lead, full ? 0.07 : 0.05, 2600);
    }
  }

  private envGain(t: number, peak: number, dur: number, attack = 0.005) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.musicGain!);
    return g;
  }

  private tone(freq: number, t: number, dur: number, type: OscillatorType, vol: number, cutoff: number, attack = 0.005) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = this.envGain(t, vol, dur, attack);
    o.connect(f).connect(g);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private kick(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = this.envGain(t, 0.8, 0.25, 0.002);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.3);
  }

  private noise(t: number, vol: number, dur: number, type: BiquadFilterType, freq: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = this.envGain(t, vol, dur, 0.002);
    src.connect(f).connect(g);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private snare(t: number, vol: number) {
    this.noise(t, vol, 0.16, 'bandpass', 1800);
    this.tone(220, t, 0.08, 'triangle', vol * 0.4, 1200, 0.002);
  }

  private hat(t: number, vol: number) {
    this.noise(t, vol, 0.04, 'highpass', 7000);
  }

  private tom(t: number, f: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.1);
    const g = this.envGain(t, 0.25, 0.18, 0.002);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.2);
  }

  /** Continuous DT engine sound while riding. */
  motoEngine(on: boolean, speed = 20) {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    if (on && !this.moto) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const osc2 = ctx.createOscillator();
      osc2.type = 'square';
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 22;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 14;
      lfo.connect(lfoGain).connect(osc.frequency);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(0.09 * this.sfxVol, ctx.currentTime, 0.1);
      osc.connect(f);
      osc2.connect(f);
      f.connect(gain).connect(Howler.masterGain ?? ctx.destination);
      osc.start();
      osc2.start();
      lfo.start();
      this.moto = { osc, osc2, gain, lfo };
    }
    if (this.moto) {
      if (on) {
        const f = 55 + speed * 2.2;
        this.moto.osc.frequency.setTargetAtTime(f, ctx.currentTime, 0.1);
        this.moto.osc2.frequency.setTargetAtTime(f * 0.5, ctx.currentTime, 0.1);
      } else {
        const m = this.moto;
        m.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
        setTimeout(() => {
          m.osc.stop();
          m.osc2.stop();
          m.lfo.stop();
        }, 400);
        this.moto = null;
      }
    }
  }

  /** Spoken lines through the Web Speech API (optional, can be disabled in settings). */
  say(who: 'cobradora' | 'nea', text: string) {
    if (!this.voices || typeof speechSynthesis === 'undefined') return;
    try {
      const u = new SpeechSynthesisUtterance(text.replace(/[¡!¿?]/g, ''));
      const voices = speechSynthesis.getVoices();
      const v =
        voices.find((x) => x.lang === 'es-CO') ??
        voices.find((x) => x.lang === 'es-MX') ??
        voices.find((x) => x.lang.startsWith('es-US')) ??
        voices.find((x) => x.lang.startsWith('es'));
      if (v) u.voice = v;
      u.lang = v?.lang ?? 'es-CO';
      u.pitch = who === 'cobradora' ? 1.35 : 0.75;
      u.rate = who === 'cobradora' ? 1.18 : 1.1;
      u.volume = Math.min(1, this.sfxVol + 0.1);
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch {
      /* speech not available */
    }
  }

  suspend() {
    this.ctx?.suspend();
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }

  resume() {
    this.ctx?.resume();
  }
}

export const AudioManager = new AudioManagerImpl();
