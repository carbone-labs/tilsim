import type { Point, Side, TrackedHand } from '../../shared/types';

export interface RawHand { landmarks: Point[]; label: 'Left' | 'Right'; score: number; /** Parmakların okunduğu kamera karesinin zamanı. */ at?: number }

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
      return { landmarks, palm: palmOf(landmarks), side: swap ? other(label) : label, score: h.score, at: h.at };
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
    return hands.map(({ side, landmarks, palm, at }) => ({ side, landmarks, palm, at }));
  }
}
