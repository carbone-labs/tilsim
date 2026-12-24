import { describe as group, expect, it } from 'vitest';
import { describe, FIELD, levelToGain, midiToHz, midiToX, xToMidi, yToLevel } from '../src/shared/pitch';
const range = { lowMidi: 48, octaves: 3 };
group('perde', () => {
  it('La 440 Hz', () => { expect(midiToHz(69)).toBe(440); expect(midiToHz(57)).toBeCloseTo(220); });
  it('alanın uçları gamın uçlarıdır, dışarısı taşmaz', () => {
    expect(xToMidi(FIELD.left, range)).toBe(48);
    expect(xToMidi(FIELD.right, range)).toBeCloseTo(84);
    expect(xToMidi(-1, range)).toBe(48);
    expect(xToMidi(2, range)).toBe(84);
  });
  it('cetvel çizimi çalınan perdeyle aynı yeri gösterir', () => {
    for (let m = 48; m <= 84; m += 0.5) expect(xToMidi(midiToX(m, range), range)).toBeCloseTo(m);
  });
  it('perde kesintisiz kayar', () => { expect(xToMidi(0.501, range) - xToMidi(0.5, range)).toBeCloseTo(0.0429, 3); });
  it('nota adı ve cent', () => {
    expect(describe(60, 'solfege')).toMatchObject({ name: 'Do', octave: 4, cents: 0 });
    expect(describe(68.7, 'letters')).toMatchObject({ name: 'A', octave: 4, cents: -30 });
  });
  it('el yukarıda ses yüksek, en altta tam sessiz', () => {
    expect(yToLevel(0)).toBe(1);
    expect(levelToGain(yToLevel(1))).toBe(0);
    expect(levelToGain(1)).toBe(1);
  });
});
