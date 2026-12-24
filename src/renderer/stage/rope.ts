import type { V2 } from './aura';

const MAIN = 26; const BRANCH = 9; const FORKS = [16, 20, 25];
const STEP = 1 / 120;
interface Strand { from: number; start: number; count: number }

/** Enerji Kırbacı'nın gövdesi: Verlet ip. Gövde ele bağlıdır, üç çatal gövdeye. Birim sahne yüksekliğidir. */
export class Rope {
  readonly count = MAIN + BRANCH * FORKS.length;
  readonly pos = new Float32Array(this.count * 2);
  readonly strands: Strand[] = [{ from: -1, start: 0, count: MAIN }, ...FORKS.map((from, i) => ({ from, start: MAIN + i * BRANCH, count: BRANCH }))];
  length = 0;
  private old = new Float32Array(this.count * 2);
  private rest = 0;
  private time = 0;
  private root: V2 = [0, 0];

  reset(root: V2): void {
    this.root = [...root];
    for (let i = 0; i < this.count; i++) { this.pos[i * 2] = this.old[i * 2] = root[0]; this.pos[i * 2 + 1] = this.old[i * 2 + 1] = root[1]; }
    this.rest = 0;
  }

  /** Şaklatma: hız uca doğru artar. */
  crack(dir: V2, speed: number): void {
    for (const s of this.strands) for (let i = 0; i < s.count; i++) {
      const k = s.from < 0 ? i / (MAIN - 1) : 1; const n = (s.start + i) * 2;
      this.old[n]! -= dir[0] * speed * k * k * STEP;
      this.old[n + 1]! -= dir[1] * speed * k * k * STEP;
    }
  }

  update(dt: number, root: V2, aim: V2, length: number, unrest: number): void {
    this.length = length;
    this.rest += Math.min(1, dt) * 60; // Kalan süre tam adımlara bölünür; kare hızı fiziği değiştirmez.
    const steps = Math.min(8, Math.floor(this.rest / 0.5));
    this.rest = Math.min(0.5, this.rest - steps * 0.5);
    const from: V2 = [...this.root];
    for (let s = 1; s <= steps; s++) this.step([from[0] + ((root[0] - from[0]) * s) / steps, from[1] + ((root[1] - from[1]) * s) / steps], aim, length / (MAIN - 1), unrest);
    if (steps) this.root = [...root];
  }

  private step(root: V2, aim: V2, seg: number, unrest: number): void {
    const { pos, old } = this;
    this.time += STEP;
    const h2 = STEP * STEP;
    for (const s of this.strands) for (let i = 0; i < s.count; i++) {
      const n = (s.start + i) * 2;
      const k = s.from < 0 ? i / (MAIN - 1) : 1;
      const vx = Math.max(-0.05, Math.min(0.05, (pos[n]! - old[n]!) * 0.988)); const vy = Math.max(-0.05, Math.min(0.05, (pos[n + 1]! - old[n + 1]!) * 0.988));
      // Köke yakın kısım parmakların yönünü tutar, uç serbesttir; hava akımı ipi hiç durgun bırakmaz.
      const stiff = 9 * Math.max(0, 1 - k * 1.7);
      const p = this.time * 1.7 + s.start * 1.3;
      const ax = aim[0] * stiff + unrest * (Math.sin(p + k * 7) + 0.6 * Math.sin(p * 2.3 - k * 13));
      const ay = aim[1] * stiff - 0.9 + unrest * (Math.cos(p * 1.2 + k * 6) + 0.6 * Math.sin(p * 1.9 + k * 11));
      old[n] = pos[n]!; old[n + 1] = pos[n + 1]!;
      pos[n]! += vx + ax * h2; pos[n + 1]! += vy + ay * h2;
    }
    for (let it = 0; it < 14; it++) for (const s of this.strands) {
      const a = s.from < 0 ? -1 : s.from;
      let px = a < 0 ? root[0] : pos[a * 2]!; let py = a < 0 ? root[1] : pos[a * 2 + 1]!;
      const l = s.from < 0 ? seg : seg * 0.75;
      for (let i = 0; i < s.count; i++) {
        const n = (s.start + i) * 2;
        if (i === 0) { pos[n] = px; pos[n + 1] = py; continue; }
        const dx = pos[n]! - px; const dy = pos[n + 1]! - py;
        const d = Math.hypot(dx, dy);
        // İp uzamaz ama gevşeyebilir.
        if (d > l) {
          const e = (d - l) / d; const w = i === 1 ? 1 : 0.5;
          pos[n]! -= dx * e * w; pos[n + 1]! -= dy * e * w;
          if (i > 1) { pos[n - 2]! += dx * e * 0.5; pos[n - 1]! += dy * e * 0.5; }
        }
        px = pos[n]!; py = pos[n + 1]!;
      }
    }
  }
}
