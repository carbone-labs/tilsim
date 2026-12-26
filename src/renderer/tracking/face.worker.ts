import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { openness } from './mouth';

export type FaceCommand = { type: 'init'; base: string } | { type: 'look'; at: number; width: number; height: number; pixels: ArrayBuffer };
/** Yüzden dışarı yalnızca tek sayı çıkar: ağzın açıklığı. */
export type FaceEvent = { type: 'ready' } | { type: 'mouth'; at: number; amount: number | null } | { type: 'error'; message: string };
const scope = self as unknown as { postMessage(m: FaceEvent): void; onmessage: ((e: MessageEvent<FaceCommand>) => void) | null };
let model: FaceLandmarker; let stamp = 0;
async function init(base: string): Promise<void> {
  const fileset = await FilesetResolver.forVisionTasks(new URL('wasm', base).href, true);
  model = await FaceLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: new URL('models/face_landmarker.task', base).href, delegate: 'CPU' }, canvas: new OffscreenCanvas(1, 1), runningMode: 'VIDEO', numFaces: 1 });
  model.detectForVideo(new ImageData(480, 270), (stamp = 1));
  scope.postMessage({ type: 'ready' });
}
const fail = (e: unknown) => scope.postMessage({ type: 'error', message: e instanceof Error ? e.message : String(e) });
scope.onmessage = ({ data }) => {
  if (data.type === 'init') return void init(data.base).catch(fail);
  try {
    stamp = Math.max(stamp + 1, performance.now());
    const lm = model.detectForVideo(new ImageData(new Uint8ClampedArray(data.pixels), data.width, data.height), stamp).faceLandmarks[0];
    scope.postMessage({ type: 'mouth', at: data.at, amount: lm ? openness(lm, data.width / data.height) : null });
  } catch (e) { fail(e); }
};
