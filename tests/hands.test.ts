import { describe, expect, it } from 'vitest';
import { OneEuro } from '../src/shared/one-euro';
import { HandAssigner } from '../src/renderer/tracking/hands';
import { hand } from './helpers';

describe('el ataması', () => {
  it('görüntüyü aynalar', () => {
    const [h] = new HandAssigner().assign([hand(0.7, 0.5, 'Right')], 0);
    expect(h!.palm.x).toBeCloseTo(0.7);
    expect(h!.side).toBe('right');
  });
  it('tek karelik yanlış etiket elin tarafını değiştirmez', () => {
    const a = new HandAssigner();
    a.assign([hand(0.7, 0.5, 'Right')], 0);
    expect(a.assign([hand(0.71, 0.5, 'Left')], 0.033)[0]!.side).toBe('right');
  });
  it('iki el aynı etiketi alınca güveni yüksek olan korur', () => {
    const hs = new HandAssigner().assign([hand(0.3, 0.5, 'Right', 0.6), hand(0.7, 0.5, 'Right', 0.95)], 0);
    expect(hs.map((h) => h.side)).toEqual(['left', 'right']);
  });
  it('modelin sıralaması değişince eller yer değiştirmez', () => {
    const a = new HandAssigner();
    a.assign([hand(0.3, 0.5, 'Left'), hand(0.7, 0.5, 'Right')], 0);
    const hs = a.assign([hand(0.69, 0.5, 'Left'), hand(0.31, 0.5, 'Right')], 0.033);
    expect(hs.find((h) => h.side === 'right')!.palm.x).toBeCloseTo(0.69);
  });
  it('el uzun süre yoksa eski taraf unutulur', () => {
    const a = new HandAssigner();
    a.assign([hand(0.7, 0.5, 'Right')], 0);
    expect(a.assign([hand(0.7, 0.5, 'Left')], 2)[0]!.side).toBe('left');
  });
});

describe('One Euro', () => {
  it('duran eldeki titremeyi en az yarıya indirir', () => {
    const f = new OneEuro(0.9, 8);
    let raw = 0; let out = 0;
    for (let i = 0; i < 300; i++) {
      const n = Math.sin(i * 12.9898) * 0.003;
      const y = f.next(0.5 + n, i / 30) - 0.5;
      if (i > 30) { raw += n * n; out += y * y; }
    }
    expect(Math.sqrt(out / raw)).toBeLessThan(0.5);
  });
  it('hızlı harekette 100 ms içinde hedefin %90ına varır', () => {
    const f = new OneEuro(0.9, 8);
    f.next(0.2, 0);
    let y = 0;
    for (let i = 1; i <= 3; i++) y = f.next(0.8, i / 30);
    expect(y).toBeGreaterThan(0.74);
  });
});
