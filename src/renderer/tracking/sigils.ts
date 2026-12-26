import { type Path, SIGNS, type SignId, trace } from '../../shared/casts';

const N = 48;
const length = (p: Path) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]) : 0), 0);
/** Çizim hızından bağımsız: yol boyunca eşit aralıklı N nokta. */
function resample(p: Path): Path {
  const step = length(p) / (N - 1); const out: Path = [[...p[0]!]]; let left = step; let a = p[0]!;
  for (let i = 1; i < p.length && out.length < N; ) {
    const b = p[i]!; const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d >= left && d > 0) { a = [a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d]; out.push(a); left = step; } else { left -= d; a = b; i++; }
  }
  while (out.length < N) out.push([...p.at(-1)!]);
  return out;
}
/** Ortalanır ve büyük kenarına göre ölçeklenir. En-boy oranı korunur: dalga ile çember böyle ayrılır. */
function normal(p: Path): Path {
  const r = resample(p); const xs = r.map((q) => q[0]); const ys = r.map((q) => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = 2 / Math.max(1e-6, x1 - x0, y1 - y0); const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2;
  return r.map(([x, y]) => [(x - cx) * k, (y - cy) * k]);
}

interface Template { sign: SignId; path: Path }
const templates: Template[] = SIGNS.flatMap((sign): Template[] => {
  if (sign === 'flick' || sign === 'push') return [];
  const starts = sign === 'circle' ? 12 : sign === 'triangle' ? 6 : sign === 'infinity' ? 8 : sign === 'spiral' ? 8 : 1;
  // İnsan çemberi ya eksik kapatır ya biraz taşırır.
  const turns = sign === 'circle' ? [0.88, 1, 1.15] : sign === 'triangle' ? [0.92, 1, 1.08] : sign === 'infinity' ? [0.95, 1.08] : sign === 'spiral' ? [0.8, 1, 1.2] : sign === 'wave' ? [0.75, 1, 1.25, 1.5] : [1];
  return Array.from({ length: starts }, (_, i) => i / starts).flatMap((start) => turns.flatMap((turn) => [false, true].flatMap((reverse) => [false, true].map((flip) => ({ sign, path: normal(trace(sign, { start, turn, reverse, flip })) })))));
});
const turned = (p: Path, a: number): Path => { const c = Math.cos(a); const s = Math.sin(a); return p.map(([x, y]) => [x * c - y * s, x * s + y * c]); };

/** En yakın işaret; hiçbirine yeterince benzemiyorsa ya da iki işaret arasında kalıyorsa null. */
export function recognize(path: Path): { sign: SignId; score: number } | null {
  if (path.length < 8) return null;
  const tries = [-0.24, -0.12, 0, 0.12, 0.24].map((a) => normal(turned(path, a)));
  const best = new Map<SignId, number>();
  const tall = Math.min(...tries.map((p) => Math.max(...p.map((q) => q[1])) - Math.min(...p.map((q) => q[1]))));
  for (const { sign, path: t } of templates) for (const p of tries) {
    if (sign === 'wave' && tall < 0.4) continue; // Düz çizgi dalgaya fazla yakın durur.
    let d = 0; const limit = (best.get(sign) ?? 9) * N;
    for (let i = 0; i < N && d < limit; i++) d += Math.hypot(p[i]![0] - t[i]![0], p[i]![1] - t[i]![1]);
    if (d < limit) best.set(sign, d / N);
  }
  const [first, second] = [...best].sort((a, b) => a[1] - b[1]);
  if (!first || first[1] > 0.27 || (second && second[1] < first[1] * 1.2)) return null;
  return { sign: first[0], score: first[1] };
}

/** Parmak işareti çizmeye başlamadan önce kadrajda gezinir; baştaki fazlalık atılarak yeniden denenir. */
function search(path: Path): { sign: SignId; path: Path } | null {
  let best: { sign: SignId; path: Path; score: number } | null = null;
  for (const cut of [0, 0.08, 0.16, 0.25, 0.35]) {
    const p = path.slice(Math.floor(path.length * cut)); const r = recognize(p);
    if (r && r.score + cut * 0.25 < (best?.score ?? 9)) best = { sign: r.sign, path: p, score: r.score + cut * 0.25 };
  }
  return best;
}

export interface Drawn { sign: SignId; path: Path }
/** Bir elin işaret parmağıyla havada çizdiği yol. x en-boy oranıyla çarpılmıştır: birim, kadraj yüksekliği. */
export class Pencil {
  private points: { x: number; y: number; t: number }[] = [];
  private resting = false;
  get path(): Path { return this.resting ? [] : this.points.map((p) => [p.x, p.y]); }

  move(x: number, y: number, t: number, size: number): Drawn | null {
    const last = this.points.at(-1);
    if (this.resting) {
      if (last && Math.hypot(x - last.x, y - last.y) < size * 0.3) return null;
      this.points = []; this.resting = false;
    }
    this.points.push({ x, y, t });
    if (this.points.length > 400) this.points.shift();
    // Parmak durunca çizim biter; beklemeden yeni bir işaret çizilebilir.
    const back = this.points.findLast((p) => t - p.t >= 0.4);
    if (!back || this.points.some((p) => p.t >= back.t && Math.hypot(p.x - x, p.y - y) > size * 0.16)) return null;
    const drawn = this.finish(size, back.t);
    this.points = [{ x, y, t }]; this.resting = true;
    return drawn;
  }
  /** El işaret biçimini bıraktı. until: parmağın kıvrılmaya başladığı an, sonrası çizime ait değildir. */
  lift(until: number, size: number): Drawn | null {
    const drawn = this.resting ? null : this.finish(size, until);
    this.points = []; this.resting = false;
    return drawn;
  }
  private finish(size: number, until: number): Drawn | null {
    const p = this.points.filter((q) => q.t <= until).map((q): [number, number] => [q.x, q.y]);
    const xs = p.map((q) => q[0]); const ys = p.map((q) => q[1]);
    const extent = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    return p.length > 8 && extent > size * 0.55 && length(p) > size * 1.6 ? search(p) : null;
  }
}

/** Şıklatma: orta parmak başparmağa dayanır, sonra avuca çarpar. */
export class Snap {
  private armedAt = -9; private firedAt = -9;
  /** touch: 4-12 uzaklığı; middle: orta parmak ucunun bileğe uzaklığı; pinch: 4-8 uzaklığı. Hepsi avuç boyuna oranlı. */
  next(touch: number, middle: number, pinch: number, index: number, t: number): boolean {
    if (touch < 0.4 && middle > 1.12 && pinch > touch + 0.08) { this.armedAt = t; return false; }
    if (t - this.armedAt < 0.32 && middle < 1.05 && touch > 0.42 && index > 0.12 && t - this.firedAt > 0.5) { this.firedAt = t; this.armedAt = -9; return true; }
    return false;
  }
}

/** İtme: açık avuç kameraya doğru hızla büyür. */
export class Push {
  private seen: { t: number; size: number; x: number; y: number }[] = []; private firedAt = -9;
  next(open: boolean, size: number, x: number, y: number, t: number): boolean {
    if (!open) { this.seen = []; return false; }
    this.seen.push({ t, size, x, y });
    this.seen = this.seen.filter((s) => t - s.t < 0.36);
    // Tek hatalı ölçüm itme sayılmasın: son iki ölçüm de büyük olmalı.
    const before = this.seen.at(-2);
    const hit = !!before && t - this.firedAt > 1 && this.seen.some((s) => size > s.size * 1.42 && before.size > s.size * 1.18 && Math.hypot(x - s.x, y - s.y) < size * 0.8);
    if (hit) { this.firedAt = t; this.seen = []; }
    return hit;
  }
}
