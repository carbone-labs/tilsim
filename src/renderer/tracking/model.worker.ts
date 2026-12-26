import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { RawHand } from './hands';

export type ModelCommand = { type: 'init'; base: string; delegate: 'GPU' | 'CPU' } | { type: 'look'; id: number; width: number; height: number; pixels: ArrayBuffer };
export type ModelEvent = { type: 'ready'; delegate: 'GPU' | 'CPU' } | { type: 'seen'; id: number; hand: RawHand | null; ms: number } | { type: 'error'; message: string };
const scope = self as unknown as { postMessage(m: ModelEvent): void; onmessage: ((e: MessageEvent<ModelCommand>) => void) | null };

let model: HandLandmarker;
let stamp = 0;
/** Tek el arayan model: eli bulduktan sonra pahalı avuç aramasını atlar, yalnızca parmakları çözer. */
async function init(base: string, delegate: 'GPU' | 'CPU'): Promise<void> {
  const fileset = await FilesetResolver.forVisionTasks(new URL('wasm', base).href, true);
  const create = (d: 'GPU' | 'CPU') => HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: new URL('models/hand_landmarker.task', base).href, delegate: d },
    canvas: new OffscreenCanvas(1, 1), runningMode: 'VIDEO', numHands: 1,
    minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.5,
  });
  try { model = await create(delegate); } catch { delegate = 'CPU'; model = await create('CPU'); }
  model.detectForVideo(new ImageData(480, 270), (stamp = 1)); // İlk çalıştırma yavaştır; çalarken değil şimdi olsun.
  scope.postMessage({ type: 'ready', delegate });
}
const fail = (e: unknown) => scope.postMessage({ type: 'error', message: e instanceof Error ? e.message : String(e) });
scope.onmessage = ({ data }) => {
  if (data.type === 'init') return void init(data.base, data.delegate).catch(fail);
  try {
    const start = performance.now();
    stamp = Math.max(stamp + 1, start);
    const r = model.detectForVideo(new ImageData(new Uint8ClampedArray(data.pixels), data.width, data.height), stamp);
    const c = r.handedness[0]?.[0];
    scope.postMessage({ type: 'seen', id: data.id, ms: performance.now() - start, hand: r.landmarks[0] ? { landmarks: r.landmarks[0], label: c?.categoryName === 'Left' ? 'Left' : 'Right', score: c?.score ?? 0 } : null });
  } catch (e) { fail(e); }
};
