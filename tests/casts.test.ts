import { describe, expect, it } from 'vitest';
import { CastVoice } from '../src/renderer/audio/casts';
import { CASTS, CAST_CHOICES, DEFAULT_CASTS, SIGNS } from '../src/shared/casts';
import { parseSettings } from '../src/renderer/settings';

describe('etki sesleri', () => {
  for (const id of CASTS) it(`${id}: duyulur, taşmaz, sessizlikle biter`, () => {
    const v = new CastVoice(48000); v.fire(id, 220); const n = 48000 * 6; const l = new Float32Array(n); const r = new Float32Array(n);
    for (let i = 0; i < n; i += 128) v.render(l.subarray(i, i + 128), r.subarray(i, i + 128), 128);
    let peak = 0; let power = 0; let jump = 0; let last = 0;
    for (let i = 0; i < n; i++) { peak = Math.max(peak, Math.abs(l[i]!), Math.abs(r[i]!)); power += l[i]! ** 2; if (l[i]) last = i; }
    for (let i = last - 50; i <= last; i++) jump = Math.max(jump, Math.abs(l[i]!));
    expect(peak).toBeGreaterThan(0.12); expect(peak).toBeLessThan(1.6); expect(Math.sqrt(power / 48000)).toBeGreaterThan(0.03);
    expect(jump).toBeLessThan(0.002); expect(v.left).toBe(0);
  });
});
it('her işaret farklı bir etkiye bağlı, bozuk eşleme varsayılana döner', () => {
  expect(new Set(Object.values(DEFAULT_CASTS)).size).toBe(SIGNS.length); expect(CAST_CHOICES).toContain('none');
  expect(parseSettings('{"casts":{"circle":"flame","wave":"yok","push":"none"}}').casts).toEqual({ ...DEFAULT_CASTS, circle: 'flame', push: 'none' });
  expect(parseSettings('{"casts":5}').casts).toEqual(DEFAULT_CASTS);
});
