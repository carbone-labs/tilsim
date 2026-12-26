import { describe, expect, it } from 'vitest';
import { type Path, SIGNS, type SignId, trace } from '../src/shared/casts';
import { Performer } from '../src/renderer/tracking/gestures';
import { recognize } from '../src/renderer/tracking/sigils';
import type { CastEvent, PlayConfig, TrackedHand } from '../src/shared/types';
import { ASPECT, pose } from './helpers';

const DRAWN = SIGNS.filter((s) => s !== 'flick' && s !== 'push');
/** Tekrarlanabilir rastlantı. */
const random = (seed: number) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 2 ** 32; };
/** Titrek, eğik, orantısı bozuk el çizimi. */
function shaky(p: Path, r: () => number, amount = 0.07): Path {
  const a = (r() - 0.5) * 0.4; const sx = 0.85 + r() * 0.3; const f = 2 + r() * 5; const h = r() * 6;
  return p.map(([x, y], i) => { const X = x * sx + amount * Math.sin(i / f + h) + (r() - 0.5) * 0.04; const Y = y + amount * Math.cos(i / f + h * 2) + (r() - 0.5) * 0.04; return [X * Math.cos(a) - Y * Math.sin(a), X * Math.sin(a) + Y * Math.cos(a)]; });
}
describe('çizilen işaretler', () => {
  for (const sign of DRAWN) it(`${sign}: titrek çizimlerin en az %90'ı tanınır`, () => {
    const r = random(7); let ok = 0; const wrong: Record<string, number> = {};
    for (let i = 0; i < 40; i++) {
      const closed = sign === 'circle' || sign === 'triangle' || sign === 'infinity';
      const p = trace(sign, { start: closed || sign === 'spiral' ? r() : 0, turn: closed ? 0.92 + r() * 0.18 : 1, reverse: r() < 0.5, flip: r() < 0.5 });
      const got = recognize(shaky(p, r))?.sign ?? 'yok';
      if (got === sign) ok++; else wrong[got] = (wrong[got] ?? 0) + 1;
    }
    expect(ok, JSON.stringify(wrong)).toBeGreaterThanOrEqual(36);
  });
  it('düz çizgi, yay, köşe ve karalama işaret sayılmaz', () => {
    const r = random(3); const at = (f: (k: number) => [number, number]): Path => Array.from({ length: 50 }, (_, i) => f(i / 49));
    const shapes: Path[] = [
      at((k) => [k, 0.1 * k]), at((k) => [k * 0.2, k]), at((k) => [Math.cos(k * 3), Math.sin(k * 3)]), at((k) => (k < 0.5 ? [0, k * 2] : [k * 2 - 1, 1])),
      at((k) => [k < 0.5 ? k * 2 : 2 - k * 2, 0.02 * k]), at((k) => (k < 0.5 ? [k * 2, k * 3] : [k * 2, 3 - k * 3])),
    ];
    expect(shapes.map((s) => recognize(shaky(s, r, 0.02))?.sign ?? null)).toEqual(shapes.map(() => null));
  });
});

