// Takip süresini GPU ve CPU için, sahne çizimi açıkken ölçer. Kullanım: node scripts/bench-tracking.mjs <video.y4m>
import { _electron } from 'playwright-core';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// İşlemci ısınınca yavaşlar; her ölçümün başında ve sonunda sabit bir işin süresi yazılır ki sonuçlar karşılaştırılabilsin.
const spin = () => { const t = performance.now(); let x = 0; for (let i = 0; i < 3e7; i++) x += Math.sqrt(i); return Math.round(performance.now() - t) + (x < 0 ? 1 : 0); };
const speed = () => { spin(); return Math.min(spin(), spin()); };
for (const spec of (process.argv[3] ?? 'GPU,CPU').split(',')) {
  const [delegate, quality = 'medium', spell = 'mandala'] = spec.split(':');
  await new Promise((r) => setTimeout(r, 9000));
  const before = speed();
  const dir = mkdtempSync(join(tmpdir(), 'airpiano-'));
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${dir}`, '--offscreen-test', '--mute-audio', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${process.argv[2]}`] });
  const p = await app.firstWindow();
  await p.evaluate(([d, q, s]) => { localStorage.setItem('delegate', d); localStorage.setItem('settings.v2', JSON.stringify(q === 'off' ? { spellLeft: 'off', spellRight: 'off' } : { quality: q, spellLeft: s, spellRight: s })); }, [delegate, quality, spell]);
  await p.reload();
  await p.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 25000 });
  await new Promise((r) => setTimeout(r, 1500));
  const r = await p.evaluate(async () => {
    const s = []; let n = 0; const t0 = performance.now();
    while (performance.now() - t0 < 5000) { await new Promise((q) => requestAnimationFrame(q)); n++; s.push(document.querySelector('#status').textContent); }
    const gl = document.createElement('canvas').getContext('webgl2'); const e = gl.getExtension('WEBGL_debug_renderer_info');
    const ms = s.map((x) => Number(x.match(/(\d+) ms/)?.[1])).filter(Boolean).sort((a, b) => a - b);
    return { delegate: document.body.dataset.delegate, cizimFps: Math.round(n / 5), takipMsMedyan: ms[ms.length >> 1], p95: ms[Math.floor(ms.length * .95)], son: s.at(-1), gpu: gl.getParameter(e.UNMASKED_RENDERER_WEBGL), cekirdek: navigator.hardwareConcurrency };
  });
  console.log(JSON.stringify({ spell, quality, ...r, sabitIsOnce: before, sabitIsSonra: speed() }));
  await app.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
