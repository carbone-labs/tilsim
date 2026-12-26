import type { CastId } from '../../shared/casts';

const TAU = 2 * Math.PI;
const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
interface Tone { ratio: number; level: number; from: number; decay: number; rise: number; pan: number; bend: number }
const tone = (ratio: number, level: number, from: number, decay: number, rise = 0.004, pan = 0, bend = 0): Tone => ({ ratio, level, from, decay, rise, pan, bend });
/** Gürültü katmanı: t anında süzgeç frekansı, rezonans genişliği ve yükseklik. */
interface Recipe { long: number; tones: Tone[]; noise: (t: number, r: () => number) => [hz: number, width: number, level: number]; pan?: (t: number) => number }

/** Bütün etki sesleri burada hesaplanır; örnek kayıt kullanılmaz. Tonlar çalan notaya akortludur. */
export const RECIPES: Record<CastId, Recipe> = {
  ring: { long: 2.6, tones: [1, 1.5, 2, 3, 4].map((r, i) => tone(r, 0.15 / (1 + i * 0.3), i * 0.075, 0.9, 0.02, i % 2 ? 0.5 : -0.5)), noise: (t) => [500 + 3800 * smooth(0, 0.7, t), 0.7, 0.55 * smooth(0, 0.35, t) * Math.exp(-Math.max(0, t - 0.35) * 2.2)], pan: (t) => Math.sin(t * 9) * 0.7 },
  flame: { long: 3.2, tones: [tone(0.25, 0.2, 0, 1.4, 0.25), tone(0.5, 0.1, 0.1, 1.1, 0.3)], noise: (t, r) => [r() < 0.0006 ? 5200 : 260 + 380 * smooth(0, 0.5, t), 1.5, 1.3 * smooth(0, 0.3, t) * smooth(3.2, 1.4, t)] },
  lightning: { long: 2.4, tones: [tone(0.5, 0.3, 0, 0.5, 0.002, 0, -1.2), tone(0.25, 0.3, 0.3, 0.9, 0.02, 0, -0.4)], noise: (t) => { const s = t < 0.11 ? t : t < 0.3 ? t - 0.11 : t - 0.3; return [180 + 7000 * Math.exp(-s * 22), 1.7, (t < 0.3 ? 0.9 : 1.15) * (Math.exp(-s * 16) + 0.45 * Math.exp(-s * 2.4))]; } },
  vortex: { long: 3.4, tones: [tone(0.5, 0.2, 0, 2.2, 0.6, -0.3, -0.35), tone(0.505, 0.2, 0, 2.2, 0.6, 0.3, -0.3)], noise: (t) => [350 + 1500 * smooth(0, 1.6, t) * (0.65 + 0.35 * Math.sin(TAU * (0.8 * t + 0.75 * t * t))), 0.28, 1.2 * smooth(0, 0.8, t) * smooth(3.4, 2, t)], pan: (t) => Math.sin(TAU * (0.8 * t + 0.75 * t * t)) * 0.9 },
  ripple: { long: 2.8, tones: [4, 3, 2.5, 2, 1.5, 3].map((r, i) => tone(r, 0.13 * 0.86 ** i, i * 0.13 + i * i * 0.022, 0.42, 0.002, i % 2 ? 0.6 : -0.6, 0.12)), noise: (t) => [1300, 0.5, 0.22 * Math.exp(-t * 7)] },
  clock: { long: 3.2, tones: [...Array.from({ length: 8 }, (_, i) => tone(i % 2 ? 6 : 8, 0.12, i * 0.4, 0.022, 0.001, i % 2 ? 0.5 : -0.5)), tone(1, 0.12, 0, 1.3, 1.1), tone(1.498, 0.09, 0.2, 1.2, 1.2)], noise: (t) => [2600, 0.4, 0.5 * Math.exp(-(t % 0.4) * 130) * smooth(3.2, 2.6, t)] },
  dark: { long: 5, tones: [tone(0.5, 0.17, 0.05, 2.4, 0.5, -0.4), tone(0.753, 0.1, 0.05, 2.2, 0.8, 0.4), tone(0.25, 0.16, 0.05, 2.6, 0.4)], noise: (t) => [1900 + 2600 * Math.exp(-t * 60), 0.9, 1.6 * Math.exp(-t * 55) + 0.05 * smooth(0.1, 1, t) * smooth(5, 3, t)] },
  cube: { long: 3.6, tones: [...[1, 1.335, 1.782, 2.67].flatMap((r, i) => [tone(r, 0.13, i * 0.16, 1.1, 0.003, i % 2 ? 0.6 : -0.6), tone(r * 2.76, 0.05, i * 0.16, 0.35, 0.002, i % 2 ? -0.5 : 0.5)]), tone(0.25, 0.2, 0, 1.8, 0.2)], noise: (t) => [900, 0.4, t < 0.64 ? 0.5 * Math.exp(-(t % 0.16) * 60) : 0] },
  blossom: { long: 3.2, tones: [...[0, 0.19, 0.87, 1.06, 1.74, 1.93].map((at, i) => tone(0.25, i % 2 ? 0.24 : 0.36, at, 0.1, 0.006, 0, -0.5)), tone(1, 0.1, 0.1, 1.5, 0.7, -0.5), tone(1.25, 0.08, 0.35, 1.4, 0.7, 0.5), tone(1.5, 0.08, 0.6, 1.3, 0.7, -0.3), tone(2.5, 0.05, 0.9, 1.1, 0.6, 0.6)], noise: () => [400, 0.8, 0] },
  sand: { long: 3.6, tones: [tone(0.25, 0.1, 0, 2, 0.8)], noise: (t) => [2600 + 1700 * Math.sin(t * 2.1) + 900 * Math.sin(t * 5.3), 0.75, 0.95 * smooth(0, 0.7, t) * smooth(3.6, 2, t) * (0.75 + 0.25 * Math.sin(t * 7))], pan: (t) => -0.9 + 0.55 * t },
  wings: { long: 3.4, tones: [1, 1.5, 2.25, 3].map((r, i) => tone(r, 0.1 / (1 + i * 0.25), i * 0.1, 1.2, 0.3, i % 2 ? 0.6 : -0.6)), noise: (t) => [260 + 900 * Math.max(0, Math.sin(t * 4.2)), 0.6, 1.5 * Math.max(0, Math.sin(t * 4.2)) ** 2 * smooth(3.4, 1.4, t)] },
  force: { long: 1.6, tones: [tone(0.25, 0.42, 0, 0.35, 0.003, 0, -1), tone(0.5, 0.2, 0, 0.22, 0.003, 0, -1.4)], noise: (t) => [200 + 2400 * Math.exp(-t * 5), 1.1, 1.1 * smooth(0, 0.03, t) * Math.exp(-t * 4.2)] },
};

