// Derlenmiş uygulamayı sahte kamerayla açar, ölçer ve ekran görüntüsü alır.
// Kullanım: node scripts/smoke.mjs <video.y4m> <çıktı klasörü>
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright-core';
const [video, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const problems = [];
const check = (name, ok, info = '') => { console.log(ok ? 'TAMAM ' : 'HATA  ', name, info); if (!ok) problems.push(name); };

async function open(flags) {
  const dir = mkdtempSync(join(tmpdir(), 'airpiano-'));
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${dir}`, '--offscreen-test', '--mute-audio', ...flags] });
  const logs = [];
  app.process().stdout.on('data', (d) => logs.push(String(d)));
  app.process().stderr.on('data', (d) => logs.push(String(d)));
  const page = await app.firstWindow();
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  return { page, logs, shot: (n) => page.screenshot({ path: join(outDir, n) }), close: async () => { await app.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const main = async () => {
  const a = await open(['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`]);
  try {
    const p = a.page;
    const playing = await p.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 25000 }).then(() => true, () => false);
    console.log('takip birimi:', await p.evaluate(() => document.body.dataset.delegate));
    check('sahte elde nota başlıyor', playing);
    await wait(2500);
    const s = await p.evaluate(async () => {
      const notes = new Set(); const times = []; let last = performance.now(); let meter = 0; let x = [];
      const end = last + 6000;
      while (performance.now() < end) {
        await new Promise((r) => requestAnimationFrame(r));
        const n = performance.now(); times.push(n - last); last = n;
        notes.add(document.querySelector('#detail').textContent);
        x.push(parseFloat(document.querySelector('#pitch-line').style.left));
        meter = Math.max(meter, Number(document.querySelector('#meter i').style.transform.replace(/[^\d.]/g, '')));
      }
      times.sort((q, w) => q - w);
      return { fps: 1000 / (times.reduce((q, w) => q + w) / times.length), p99: times[Math.floor(times.length * .99)], pitches: notes.size, meter, xMin: Math.min(...x), xMax: Math.max(...x), status: document.querySelector('#status').textContent, left: document.querySelector('#level-line').className };
    });
    console.log(JSON.stringify(s));
    check('perde el ile kayıyor', s.pitches > 20 && s.xMax - s.xMin > 8);
    check('kullanıcının sağ eli sahnenin sağında', s.xMin > 50, `${s.xMin}..${s.xMax}`);
    check('sol el de algılanıyor', s.left === 'on');
    check('ses üretiliyor', s.meter > 0.3, String(s.meter));
    const net = await p.evaluate(() => fetch('https://odml.pa.googleapis.com/v1/log', { method: 'POST', body: 'x' }).then(() => 'gitti', () => 'engellendi'));
    check('istatistik adresi engelli', net === 'engellendi');
    await a.shot('01-calarken.png');
    await p.keyboard.press('s');
    await wait(600);
    await a.shot('02-panel-gizli.png');
    await p.keyboard.press('s');
    await p.selectOption('#lang', 'en'); await p.selectOption('#naming', 'letters'); await p.selectOption('#octaves', '2');
    await wait(600);
    await a.shot('03-ingilizce.png');
    await p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError')); });
    await p.selectOption('#lang', 'tr');
    await p.evaluate(() => document.querySelector('#retry').click());
    await wait(900);
    check('izin yoksa açıklama ekranı', await p.isVisible('#open-settings'));
    check('kamera gidince ses kesiliyor', (await p.evaluate(() => document.querySelector('#meter i').style.transform)) !== '' && !(await p.evaluate(() => document.body.classList.contains('playing'))));
    await a.shot('04-izin-yok.png');
  } finally { console.log(a.logs.join('\n').slice(0, 3500)); await a.close(); }
};
const noCamera = async () => {
  const b = await open(['--use-fake-device-for-media-stream=device-count=0']);
  try {
    const ok = await b.page.waitForSelector('#blocked h2:has-text("Kamera bulunamadı")', { timeout: 15000 }).then(() => true, () => false);
    check('kamera yoksa açıklama ekranı', ok);
    await b.shot('05-kamera-yok.png');
  } finally { await b.close(); }
};
await main().catch((e) => { problems.push('main'); console.error(e); });
await noCamera().catch((e) => { problems.push('noCamera'); console.error(e); });
process.exit(problems.length ? 1 : 0);
