import type { Patch } from '../../shared/instruments';
import { levelToGain, midiToHz } from '../../shared/pitch';

const TABLE = 4096;
const SINE = Float32Array.from({ length: TABLE + 1 }, (_, i) => Math.sin((2 * Math.PI * i) / TABLE));
const sine = (phase: number) => {
  const x = phase * TABLE;
  const i = x | 0;
  return SINE[i]! + (x - i) * (SINE[i + 1]! - SINE[i]!);
};
/** Köşeleri yumuşatarak katlanmayı (aliasing) bastırır. */
const blep = (t: number, dt: number) => {
  if (t < dt) { const x = t / dt; return x + x - x * x - 1; }
  if (t > 1 - dt) { const x = (t - 1) / dt; return x * x + x + x + 1; }
  return 0;
};

interface Unit { kind: 0 | 1 | 2 | 3; ratio: number; level: number; decay: number; pan: number; phase: number; amp: number; inc: number; l: number; r: number }
const CHUNK = 32;

/** Bir sesin tek sesi: sinüs kısmiler, osilatör katmanları ve soluk gürültüsü; ardından zarflı süzgeç. */
export class Voice {
  private units: Unit[] = [];
  private midiA = 60; private midiB = 60; private target = 60;
  private envA = 0; private env = 0; private want = 0;
  private sounding = false;
  private age = 0;
  private filterEnv = 0;
  private wobble = 0;
  private s = new Float64Array(4);
  private n1 = 0; private n2 = 0;
  private seed = 1234567;
  private hit = 0.5;
  private next: Patch | null = null;
  private asked: [boolean, number, number, number] = [false, 60, 0, 0.5];
  constructor(private rate: number, private patch: Patch) { this.build(patch); }

  /** Ses değişirken eskisi kısaca söner, sonra yenisi girer; tıklama olmaz. */
  load(patch: Patch): void {
    if (this.env < 1e-3) this.build(patch);
    else this.next = patch;
  }

  private build(patch: Patch): void {
    this.patch = patch;
    this.units = [
      ...patch.partials.map((p, i) => ({ kind: 3 as const, ratio: p.ratio, level: p.level, decay: p.decay, pan: i % 2 ? 0.4 : -0.4 })),
      ...patch.oscs.flatMap((o) => Array.from({ length: o.voices }, (_, i) => {
        const spread = o.voices === 1 ? 0 : (i / (o.voices - 1)) * 2 - 1;
        return { kind: o.shape, ratio: o.ratio * 2 ** ((spread * o.detune) / 1200), level: o.level / Math.sqrt(o.voices), decay: 0, pan: spread };
      })),
    ].map((u) => ({ ...u, phase: Math.random(), amp: 1, inc: 0, l: 0, r: 0 }));
    this.env = this.envA = 0;
    this.s.fill(0);
  }

  get active() { return this.env > 1e-5 || this.want > 0; }

  set(on: boolean, midi: number, level: number, velocity = 0.5): void {
    this.asked = [on, midi, level, velocity];
    if (this.next) return;
    if (on) {
      this.target = midi + this.patch.transpose;
      if (!this.sounding) {
        // Kapalıyken taşınan elin geçtiği notalar duyulmasın.
        if (this.env < 0.02) this.midiA = this.midiB = this.target;
        this.age = 0;
        this.filterEnv = 0.35 + velocity * 0.65;
        this.hit = velocity;
        for (const u of this.units) u.amp = 1;
      }
    }
    this.sounding = on;
    this.want = on ? levelToGain(level) : 0;
  }

