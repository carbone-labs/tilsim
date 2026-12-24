import { levelToGain, midiToHz } from '../../shared/pitch';

const HARMONICS = 10;
const bell = (hz: number, center: number, width: number) => Math.exp(-(((hz - center) / width) ** 2));

/** Theremin sesi: gövde rezonansları sabit duran on harmonik. Perde kayarken tını kaymaz, sese insan sesi rengi verir. */
export class ThereminVoice {
  private phase = 0;
  private midiA = 60; private midiB = 60; private midiTarget = 60;
  private gainA = 0; private gain = 0; private gainTarget = 0;
  private amps = new Float64Array(HARMONICS);
  private sounding = false;
  private drift = 0;
  private readonly glide: number;
  private readonly rise: number;
  private readonly fall: number;

  constructor(private sampleRate: number) {
    this.glide = this.coef(0.012);
    this.rise = this.coef(0.012);
    this.fall = this.coef(0.015);
  }

  private coef(tau: number) { return 1 - Math.exp(-1 / (tau * this.sampleRate)); }

  set(on: boolean, midi: number, level: number): void {
    if (on) {
      this.midiTarget = midi;
      // Sessizlikten başlarken eski notadan kayma duyulmaz.
      if (!this.sounding && this.gain < 1e-3) this.midiA = this.midiB = midi;
    }
    this.sounding = on;
    this.gainTarget = on ? levelToGain(level) : 0;
  }

  /** out üzerine ekler. */
  render(out: Float32Array, frames: number): void {
    this.drift += (Math.random() - 0.5) * 0.004 - this.drift * 0.02;
    const hz0 = midiToHz(this.midiB);
    const bright = 0.35 + 0.65 * Math.sqrt(this.gain);
    let sum = 0;
    for (let k = 0; k < HARMONICS; k++) {
      const hz = hz0 * (k + 1);
      const body = 0.3 + 1.1 * bell(hz, 620, 380) + 0.8 * bell(hz, 1150, 420) + 0.45 * bell(hz, 2700, 700);
      const a = hz > this.sampleRate * 0.45 ? 0 : (body * (k === 0 ? 1 : bright)) / (k + 1) ** 1.35;
      this.amps[k] = a;
      sum += a * a;
    }
    const norm = 0.42 / Math.sqrt(sum + 0.05);
    for (let i = 0; i < frames; i++) {
      this.midiA += this.glide * (this.midiTarget - this.midiA);
      this.midiB += this.glide * (this.midiA - this.midiB);
      const g = this.gainTarget > this.gain ? this.rise : this.fall;
      this.gainA += g * (this.gainTarget - this.gainA);
      this.gain += g * (this.gainA - this.gain);
      if (this.gain < 1e-6 && this.gainTarget === 0) continue;
      this.phase += midiToHz(this.midiB + this.drift) / this.sampleRate;
      this.phase -= Math.floor(this.phase);
      // Harmonikler Chebyshev özyinelemesiyle: örnek başına tek sin/cos.
      const w = 2 * Math.PI * this.phase;
      const c2 = 2 * Math.cos(w);
      let s0 = 0;
      let s1 = Math.sin(w);
      let y = 0;
      for (let k = 0; k < HARMONICS; k++) {
        y += this.amps[k]! * s1;
        const s2 = c2 * s1 - s0;
        s0 = s1;
        s1 = s2;
      }
      out[i]! += y * norm * this.gain;
    }
  }
}

/** Küçük oda: dört hatlı geri beslemeli gecikme ağı, Hadamard karışımı. */
export class Room {
  private lines: Float32Array[];
  private pos = [0, 0, 0, 0];
  private low = [0, 0, 0, 0];
  constructor(sampleRate: number, private mix = 0.22, private feedback = 0.8) {
    this.lines = [0.0297, 0.0371, 0.0411, 0.0533].map((s) => new Float32Array(Math.round(s * sampleRate)));
  }
  process(input: Float32Array, left: Float32Array, right: Float32Array, frames: number): void {
    const [l0, l1, l2, l3] = this.lines as [Float32Array, Float32Array, Float32Array, Float32Array];
    const p = this.pos as [number, number, number, number];
    const d = this.low as [number, number, number, number];
    for (let i = 0; i < frames; i++) {
      const x = input[i]!;
      d[0] += 0.45 * (l0[p[0]]! - d[0]);
      d[1] += 0.45 * (l1[p[1]]! - d[1]);
      d[2] += 0.45 * (l2[p[2]]! - d[2]);
      d[3] += 0.45 * (l3[p[3]]! - d[3]);
      const f = this.feedback * 0.5;
      l0[p[0]] = x + f * (d[0] + d[1] + d[2] + d[3]);
      l1[p[1]] = x + f * (d[0] - d[1] + d[2] - d[3]);
      l2[p[2]] = x + f * (d[0] + d[1] - d[2] - d[3]);
      l3[p[3]] = x + f * (d[0] - d[1] - d[2] + d[3]);
      for (let n = 0; n < 4; n++) p[n] = (p[n]! + 1) % this.lines[n]!.length;
      left[i] = x + this.mix * (d[0] + d[2]);
      right[i] = x + this.mix * (d[1] + d[3]);
    }
  }
}

/** 0,7'nin altında dokunmaz, üstünde yumuşakça 1'e yaslanır. */
export function softLimit(x: number): number {
  const a = Math.abs(x);
  return a <= 0.7 ? x : Math.sign(x) * (0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3));
}
