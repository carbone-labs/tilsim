import type { CastEvent, ControlFrame, HandState, PlayConfig, Point, Shape, Side, Strokes, TrackedHand } from '../../shared/types';
import { OneEuro } from '../../shared/one-euro';
import { xToMidi, yToLevel } from '../../shared/pitch';
import { above, snapPitch } from '../../shared/scales';
import type { Path, SignId } from '../../shared/casts';
import type { MouthState } from './mouth';
import { Pencil, Push, Scribe, Snap, type Verdict } from './sigils';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const FINGERS = [[5, 8], [9, 12], [13, 16], [17, 20]] as const;

/** Elin ölçüleri kendi avuç boyuna oranlanır; kameraya uzaklık sonucu değiştirmez. */
export function measure(lm: Point[], aspect: number) {
  const d = (a: number, b: number) => {
    const p = lm[a]!; const q = lm[b]!;
    return Math.hypot((p.x - q.x) * aspect, p.y - q.y, (p.z - q.z) * aspect * 0.6);
  };
  const size = Math.max(1e-4, d(0, 9), d(5, 17) * 1.25);
  const fingers = FINGERS.map(([base, tip]) => clamp01((d(0, tip) / Math.max(1e-4, d(0, base)) - 1.1) / 0.6)) as [number, number, number, number];
  const [index, middle, ring, little] = fingers;
  const others = (middle + ring + little) / 3;
  // Kıstırma ancak öteki parmaklar açıkken sayılır; yumruk da parmakları birbirine değdirir.
  const pinch = clamp01((0.62 - d(4, 8) / size) / 0.4) * clamp01((others - 0.35) / 0.3);
  const w = lm[0]!; const m = lm[9]!;
  const angle = Math.abs(Math.atan2((m.x - w.x) * aspect, w.y - m.y));
  return { index, middle, ring, little, others, pinch, tilt: clamp01((angle - 0.28) / 0.6), size, touch: d(4, 12) / size, gap: d(4, 8) / size, middleReach: d(0, 12) / Math.max(1e-4, d(0, 9)) };
}
type Measure = ReturnType<typeof measure>;

/** Öncelik: iki parmak, tek işaret parmağı, yumruk, açık el. Eşikler açılırken ve kapanırken farklıdır. */
export class ShapeReader {
  shape: Shape = 'fist';
  open = 0;
  /** Son açılmanın hızı (birim/sn). */
  speed = 0;
  private pending: Shape | null = null;
  private previous = 0;
  private t = -1;
  private rising = 0;

  /** Biçim değişikliği için onay beklenmiyor. */
  get steady() { return this.pending === null; }

  next(m: Measure, seconds: number, pointing = true): boolean {
    const spread = Math.max(m.others, (m.middle + m.ring) / 2);
    const first = this.t < 0;
    const dt = first ? 1 / 30 : Math.max(1e-3, seconds - this.t);
    this.t = seconds;
    const rate = first ? 0 : (spread - this.previous) / dt;
    this.rising = Math.max(rate, this.rising * Math.exp(-dt / 0.12));

    const two = m.index > 0.6 && m.middle > 0.6 && m.ring < 0.35 && m.little < 0.4;
    const one = !pointing ? false : this.shape === 'point' ? m.index > 0.45 && m.middle < 0.5 && m.ring < 0.5 && m.little < 0.5 : m.index > 0.6 && m.middle < 0.35 && m.ring < 0.35 && m.little < 0.4;
    const closed = m.index < 0.42 && spread < (this.shape === 'fist' ? 0.58 : 0.3);
    const wide = spread > (this.shape === 'fist' ? 0.58 : 0.3);
    const wanted: Shape = two ? 'two' : one ? 'point' : closed ? 'fist' : wide ? 'open' : this.shape;
    // Gerçek kapanış ara değerlerden geçer, hatalı kare uçtan uca sıçrar. Sıçrayan kare bir onay daha bekler.
    const gradual = Math.abs(spread - this.previous) < 0.75 && this.previous < 0.85;
    let changed = false;
    if (wanted === this.shape) this.pending = null;
    else if (first || this.pending === wanted || (wanted === 'fist' && gradual)) {
      if (wanted === 'open' && this.shape === 'fist') this.speed = this.rising;
      this.shape = wanted;
      this.pending = null;
      changed = true;
    } else this.pending = wanted;
    this.previous = spread;
    this.open = this.shape === 'fist' ? Math.min(spread, 0.3) : Math.max(spread, 0.5);
    return changed;
  }
}

