// Büyüyü kamera ve takip olmadan, sabit adımlarla ilerletip incelemek için. Kurulum paketine girmez.
import { CanvasTexture } from 'three';
import { Stage } from '../src/renderer/stage/stage';
import { type SignId, trace } from '../src/shared/casts';
import type { HandState } from '../src/shared/types';
import { ASPECT, pose, type Pose } from '../tests/helpers';

const W = 1280; const H = 720;
const room = document.createElement('canvas'); room.width = W; room.height = H;
const g = room.getContext('2d')!;
const video = document.createElement('video'); video.muted = true;
type Hand = Pose & { side: 'left' | 'right'; shape?: HandState['shape']; tiltZ?: number; pinchAmount?: number };
function make(h: Hand): HandState {
  const p = pose(h.side, h);
  const cx = p.palm.x; const c = Math.cos(h.tiltZ ?? 0); const s = Math.sin(h.tiltZ ?? 0);
  const landmarks = p.landmarks.map((q) => ({ x: cx + (q.x - cx) * c, y: q.y, z: (q.x - cx) * s }));
  return { ...p, landmarks, shape: h.shape ?? 'open', open: 1, pinch: h.pinchAmount ?? 0, tilt: 0 };
}
function draw(hands: HandState[]) {
  const b = g.createLinearGradient(0, 0, W, H); b.addColorStop(0, '#8d8a80'); b.addColorStop(1, '#3f4246'); g.fillStyle = b; g.fillRect(0, 0, W, H);
  g.fillStyle = '#30343c'; g.beginPath(); g.ellipse(W / 2, H * 1.06, 300, 330, 0, 0, 7); g.fill();
  g.fillStyle = '#b98a70'; g.beginPath(); g.ellipse(W / 2, H * 0.4, 88, 118, 0, 0, 7); g.fill();
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const h of hands) {
    const P = h.landmarks.map((p) => [(1 - p.x) * W, p.y * H] as const);
    const size = Math.hypot(P[0]![0] - P[9]![0], P[0]![1] - P[9]![1]);
    for (const [col, k] of [['#8f6450', 1.12], ['#c99a80', 0.86]] as const) {
      g.strokeStyle = g.fillStyle = col;
      g.lineWidth = size * 0.3 * k;
      g.beginPath(); for (const i of [0, 5, 9, 13, 17]) g.lineTo(...P[i]!); g.closePath(); g.stroke(); g.fill();
      for (const f of [[0, 1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]]) { g.lineWidth = size * 0.23 * k; g.beginPath(); for (const i of f) g.lineTo(...P[i]!); g.stroke(); }
      g.lineWidth = size * 0.55 * k; g.beginPath(); g.moveTo(...P[0]!); g.lineTo(P[0]![0], P[0]![1] + size * 2); g.stroke();
    }
  }
}
let texture: CanvasTexture;
let now = 1; let stage: Stage;
Object.assign(window, {
  async start() {
    draw([]);
    video.srcObject = room.captureStream(30);
    await video.play();
    stage = new Stage(document.querySelector('#v')!, video);
    stage.settings = { left: 'mandala', right: 'mandala', size: 0.5, power: 0.6, sparks: 0.55, light: 0.55, quality: 'medium' };
    stage.attach();
    const view = stage as unknown as Record<'composite' | 'veil', { uniforms: { map: { value: unknown } } }>;
    texture = new CanvasTexture(room);
    view.composite.uniforms.map.value = view.veil.uniforms.map.value = texture;
    for (let i = 0; i < 60; i++) stage.render((now += 1 / 60), true, { pitch: 0.5, level: 0.6, energy: 0.3, note: 60 }, 0);
    return ASPECT;
  },
  set(o: Partial<Stage['settings']>) { Object.assign(stage.settings, o); stage.build(); },
  /** Etki, elde olan büyülerle birlikte; strokes verilirse çizim sürüyor demektir. */
  cast(id: Parameters<Stage['cast']>[0], at: Parameters<Stage['cast']>[1]) { stage.cast(id, at); },
  ink(sign: SignId, k: number, x: number, y: number, size: number) { const p = trace(sign); stage.setStrokes({ left: p.slice(0, Math.floor(p.length * k)).map(([u, v]) => [x + (u * size) / ASPECT, y + v * size]) }); },
  path(sign: SignId, x: number, y: number, size: number) { stage.setStrokes({}); return { left: trace(sign).map(([u, v]) => [x + (u * size) / ASPECT, y + v * size]) }; },
  /** Eller iki konum arasında kayar: hareketle beliren büyüler için. */
  async sweep(seconds: number, from: Hand[], to: Hand[], level = 0.6) {
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i++) {
      const k = i / n; const states = from.map((h, j) => make({ ...h, x: h.x! + (to[j]!.x! - h.x!) * k, y: h.y! + (to[j]!.y! - h.y!) * k }));
      if (i % 3 === 0) { stage.setHands(states, now); }
      if (i === n - 1) { draw(states); texture.needsUpdate = true; }
      stage.render((now += 1 / 60), true, { pitch: 0.5, level, energy: level * 0.6, note: 60 }, 0);
    }
  },
  async step(seconds: number, hands: Hand[], o: { note?: number; level?: number; burst?: boolean; chord?: number } = {}) {
    const states = hands.map(make);
    draw(states);
    texture.needsUpdate = true;
    if (o.burst) stage.burst();
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i++) {
      if (i % 3 === 0) stage.setHands(states, now);
      stage.render((now += 1 / 60), true, { pitch: ((o.note ?? 60) - 48) / 24, level: o.level ?? 0.6, energy: (o.level ?? 0.6) * 0.6, note: o.note ?? 60 }, o.chord ?? 0);
    }
  },
});
