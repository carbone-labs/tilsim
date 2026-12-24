import type { ControlFrame, HandState, PlayConfig, Point, Shape, Side, TrackedHand } from '../../shared/types';
import { OneEuro } from '../../shared/one-euro';
import { xToMidi, yToLevel } from '../../shared/pitch';
import { above, snapPitch } from '../../shared/scales';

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
  return { index, middle, ring, little, others, pinch, tilt: clamp01((angle - 0.28) / 0.6), size };
}
type Measure = ReturnType<typeof measure>;

/** Öncelik: yumruk, sonra iki parmak, sonra açık el. Eşikler açılırken ve kapanırken farklıdır. */
export class ShapeReader {
  shape: Shape = 'fist';
  open = 0;
  /** Son açılmanın hızı (birim/sn). */
  speed = 0;
  private pending: Shape | null = null;
  private previous = 0;
  private t = -1;
  private rising = 0;

  next(m: Measure, seconds: number): boolean {
    const spread = Math.max(m.others, (m.middle + m.ring) / 2);
    const first = this.t < 0;
    const dt = first ? 1 / 30 : Math.max(1e-3, seconds - this.t);
    this.t = seconds;
    const rate = first ? 0 : (spread - this.previous) / dt;
    this.rising = Math.max(rate, this.rising * Math.exp(-dt / 0.12));

    const two = m.index > 0.6 && m.middle > 0.6 && m.ring < 0.35 && m.little < 0.4;
    const closed = m.index < 0.42 && spread < (this.shape === 'fist' ? 0.58 : 0.3);
    const wide = spread > (this.shape === 'fist' ? 0.58 : 0.3);
    const wanted: Shape = two ? 'two' : closed ? 'fist' : wide ? 'open' : this.shape;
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

interface Hand { reader: ShapeReader; seen: number; openedAt: number; hard: boolean }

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

  next(tracked: TrackedHand[], cfg: PlayConfig, seconds: number, aspect: number): { hands: HandState[]; control: ControlFrame } {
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
      const m = measure(h.landmarks, aspect);
      const mem = (this.hands[side] ??= { reader: new ShapeReader(), seen: seconds, openedAt: -10, hard: false });
      mem.seen = seconds;
      const changed = mem.reader.next(m, seconds);
      if (changed && mem.reader.shape === 'open') {
        mem.openedAt = seconds;
        mem.hard = mem.reader.speed > 3.2;
        if (side === 'right') this.velocity = clamp01((mem.reader.speed - 1) / 7);
      }
      states[side] = { ...h, shape: mem.reader.shape, open: mem.reader.open, pinch: mem.reader.shape === 'open' ? m.pinch : 0, tilt: m.tilt };
    }
    const { left, right } = states;

    const locked = left?.shape === 'fist';
    if (left && !locked) this.level = yToLevel(this.volume.next(left.palm.y, seconds));
    else this.volume.reset();

    if (right && right.shape !== 'fist') {
      const raw = xToMidi(this.pitch.next(right.palm.x, seconds), cfg);
      const midi = snapPitch(raw, cfg.root, cfg.scale, cfg.snap);
      if (right.shape === 'two') this.hold ??= this.midi = midi;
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
    return { hands: Object.values(states), control };
  }
}
