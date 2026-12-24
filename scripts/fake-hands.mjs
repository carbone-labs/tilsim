// Gerçek kamera açmadan uçtan uca deneme için çizilmiş iki elli sahte kamera videosu (Y4M) üretir.
// Kullanım: node scripts/fake-hands.mjs <çıktı.y4m>
import { createWriteStream } from 'node:fs';
const W = 640, H = 360, FRAMES = 90, S = 170;
// Kullanıcının sağ eli, avuç kameraya dönük, ham (aynasız) görüntüde: başparmak sağa bakar.
const bones = [
  [[-.17, .28], [-.19, -.03], .1, .095], [[-.07, .3], [-.065, -.06], .11, .1], [[.04, .3], [.06, -.05], .11, .1], [[.1, .3], [.17, -.01], .1, .095], [[0, .3], [0, .75], .13, .135],
  [[-.2, -.04], [-.27, -.24], .055, .048], [[-.27, -.24], [-.3, -.37], .048, .04],
  [[-.075, -.08], [-.1, -.35], .06, .052], [[-.1, -.35], [-.11, -.52], .052, .042],
  [[.055, -.08], [.055, -.39], .062, .054], [[.055, -.39], [.055, -.57], .054, .043],
  [[.17, -.03], [.21, -.3], .06, .052], [[.21, -.3], [.23, -.46], .052, .042],
  [[.13, .25], [.31, .1], .085, .066], [[.31, .1], [.42, -.06], .062, .048],
];
function sprite(flip) {
  const w = 190, h = 240, px = new Float32Array(w * h * 4), z = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = ((x - w / 2) / S) * flip, v = (y - 110) / S;
    let k = 0;
    for (const [a, b, r0, r1] of bones) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const t = Math.min(1, Math.max(0, ((u - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy)));
      const d = Math.hypot(u - a[0] - t * dx, v - a[1] - t * dy), r = r0 + (r1 - r0) * t;
      if (d < r) k = Math.max(k, Math.sqrt(r * r - d * d));
    }
    z[y * w + x] = k;
  }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (!z[i]) continue;
    const nx = -(z[i + 1] - z[i - 1]) * S / 2, ny = -(z[i + w] - z[i - w]) * S / 2, l = Math.hypot(nx, ny, 1);
    const s = 0.5 + 0.5 * Math.max(0, (nx * -.35 + ny * -.5 + .8) / l);
    px.set([222 * s, 168 * s, 140 * s, 1], i * 4);
  }
  return { w, h, px };
}
const right = sprite(1), left = sprite(-1);
const out = createWriteStream(process.argv[2]);
out.write(`YUV4MPEG2 W${W} H${H} F30:1 Ip A1:1 C420jpeg\n`);
const rgb = new Float32Array(W * H * 3);
const put = (s, cx, cy) => {
  const ox = Math.round(cx * W - s.w / 2), oy = Math.round(cy * H - 125);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const X = ox + x, Y = oy + y, i = (y * s.w + x) * 4;
    if (s.px[i + 3] && X >= 0 && X < W && Y >= 0 && Y < H) rgb.set(s.px.subarray(i, i + 3), (Y * W + X) * 3);
  }
};
for (let f = 0; f < FRAMES; f++) {
  const a = (f / FRAMES) * 2 * Math.PI;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const g = 74 + 40 * (1 - y / H) + 18 * Math.sin(x / 90) + (Math.abs(x - 320) < 62 && y > 90 ? -34 : 0);
    rgb.set([g, g * 1.02, g * .98], (y * W + x) * 3);
  }
  put(right, .27 + .09 * Math.sin(a), .5);
  put(left, .75, .5 + .1 * Math.sin(a));
  const yuv = Buffer.alloc((W * H * 3) / 2);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3, [r, g, b] = [rgb[i], rgb[i + 1], rgb[i + 2]];
    yuv[y * W + x] = .299 * r + .587 * g + .114 * b;
    if (!(y & 1) && !(x & 1)) {
      const c = W * H + (y >> 1) * (W >> 1) + (x >> 1);
      yuv[c] = 128 - .169 * r - .331 * g + .5 * b;
      yuv[c + (W * H) / 4] = 128 + .5 * r - .419 * g - .081 * b;
    }
  }
  out.write('FRAME\n'); out.write(yuv);
}
out.end();
