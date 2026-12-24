import { describe, expect, it } from 'vitest';
import { Performer } from '../src/renderer/tracking/gestures';
import type { PlayConfig, TrackedHand } from '../src/shared/types';
import { ASPECT, pose } from './helpers';
const cfg: PlayConfig = { lowMidi: 48, octaves: 3, swap: false, root: 0, scale: 'chromatic', snap: 0 };
const FIST: [number, number, number, number] = [0, 0, 0, 0];
const all = (v: number): [number, number, number, number] => [v, v, v, v];
class Player {
  p = new Performer(); t = 0;
  step(...hands: TrackedHand[]) { this.t += 1 / 30; return this.p.next(hands, cfg, this.t, ASPECT); }
  many(n: number, ...hands: TrackedHand[]) { let r = this.step(...hands); for (let i = 1; i < n; i++) r = this.step(...hands); return r; }
}
const R = (o = {}) => pose('right', o);
const L = (o = {}) => pose('left', { x: 0.25, ...o });

describe('açık ve kapalı el', () => {
  it('açık el çalar, yumruk keser', () => {
    const k = new Player();
    expect(k.many(5, R()).control.on).toBe(true);
    k.step(R({ fingers: all(0.5) }));
    expect(k.many(2, R({ fingers: FIST })).control.on).toBe(false);
  });
  it('elin uzaklığı sonucu değiştirmez', () => {
    for (const size of [0.07, 0.15, 0.4]) {
      const k = new Player();
      expect(k.many(4, R({ size })).control.on).toBe(true);
      expect(k.many(4, R({ size, fingers: FIST })).control.on).toBe(false);
    }
  });
  it('bir karelik hata notayı kesmez, gerçek yumruk en geç ikinci karede keser', () => {
    const k = new Player();
    k.many(5, R());
    expect(k.step(R({ fingers: FIST })).control.on).toBe(true);
    expect(k.step(R()).control.on).toBe(true);
    k.step(R({ fingers: FIST }));
    expect(k.step(R({ fingers: FIST })).control.on).toBe(false);
  });
  it('ara değerlerden geçerek kapanan el onay karesi beklemez', () => {
    const k = new Player();
    k.many(5, R());
    k.step(R({ fingers: all(0.55) }));
    expect(k.step(R({ fingers: FIST })).control.on).toBe(false);
  });
  it('eşiğin çevresinde titreyen parmaklar notayı açıp kapatmaz', () => {
    const k = new Player();
    k.many(5, R());
    let changes = 0; let last = true;
    for (let i = 0; i < 60; i++) { const on = k.step(R({ fingers: all(0.62 + (i % 2 ? 0.05 : -0.05)) })).control.on; if (on !== last) changes++; last = on; }
    expect(changes).toBeLessThanOrEqual(1);
  });
  it('kapalı elle taşınınca yeni nota yeni yerden başlar', () => {
    const k = new Player();
    const before = k.many(5, R({ x: 0.3 })).control.midi;
    k.many(4, R({ x: 0.3, fingers: FIST }));
    for (let x = 0.3; x < 0.85; x += 0.05) expect(k.step(R({ x, fingers: FIST })).control).toMatchObject({ on: false, midi: before });
    const after = k.many(2, R({ x: 0.85 })).control;
    expect(after.on).toBe(true);
    expect(after.midi).toBeGreaterThan(before + 18);
  });
  it('hızlı açış yavaş açıştan sert başlar', () => {
    const open = (steps: number) => { const k = new Player(); k.many(5, R({ fingers: FIST })); for (let i = 1; i <= steps; i++) k.step(R({ fingers: all(i / steps) })); return k.step(R()).control.velocity; };
    expect(open(2)).toBeGreaterThan(open(14) + 0.3);
  });
});

describe('öteki hareketler', () => {
  it('sol yumruk ses yüksekliğini kilitler, notayı kesmez', () => {
    const k = new Player();
    const level = k.many(5, R(), L({ y: 0.4 })).control.level;
    k.many(4, R(), L({ y: 0.4, fingers: FIST }));
    const c = k.many(10, R(), L({ y: 0.8, fingers: FIST })).control;
    expect(c).toMatchObject({ on: true, locked: true });
    expect(c.level).toBeCloseTo(level, 1);
  });
  it('iki parmak notayı tutar, el çekilince sürer, yumruk bitirir', () => {
    const k = new Player();
    k.many(5, R({ x: 0.5 }));
    const held = k.many(3, R({ x: 0.5, fingers: [1, 1, 0, 0] })).control.hold;
    expect(held).not.toBeNull();
    expect(k.many(6, R({ x: 0.8, fingers: [1, 1, 0, 0] })).control.hold).toBe(held);
    expect(k.many(60).control.hold).toBe(held);
    expect(k.many(3, R({ fingers: FIST })).control.hold).toBeNull();
  });
  it('kıstırma algılanır, yumruk kıstırma sayılmaz', () => {
    const k = new Player();
    expect(k.many(4, R({ pinch: true })).control).toMatchObject({ on: true });
    expect(k.step(R({ pinch: true })).control.pinch).toBeGreaterThan(0.7);
    expect(k.many(4, R()).control.pinch).toBe(0);
    expect(k.many(4, R({ fingers: FIST })).control.pinch).toBe(0);
  });
  it('el eğilince vibrato gelir, dik elde yoktur', () => {
    const k = new Player();
    expect(k.many(4, R()).control.vibrato).toBe(0);
    expect(k.many(4, R({ roll: 0.7 })).control.vibrato).toBeGreaterThan(0.4);
  });
  it('iki el birden hızla açılınca tek vurgu olur', () => {
    const k = new Player();
    k.many(6, R({ fingers: FIST }), L({ fingers: FIST }));
    let n = 0;
    for (const v of [0.5, 1, 1, 1, 1, 1, 1, 1]) if (k.step(R({ fingers: all(v) }), L({ fingers: all(v) })).control.burst) n++;
    expect(n).toBe(1);
  });
  it('tek elin hızlı açılması vurgu değildir', () => {
    const k = new Player();
    k.many(6, R({ fingers: FIST }), L());
    for (const v of [0.5, 1, 1, 1]) expect(k.step(R({ fingers: all(v) }), L()).control.burst).toBe(false);
  });
  it('avuçlar yaklaşınca akor büyür, ayrılınca söner', () => {
    const k = new Player();
    expect(k.many(10, R({ x: 0.8 }), L({ x: 0.2 })).control.chord).toBe(0);
    const c = k.many(20, R({ x: 0.58 }), L({ x: 0.42 })).control;
    expect(c.chord).toBeGreaterThan(0.8);
    expect(c.chordNotes[1]).toBeGreaterThan(c.chordNotes[0]);
    expect(k.many(40, R({ x: 0.9 }), L({ x: 0.1 })).control.chord).toBe(0);
  });
});
