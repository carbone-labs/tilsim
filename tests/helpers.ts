import type { Point } from '../src/shared/types';
import type { RawHand } from '../src/renderer/tracking/hands';
/** Avuç merkezi (kullanıcının gördüğü aynalı düzlemde) x,y olan el. */
export function hand(x: number, y: number, label: 'Left' | 'Right', score = 0.9): RawHand {
  const landmarks: Point[] = Array.from({ length: 21 }, () => ({ x: 1 - x, y, z: 0 }));
  return { landmarks, label, score };
}
