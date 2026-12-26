import type { Side } from '../../shared/types';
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
interface Form { points: Path; heading: Path; ratio: number }
/** Kutusu birim kareye gerilir; en-boy oranı ayrıca saklanır. Enli ya da uzun çizilen üçgen yine üçgendir. */
function form(p: Path): Form {
  const r = resample(p); const xs = r.map((q) => q[0]); const ys = r.map((q) => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const w = Math.max(1e-4, x1 - x0); const h = Math.max(1e-4, y1 - y0);
  const points = r.map(([x, y]): [number, number] => [((x - x0) / w) * 2 - 1, ((y - y0) / h) * 2 - 1]);
  // Yön, iki komşu arasından alınır: köşeli ile yuvarlak çizim böyle ayrılır.
  const heading = points.map((_, i): [number, number] => { const a = points[Math.max(0, i - 2)]!; const b = points[Math.min(N - 1, i + 2)]!; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  return { points, heading, ratio: Math.log(w / h) };
}

const STARTS: Partial<Record<SignId, number>> = { circle: 16, triangle: 15, infinity: 16, spiral: 8, square: 20, heart: 16, hourglass: 18 };
/** İnsan kapalı şekli ya eksik bırakır ya biraz taşırır. */
const TURNS: Partial<Record<SignId, number[]>> = { circle: [0.88, 1, 1.15], triangle: [0.92, 1, 1.08], square: [0.93, 1, 1.07], heart: [0.94, 1, 1.06], hourglass: [0.95, 1, 1.05], infinity: [0.95, 1.08], spiral: [0.8, 1, 1.25], wave: [0.75, 1, 1.25, 1.5] };
const templates: { sign: SignId; form: Form }[] = SIGNS.flatMap((sign) => {
  if (sign === 'flick' || sign === 'push') return [];
  const starts = STARTS[sign] ?? 1;
  // Simetrik şekillerin aynadaki hâli zaten listededir.
  const flips = sign === 'zigzag' || sign === 'spiral' || sign === 'wave' ? [false, true] : [false];
  return Array.from({ length: starts }, (_, i) => i / starts).flatMap((start) => (TURNS[sign] ?? [1]).flatMap((turn) => [false, true].flatMap((reverse) => flips.map((flip) => ({ sign, form: form(trace(sign, { start, turn, reverse, flip })) })))));
});
const turned = (p: Path, a: number): Path => { const c = Math.cos(a); const s = Math.sin(a); return p.map(([x, y]) => [x * c - y * s, x * s + y * c]); };

/** İki biçimin farkı: konum, yön ve en-boy oranı birlikte. limit aşılınca hesap bırakılır. */
function distance(a: Form, b: Form, limit: number): number {
  const skew = Math.abs(a.ratio - b.ratio);
  if (skew > 0.85) return 9;
  const base = skew * skew * 0.22; let d = 0;
  // Önce seyrek bakılır; uzak olduğu belli olan şablon bütünüyle hesaplanmaz.
  for (let i = 2; i < N; i += 6) d += Math.hypot(a.points[i]![0] - b.points[i]![0], a.points[i]![1] - b.points[i]![1]);
  if (d / (N / 6) > limit * 1.35 + 0.05) return 9;
  d = 0;
  for (let i = 0; i < N; i++) {
    const p = a.points[i]!; const q = b.points[i]!; const u = a.heading[i]!; const v = b.heading[i]!;
    d += Math.hypot(p[0] - q[0], p[1] - q[1]) + 0.16 * (1 - u[0] * v[0] - u[1] * v[1]);
    if (d / N + base > limit) return 9;
  }
  return d / N + base;
}

export interface Reading { sign: SignId; score: number; sure: boolean }
/** Bütün işaretlere uzaklık, yakından uzağa. */
const WIDE = [-0.26, -0.13, 0, 0.13, 0.26]; const FEW = [-0.18, 0, 0.18];
/** Çizimin kutusunu doldurma oranı: çemberde 0,79, karede 1'e yakın. */
export function filled(path: Path): number {
  const p = resample(path); const area = Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % N]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2; let box = Infinity;
  for (let k = 0; k < 24; k++) { // En dar kutu: şekil hangi açıyla çizilmiş olursa olsun.
    const c = Math.cos((k * Math.PI) / 48); const s = Math.sin((k * Math.PI) / 48); let x0 = 9; let x1 = -9; let y0 = 9; let y1 = -9;
    for (const [x, y] of p) { const u = x * c - y * s; const v = x * s + y * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    box = Math.min(box, (x1 - x0) * (y1 - y0));
  }
  return area / Math.max(1e-6, box);
}
function rank(path: Path, best = new Map<SignId, number>(), penalty = 0): Map<SignId, number> {
  const forms = (penalty ? FEW : WIDE).map((a) => form(turned(path, a))); const fill = filled(path);
  const corners: Partial<Record<SignId, number>> = { circle: Math.min(0.3, Math.max(0, fill - 0.825) * 6), square: Math.min(0.3, Math.max(0, 0.86 - fill) * 5) };
  for (const f of forms) {
    for (const t of templates) { const extra = penalty + (corners[t.sign] ?? 0); const had = best.get(t.sign) ?? 1.2; const d = distance(f, t.form, had - extra) + extra; if (d < had) best.set(t.sign, d); }
  }
  return best;
}
/** Kesin eşik kendiliğinden görülen çizimler, geniş eşik ağız açıkken bilerek yapılan çizimler içindir. */
const SURE = 0.34; const INTENDED = 0.52;
function judge(best: Map<SignId, number>): Reading | null {
  const [first, second] = [...best].sort((a, b) => a[1] - b[1]);
  if (!first) return null;
  return { sign: first[0], score: first[1], sure: first[1] < SURE && (!second || second[1] > first[1] * 1.15) };
}
export function recognize(path: Path): Reading | null { return path.length < 8 ? null : judge(rank(path)); }

/** Kamera titremesi atılır: önceki noktaya çok yakın olanlar yutulur, kalanlar hafifçe yumuşatılır. */
function clean(path: Path): Path {
  const kept: Path = [];
  for (const p of path) { const q = kept.at(-1); if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.011) kept.push(p); }
  return kept.map((p, i) => { const a = kept[Math.max(0, i - 1)]!; const b = kept[Math.min(kept.length - 1, i + 1)]!; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
}
const upto = (p: Path, from: number, to: number): Path => { const all = length(p); let d = 0; return p.filter((q, i) => { if (i) d += Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]); return d >= all * from - 1e-9 && d <= all * (1 - to) + 1e-9; }); };
/** El işarete başlamadan önce ve bitirdikten sonra gezinir; baştaki ve sondaki fazlalık atılarak da denenir. */
export function read(raw: Path): Reading | null {
  const path = clean(raw);
  if (path.length < 8) return null;
  const best = new Map<SignId, number>();
  for (const from of [0, 0.1, 0.2, 0.3]) for (const to of [0, 0.1, 0.2]) {
    if (from + to > 0.4) continue;
    const p = upto(path, from, to);
    if (p.length >= 8) rank(p, best, (from + to) * 0.42);
  }
  return judge(best);
}

export interface Drawn { sign: SignId; path: Path }
const extent = (p: Path) => { const xs = p.map((q) => q[0]); const ys = p.map((q) => q[1]); return p.length ? Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) : 0; };
/** Duran elin titremesi çizim değildir. */
const moved = (p: Path, size: number) => p.length > 8 && extent(p) > size * 0.55 && length(clean(p)) > size * 1.5;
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
    const r = moved(p, size) ? read(p) : null;
    return r?.sure ? { sign: r.sign, path: p } : null;
  }
}