interface Hand { reader: ShapeReader; seen: number; openedAt: number; hard: boolean; at: number; m: Measure; pencil: Pencil; snap: Snap; push: Push; shapeAt: number }

/** Klasik mod: sağ el nota, sol el ses yüksekliği. */
export class Performer {
  private pitch = new OneEuro(0.9, 8);
  private volume = new OneEuro(1.6, 5);
  private hands: Partial<Record<Side, Hand>> = {};
  private level = 0.6;
  private midi = 60;
  private hold: number | null = null;
  private velocity = 0.5;
  private chord = 0;
  private lastBurst = -10;
  private t = -1;
  private scribe = new Scribe();

  next(tracked: TrackedHand[], cfg: PlayConfig, seconds: number, aspect: number, mouth: MouthState = { open: false, until: 0 }): { hands: HandState[]; control: ControlFrame; casts: CastEvent[]; strokes: Strokes; missed: SignId | null } {
    const byMouth = cfg.draw !== 'finger';
    const writing = byMouth && mouth.open;
    let missed: SignId | null = null;
    const casts: CastEvent[] = [];
    const strokes: Strokes = {};
    const cast = (sign: SignId, side: Side, x: number, y: number, size: number, paths: Partial<Record<Side, Path>> = {}) => casts.push({ sign, side, x: x / aspect, y, size, paths: Object.fromEntries(Object.entries(paths).map(([k, p]) => [k, p.map(([u, v]) => [u / aspect, v])])) });
    const place = (sign: SignId, paths: Partial<Record<Side, Path>>) => {
      const all = Object.values(paths).flat(); const xs = all.map((p) => p[0]); const ys = all.map((p) => p[1]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      cast(sign, paths.right ? 'right' : 'left', (x0 + x1) / 2, (y0 + y1) / 2, Math.max(x1 - x0, y1 - y0) / 2, paths);
    };
    const drawn = (side: Side, d: ReturnType<Pencil['lift']>) => { if (d) place(d.sign, { [side]: d.path }); };
    const dt = this.t < 0 ? 0 : Math.min(0.2, seconds - this.t);
    this.t = seconds;
    const states = {} as Partial<Record<Side, HandState>>;
    for (const side of ['left', 'right'] as const) {
      const h = tracked.find((k) => k.side === side);
      const known = this.hands[side];
      if (!h) {
        if (known && seconds - known.seen > 0.25) delete this.hands[side];
        continue;
      }
      const at = h.at ?? seconds;
      const mem = (this.hands[side] ??= { reader: new ShapeReader(), seen: seconds, openedAt: -10, hard: false, at: -1, m: measure(h.landmarks, aspect), pencil: new Pencil(), snap: new Snap(), push: new Push(), shapeAt: at });
      mem.seen = seconds;
      const before = mem.reader.shape;
      let changed = false;
      const px = h.palm.x * aspect; const py = h.palm.y;
      if (at > mem.at) { // Parmak biçimi yalnızca modelin yeni sonucunda okunur; taşınan kare ikinci bir kanıt değildir.
        const m = (mem.m = measure(h.landmarks, aspect));
        changed = mem.reader.next(m, at, !byMouth);
        const quick = mem.snap.next(m.touch, m.middleReach, m.gap, m.index, at); const pushed = mem.push.next(mem.reader.shape === 'open' && m.others > 0.6 && m.pinch < 0.3, m.size, px, py, at);
        if (!writing && quick) cast('flick', side, h.landmarks[12]!.x * aspect, h.landmarks[12]!.y, m.size);
        if (!writing && pushed) cast('push', side, px, py, m.size);
        mem.at = at;
      }
      const m = mem.m;
      if (writing) {
        // Ağız açık: elin biçimine bakılmaz, her hareket çizgidir. O sırada nota çalmaz, büyü avuca çekilir.
        const tip = h.landmarks[8]!;
        this.scribe.write(side, [tip.x * aspect, tip.y], [px, py], m.index > 0.45, m.size, seconds);
        states[side] = { ...h, shape: 'point', open: mem.reader.open, pinch: 0, tilt: 0 };
        mem.openedAt = -10;
        continue;
      }
      if (mem.reader.shape === 'point') {
        const tip = h.landmarks[8]!;
        drawn(side, mem.pencil.move(tip.x * aspect, tip.y, seconds, m.size));
        if (mem.pencil.path.length > 1) strokes[side] = mem.pencil.path.map(([x, y]) => [x / aspect, y]);
      } else if (before === 'point') drawn(side, mem.pencil.lift(mem.shapeAt, m.size));
      if (mem.reader.steady) mem.shapeAt = mem.at;
      if (changed && mem.reader.shape === 'open') {
        mem.openedAt = seconds;
        mem.hard = mem.reader.speed > 3.2;
        if (side === 'right') this.velocity = clamp01((mem.reader.speed - 1) / 7);
      }
      states[side] = { ...h, shape: mem.reader.shape, open: mem.reader.open, pinch: mem.reader.shape === 'open' ? m.pinch : 0, tilt: m.tilt };
    }
    const verdict: Verdict | null = writing ? this.scribe.pause(seconds) : this.scribe.empty ? null : this.scribe.finish(mouth.until);
    if (verdict) { missed = verdict.missed; for (const c of verdict.casts) place(c.sign, c.paths); }
    if (writing) for (const side of ['left', 'right'] as const) { const p = this.scribe.path(side); if (p.length > 1) strokes[side] = p.map(([x, y]) => [x / aspect, y]); }
    const { left, right } = states;

    const locked = left?.shape === 'fist' || left?.shape === 'point';
    if (left && !locked) this.level = yToLevel(this.volume.next(left.palm.y, seconds));
    else this.volume.reset();

    if (right && right.shape !== 'fist') {
      const raw = xToMidi(this.pitch.next(right.palm.x, seconds), cfg);
      const midi = snapPitch(raw, cfg.root, cfg.scale, cfg.snap);
      if (right.shape === 'point') { /* Çizen el nota çalmaz, perde yerinde bekler. */ } else if (right.shape === 'two') this.hold ??= this.midi = midi;
      else this.midi = midi;
    } else {
      this.pitch.reset(); // Kapalı elle taşınırken aradaki notalar birikmesin.
      if (right) this.hold = null;
    }

    const a = this.hands.left; const b = this.hands.right;
    let burst = false;
    if (a?.hard && b?.hard && Math.abs(a.openedAt - b.openedAt) < 0.3 && seconds - Math.max(a.openedAt, b.openedAt) < 0.3 && seconds - this.lastBurst > 0.8) {
      burst = true;
      this.lastBurst = seconds;
    }

    // Avuçlar yaklaşınca akor başlar, birbirinden uzaklaştıkça büyür, çok ayrılınca söner.
    let grow = -1.2;
    if (left?.shape === 'open' && right?.shape === 'open') {
      const gap = Math.hypot((left.palm.x - right.palm.x) * aspect, left.palm.y - right.palm.y);
      if (gap < 0.5) grow = 1.6;
      else if (gap < 0.95 && this.chord > 0) grow = 0.5;
    }
    this.chord = clamp01(this.chord + grow * dt);

    const control: ControlFrame = {
      type: 'control', on: right?.shape === 'open', midi: this.midi, level: this.level, velocity: this.velocity,
      pinch: right?.pinch ?? 0, vibrato: right?.shape === 'open' ? right.tilt : 0, hold: this.hold,
      chord: this.chord, chordNotes: [above(this.midi, 2, cfg.root, cfg.scale), above(this.midi, 4, cfg.root, cfg.scale)],
      burst, locked,
    };
    return { hands: Object.values(states), control, casts, strokes, missed };
  }
}