/** Tek atımlık etki sesi. Sonu yumuşak kapanır, tıklama bırakmaz. */
export class CastVoice {
  private recipe: Recipe | null = null; private t = 0; private hz = 220; private phases: number[] = []; private s = new Float64Array(2); private seed = 99991;
  constructor(private rate: number) {}
  get left() { return this.recipe ? this.recipe.long - this.t : 0; }
  fire(id: CastId, hz: number): void { this.recipe = RECIPES[id]; this.t = 0; this.hz = Math.min(520, Math.max(110, hz)); this.phases = this.recipe.tones.map(() => 0); this.s.fill(0); }
  private random = () => { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return (this.seed >>> 0) / 2 ** 32; };

  render(l: Float32Array, r: Float32Array, frames: number): void {
    const recipe = this.recipe;
    if (!recipe) return;
    const CHUNK = 32;
    for (let at = 0; at < frames; at += CHUNK) {
      const n = Math.min(CHUNK, frames - at); const { t } = this;
      const end = smooth(recipe.long, recipe.long - 0.25, t);
      const [hz, width, level] = recipe.noise(t, this.random); const g = Math.tan((Math.PI * Math.min(hz, this.rate * 0.4)) / this.rate); const a1 = 1 / (1 + g * (g + width)); const a2 = g * a1; const a3 = g * a2;
      const pan = recipe.pan?.(t) ?? 0;
      const live = recipe.tones.map((k, i) => {
        const s = t - k.from; const f = this.hz * k.ratio * 2 ** (k.bend * (k.bend > 0 ? Math.exp(-Math.max(0, s) * 30) : Math.min(1, Math.max(0, s) * 2)));
        return { i, inc: f / this.rate, l: 1 - k.pan * 0.6, r: 1 + k.pan * 0.6, k, s };
      }).filter((k) => k.s > -CHUNK / this.rate);
      for (let i = at; i < at + n; i++) {
        const now = t + (i - at) / this.rate; const x = (this.random() * 2 - 1) * level * end;
        const v3 = x - this.s[1]!; const v1 = a1 * this.s[0]! + a2 * v3; const v2 = this.s[1]! + a2 * this.s[0]! + a3 * v3;
        this.s[0] = 2 * v1 - this.s[0]!; this.s[1] = 2 * v2 - this.s[1]!;
        const wind = v1 * 0.55; let L = wind * (1 - pan * 0.7); let R = wind * (1 + pan * 0.7);
        for (const k of live) {
          const s = now - k.k.from; if (s < 0) continue;
          const p = (this.phases[k.i] = (this.phases[k.i]! + k.inc) % 1);
          const e = k.k.level * end * Math.min(1, s / k.k.rise) * Math.exp(-Math.max(0, s - k.k.rise) / k.k.decay); const y = (Math.sin(TAU * p) + 0.18 * Math.sin(2 * TAU * p)) * e;
          L += y * k.l; R += y * k.r;
        }
        l[i]! += L; r[i]! += R;
      }
      this.t += n / this.rate;
      if (this.t >= recipe.long) { this.recipe = null; return; }
    }
  }
}
