import type { SoundParams } from '../../shared/instruments';

/** Ana zincir: sürme, süzgeç, koro, yankı, oda. */
export class Effects {
  private f = new Float64Array(4);
  private cut = 18000;
  private ch: [Float32Array, Float32Array];
  private dl: [Float32Array, Float32Array];
  private lines: Float32Array[];
  private pos = new Int32Array(8);
  private low = new Float64Array(8);
  private at = 0;
  private lfo = 0;
  private time = 0.3;
  private wetR = 0; private wetD = 0; private wetC = 0;
  private toneL = 0; private toneR = 0;

  constructor(private rate: number) {
    this.ch = [new Float32Array(4096), new Float32Array(4096)];
    this.dl = [new Float32Array(rate * 2), new Float32Array(rate * 2)];
    this.lines = [1307, 1613, 1979, 2341, 2767, 3203, 3709, 4211].map((n) => new Float32Array(Math.round((n * rate) / 48000)));
  }

  process(left: Float32Array, right: Float32Array, n: number, p: SoundParams, pinch: number): void {
    const { rate, f, low } = this;
    // Kıstırma süzgeci kapatır, bırakınca düğmenin olduğu yere açılır.
    const target = 60 * 300 ** Math.max(0, p.cutoff - pinch * 0.62);
    this.cut += 0.15 * (target - this.cut);
    const g = Math.tan(Math.PI * Math.min(0.45, this.cut / rate));
    const k = 2 - 1.85 * Math.min(1, p.resonance + pinch * 0.25);
    const a1 = 1 / (1 + g * (g + k)); const a2 = g * a1; const a3 = g * a2;
    const open = this.cut > 17000 && p.resonance < 0.02;
    const drive = 1 + p.drive * 9;
    const level = 1 / drive ** 0.62;
    const [cl, cr] = this.ch; const [dl, dr] = this.dl;
    const size = dl.length;
    const decay = 0.62 + p.reverbSize * 0.355;
    const damp = 0.62 - p.reverbSize * 0.25;
    const L = this.lines; const P = this.pos;
    for (let i = 0; i < n; i++) {
      let l = left[i]!; let r = right[i]!;
      if (p.drive > 0.005) { l = Math.tanh(l * drive) * level; r = Math.tanh(r * drive) * level; }
      if (!open) {
        let v3 = l - f[1]!; let v1 = a1 * f[0]! + a2 * v3; let v2 = f[1]! + a2 * f[0]! + a3 * v3;
        f[0] = 2 * v1 - f[0]!; f[1] = 2 * v2 - f[1]!; l = v2;
        v3 = r - f[3]!; v1 = a1 * f[2]! + a2 * v3; v2 = f[3]! + a2 * f[2]! + a3 * v3;
        f[2] = 2 * v1 - f[2]!; f[3] = 2 * v2 - f[3]!; r = v2;
      }
      this.wetC += 0.001 * (p.chorus - this.wetC);
      this.wetD += 0.001 * (p.delayMix - this.wetD);
      this.wetR += 0.001 * (p.reverbMix - this.wetR);
      const at = (this.at = (this.at + 1) | 0);
      const c = at & 4095;
      cl[c] = l; cr[c] = r;
      if (this.wetC > 0.001) {
        this.lfo += 0.55 / rate;
        if (this.lfo >= 1) this.lfo -= 1;
        const w = 2 * Math.PI * this.lfo;
        const read = (b: Float32Array, ms: number) => { const d = (ms * rate) / 1000; const j = Math.floor(d); const x = d - j; return b[(c - j) & 4095]! * (1 - x) + b[(c - j - 1) & 4095]! * x; };
        const s = Math.sin(w) * 2.6; const q = Math.cos(w) * 2.6;
        const wl = (read(cl, 11 + s) + read(cr, 17 - q)) * 0.6; const wr = (read(cr, 12 + q) + read(cl, 18 - s)) * 0.6;
        const m = this.wetC * 0.7;
        l = l * (1 - m * 0.4) + wl * m; r = r * (1 - m * 0.4) + wr * m;
      }
      this.time += 0.0002 * (p.delayTime - this.time);
      const d = this.time * rate; const j = Math.floor(d); const x = d - j;
      const w = at % size;
      const tap = (b: Float32Array) => b[(w - j + size) % size]! * (1 - x) + b[(w - j - 1 + size) % size]! * x;
      const el = tap(dl); const er = tap(dr);
      // Tekrarlar sağa sola geçer ve her turda biraz koyulaşır.
      this.toneL += 0.35 * (er - this.toneL); this.toneR += 0.35 * (el - this.toneR);
      dl[w] = l + this.toneL * p.delayFeedback; dr[w] = r * 0.4 + this.toneR * p.delayFeedback;
      l += el * this.wetD * 0.8; r += er * this.wetD * 0.8;

      let sum = 0;
      for (let q = 0; q < 8; q++) { const v = L[q]![P[q]!]!; low[q]! += damp * (v - low[q]!); sum += low[q]!; }
      sum *= 0.25; // Householder karışımı: 2/8
      let ol = 0; let or = 0;
      for (let q = 0; q < 8; q++) {
        const v = low[q]!;
        L[q]![P[q]!] = (q & 1 ? r : l) * 0.45 + (v - sum) * decay;
        P[q] = P[q]! + 1 >= L[q]!.length ? 0 : P[q]! + 1;
        if (q & 1) or += v; else ol += v;
      }
      left[i] = l + ol * this.wetR * 0.75;
      right[i] = r + or * this.wetR * 0.75;
    }
  }
}

