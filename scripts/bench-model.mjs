import { _electron } from 'playwright-core';
import { readFileSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const b = readFileSync(process.argv[2]); const at = b.indexOf('FRAME\n') + 6, W = 640, H = 360;
const make = (one) => { const px = []; for (let y = 0; y < 270; y++) for (let x = 0; x < 480; x++) { const X = Math.min(one ? 300 : 639, x * 4 / 3 | 0), Y = y * 4 / 3 | 0; const l = b[at + Y * W + X], c = at + W * H + (Y >> 1) * 320 + (X >> 1), u = b[c] - 128, v = b[c + 57600] - 128; px.push(l + 1.402 * v, l - .344 * u - .714 * v, l + 1.772 * u, 255); } return px; };
const app = await _electron.launch({ args: ['.', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tilsim-'))}`, '--offscreen-test', '--mute-audio', '--use-fake-device-for-media-stream=device-count=0'] });
const p = await app.firstWindow(); await p.waitForSelector('body[data-delegate]');
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].loadURL('app://tilsim/lab/speed.html')); await p.waitForFunction(() => window.bench);
for (const c of process.argv[3].split(',')) { const [d, hands, count, one] = c.split(':'); await new Promise((r) => setTimeout(r, 2500)); console.log(c, JSON.stringify(await p.evaluate((a) => window.bench(...a), [make(one), 480, 270, d, +hands, +count]))); }
await app.close();
