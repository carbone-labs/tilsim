import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CSP, isLocalRequest } from '../src/shared/security';
import { parseSettings } from '../src/renderer/settings';
import { classify } from '../src/renderer/tracking/camera';
import { dictionaries } from '../src/renderer/ui/i18n';

describe('gizlilik', () => {
  it('istatistik adresi ve diğer ağ istekleri engellenir', () => {
    for (const u of ['https://odml.pa.googleapis.com/v1/log', 'http://localhost:1/', 'wss://x.y', 'file:///c:/a', 'x']) expect(isLocalRequest(u)).toBe(false);
    expect(isLocalRequest('app://airpiano/index.html')).toBe(true);
  });
  it('index.html ile başlıktaki CSP aynı', () => {
    expect(readFileSync('src/renderer/index.html', 'utf8')).toContain(`content="${CSP}"`);
  });
});
it('bozuk ayar dosyası varsayılana döner', () => {
  expect(parseSettings('{bozuk').octaves).toBe(2);
  expect(parseSettings('null').octaves).toBe(2);
  expect(parseSettings('{"octaves":99,"master":"x","lang":"en","instrument":"yok","delayFeedback":3}')).toMatchObject({ octaves: 4, master: 0.7, lang: 'en', instrument: 'theremin', delayFeedback: 0.85 });
});
it('kamera hataları doğru ekrana gider', () => {
  const e = (name: string) => Object.assign(new Error(), { name });
  expect([e('NotAllowedError'), e('NotFoundError'), e('NotReadableError')].map(classify)).toEqual(['denied', 'none', 'busy']);
});
it('hiçbir çeviri boş değil', () => {
  for (const d of Object.values(dictionaries)) for (const v of Object.values(d)) expect(v.trim()).not.toBe('');
});
