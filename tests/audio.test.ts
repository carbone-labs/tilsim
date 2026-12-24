import { describe, expect, it } from 'vitest';
import { Effects, Impact, Limiter } from '../src/renderer/audio/effects';
import { Voice } from '../src/renderer/audio/voice';
import { encodeWav } from '../src/renderer/audio/wav';
import { PATCHES, patchOf } from '../src/shared/instruments';
import { DEFAULTS } from '../src/renderer/settings';
const SR = 48000;
function render(v: Voice, seconds: number) {
  const n = Math.round((seconds * SR) / 128);
  const l = new Float32Array(n * 128); const r = new Float32Array(n * 128);
  for (let i = 0; i < n; i++) v.render(l.subarray(i * 128, i * 128 + 128), r.subarray(i * 128, i * 128 + 128), 128, 0, 0);
  return l;
}
const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
const maxStep = (a: Float32Array) => { let m = 0; for (let i = 1; i < a.length; i++) m = Math.max(m, Math.abs(a[i]! - a[i - 1]!)); return m; };
const power = (a: Float32Array, hz: number) => { let c = 0; let s = 0; a.forEach((x, i) => { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / a.length); c += w * x * Math.cos((2 * Math.PI * hz * i) / SR); s += w * x * Math.sin((2 * Math.PI * hz * i) / SR); }); return c * c + s * s; };

describe.each(PATCHES.map((p) => [p.id, p] as const))('%s', (_id, patch) => {
  it('duyulur, doğru perdededir, tek sinüs değildir', () => {
    const v = new Voice(SR, { ...patch, vibratoCents: 0 });
    v.set(true, 69, 1);
    render(v, 0.25);
    const a = render(v, 0.6);
    expect(rms(a)).toBeGreaterThan(0.04);
    expect(Math.max(...a.map(Math.abs))).toBeLessThan(1.6);
    const hz = 440 * 2 ** (patch.transpose / 12);
    expect(power(a, hz)).toBeGreaterThan(8 * power(a, hz * 2 ** (1 / 12)));
    const over = [0.5, 1.5, 2, 2.32, 3, 4].reduce((s, k) => s + power(a, hz * k), 0);
    expect(over / power(a, hz)).toBeGreaterThan(0.002);
  });
  it('yumrukta tıklamadan söner', () => {
    const v = new Voice(SR, patch);
    v.set(true, 60, 1);
    const steady = render(v, 0.8).subarray(SR * 0.4);
    v.set(false, 60, 0);
    const tail = render(v, 1.2);
    expect(maxStep(tail)).toBeLessThanOrEqual(maxStep(steady) * 1.15);
    expect(rms(tail.subarray(SR))).toBeLessThan(rms(steady) / 300);
  });
});
it('ses değişince de tıklama olmaz ve yeni ses çalar', () => {
  const v = new Voice(SR, patchOf('organ'));
  v.set(true, 60, 1);
  const steady = render(v, 0.5).subarray(SR / 4);
  const flute = new Voice(SR, patchOf('flute'));
  flute.set(true, 60, 1);
  const allowed = Math.max(maxStep(steady), maxStep(render(flute, 0.8)));
  v.load(patchOf('flute'));
  const a = render(v, 0.5);
  expect(maxStep(a)).toBeLessThan(allowed * 1.15);
  expect(rms(a.subarray(SR / 4))).toBeGreaterThan(0.03);
});
it('sert açılış yumuşak açılıştan hızlı yükselir', () => {
  const early = (vel: number) => { const v = new Voice(SR, patchOf('strings')); v.set(true, 60, 1, vel); return rms(render(v, 0.05)); };
  expect(early(1)).toBeGreaterThan(early(0) * 2);
});
it('efekt zinciri uç ayarlarda patlamaz ve sınırlayıcı 0,97yi aşmaz', () => {
  const fx = new Effects(SR); const lim = new Limiter(SR); const boom = new Impact(SR);
  const p = { ...DEFAULTS, resonance: 1, drive: 1, chorus: 1, delayFeedback: 0.85, delayMix: 1, reverbSize: 1, reverbMix: 1, cutoff: 0.6 };
  let peak = 0; let last = 0;
  boom.fire();
  for (let b = 0; b < 3000; b++) {
    const l = new Float32Array(128); const r = new Float32Array(128);
    if (b < 700) for (let i = 0; i < 128; i++) l[i] = r[i] = 1.5 * Math.sin(((b * 128 + i) * 2 * Math.PI * 220) / SR);
    boom.render(l, r, 128); fx.process(l, r, 128, p, b % 200 < 100 ? 1 : 0); lim.process(l, r, 128);
    for (const x of l) { expect(Number.isFinite(x)).toBe(true); peak = Math.max(peak, Math.abs(x)); }
    if (b > 2900) last = Math.max(last, rms(l));
  }
  expect(peak).toBeLessThanOrEqual(0.9701);
  expect(last).toBeLessThan(0.3);
});
it('WAV başlığı ve örnekler doğru', () => {
  const w = encodeWav([new Int16Array([1, -1]), new Int16Array([300, -300])], 48000);
  const v = new DataView(w.buffer);
  expect(new TextDecoder().decode(w.slice(0, 4))).toBe('RIFF');
  expect([v.getUint32(4, true), v.getUint16(22, true), v.getUint32(24, true), v.getUint32(40, true)]).toEqual([44, 2, 48000, 8]);
  expect([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true), v.getInt16(50, true)]).toEqual([1, -1, 300, -300]);
});
