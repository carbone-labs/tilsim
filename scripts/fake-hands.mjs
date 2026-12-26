// Gerçek kamera açmadan uçtan uca deneme için çizilmiş iki elli sahte kamera videosu (Y4M) üretir.
// Kullanım: node scripts/fake-hands.mjs <çıktı.y4m> [yuz]   (yuz: çizilmiş yüz ağzını açar, sol açık avuç o sırada çember çizer)
import { createWriteStream } from 'node:fs';
const W = 640, H = 360, FRAMES = 150, S = 170;
// Kullanıcının sağ eli, avuç kameraya dönük, ham (aynasız) görüntüde: başparmak sağa bakar.
const bones = [
  [[-.17, .28], [-.19, -.03], .1, .095], [[-.07, .3], [-.065, -.06], .11, .1], [[.04, .3], [.06, -.05], .11, .1], [[.1, .3], [.17, -.01], .1, .095], [[0, .3], [0, .75], .13, .135],
  [[-.2, -.04], [-.27, -.24], .055, .048], [[-.27, -.24], [-.3, -.37], .048, .04],
  [[-.075, -.08], [-.1, -.35], .06, .052], [[-.1, -.35], [-.11, -.52], .052, .042],
  [[.055, -.08], [.055, -.39], .062, .054], [[.055, -.39], [.055, -.57], .054, .043],
  [[.17, -.03], [.21, -.3], .06, .052], [[.21, -.3], [.23, -.46], .052, .042],
  [[.13, .25], [.31, .1], .085, .066], [[.31, .1], [.42, -.06], .062, .048],
];
// Parmaklar kapanırken uçlar avucun üstüne kıvrılır, başparmak üstlerine gelir.
function curled(k) {
  const mix = (a, b) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  return bones.map(([a, b, r0, r1], i) => {
    if (i < 5) return [a, b, r0, r1];
    if (i >= 13) return [mix(a, i === 13 ? [.13, .22] : [.2, .1]), mix(b, i === 13 ? [.2, .1] : [-.02, .07]), r0, r1];
    const x = [-.19, -.065, .06, .16][(i - 5) >> 1], top = (i - 5) % 2 === 0;
    return [mix(a, top ? [x, -.04] : [x, -.1]), mix(b, top ? [x, -.1] : [x, .06]), r0 + .012 * k, r1 + .014 * k];
  });
}
function sprite(flip, curl) {
  const shape = curled(curl);
  const w = 190, h = 240, px = new Float32Array(w * h * 4), z = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = ((x - w / 2) / S) * flip, v = (y - 110) / S;
    let k = 0;
    for (const [a, b, r0, r1] of shape) {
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
const CURLS = [0, .5, 1], right = CURLS.map((c) => sprite(1, c)), left = CURLS.map((c) => sprite(-1, c));
// 0-79 açık, 80-109 sağ yumruk, 110-129 iki yumruk, sonra ikisi birden açılır.
const step = (f, on, off) => f < on || f >= off ? 0 : f === on || f === off - 1 ? 1 : 2;
const FACE = process.argv[3] === 'yuz';
/** Yüz modelinin tanıyabildiği kadar ayrıntılı çizim: kafa, saç, göz, burun ve açılan ağız. */
function face(gap) {
  const cx = 320, cy = 150, blob = (x, y, rx, ry) => 1 - Math.hypot(x / rx, y / ry);
  for (let y = 20; y < 330; y++) for (let x = 200; x < 440; x++) {
    const u = x - cx, v = y - cy; let c = null;
    if (v > 60 && Math.abs(u) < 34 && v < 130) c = [150, 108, 88];
    if (v > 105 && blob(u, v - 190, 118, 86) > 0) c = [58, 70, 92];
    if (blob(u, v + 14, 66, 84) > 0) c = [48, 34, 28];
    const h = blob(u, v, 58, 80);
    if (h > 0 && v > -52 + Math.abs(u) * .12) { const s = .62 + .38 * Math.sqrt(Math.min(1, h * 2)) - u * .0012; c = [226 * s, 172 * s, 146 * s]; }
    for (const e of [-1, 1]) {
      const a = u - e * 23, b = v + 12;
      if (Math.abs(a) < 13 && Math.abs(b + 13 + a * a * .02) < 2.6) c = [60, 42, 34];
      if (blob(a, b, 11, 5.5) > 0) c = blob(a, b, 4.6, 5) > 0 ? [28, 20, 18] : [238, 234, 228];
      else if (blob(a, b, 13, 8) > 0) c = [160, 112, 94];
      if (blob(u - e * 6, v - 22, 4, 2.6) > 0) c = [110, 68, 58];
    }
    if (Math.abs(u) < 4 && v > -8 && v < 20 && u > 0) c = [180, 132, 110];
    const m = v - 43 - gap / 2;
    if (blob(u, m, 23, 7 + gap / 2) > 0) c = [172, 78, 76];
    if (gap > 1 && blob(u, m, 17, gap / 2 + 1) > 0) c = [46, 16, 18]; else if (gap <= 1 && Math.abs(m) < 1 && Math.abs(u) < 20) c = [92, 38, 40];
    if (c) rgb.set(c, (y * W + x) * 3);
  }
}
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
  if (FACE) {
    const k = Math.min(1, Math.max(0, (f - 38) / 62)) * 2 * Math.PI;
    face(f >= 28 && f < 112 ? 22 : 0);
    put(right[0], .16, .6); put(left[0], .78 + .1 * Math.sin(k), .55 - .16 * Math.cos(k));
  } else {
  put(right[step(f, 80, 130)], .27 + .09 * Math.sin(a), .5);
  put(left[step(f, 110, 130)], .75, .5 + .1 * Math.sin(a));
  }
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
