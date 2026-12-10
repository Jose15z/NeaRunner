/**
 * Tiny offline synthesiser: renders sound effects into PCM buffers and encodes them as
 * WAV data URIs that Howler can play. No audio files are shipped; everything is original.
 */
export const SR = 22050;

type Wave = 'sine' | 'square' | 'saw' | 'tri' | 'noise';

export interface ToneSpec {
  wave: Wave;
  f0: number;
  f1?: number; // end frequency (exponential sweep)
  dur: number;
  start?: number;
  vol?: number;
  attack?: number;
  decay?: number; // exponential decay time-constant (s); if missing, linear release
  vibrato?: number;
  lowpass?: number; // one-pole low-pass coefficient 0..1 (1 = off)
}

function osc(wave: Wave, phase: number): number {
  const p = phase - Math.floor(phase);
  switch (wave) {
    case 'sine':
      return Math.sin(p * Math.PI * 2);
    case 'square':
      return p < 0.5 ? 0.8 : -0.8;
    case 'saw':
      return 2 * p - 1;
    case 'tri':
      return 1 - 4 * Math.abs(p - 0.5);
    case 'noise':
      return Math.random() * 2 - 1;
  }
}

export function render(parts: ToneSpec[], total?: number): Float32Array {
  const len = Math.ceil(SR * (total ?? Math.max(...parts.map((p) => (p.start ?? 0) + p.dur)) + 0.02));
  const out = new Float32Array(len);
  for (const p of parts) {
    const startI = Math.floor((p.start ?? 0) * SR);
    const n = Math.floor(p.dur * SR);
    let phase = 0;
    let lp = 0;
    const a = p.lowpass ?? 1;
    for (let i = 0; i < n && startI + i < len; i++) {
      const t = i / SR;
      const u = i / n;
      const f = p.f1 ? p.f0 * Math.pow(p.f1 / p.f0, u) : p.f0;
      const vib = p.vibrato ? 1 + Math.sin(t * 2 * Math.PI * 6) * p.vibrato : 1;
      phase += (f * vib) / SR;
      let s = osc(p.wave, phase);
      lp += (s - lp) * a;
      s = lp;
      const att = Math.min(1, t / (p.attack ?? 0.004));
      const env = p.decay ? Math.exp(-t / p.decay) : 1 - u;
      out[startI + i] += s * att * env * (p.vol ?? 0.5);
    }
  }
  // soft clip
  for (let i = 0; i < len; i++) out[i] = Math.tanh(out[i] * 1.2);
  return out;
}

export function toWavDataUri(samples: Float32Array): string {
  const n = samples.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, SR, true);
  v.setUint32(28, SR * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return 'data:audio/wav;base64,' + btoa(bin);
}