/** Vurgu: inen alt frekans ve boğuk gürültü. */
export class Impact {
  private t = 99; private phase = 0; private n = 0;
  constructor(private rate: number) {}
  fire(): void { this.t = 0; this.phase = 0; }
  render(l: Float32Array, r: Float32Array, frames: number): void {
    if (this.t > 2) return;
    for (let i = 0; i < frames; i++) {
      this.t += 1 / this.rate;
      this.phase += (34 + 120 * Math.exp(-this.t * 16)) / this.rate;
      this.n += 0.16 * Math.exp(-this.t * 5) * (Math.random() * 2 - 1 - this.n);
      const on = Math.min(1, this.t * 400);
      const x = on * (Math.sin(2 * Math.PI * this.phase) * 0.62 * Math.exp(-this.t * 3.6) + this.n * 1.1 * Math.exp(-this.t * 6));
      l[i]! += x; r[i]! += x;
    }
  }
}

/** Tepe takip eden sınırlayıcı. Kısa bir ileri bakışla 0,97'yi hiç aşmaz. */
export class Limiter {
  private l: Float32Array; private r: Float32Array; private at = 0; private gain = 1; private hold = 0; private need = 1;
  constructor(private rate: number) { const n = Math.round(rate * 0.002); this.l = new Float32Array(n); this.r = new Float32Array(n); }
  process(l: Float32Array, r: Float32Array, frames: number): void {
    const n = this.l.length;
    for (let i = 0; i < frames; i++) {
      const peak = Math.max(Math.abs(l[i]!), Math.abs(r[i]!));
      const g = peak > 0.92 ? 0.92 / peak : 1;
      if (g <= this.need) { this.need = g; this.hold = n; } else if (this.hold > 0) this.hold--; else this.need += (1 - this.need) * (6 / this.rate);
      this.gain += (this.need < this.gain ? 5 / n : 1) * (this.need - this.gain);
      const ol = this.l[this.at]!; const or = this.r[this.at]!;
      this.l[this.at] = l[i]!; this.r[this.at] = r[i]!;
      this.at = (this.at + 1) % n;
      l[i] = Math.max(-0.97, Math.min(0.97, ol * this.gain)); r[i] = Math.max(-0.97, Math.min(0.97, or * this.gain));
    }
  }
}
