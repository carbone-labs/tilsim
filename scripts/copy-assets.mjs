// MediaPipe'ın çalışma dosyalarını paketten kopyalar; uygulama bunları hiçbir zaman internetten almaz.
import { copyFileSync, mkdirSync } from 'node:fs';
const src = 'node_modules/@mediapipe/tasks-vision/wasm/';
mkdirSync('public/wasm', { recursive: true });
for (const f of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) copyFileSync(src + f, 'public/wasm/' + f);