/** Library of effects. Several variants per effect avoid repetitive sounds. */
export const SFX_DEFS: Record<string, () => ToneSpec[]> = {
  coin: () => [
    { wave: 'square', f0: 1320, dur: 0.06, vol: 0.22, decay: 0.05, lowpass: 0.5 },
    { wave: 'square', f0: 1980, dur: 0.16, start: 0.05, vol: 0.22, decay: 0.08, lowpass: 0.5 },
  ],
  jump: () => [
    { wave: 'tri', f0: 260, f1: 620, dur: 0.18, vol: 0.4, decay: 0.12 },
    { wave: 'noise', f0: 1, dur: 0.16, vol: 0.12, decay: 0.07, lowpass: 0.25 },
  ],
  land: () => [
    { wave: 'sine', f0: 140, f1: 60, dur: 0.14, vol: 0.6, decay: 0.06 },
    { wave: 'noise', f0: 1, dur: 0.1, vol: 0.18, decay: 0.04, lowpass: 0.15 },
  ],
  slide: () => [{ wave: 'noise', f0: 1, dur: 0.42, vol: 0.32, attack: 0.03, decay: 0.2, lowpass: 0.12 }],
  lane: () => [{ wave: 'noise', f0: 1, dur: 0.14, vol: 0.2, attack: 0.02, decay: 0.06, lowpass: 0.35 }],
  hit: () => [
    { wave: 'noise', f0: 1, dur: 0.35, vol: 0.7, decay: 0.08, lowpass: 0.4 },
    { wave: 'sine', f0: 120, f1: 40, dur: 0.35, vol: 0.9, decay: 0.12 },
    { wave: 'square', f0: 220, f1: 110, dur: 0.18, vol: 0.2, decay: 0.06, lowpass: 0.3 },
  ],
  shield: () => [
    // empanada crunch: three bites
    { wave: 'noise', f0: 1, dur: 0.08, vol: 0.5, decay: 0.03, lowpass: 0.6 },
    { wave: 'noise', f0: 1, dur: 0.08, start: 0.11, vol: 0.5, decay: 0.03, lowpass: 0.6 },
    { wave: 'noise', f0: 1, dur: 0.08, start: 0.22, vol: 0.4, decay: 0.03, lowpass: 0.6 },
    { wave: 'tri', f0: 300, f1: 500, dur: 0.25, start: 0.32, vol: 0.25, decay: 0.15 },
  ],
  powerup: () => [523, 659, 784, 1046].map((f, i) => ({ wave: 'square' as Wave, f0: f, dur: 0.12, start: i * 0.07, vol: 0.2, decay: 0.09, lowpass: 0.45 })),
  powerEnd: () => [784, 659, 523].map((f, i) => ({ wave: 'tri' as Wave, f0: f, dur: 0.14, start: i * 0.08, vol: 0.25, decay: 0.1 })),
  horn: () => [
    { wave: 'square', f0: 330, dur: 0.45, vol: 0.22, attack: 0.02, lowpass: 0.25 },
    { wave: 'square', f0: 415, dur: 0.45, vol: 0.22, attack: 0.02, lowpass: 0.25 },
  ],
  pitazo: () => [
    { wave: 'saw', f0: 294, dur: 0.25, vol: 0.25, lowpass: 0.2 },
    { wave: 'saw', f0: 370, dur: 0.25, vol: 0.25, lowpass: 0.2 },
    { wave: 'saw', f0: 294, dur: 0.6, start: 0.3, vol: 0.25, lowpass: 0.2, vibrato: 0.01 },
    { wave: 'saw', f0: 440, dur: 0.6, start: 0.3, vol: 0.25, lowpass: 0.2, vibrato: 0.01 },
  ],
  train: () => [
    { wave: 'tri', f0: 880, dur: 0.5, vol: 0.15, decay: 0.3 },
    { wave: 'tri', f0: 740, dur: 0.5, start: 0.25, vol: 0.15, decay: 0.3 },
    { wave: 'noise', f0: 1, dur: 0.9, vol: 0.2, attack: 0.2, lowpass: 0.05 },
  ],
  bark: () => [
    { wave: 'saw', f0: 520, f1: 300, dur: 0.12, vol: 0.3, decay: 0.06, lowpass: 0.3 },
    { wave: 'saw', f0: 560, f1: 320, dur: 0.12, start: 0.18, vol: 0.3, decay: 0.06, lowpass: 0.3 },
  ],
  turn: () => [
    { wave: 'sine', f0: 900, f1: 1500, dur: 0.12, vol: 0.25, decay: 0.08 },
    { wave: 'sine', f0: 1500, f1: 1100, dur: 0.15, start: 0.12, vol: 0.2, decay: 0.08 },
  ],
  decision: () => [
    { wave: 'square', f0: 988, dur: 0.07, vol: 0.18, decay: 0.05, lowpass: 0.4 },
    { wave: 'square', f0: 988, dur: 0.07, start: 0.1, vol: 0.18, decay: 0.05, lowpass: 0.4 },
  ],
  click: () => [{ wave: 'square', f0: 660, f1: 880, dur: 0.05, vol: 0.18, decay: 0.03, lowpass: 0.5 }],
  whoosh: () => [{ wave: 'noise', f0: 1, dur: 0.3, vol: 0.25, attack: 0.08, decay: 0.12, lowpass: 0.2 }],
  caught: () => [392, 370, 349, 330].map((f, i) => ({ wave: 'saw' as Wave, f0: f, f1: i === 3 ? f * 0.85 : f, dur: i === 3 ? 0.9 : 0.3, start: i * 0.32, vol: 0.22, lowpass: 0.15, vibrato: i === 3 ? 0.03 : 0 })),
  zone: () => [392, 523, 659, 784, 659, 784].map((f, i) => ({ wave: 'tri' as Wave, f0: f, dur: 0.18, start: i * 0.09, vol: 0.28, decay: 0.15 })),
  streak: () => [660, 880, 1320].map((f, i) => ({ wave: 'square' as Wave, f0: f, dur: 0.1, start: i * 0.06, vol: 0.15, decay: 0.07, lowpass: 0.5 })),
  cable: () => [
    { wave: 'noise', f0: 1, dur: 1.1, vol: 0.22, attack: 0.3, lowpass: 0.06 },
    { wave: 'sine', f0: 200, f1: 520, dur: 0.9, vol: 0.2, attack: 0.1, decay: 0.6 },
  ],
  mission: () => [523, 659, 784, 1046, 1318].map((f, i) => ({ wave: 'square' as Wave, f0: f, dur: 0.16, start: i * 0.08, vol: 0.18, decay: 0.12, lowpass: 0.5 })),
};
