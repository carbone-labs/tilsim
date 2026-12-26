// Büyü etkilerinin belirli anlarını görüntüler. Kullanım: node scripts/lab-casts.mjs <çıktı> [etki:saniye,...]
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright-core';
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const sign = { ring: 'circle', flame: 'triangle', lightning: 'zigzag', vortex: 'spiral', ripple: 'wave', clock: 'infinity', cube: 'square', blossom: 'heart', sand: 'hourglass', wings: 'vee' };
const list = (process.argv[3] ?? 'ink:0,ring:.7,flame:1.2,lightning:.34,vortex:1.5,ripple:.8,clock:1.3,dark:1.6,force:.25').split(',').map((s) => s.split(':'));
const app = await _electron.launch({ args: ['.', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'airpiano-'))}`, '--offscreen-test', '--mute-audio', '--use-fake-device-for-media-stream=device-count=0'] });
const p = await app.firstWindow();
p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 1500)));
await p.waitForSelector('body[data-delegate]');
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].loadURL('app://airpiano/lab/index.html'));
await p.waitForFunction(() => window.start);
await p.evaluate(() => window.start());
const hands = [{ side: 'right', x: 0.76, y: 0.55, size: 0.16 }, { side: 'left', x: 0.34, y: 0.6, size: 0.16, shape: 'point', fingers: [1, 0, 0, 0] }];
for (const [id, at] of list) {
  await p.evaluate((h) => window.step(3.6, h), hands);
  await p.evaluate(([id, sign]) => { if (id === 'ink') window.ink('spiral', .85, .34, .42, .17); else window.cast(id, { x: .42, y: .45, size: .17, paths: sign ? window.path(sign, .42, .45, .17) : {} }); }, [id, sign[id]]);
  await p.evaluate(([s, h]) => window.step(s, h), [Number(at) || 0.12, hands]);
  await p.screenshot({ path: join(out, `${id}${list.filter((l) => l[0] === id).length > 1 ? at : ''}.png`) });
}
await app.close();
