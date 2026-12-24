import type { ScaleId } from './types';

export const SCALES: Record<ScaleId, number[]> = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  pentatonic: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
  hicaz: [0, 1, 4, 5, 7, 8, 10],
};

export const inScale = (midi: number, root: number, scale: ScaleId) => SCALES[scale].includes((((midi - root) % 12) + 12) % 12);

function neighbour(from: number, step: 1 | -1, root: number, scale: ScaleId): number {
  let m = from;
  while (!inScale(m, root, scale)) m += step;
  return m;
}

/** Perdeyi gam notalarına doğru büker ama zıplatmaz: komşu iki nota arasında hep kesintisiz kayar. */
export function snapPitch(midi: number, root: number, scale: ScaleId, strength: number): number {
  if (strength <= 0) return midi;
  const low = neighbour(Math.floor(midi), -1, root, scale);
  const high = neighbour(Math.floor(midi) + 1, 1, root, scale);
  const t = (midi - low) / (high - low);
  const k = 1 + strength ** 2 * 14;
  const a = t ** k;
  return low + ((high - low) * a) / (a + (1 - t) ** k);
}

/** Gamın içinden üçlü ve beşli: gamda `degrees` basamak yukarıdaki nota. */
export function above(midi: number, degrees: number, root: number, scale: ScaleId): number {
  let m = Math.round(midi);
  for (let left = degrees; left > 0; ) if (inScale(++m, root, scale)) left--;
  return m;
}
