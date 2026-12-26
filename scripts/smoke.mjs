// Derlenmiş uygulamayı sahte kamerayla açar, ölçer ve ekran görüntüsü alır.
// Kullanım: node scripts/smoke.mjs <video.y4m> <çıktı klasörü>
import { existsSync, mkdtempSync, mkdirSync, rmSync, statSync } from 'node:fs';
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
  return { app, page, logs, shot: (n) => page.screenshot({ path: join(outDir, n) }), close: async () => { await app.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const main = async () => {
  const a = await open(['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`]);
  try {
    const p = a.page;
    const playing = await p.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 25000 }).then(() => true, () => false);
    console.log('takip birimi:', await p.evaluate(() => document.body.dataset.delegate));
    check('sahte elde nota başlıyor', playing);
    await p.waitForFunction(() => document.querySelector('#g-right').textContent === 'açık', null, { timeout: 8000 }).catch(() => 0);
    await wait(1300);
    await a.shot('01-calarken.png');
    const s = await p.evaluate(async () => {
      const notes = new Set(); const hands = new Set(); const times = []; let last = performance.now(); let meter = 0; let x = [];
      const end = last + 6000;
      while (performance.now() < end) {
        await new Promise((r) => requestAnimationFrame(r));
        const n = performance.now(); times.push(n - last); last = n;
        notes.add(document.querySelector('#detail').textContent);
        hands.add(document.querySelector('#g-right').textContent); hands.add('sol ' + document.querySelector('#g-left').textContent);
        x.push(parseFloat(document.querySelector('#pitch-line').style.left));
        meter = Math.max(meter, Number(document.querySelector('#meter i').style.transform.replace(/[^\d.]/g, '')));
      }
      times.sort((q, w) => q - w);
      return { fps: 1000 / (times.reduce((q, w) => q + w) / times.length), p99: times[Math.floor(times.length * .99)], pitches: notes.size, meter, xMin: Math.min(...x), xMax: Math.max(...x), status: document.querySelector('#status').textContent, hands: [...hands] };
    });
    console.log(JSON.stringify(s));
    check('perde el ile kayıyor', s.pitches > 10 && s.xMax - s.xMin > 8);
    check('kullanıcının sağ eli sahnenin sağında', s.xMin > 50, `${s.xMin}..${s.xMax}`);
    check('açık el tanınıyor', s.hands.includes('açık') && s.hands.includes('sol açık'));
    // Çizilmiş yumruğu model el olarak tanımıyor; yumruk mantığı birim testlerinde, gerçeği kamerada denenir.
    check('ses üretiliyor', s.meter > 0.3, String(s.meter));
    const net = await p.evaluate(() => fetch('https://odml.pa.googleapis.com/v1/log', { method: 'POST', body: 'x' }).then(() => 'gitti', () => 'engellendi'));
    check('istatistik adresi engelli', net === 'engellendi');
    // Kayıt, dinleme ve dosyaya yazma
    const wav = join(outDir, 'deneme.wav');
    await a.app.evaluate(({ dialog }, path) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: path }); }, wav);
    await p.keyboard.press('r'); await wait(1500); await p.keyboard.press('r'); await wait(300);
    await p.click('#export'); await p.waitForFunction(() => document.querySelector('#take').textContent.includes('Kaydedildi'), null, { timeout: 5000 }).catch(() => 0);
    const size = existsSync(wav) ? statSync(wav).size : 0;
    check('kayıt WAV olarak yazılıyor', size > 200000, `${size} bayt`);
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '2']) { await p.keyboard.press(k); await wait(60); }
    check('sesler tuşla seçiliyor', await p.evaluate(() => document.querySelector('[data-id=strings]').getAttribute('aria-checked')) === 'true');
    // Büyü eşlemesi: sese bağlı satır sesi izler, pim ve Q tuşu elleri ayrı ayrı değiştirir.
    const bound = () => p.evaluate(() => document.querySelector('#spells .row span').textContent);
    const picks = () => p.evaluate(() => ['spellLeft', 'spellRight'].map((n) => document.querySelector(`input[name=${n}]:checked`).value).join());
    const first = await bound(); await p.keyboard.press('7'); const second = await bound();
    check('sese bağlı büyü sesle değişiyor', first.includes('Kırbacı') && second.includes('Ayna'), `${first} -> ${second}`);
    await p.click('input[name=spellRight][value=portal]'); await p.keyboard.press('q');
    check('her ele ayrı büyü seçiliyor', (await picks()) === 'mandala,portal', await picks());
    for (const s of ['mirror', 'whip', 'rings', 'astral', 'smoke']) { await p.click(`input[name=spellLeft][value=${s}]`); await wait(450); }
    check('büyüler hatasız çiziliyor', !a.logs.some((l) => /Shader Error|GL_INVALID|sahne:|pageerror/.test(l)));
    await wait(600); await a.shot('06-iki-buyu.png');
    // İşaretler: her simge etkisini dener, listeden seçilen etki bağlanır ve saklanır.
    await p.click('#tab-signs');
    const names = [];
    for (let i = 0; i < 12; i++) { await p.click(`#signs .row:nth-child(${i + 1}) button`); await wait(260); names.push(await p.evaluate(() => document.querySelector('#hint.cast')?.textContent)); if (i === 3) { await wait(900); await a.shot('07-isaretler.png'); } }
    check('on iki işaret on iki ayrı etki başlatıyor', new Set(names).size === 12 && names.every(Boolean), names.join(', '));
    await p.selectOption('#signs .row:nth-child(1) select', 'none'); await wait(1500); await p.click('#signs .row:nth-child(1) button'); await wait(100);
    check('kapatılan işaret etki başlatmıyor ve seçim saklanıyor', await p.evaluate(() => !document.querySelector('#hint.cast') && JSON.parse(localStorage.getItem('settings.v2')).casts.circle === 'none'));
    check('etkiler hatasız çiziliyor', !a.logs.some((l) => /Shader Error|GL_INVALID|sahne:|pageerror/.test(l)));
    await p.click('#tab-spells');
    const knob = await p.locator('[data-knobs*=cutoff] .knob').first().boundingBox();
    await p.mouse.move(knob.x + 20, knob.y + 20); await p.mouse.down(); await p.mouse.move(knob.x + 20, knob.y + 80, { steps: 4 }); await p.mouse.up();
    const cutoff = Number(await p.locator('[data-knobs*=cutoff] .knob').first().getAttribute('aria-valuenow'));
    check('düğme sürüklenince dönüyor', cutoff < 0.8 && cutoff > 0.4, String(cutoff));
    await p.keyboard.press('h'); await wait(500);
    await p.keyboard.press(' '); await wait(170);
    await a.shot('02-vurgu.png');
    await p.keyboard.press('h');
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