export interface Verdict { casts: { sign: SignId; paths: Partial<Record<Side, Path>> }[]; /** Çizildi ama okunamadı: en yakın işaret. */ missed: SignId | null }
interface Ink { points: { x: number; y: number; t: number }[]; size: number; tip: boolean }
/**
 * Ağız açıkken iki elin yazdığı her şey. El hangi biçimde olursa olsun yol kesilmez, köşede duraksamak bölmez;
 * okuma ağız kapanınca ya da elini oynatmayı bırakınca yapılır.
 */
export class Scribe {
  private inks: Partial<Record<Side, Ink>> = {};
  private resting: Partial<Record<Side, { x: number; y: number }>> = {};
  /** İşaret parmağı uzatılmışsa ucu, değilse avuç çizer. Seçim çizim boyunca değişmez, yol sıçramaz. */
  write(side: Side, tip: [number, number], palm: [number, number], pointing: boolean, size: number, t: number): void {
    const fresh = !this.inks[side]; const ink = (this.inks[side] ??= { points: [], size, tip: pointing });
    const [x, y] = ink.tip ? tip : palm; const rest = this.resting[side];
    if (fresh && rest) { if (Math.hypot(x - rest.x, y - rest.y) < size * 0.3) { delete this.inks[side]; return; } delete this.resting[side]; }
    ink.size += 0.1 * (size - ink.size); ink.points.push({ x, y, t });
    if (ink.points.length > 900) ink.points.shift();
  }
  path(side: Side): Path { return this.inks[side]?.points.map((p) => [p.x, p.y]) ?? []; }
  get empty() { return !this.inks.left && !this.inks.right; }