const cfg: PlayConfig = { lowMidi: 48, octaves: 3, swap: false, root: 0, scale: 'chromatic', snap: 0 };
class Player {
  p = new Performer(); t = 0; casts: CastEvent[] = [];
  /** every: modelin kaç karede bir sonuç verdiği. Ara karelerde parmaklar eski sonuçtan gelir. */
  constructor(private every = 1) {}
  private n = 0; private at = 0;
  step(...hands: TrackedHand[]) {
    this.t += 1 / 30; if (this.n++ % this.every === 0) this.at = this.t;
    const r = this.p.next(hands.map((h) => ({ ...h, at: this.at })), cfg, this.t, ASPECT); this.casts.push(...r.casts); return r;
  }
  many(n: number, ...hands: TrackedHand[]) { let r = this.step(...hands); for (let i = 1; i < n; i++) r = this.step(...hands); return r; }
}
const POINT = [1, 0, 0, 0] as [number, number, number, number];
const FIST = [0, 0, 0, 0] as [number, number, number, number];
const draw = (k: Player, sign: SignId, seconds = 1.5, side: 'left' | 'right' = 'left') => {
  const n = Math.round(seconds * 30); const p = trace(sign); let r!: ReturnType<Player['step']>;
  for (let i = 0; i < n; i++) { const [x, y] = p[Math.floor((i / n) * p.length)]!; r = k.step(pose(side, { x: 0.35 + (x * 0.2) / ASPECT, y: 0.6 + y * 0.2, fingers: POINT })); }
  return r;
};
describe('havada çizim', () => {
  for (const sign of DRAWN) it(`${sign}: parmak durunca bir kez tetiklenir`, () => {
    const k = new Player(2); k.many(6, pose('left', { fingers: FIST, x: 0.35 }));
    const r = draw(k, sign); expect(r.strokes.left!.length).toBeGreaterThan(20);
    const [x, y] = trace(sign).at(-1)!; k.many(40, pose('left', { x: 0.35 + (x * 0.2) / ASPECT, y: 0.6 + y * 0.2, fingers: POINT }));
    expect(k.casts.map((c) => c.sign)).toEqual([sign]);
    expect(k.casts[0]!.size).toBeGreaterThan(0.12);
  });
  it('yumruk ya da açık el çizimi bitirir', () => {
    for (const fingers of [FIST, [1, 1, 1, 1] as typeof FIST]) { const k = new Player(2); draw(k, 'circle'); k.many(8, pose('left', { x: 0.35, y: 0.4, fingers })); expect(k.casts.map((c) => c.sign)).toEqual(['circle']); }
  });
  it('sol el çizerken sağ el çalmayı sürdürür ve ses yüksekliği oynamaz', () => {
    const k = new Player(); const R = pose('right', { x: 0.8 });
    const level = k.many(8, R, pose('left', { x: 0.3, y: 0.4 })).control.level;
    k.many(3, R, pose('left', { x: 0.3, y: 0.4, fingers: POINT }));
    const c = k.many(8, R, pose('left', { x: 0.3, y: 0.8, fingers: POINT })).control;
    expect(c.on).toBe(true); expect(c.level).toBeCloseTo(level, 1);
  });
  it('çizen sağ el nota çalmaz', () => { const k = new Player(); k.many(6, pose('right')); expect(k.many(6, pose('right', { fingers: POINT })).control.on).toBe(false); });
  it('açık elle gezinmek ve duran parmak hiçbir şey tetiklemez', () => {
    const k = new Player(2);
    for (let i = 0; i < 200; i++) k.step(pose('right', { x: 0.6 + 0.25 * Math.sin(i / 6), y: 0.5 + 0.2 * Math.cos(i / 9) }));
    k.many(60, pose('right', { fingers: POINT })); expect(k.casts).toEqual([]);
  });
});
describe('şıklatma ve itme', () => {
  /** Orta parmak ucu başparmağa (k=0) ya da avuca (k=1) dayalı el. */
  const snap = (k: number): TrackedHand => {
    const h = pose('right', { fingers: [0.8, 0.5, 0.1, 0.1] }); const lm = h.landmarks.map((p) => ({ ...p })); const w = lm[0]!; const m = lm[9]!;
    const place = (i: number, u: number, v: number) => { lm[i] = { x: w.x + (u * 0.2) / ASPECT, y: w.y + (m.y - w.y) * v, z: 0 }; };
    place(4, k ? -0.55 : -0.35, k ? 0.95 : 1.25); place(12, k ? -0.05 : -0.3, k ? 0.6 : 1.35); place(8, -0.3, 1.9);
    return { ...h, landmarks: lm };
  };
  it('orta parmak avuca çarpınca bir kez tetiklenir', () => { const k = new Player(2); k.many(8, snap(0)); k.many(12, snap(1)); expect(k.casts.map((c) => c.sign)).toEqual(['flick']); });
  it('yavaşça bırakmak ve düz yumruk şıklatma değildir', () => {
    const k = new Player(); k.many(8, snap(0)); k.many(15, pose('right')); k.many(10, pose('right', { fingers: FIST })); k.many(10, pose('right')); expect(k.casts).toEqual([]);
  });
  it('açık avucu kameraya itmek tetikler, yavaş yaklaşmak tetiklemez', () => {
    const grow = (frames: number) => { const k = new Player(2); k.many(10, pose('right', { size: 0.18 })); for (let i = 1; i <= frames; i++) k.step(pose('right', { size: 0.18 + (0.14 * i) / frames })); k.many(10, pose('right', { size: 0.32 })); return k.casts.map((c) => c.sign); };
    expect(grow(6)).toEqual(['push']); expect(grow(45)).toEqual([]);
  });
});
