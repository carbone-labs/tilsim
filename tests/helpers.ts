import type { Point, Side, TrackedHand } from '../src/shared/types';
import { palmOf, type RawHand } from '../src/renderer/tracking/hands';
/** Avuç merkezi (kullanıcının gördüğü aynalı düzlemde) x,y olan el. */
export function hand(x: number, y: number, label: 'Left' | 'Right', score = 0.9): RawHand {
  return { landmarks: Array.from({ length: 21 }, () => ({ x: 1 - x, y, z: 0 })), label, score };
}

export interface Pose { x?: number; y?: number; size?: number; fingers?: [number, number, number, number]; pinch?: boolean; roll?: number }
export const ASPECT = 16 / 9;
/** İskeletten el: fingers her parmağın açıklığı (0..1), size avuç boyunun kadraj yüksekliğine oranı. */
export function pose(side: Side, { x = 0.7, y = 0.5, size = 0.2, fingers = [1, 1, 1, 1], pinch = false, roll = 0 }: Pose = {}): TrackedHand {
  const m = side === 'right' ? 1 : -1;
  const pts: [number, number][] = [[0, 0], [-0.3, -0.25], [-0.5, -0.5], [-0.65, -0.7], [-0.8, -0.9]];
  fingers.forEach((open, i) => {
    const bx = [-0.27, -0.05, 0.16, 0.34][i]!; const by = [-0.95, -1, -0.93, -0.82][i]!;
    const reach = 0.95 * open - 0.25 * (1 - open);
    for (const k of [0, 0.5, 0.8, 1]) pts.push([bx * (1 + 0.4 * k * open), by - reach * k]);
  });
  if (pinch) { pts[8] = [-0.5, -1.25]; pts[4] = [-0.5, -1.2]; }
  const c = Math.cos(roll); const s = Math.sin(roll);
  const landmarks: Point[] = pts.map(([px, py]) => {
    const u = px * m; const v = py + 0.5;
    return { x: x + ((u * c - v * s) * size) / ASPECT, y: y + (u * s + v * c) * size, z: 0 };
  });
  return { side, landmarks, palm: palmOf(landmarks) };
}
