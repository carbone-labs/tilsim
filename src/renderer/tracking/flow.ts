import type { Point } from '../../shared/types';

/** Gri görüntü piramidi: her kat bir öncekinin yarısıdır. */
export interface Plane { w: number; h: number; d: Uint8Array }
export type Pyramid = Plane[];
const LEVELS = 4;

const halve = ({ w, h, d }: Plane): Plane => {
  const W = w >> 1; const H = h >> 1; const o = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * 2 * w + x * 2; o[y * W + x] = (d[i]! + d[i + 1]! + d[i + w]! + d[i + w + 1]! + 2) >> 2; }
  return { w: W, h: H, d: o };
};
/** RGBA kareden yarı boyda gri piramit. */
export function pyramid(rgba: Uint8ClampedArray, width: number, height: number): Pyramid {
  const w = width >> 1; const h = height >> 1; const d = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * 2 * width + x * 2) * 4; const j = i + width * 4 + 4;
    d[y * w + x] = (rgba[i]! * 77 + rgba[i + 1]! * 150 + rgba[i + 2]! * 29 + rgba[j]! * 77 + rgba[j + 1]! * 150 + rgba[j + 2]! * 29) >> 9;
  }
  const out: Pyramid = [{ w, h, d }];
  while (out.length < LEVELS) out.push(halve(out.at(-1)!));
  return out;
}

const R = 3; const N = (2 * R + 1) ** 2;
const patch = new Float32Array(N); const gx = new Float32Array(N); const gy = new Float32Array(N);
/** Bir noktanın iki kare arasındaki kaymasını kaba kattan inceye doğru bulur (Lucas-Kanade). Piksel, en ince kat. */
function follow(a: Pyramid, b: Pyramid, x: number, y: number, guess: [number, number]): [number, number, number] | null {
  let dx = guess[0] / 2 ** (LEVELS - 1); let dy = guess[1] / 2 ** (LEVELS - 1); let error = 99;
  for (let level = LEVELS - 1; level >= 0; level--) {
    const { w, h, d } = a[level]!; const e = b[level]!.d; const k = 2 ** level;
    const px = (x + 0.5) / k - 0.5; const py = (y + 0.5) / k - 0.5; const ix = Math.floor(px); const iy = Math.floor(py);
    if (level < LEVELS - 1) { dx *= 2; dy *= 2; }
    if (ix < R + 1 || iy < R + 1 || ix > w - R - 3 || iy > h - R - 3) { if (level) continue; return null; }
    const fx = px - ix; const fy = py - iy; const A = (1 - fx) * (1 - fy); const B = fx * (1 - fy); const C = (1 - fx) * fy; const D = fx * fy;
    const at = (i: number) => A * d[i]! + B * d[i + 1]! + C * d[i + w]! + D * d[i + w + 1]!;
    let xx = 0; let yy = 0; let xy = 0;
    for (let j = -R, n = 0; j <= R; j++) for (let i = -R; i <= R; i++, n++) {
      const o = (iy + j) * w + ix + i; patch[n] = at(o);
      const u = (gx[n] = (at(o + 1) - at(o - 1)) / 2); const v = (gy[n] = (at(o + w) - at(o - w)) / 2);
      xx += u * u; yy += v * v; xy += u * v;
    }
    // Düz ya da tek yönlü çizgiden oluşan yama kaymayı belirleyemez.
    if ((xx + yy - Math.hypot(xx - yy, 2 * xy)) / 2 < N * 1.2) { if (level) continue; return null; }
    const det = xx * yy - xy * xy;
    for (let step = 0; step < 6; step++) {
      const qx = px + dx; const qy = py + dy; const jx = Math.floor(qx); const jy = Math.floor(qy);
      if (jx < R || jy < R || jx > w - R - 2 || jy > h - R - 2) { if (level) break; return null; }
      const sx = qx - jx; const sy = qy - jy; const E = (1 - sx) * (1 - sy); const F = sx * (1 - sy); const G = (1 - sx) * sy; const H = sx * sy;
      let bx = 0; let by = 0; error = 0;
      for (let j = -R, n = 0; j <= R; j++) for (let i = -R; i <= R; i++, n++) {
        const o = (jy + j) * w + jx + i; const diff = patch[n]! - (E * e[o]! + F * e[o + 1]! + G * e[o + w]! + H * e[o + w + 1]!);
        bx += diff * gx[n]!; by += diff * gy[n]!; error += Math.abs(diff);
      }
      const mx = (yy * bx - xy * by) / det; const my = (xx * by - xy * bx) / det;
      dx += mx; dy += my;
      if (mx * mx + my * my < 0.0009) break;
    }
  }
  return error / N < 22 ? [dx, dy, error / N] : null;
}