  render(left: Float32Array, right: Float32Array, frames: number, bend: number, vibrato: number): void {
    if (this.next) {
      this.want = 0;
      if (this.env < 1e-3) {
        this.build(this.next);
        this.next = null;
        this.sounding = false;
        this.set(...this.asked);
      }
    }
    if (!this.active) return;
    const p = this.patch;
    const co = (tau: number) => 1 - Math.exp(-1 / (tau * this.rate));
    // Sert açılış atağı kısaltır, yavaş açılış uzatır.
    const rise = co((p.attack * (this.age < 1 ? 2 ** (1.6 - this.hit * 3) : 0.3)) / 2 + 0.002);
    const fall = co(this.next ? 0.006 : this.sounding ? 0.03 : p.release);
    const glide = co(p.glide);
    for (let at = 0; at < frames; at += CHUNK) {
      const n = Math.min(CHUNK, frames - at);
      const dt = n / this.rate;
      this.age += dt;
      this.wobble = (this.wobble + p.vibratoHz * dt) % 1;
      const natural = p.vibratoCents * Math.min(1, Math.max(0, (this.age - p.vibratoDelay) / 0.4));
      const hz = midiToHz(this.midiB + ((natural + vibrato * 70) / 100) * sine(this.wobble) + bend);
      this.filterEnv *= Math.exp(-dt / p.decay);
      let power = 0.02;
      for (const u of this.units) {
        const f = hz * u.ratio;
        u.inc = f / this.rate;
        u.amp *= 10 ** ((-u.decay * dt) / 20);
        let g = u.level * u.amp;
        if (u.kind === 3 && p.body.length) {
          let b = 0.3;
          for (const [c, w, k] of p.body) b += k * Math.exp(-(((f - c) / w) ** 2));
          g *= b;
        }
        if (u.inc > 0.45) g = 0;
        power += (u.level * (u.kind === 3 && p.body.length ? 0.9 : 1)) ** 2;
        u.l = g * (1 - u.pan * p.width * 0.7);
        u.r = g * (1 + u.pan * p.width * 0.7);
      }
      const norm = (0.3 * p.gain) / Math.sqrt(power);
      const drive = 1 + p.drive * 4;
      const undrive = 1 / Math.tanh(drive * 0.6) * 0.6;
      const cut = Math.min(this.rate * 0.42, hz * p.cutoff * 2 ** (p.envelope * this.filterEnv + 0.8 * Math.sqrt(this.env) - 0.4));
      const g = Math.tan((Math.PI * cut) / this.rate);
      const k = 2 - 1.8 * p.resonance;
      const a1 = 1 / (1 + g * (g + k));
      const a2 = g * a1;
      const a3 = g * a2;
      const nk = Math.min(0.9, (2 * Math.PI * p.noiseHz) / this.rate);
      const s = this.s;
      for (let i = at; i < at + n; i++) {
        this.midiA += glide * (this.target - this.midiA);
        this.midiB += glide * (this.midiA - this.midiB);
        const c = this.want > this.env ? rise : fall;
        this.envA += c * (this.want - this.envA);
        this.env += c * (this.envA - this.env);
        let l = 0;
        let r = 0;
        for (const u of this.units) {
          const t = (u.phase += u.inc) >= 1 ? (u.phase -= Math.floor(u.phase)) : u.phase;
          let x: number;
          if (u.kind === 3) x = sine(t);
          else if (u.kind === 0) x = 2 * t - 1 - blep(t, u.inc);
          else if (u.kind === 1) { const h = t < 0.5 ? t + 0.5 : t - 0.5; x = (t < 0.5 ? 1 : -1) + blep(t, u.inc) - blep(h, u.inc); }
          else x = 4 * Math.abs(t - 0.5) - 1;
          l += x * u.l;
          r += x * u.r;
        }
        if (p.noise) {
          this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
          this.n1 += nk * (this.seed / 2147483648 - this.n1);
          this.n2 += nk * 0.25 * (this.n1 - this.n2);
          const x = (this.n1 - this.n2) * p.noise * 5;
          l += x;
          r += x;
        }
        // Durum değişkenli süzgeç (Zavalishin/Simper biçimi), kanal başına bir tane.
        let v3 = l - s[1]!;
        let v1 = a1 * s[0]! + a2 * v3;
        let v2 = s[1]! + a2 * s[0]! + a3 * v3;
        s[0] = 2 * v1 - s[0]!; s[1] = 2 * v2 - s[1]!;
        l = v2;
        v3 = r - s[3]!;
        v1 = a1 * s[2]! + a2 * v3;
        v2 = s[3]! + a2 * s[2]! + a3 * v3;
        s[2] = 2 * v1 - s[2]!; s[3] = 2 * v2 - s[3]!;
        r = v2;
        if (p.drive) { l = Math.tanh(l * drive) * undrive; r = Math.tanh(r * drive) * undrive; }
        left[i]! += l * norm * this.env;
        right[i]! += r * norm * this.env;
      }
    }
  }
}
