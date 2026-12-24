// Büyülerin sabit anlarını görüntüler. Kullanım: node scripts/lab.mjs <çıktı klasörü> [sahne,...] [sol/sağ büyü,...]
// Büyü verilirse her sahne o büyülerle ayrı ayrı çekilir: node scripts/lab.mjs cikti tam,vurgu portal,whip/rings
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright-core';
const out = process.argv[2]; const only = process.argv[3]?.split(','); const spells = process.argv[4]?.split(',') ?? ['mandala'];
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
  hareket: [[1.2, [R, L]], ['sweep', 0.55, [{ ...R, x: 0.86, y: 0.62 }, { ...L, x: 0.42, y: 0.4 }], [{ ...R, x: 0.66, y: 0.42 }, { ...L, x: 0.24, y: 0.58 }]]],
  kopru: [[1.6, [{ ...R, x: 0.62 }, { ...L, x: 0.38 }], { chord: 1 }]],
};
for (const pair of spells) {
  const [left, right = left] = pair.split('/');
  await p.evaluate((s) => window.set(s), { left, right });
  for (const [name, steps] of Object.entries(scenes)) {
    if (only && !only.includes(name)) continue;
    await p.evaluate(() => window.step(1.6, []));
    for (const s of steps) await p.evaluate((a) => (a[0] === 'sweep' ? window.sweep(...a.slice(1)) : window.step(...a)), s);
    await p.screenshot({ path: join(out, `${process.argv[4] ? `${pair.replace('/', '-')}-` : ''}${name}.png`) });
  }
}
await app.close();