  /** İki el de çizmeyi bıraktıysa ve sonuç kesinse ağzın kapanması beklenmez. */
  pause(t: number): Verdict | null {
    const inks = Object.values(this.inks);
    const still = inks.length > 0 && inks.every((k) => { const last = k.points.at(-1)!; const back = k.points.findLast((p) => t - p.t >= 0.7); return !!back && !k.points.some((p) => p.t >= back.t && Math.hypot(p.x - last.x, p.y - last.y) > k.size * 0.18); });
    if (!still) { this.asked = false; return null; }
    if (this.asked) return null;
    this.asked = true;
    const v = this.judge(t - 0.7, true);
    if (!v.casts.length) return null;
    for (const side of ['left', 'right'] as const) { const p = this.inks[side]?.points.at(-1); if (p) this.resting[side] = p; }
    this.inks = {};
    return v;
  }
  private asked = false;
  finish(until: number): Verdict { const v = this.judge(until, false); this.inks = {}; this.resting = {}; this.asked = false; return v; }

  private judge(until: number, strict: boolean): Verdict {
    const cut = (side: Side): Path | null => { const k = this.inks[side]; const p = k?.points.filter((q) => q.t <= until).map((q): [number, number] => [q.x, q.y]) ?? []; return k && moved(p, k.size) ? p : null; };
    const left = cut('left'); const right = cut('right');
    const ok = (r: Reading | null) => !!r && (r.sure || (!strict && r.score < INTENDED));
    const a = left && read(left); const b = right && read(right);
    if (left && right && !(a?.sure && b?.sure)) {
      // İki el tek şeklin iki yarısını çizmiş olabilir: yollar buluştukları uçtan birleştirilir.
      const gap = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
      const heads = gap(left[0]!, right[0]!) < gap(left.at(-1)!, right.at(-1)!); const back = (p: Path): Path => [...p].reverse();
      const whole = heads ? [...back(left), ...right] : [...left, ...back(right)]; const u = read(whole);
      if (Math.min(gap(left[0]!, right[0]!), gap(left.at(-1)!, right.at(-1)!)) < extent(whole) * 0.4 && ok(u) && u!.score < Math.min(a?.score ?? 9, b?.score ?? 9) + 0.02) return { casts: [{ sign: u!.sign, paths: { left, right } }], missed: null };
    }
    // Aynı işareti iki elle çizmek tek ve büyük bir etkidir.
    if (ok(a) && ok(b) && a!.sign === b!.sign) return { casts: [{ sign: a!.sign, paths: { left: left!, right: right! } }], missed: null };
    const casts: Verdict['casts'] = [];
    if (ok(a)) casts.push({ sign: a!.sign, paths: { left: left! } });
    if (ok(b)) casts.push({ sign: b!.sign, paths: { right: right! } });
    const near = [a, b].filter((r) => r !== null).sort((p, q) => p.score - q.score)[0];
    return { casts, missed: casts.length || !near ? null : near.sign };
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
