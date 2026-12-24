// Kor Mandala'nın sabit anlarını görüntüler. Kullanım: node scripts/lab.mjs <çıktı klasörü> [sahne,...]
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright-core';
const out = process.argv[2]; const only = process.argv[3]?.split(',');
mkdirSync(out, { recursive: true });
const app = await _electron.launch({ args: ['.', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'airpiano-'))}`, '--offscreen-test', '--mute-audio', '--use-fake-device-for-media-stream=device-count=0'] });
const p = await app.firstWindow();
p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 1500)));
await p.waitForSelector('body[data-delegate]');
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].loadURL('app://airpiano/lab/index.html'));
await p.waitForFunction(() => window.start);
await p.evaluate(() => window.start());
const R = { side: 'right', x: 0.7, y: 0.5, size: 0.17 }, L = { side: 'left', x: 0.3, y: 0.52, size: 0.17 };
const scenes = {
  dogus: [[0.32, [R, L]]],
  tam: [[1.6, [R, L]], [0.7, [R, L], { note: 64 }]],
  egik: [[2, [{ ...R, tiltZ: 0.95 }, { ...L, tiltZ: -0.7, roll: 0.3 }], { note: 67 }]],
  kistirma: [[1.4, [{ ...R, pinch: true, pinchAmount: 1 }, L]]],
  kapanis: [[1.5, [R, L]], [0.14, [{ ...R, shape: 'fist', fingers: [0, 0, 0, 0] }, L]]],
  vurgu: [[1.5, [R, L]], [0.2, [R, L], { burst: true, level: 0.9 }]],
  kopru: [[1.6, [{ ...R, x: 0.62 }, { ...L, x: 0.38 }], { chord: 1 }]],
};
for (const [name, steps] of Object.entries(scenes)) {
  if (only && !only.includes(name)) continue;
  await p.evaluate(() => window.step(1.6, []));
  for (const s of steps) await p.evaluate((a) => window.step(...a), s);
  await p.screenshot({ path: join(out, `${name}.png`) });
}
await app.close();
