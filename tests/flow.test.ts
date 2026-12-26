import { describe, expect, it } from 'vitest';
import type { Point } from '../src/shared/types';
import { carry, pyramid } from '../src/renderer/tracking/flow';
import { Follower } from '../src/renderer/tracking/follower';
import type { RawHand } from '../src/renderer/tracking/hands';
import { ASPECT, pose } from './helpers';

const W = 480; const H = 270;
/** Duran desenli oda önünde, hafif çizgili tenli çizilmiş el. */
function scene(hands: Point[][]): Uint8ClampedArray {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d.fill(90 + 25 * Math.sin(x / 19) * Math.cos(y / 14) + (((x / 60) | 0) + ((y / 60) | 0)) % 2 * 18, (y * W + x) * 4, (y * W + x) * 4 + 4);
  for (const lm of hands) {
    const p = lm.map((q) => [q.x * W, q.y * H] as const); const size = Math.hypot(p[9]![0] - p[0]![0], p[9]![1] - p[0]![1]);
    const bones = [[0, 5, .2], [0, 9, .2], [0, 13, .2], [0, 17, .2], [1, 2, .12], [2, 4, .1], [5, 8, .1], [9, 12, .1], [13, 16, .1], [17, 20, .09]] as const;
    const xs = p.map((q) => q[0]); const ys = p.map((q) => q[1]); const m = size * 0.3; const ux = (p[9]![0] - p[0]![0]) / size; const uy = (p[9]![1] - p[0]![1]) / size;
    for (let y = Math.max(0, Math.min(...ys) - m | 0); y < Math.min(H, Math.max(...ys) + m); y++) for (let x = Math.max(0, Math.min(...xs) - m | 0); x < Math.min(W, Math.max(...xs) + m); x++) {
      let k = 9;
      for (const [a, b, r] of bones) { const ex = p[b]![0] - p[a]![0]; const ey = p[b]![1] - p[a]![1]; const t = Math.min(1, Math.max(0, ((x - p[a]![0]) * ex + (y - p[a]![1]) * ey) / (ex * ex + ey * ey))); k = Math.min(k, Math.hypot(x - p[a]![0] - t * ex, y - p[a]![1] - t * ey) / (r * size)); }
      if (k > 1) continue;
      const u = ((x - p[0]![0]) * ux + (y - p[0]![1]) * uy) / size; const v = ((x - p[0]![0]) * uy - (y - p[0]![1]) * ux) / size;
      d.fill(195 - 60 * k * k + 7 * Math.sin(u * 17) * Math.cos(v * 13), (y * W + x) * 4, (y * W + x) * 4 + 4);
    }
  }
  return d;
}
const view = (...hands: Point[][]) => pyramid(scene(hands), W, H);
const off = (a: Point[], b: Point[]) => a.reduce((s, p, i) => s + Math.hypot((p.x - b[i]!.x) * ASPECT, p.y - b[i]!.y) / a.length, 0);
const at = (x: number, y: number, o = {}) => pose('right', { x, y, ...o }).landmarks;

describe('ara karelerde el', () => {
  it('kaymayı kadraj yüksekliğinin yüzde birinden iyi bulur', () => {
    for (const [dx, dy] of [[0.004, 0], [0.02, -0.02], [0.05, 0.03]] as const) { const b = at(0.5 + dx, 0.5 + dy); const r = carry(view(at(0.5, 0.5)), view(b), at(0.5, 0.5)); expect(r).not.toBeNull(); expect(off(r!.landmarks, b)).toBeLessThan(0.01); }
  });
  it('dönmeyi ve yaklaşmayı izler', () => { const b = at(0.51, 0.5, { roll: 0.08, size: 0.21 }); const r = carry(view(at(0.5, 0.5)), view(b), at(0.5, 0.5))!; expect(off(r.landmarks, b)).toBeLessThan(0.01); });
  it('duran eli kaydırmaz', () => { const a = view(at(0.5, 0.5)); expect(off(carry(a, a, at(0.5, 0.5))!.landmarks, at(0.5, 0.5))).toBeLessThan(0.0005); });
});
describe('iki yuvalı takip', () => {
  const raw = (landmarks: Point[]): RawHand => ({ landmarks, label: 'Right', score: 0.9 });
  it('dört kare geç gelen sonuç bugüne taşınır', () => {
    const f = new Follower(); const x = (i: number) => 0.3 + 0.02 * i;
    for (let i = 0; i < 5; i++) f.frame(i, i / 30, view(at(x(i), 0.5)));
    f.result(0, 0, raw(at(x(0), 0.5)));
    expect(off(f.hands[0]!.landmarks, at(x(4), 0.5))).toBeLessThan(0.02); expect(f.hands[0]!.at).toBe(0);
    for (let i = 5; i < 9; i++) f.frame(i, i / 30, view(at(x(i), 0.5)));
    expect(off(f.hands[0]!.landmarks, at(x(8), 0.5))).toBeLessThan(0.03);
  });
  it('iki model aynı eli bulursa tek el kalır; tek kayıp eli düşürmez, ikincisi düşürür', () => {
    const f = new Follower(); f.frame(1, 0, view(at(0.5, 0.5)));
    f.result(0, 1, raw(at(0.5, 0.5))); f.result(1, 1, raw(at(0.505, 0.5))); expect(f.hands.length).toBe(1);
    expect(f.block(1)!.x0).toBeLessThan(0.45); expect(f.block(0)).toBeNull();
    f.result(0, 1, null); expect(f.hands.length).toBe(1); f.result(0, 1, null); expect(f.hands.length).toBe(0);
  });
  it('model susarsa el yarım saniyede bırakılır', () => { const f = new Follower(); const v = view(at(0.5, 0.5)); f.frame(0, 0, v); f.result(0, 0, raw(at(0.5, 0.5))); for (let i = 1; i < 16; i++) f.frame(i, i / 30, v); expect(f.hands.length).toBe(0); });
});
import { fromYuv } from '../src/renderer/tracking/pixels';
it('ham kamera karesi doğru renge çevrilir (NV12 ve I420, dar ve tam aralık)', () => {
  (globalThis as { ImageData?: unknown }).ImageData ??= class { constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {} };
  const w = 640; const h = 360; const n = w * h;
  for (const packed of [true, false]) for (const full of [true, false]) {
    const [y, u, v] = full ? [152, 100, 170] : [147, 103, 165]; const s = new Uint8Array(n * 1.5); s.fill(y!, 0, n);
    if (packed) for (let i = n; i < s.length; i += 2) { s[i] = u!; s[i + 1] = v!; } else { s.fill(u!, n, n * 1.25); s.fill(v!, n * 1.25); }
    const layout = packed ? [{ offset: 0, stride: w }, { offset: n, stride: w }] : [{ offset: 0, stride: w }, { offset: n, stride: w / 2 }, { offset: n * 1.25, stride: w / 2 }];
    const im = fromYuv(s, layout, packed, w, h, full); expect([im.width, im.height]).toEqual([480, 270]);
    [211, 131, 102, 255].forEach((c, i) => expect(Math.abs(im.data[60000 * 4 + i]! - c), `${packed} ${full} ${i}`).toBeLessThanOrEqual(6));
  }
});
