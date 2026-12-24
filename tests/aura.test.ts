import { describe, expect, it } from 'vitest';
import { Rope } from '../src/renderer/stage/rope';
import { Aura, palmPlane, toInput, type V3 } from '../src/renderer/stage/aura';
import type { HandState } from '../src/shared/types';
import { ASPECT, pose } from './helpers';
const project = (p: { x: number; y: number; z: number }): V3 => [(p.x - 0.5) * ASPECT, 0.5 - p.y, -p.z];
const state = (shape: HandState['shape'], x = 0.7): HandState => ({ ...pose('right', { x }), shape, open: 1, pinch: 0, tilt: 0 });
const music = { pitch: 0.5, level: 0.5, energy: 0.3, note: 60 };
it('kameraya dönük avucun normali izleyiciye bakar, el arkası bakmaz', () => {
  const pts = pose('right').landmarks.map(project);
  expect(palmPlane(pts, 'right').facing).toBeGreaterThan(0.9);
  expect(palmPlane(pose('left').landmarks.map(project), 'left').facing).toBeGreaterThan(0.9);
  expect(palmPlane(pts.map(([x, y, z]) => [-x, y, z]), 'right').facing).toBeLessThan(-0.9);
});
it('açılınca doğar, yumrukta içe çekilip parlayarak söner, eli takip eder', () => {
  const a = new Aura('right');
  let now = 0;
  const run = (n: number, s: HandState | null) => { for (let i = 0; i < n; i++) { if (i % 3 === 0) a.see(s ? toInput(s, project).input : null, now); now += 1 / 60; a.update(1 / 60, now, music, 1); } };
  run(90, state('open'));
  expect(a.draw).toBe(1);
  const full = a.radius;
  expect(full).toBeGreaterThan(0.25);
  run(6, state('fist'));
  expect(a.pull).toBe(1);
  expect(a.radius).toBeLessThan(full);
  run(10, state('fist'));
  expect(a.life).toBe(0);
  expect(a.flash).toBeGreaterThan(0.1);
  run(90, state('fist'));
  expect(a.alive).toBe(false);
  run(60, state('open', 0.4));
  expect(a.center[0]).toBeCloseTo((pose('right', { x: 0.4 }).palm.x - 0.5) * ASPECT, 1);
});
it('büyü değişince yenisi baştan doğar, aynı büyü bozulmaz', () => {
  const a = new Aura('right'); let now = 0;
  const run = (n: number) => { for (let i = 0; i < n; i++) { if (i % 3 === 0) { const { input, points } = toInput(state('open'), project); a.see(input, now, points); } now += 1 / 60; a.update(1 / 60, now, music, 1); } };
  run(90);
  a.carry('mandala');
  expect(a.draw).toBe(1);
  a.carry('astral');
  expect(a.draw).toBe(0);
  run(120);
  // Astral kopya elden belirgin ama sınırlı uzaklaşır, sağ elde sağa ve yukarı.
  expect(a.shift[0]).toBeGreaterThan(a.size * 0.3);
  expect(a.shift[1]).toBeGreaterThan(0);
  expect(Math.hypot(...a.shift)).toBeLessThan(a.size * 3);
  a.see({ ...toInput(state('fist'), project).input }, now);
  for (let i = 0; i < 12; i++) { now += 1 / 60; a.update(1 / 60, now, music, 1); }
  expect(Math.hypot(...a.shift)).toBeLessThan(a.size * 0.45);
});
it('elin geçmişi istenen süre kadar geriden okunur', () => {
  const a = new Aura('right'); a.carry('rings'); let now = 0;
  for (let i = 0; i < 120; i++) { const { input, points } = toInput(state('open', 0.8 - i * 0.003), project); a.see(input, now, points); now += 1 / 60; a.update(1 / 60, now, music, 1); }
  const moved = a.points[9]![0] - a.ago(0.4, now)[9]![0];
  expect(Math.abs(moved)).toBeCloseTo(0.4 * 60 * 0.003 * ASPECT, 1);
});
describe('kırbaç ipi', () => {
  const spread = (r: Rope) => { const s = r.strands[0]!; let l = 0; for (let i = 1; i < s.count; i++) l += Math.hypot(r.pos[i * 2]! - r.pos[i * 2 - 2]!, r.pos[i * 2 + 1]! - r.pos[i * 2 - 1]!); return l; };
  it('kökten kopmaz, boyunu aşmaz, çatallar gövdeye bağlı kalır', () => {
    const r = new Rope(); r.reset([0, 0]);
    for (let i = 0; i < 240; i++) r.update(1 / 60, [Math.sin(i / 6) * 0.4, 0], [0, 1], 0.6, 1);
    expect(r.pos[0]).toBeCloseTo(Math.sin(239 / 6) * 0.4, 3);
    expect(spread(r)).toBeLessThan(0.6 * 1.35);
    for (const s of r.strands.slice(1)) expect(Math.hypot(r.pos[s.start * 2]! - r.pos[s.from * 2]!, r.pos[s.start * 2 + 1]! - r.pos[s.from * 2 + 1]!)).toBeLessThan(0.03);
    expect([...r.pos].every(Number.isFinite)).toBe(true);
  });
  it('şaklatınca uç fırlar; takılan karelerde de patlamaz', () => {
    const r = new Rope(); r.reset([0, 0]);
    for (let i = 0; i < 120; i++) r.update(1 / 60, [0, 0], [0, 1], 0.6, 0);
    const before = r.pos[50]!;
    r.crack([1, 0], 5);
    for (let i = 0; i < 5; i++) r.update(1 / 60, [0, 0], [0, 1], 0.6, 0);
    expect(r.pos[50]! - before).toBeGreaterThan(0.08);
    for (let i = 0; i < 30; i++) r.update(0.5, [i % 2 ? 1 : -1, 0], [0, 1], 0.6, 3);
    expect(Math.max(...r.pos.map(Math.abs))).toBeLessThan(4);
  });
});
