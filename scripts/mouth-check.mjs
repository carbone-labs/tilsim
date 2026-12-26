// Ağızla çizim zincirini uçtan uca dener: sahte kamera, yüz ve el modeli, işaret tanıma, etki.
// Kullanım: node scripts/fake-hands.mjs yuz.y4m yuz && node scripts/mouth-check.mjs yuz.y4m <çıktı klasörü>
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright-core';
const [video, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const app = await _electron.launch({ args: ['.', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'airpiano-'))}`, '--offscreen-test', '--mute-audio', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`] });
const p = await app.firstWindow(); p.on('console', (m) => /error/.test(m.type()) && !/odml/.test(m.text()) && console.log(m.text().slice(0, 300)));
await p.waitForSelector('body[data-delegate]'); await p.click('#tab-signs');
const watch = p.evaluate(async () => {
  const mouth = {}, casts = [], status = []; let last = '', n = 0; const t0 = performance.now();
  while (performance.now() < t0 + 20000) {
    await new Promise((r) => requestAnimationFrame(r)); n++;
    const g = document.querySelector('#g-mouth').textContent; mouth[g] = (mouth[g] ?? 0) + 1;
    const c = document.querySelector('#hint.cast')?.textContent ?? ''; if (c && c !== last) casts.push(c); last = c;
    if (n % 60 === 0) status.push(document.querySelector('#status').textContent);
  }
  return { mouth, casts, fps: Math.round(n / 20), status: status.slice(-3) };
});
await p.waitForFunction(() => /çiziyor/.test(document.querySelector('#g-mouth').textContent), null, { timeout: 15000 }).then(() => new Promise((r) => setTimeout(r, 700)), () => 0);
await p.screenshot({ path: join(out, '08-cizerken.png') });
await p.waitForSelector('#hint.cast', { timeout: 8000 }).then(() => new Promise((r) => setTimeout(r, 300)), () => 0);
await p.screenshot({ path: join(out, '09-taninca.png') });
const r = await watch; console.log(JSON.stringify(r)); await app.close();
process.exit(r.casts.includes('Ateş Çemberi') ? 0 : 1);
