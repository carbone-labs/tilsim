import type { ControlFrame, PlayRange, Point, Side, TrackedHand } from '../../shared/types';
import { OneEuro } from '../../shared/one-euro';
import { xToMidi, yToLevel } from '../../shared/pitch';

export interface RawHand { landmarks: Point[]; label: 'Left' | 'Right'; score: number }

const PALM = [0, 5, 9, 13, 17];

/** Avuç merkezi. Parmaklar açılıp kapanırken neredeyse yerinde kaldığı için perdeyi bu nokta sürer. */
export function palmOf(landmarks: Point[]): Point {
  const p = { x: 0, y: 0, z: 0 };
  for (const i of PALM) {
    p.x += landmarks[i]!.x / PALM.length;
    p.y += landmarks[i]!.y / PALM.length;
    p.z += landmarks[i]!.z / PALM.length;
  }
  return p;
}

const other = (s: Side): Side => (s === 'left' ? 'right' : 'left');
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Modelin sağ/sol etiketi kare kare değişebilir. Bir el, yakınında durduğu sürece önceki tarafını korur. */
export class HandAssigner {
  private last: Partial<Record<Side, { palm: Point; t: number }>> = {};
  constructor(private memory = 0.4, private reach = 0.18) {}

  assign(raw: RawHand[], seconds: number, swap = false): TrackedHand[] {
    // Kamera görüntüsü burada aynalanır; bundan sonrası hep kullanıcının gördüğü düzlemdir.
    const hands = raw.slice(0, 2).map((h) => {
      const landmarks = h.landmarks.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z }));
      const label: Side = h.label === 'Left' ? 'left' : 'right';
      return { landmarks, palm: palmOf(landmarks), side: swap ? other(label) : label, score: h.score };
    });
    for (const s of ['left', 'right'] as const) if (this.last[s] && seconds - this.last[s]!.t > this.memory) delete this.last[s];

    const near = (p: Point, s: Side) => (this.last[s] ? dist(p, this.last[s]!.palm) : Infinity);
    const first = hands[0];
    const second = hands[1];
    if (first && !second) {
      const l = near(first.palm, 'left');
      const r = near(first.palm, 'right');
      if (Math.min(l, r) < this.reach) first.side = l < r ? 'left' : 'right';
    } else if (first && second) {
      const straight = near(first.palm, 'left') + near(second.palm, 'right');
      const crossed = near(first.palm, 'right') + near(second.palm, 'left');
      if (Number.isFinite(Math.min(straight, crossed)) && Math.min(straight, crossed) < this.reach * 2) {
        first.side = straight < crossed ? 'left' : 'right';
      } else if (first.side === second.side && second.score > first.score) {
        first.side = other(second.side);
      }
      second.side = other(first.side);
    }
    for (const h of hands) this.last[h.side] = { palm: h.palm, t: seconds };
    return hands.map(({ side, landmarks, palm }) => ({ side, landmarks, palm }));
  }
}

/** Klasik mod: sağ el perde, sol el ses yüksekliği. Sol el çekilirse son seviye kalır. */
export class ClassicMapper {
  private pitch = new OneEuro(0.9, 8);
  private volume = new OneEuro(1.6, 5);
  private level = 0.6;
  private midi = 60;

  next(hands: TrackedHand[], range: PlayRange, seconds: number): ControlFrame {
    const right = hands.find((h) => h.side === 'right');
    const left = hands.find((h) => h.side === 'left');
    if (left) this.level = yToLevel(this.volume.next(left.palm.y, seconds));
    else this.volume.reset();
    if (right) this.midi = xToMidi(this.pitch.next(right.palm.x, seconds), range);
    else this.pitch.reset();
    return { type: 'control', on: !!right, midi: this.midi, level: this.level };
  }
}
