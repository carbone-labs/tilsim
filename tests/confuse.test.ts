import { expect, it } from 'vitest';
import { type Path, SIGNS, trace } from '../src/shared/casts';
import { read } from '../src/renderer/tracking/sigils';
const DRAWN = SIGNS.filter((s) => s !== 'flick' && s !== 'push');
const random = (seed: number) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 2 ** 32; };
/** Gerçeğe yakın zorluk: yuvarlanmış köşe, eğiklik, bozuk oran, titreme, önce ve sonra gezinme. */
function real(p: Path, r: () => number): Path {
  let q = p; const soft = 1 + Math.floor(r() * 3);
  for (let k = 0; k < soft; k++) q = q.map((c, i) => { const a = q[Math.max(0, i - 1)]!; const b = q[Math.min(q.length - 1, i + 1)]!; return [(a[0] + c[0] + b[0]) / 3, (a[1] + c[1] + b[1]) / 3]; });
  const a = (r() - 0.5) * 0.45; const sx = 0.78 + r() * 0.44; const f = 3 + r() * 6; const h = r() * 6; const w = 0.04 + r() * 0.05;
  q = q.map(([x, y], i) => { const X = x * sx + w * Math.sin(i / f + h) + (r() - 0.5) * 0.03; const Y = y + w * Math.cos(i / f + h * 2) + (r() - 0.5) * 0.03; return [X * Math.cos(a) - Y * Math.sin(a), X * Math.sin(a) + Y * Math.cos(a)]; });
  const lead = (c: [number, number], n: number): Path => { const g = r() * 6.28; const l = r() * 0.7; return Array.from({ length: n }, (_, i) => [c[0] + Math.cos(g) * l * (1 - i / n), c[1] + Math.sin(g) * l * (1 - i / n)]); };
  return [...lead(q[0]!, 7), ...q, ...lead(q.at(-1)!, 6).reverse()].map(([x, y]) => [x * 0.17, y * 0.17]);
}
it('gezinmeli, eğik ve titrek çizimlerde doğruluk', () => {
  const r = random(11); const n = 25; let all = 0; const worst: string[] = [];
  for (const sign of DRAWN) {
    const closed = !['zigzag', 'spiral', 'wave', 'vee'].includes(sign); let ok = 0; const miss: Record<string, number> = {};
    for (let i = 0; i < n; i++) { const got = read(real(trace(sign, { start: closed || sign === 'spiral' ? r() : 0, turn: closed ? 0.94 + r() * 0.12 : 1, reverse: r() < 0.5 }), r)); const k = got && got.score < 0.52 ? got.sign : 'yok'; if (k === sign) ok++; else miss[k] = (miss[k] ?? 0) + 1; }
    all += ok; worst.push(`${sign} ${ok}/${n} ${JSON.stringify(miss)}`);
    expect.soft(ok / n, worst.at(-1)).toBeGreaterThanOrEqual(0.8);
  }
  console.log(worst.join('\n')); expect(all / (n * DRAWN.length)).toBeGreaterThan(0.92);
}, 30000);
