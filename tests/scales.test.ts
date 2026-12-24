import { describe, expect, it } from 'vitest';
import { above, inScale, SCALES, snapPitch } from '../src/shared/scales';
import type { ScaleId } from '../src/shared/types';
describe('gama oturtma', () => {
  it('güç 0 iken perdeye dokunmaz', () => expect(snapPitch(61.37, 0, 'major', 0)).toBe(61.37));
  it('gam notası yerinde kalır, tam güçte aradaki perde en yakın notaya yapışır', () => {
    for (const s of Object.keys(SCALES) as ScaleId[]) for (let m = 48; m < 73; m++) if (inScale(m, 2, s)) expect(snapPitch(m, 2, s, 1)).toBe(m);
    expect(snapPitch(60.6, 0, 'major', 1)).toBeCloseTo(60, 1);
    expect(snapPitch(61.4, 0, 'major', 1)).toBeCloseTo(62, 1);
  });
  it('kayma her güçte kesintisiz ve hep yukarı doğrudur', () => {
    for (const g of [0.3, 0.6, 1]) for (let m = 48; m < 60; m += 0.01) {
      const d = snapPitch(m + 0.01, 9, 'pentatonic', g) - snapPitch(m, 9, 'pentatonic', g);
      expect(d).toBeGreaterThanOrEqual(-1e-9);
      expect(d).toBeLessThan(0.16); // tam güçte bile sıçrama yok: eğim en çok 15
    }
  });
  it('akor gamın içinden kurulur', () => { expect([above(60, 2, 0, 'major'), above(60, 4, 0, 'major')]).toEqual([64, 67]); expect(above(69, 2, 9, 'minor')).toBe(72); });
});
