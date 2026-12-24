import { describe, expect, it } from 'vitest';
import { Room, softLimit, ThereminVoice } from '../src/renderer/audio/theremin';
const SR = 48000;
function render(v: ThereminVoice, seconds: number) {
  const n = Math.round((seconds * SR) / 128);
  const out = new Float32Array(n * 128);
  for (let i = 0; i < n; i++) v.render(out.subarray(i * 128, (i + 1) * 128), 128);
  return out;
}
const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
const maxStep = (a: Float32Array) => { let m = 0; for (let i = 1; i < a.length; i++) m = Math.max(m, Math.abs(a[i]! - a[i - 1]!)); return m; };

describe('theremin sesi', () => {
  it('istenen perdede çalar', () => {
    const v = new ThereminVoice(SR);
    v.set(true, 69, 1);
    render(v, 0.3);
    const a = render(v, 1);
    // Temel frekansın enerjisi komşu yarım tonlardan çok daha büyük.
    const power = (hz: number) => { let c = 0; let s = 0; a.forEach((x, i) => { c += x * Math.cos((2 * Math.PI * hz * i) / SR); s += x * Math.sin((2 * Math.PI * hz * i) / SR); }); return c * c + s * s; };
    expect(power(440)).toBeGreaterThan(20 * power(415.3));
    expect(power(440)).toBeGreaterThan(20 * power(466.2));
  });
  it('kapanınca 150 ms içinde 60 dB düşer ve tıklamaz', () => {
    const v = new ThereminVoice(SR);
    v.set(true, 69, 1);
    const steady = render(v, 0.5).subarray(SR / 4);
    v.set(false, 69, 0);
    const tail = render(v, 0.3);
    expect(maxStep(tail)).toBeLessThanOrEqual(maxStep(steady) * 1.05);
    expect(rms(tail.subarray(SR * 0.15, SR * 0.2))).toBeLessThan(rms(steady) / 1000);
  });
  it('susarken taşınan el arada nota duyurmaz', () => {
    const v = new ThereminVoice(SR);
    v.set(true, 48, 1); render(v, 0.3);
    v.set(false, 48, 0); render(v, 0.5);
    v.set(true, 84, 1); render(v, 0.02);
    const a = render(v, 0.05);
    let crossings = 0;
    for (let i = 1; i < a.length; i++) if (a[i - 1]! <= 0 && a[i]! > 0) crossings++;
    expect(crossings / 0.05).toBeGreaterThan(1000);
  });
});
it('çıkış hiçbir zaman 1i aşmaz, sessiz seviyeye dokunmaz', () => {
  expect(softLimit(0.5)).toBe(0.5);
  expect(softLimit(50)).toBeLessThanOrEqual(1);
  expect(softLimit(-50)).toBeGreaterThanOrEqual(-1);
});
it('oda yankısı söner', () => {
  const r = new Room(SR); const l = new Float32Array(128); const rr = new Float32Array(128); const x = new Float32Array(128);
  x[0] = 1; r.process(x, l, rr, 128); x[0] = 0;
  for (let i = 0; i < 2000; i++) r.process(x, l, rr, 128);
  expect(rms(l)).toBeLessThan(1e-4);
});