const median = (v: number[]) => v.sort((p, q) => p - q)[v.length >> 1]!;
const INNER = [5, 9, 13, 17].flatMap((i) => [0.35, 0.65, 0.9].map((k) => [i, k] as const));

export interface Shift { dx: number; dy: number }
/** Bir karelik benzerlik dönüşümü: merkez çevresinde dönme ve büyüme, ardından kayma. Piksel, en ince kat. */
export interface Step { cx: number; cy: number; dx: number; dy: number; c: number; s: number; w: number; h: number }
export const apply = (k: Step, landmarks: Point[]): Point[] => landmarks.map((p) => { const u = p.x * k.w - k.cx; const v = p.y * k.h - k.cy; return { x: (k.cx + k.dx + k.c * u - k.s * v) / k.w, y: (k.cy + k.dy + k.s * u + k.c * v) / k.h, z: p.z }; });
/**
 * Eli bir kareden ötekine taşır. Model her kareye yetişemez; aradaki karelerde elin konumu, dönüşü ve boyu
 * görüntü hareketinden bulunur. Parmakların açılıp kapanması buradan okunmaz, onu yalnızca model söyler.
 */
export function carry(a: Pyramid, b: Pyramid, landmarks: Point[], guess: Shift = { dx: 0, dy: 0 }): { landmarks: Point[]; shift: Shift; step: Step } | null {
  const { w, h } = a[0]!; const wrist = landmarks[0]!;
  const points = [...landmarks, ...INNER.map(([i, k]) => ({ x: wrist.x + (landmarks[i]!.x - wrist.x) * k, y: wrist.y + (landmarks[i]!.y - wrist.y) * k }))];
  let found: { x: number; y: number; dx: number; dy: number }[] = [];
  for (const p of points) {
    const x = p.x * w; const y = p.y * h; const r = follow(a, b, x, y, [guess.dx * w, guess.dy * h]);
    if (r) found.push({ x, y, dx: r[0], dy: r[1] });
  }
  if (found.length < 6) return null;
  // Arka plana takılan noktalar ayıklanır: önce ortancaya, sonra benzerlik dönüşümüne uymayanlar.
  const mx = median(found.map((f) => f.dx)); const my = median(found.map((f) => f.dy));
  const tight = Math.max(1.5, Math.hypot(mx, my) * 0.35);
  found = found.filter((f) => Math.hypot(f.dx - mx, f.dy - my) < tight);
  if (found.length < 5 || found.length < points.length * 0.2) return null;
  let cx = 0; let cy = 0; let dx = 0; let dy = 0; const n = found.length;
  for (const f of found) { cx += f.x / n; cy += f.y / n; dx += f.dx / n; dy += f.dy / n; }
  let s = 0; let c = 0; let q = 0;
  for (const f of found) { const u = f.x - cx; const v = f.y - cy; const U = u + f.dx - dx; const V = v + f.dy - dy; c += u * U + v * V; s += u * V - v * U; q += u * u + v * v; }
  c = q ? c / q : 1; s = q ? s / q : 0;
  // Bir karede el bu kadar dönüp büyüyemez; aşırı değer yanlış eşleşmedir.
  if (Math.abs(Math.hypot(c, s) - 1) > 0.2 || Math.abs(s) > 0.3) { c = 1; s = 0; }
  const step = { cx, cy, dx, dy, c, s, w, h };
  return { shift: { dx: dx / w, dy: dy / h }, landmarks: apply(step, landmarks), step };
}
