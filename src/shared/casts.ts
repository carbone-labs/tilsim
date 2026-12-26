/** Çizilen işaretler ve el hareketleri. */
export const SIGNS = ['circle', 'triangle', 'zigzag', 'spiral', 'wave', 'infinity', 'square', 'heart', 'hourglass', 'vee', 'flick', 'push'] as const;
export type SignId = (typeof SIGNS)[number];
/** Sıra önemlidir: gölgelendiriciler etkiyi bu dizideki yeriyle tanır. */
export const CASTS = ['ring', 'flame', 'lightning', 'vortex', 'ripple', 'clock', 'dark', 'force', 'cube', 'blossom', 'sand', 'wings'] as const;
export type CastId = (typeof CASTS)[number];
export type CastChoice = CastId | 'none';
export const CAST_CHOICES: readonly CastChoice[] = [...CASTS, 'none'];
export type CastMap = Record<SignId, CastChoice>;
export const DEFAULT_CASTS: CastMap = { circle: 'ring', triangle: 'flame', zigzag: 'lightning', spiral: 'vortex', wave: 'ripple', infinity: 'clock', square: 'cube', heart: 'blossom', hourglass: 'sand', vee: 'wings', flick: 'dark', push: 'force' };
/** Etkinin süresi, saniye. */
export const CAST_SECONDS: Record<CastId, number> = { ring: 2.6, flame: 3.2, lightning: 1.5, vortex: 3.4, ripple: 2.8, clock: 3.2, dark: 5, force: 1.3, cube: 3.6, blossom: 3.2, sand: 3.6, wings: 3.4 };

export type Path = [number, number][];
/** Her işaretin örnek çizimi; tanıma şablonları da arayüzdeki simgeler de buradan çıkar. y aşağı. */
export function trace(sign: SignId, o: { start?: number; turn?: number; reverse?: boolean; flip?: boolean } = {}): Path {
  const n = 64; const { start = 0, turn = 1 } = o; let p: Path;
  const at = (f: (k: number) => [number, number]): Path => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
  const poly = (v: Path, closed: boolean): Path => {
    const pts = closed ? [...v, v[0]!] : v; const len = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i]![0], q[1] - pts[i]![1])); const all = len.reduce((a, b) => a + b, 0);
    return at((k) => { let d = (((k * turn + start) % 1 + (closed ? 1 : 0)) % 1 || (k * turn + start >= 1 ? 1 : 0)) * all; let i = 0; while (i < len.length - 1 && d > len[i]!) d -= len[i++]!; const t = Math.min(1, d / len[i]!); return [pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * t, pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * t]; });
  };
  const T = 2 * Math.PI;
  if (sign === 'triangle') p = poly([[0, -1], [0.92, 0.62], [-0.92, 0.62]], true);
  else if (sign === 'zigzag') p = poly([[-0.7, -0.9], [0.7, -0.9], [-0.7, 0.9], [0.7, 0.9]], false);
  else if (sign === 'square') p = poly([[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]], true);
  else if (sign === 'hourglass') p = poly([[-0.72, -0.9], [0.72, -0.9], [-0.72, 0.9], [0.72, 0.9]], true);
  else if (sign === 'vee') p = poly([[-0.8, -0.85], [0, 0.85], [0.8, -0.85]], false);
  else if (sign === 'heart') p = at((k) => { const a = T * (start + turn * k); return [Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16]; });
  else if (sign === 'spiral') p = at((k) => { const r = 0.12 + 0.88 * k; const a = T * (start + 2.5 * turn * k); return [r * Math.cos(a), r * Math.sin(a)]; });
  else if (sign === 'wave') p = at((k) => [k * 2 - 1, -0.38 * Math.sin(T * 2 * turn * k)]);
  else if (sign === 'infinity') p = at((k) => { const a = T * (start + turn * k); return [Math.cos(a), 0.9 * Math.sin(a) * Math.cos(a)]; });
  else p = at((k) => { const a = T * (start + turn * k) - T / 4; return [Math.cos(a), Math.sin(a)]; });
  if (o.flip) p = p.map(([x, y]) => [-x, y]);
  if (o.reverse) p.reverse();
  return p;
}
