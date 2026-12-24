import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { PlayRange, TrackerEvent } from '../../shared/types';
import { ClassicMapper, HandAssigner } from './hands';

export type TrackerCommand =
  | { type: 'init'; base: string; audio: MessagePort; delegate: 'GPU' | 'CPU' }
  | { type: 'frames'; stream: ReadableStream<VideoFrame> }
  | { type: 'config'; range: PlayRange; swap: boolean };

const scope = self as unknown as { postMessage(m: TrackerEvent): void; onmessage: ((e: MessageEvent<TrackerCommand>) => void) | null };

let audio: MessagePort | null = null;
let range: PlayRange = { lowMidi: 48, octaves: 3 };
let swap = false;
let generation = 0;
let resolveModel!: (m: HandLandmarker) => void;
const model = new Promise<HandLandmarker>((r) => (resolveModel = r));

/** Model içeride 192 ve 224 piksellik karelerle çalışır; tam çözünürlüğü ekran kartından geri okumak boşa zaman. */
const WORK_WIDTH = 480;
const small = new OffscreenCanvas(WORK_WIDTH, 270);
const pen = small.getContext('2d', { willReadFrequently: true })!;
function shrink(frame: VideoFrame): ImageData {
  const h = Math.round((WORK_WIDTH * frame.displayHeight) / frame.displayWidth);
  if (small.height !== h) small.height = h;
  pen.drawImage(frame, 0, 0, WORK_WIDTH, h);
  return pen.getImageData(0, 0, WORK_WIDTH, h);
}

async function init(base: string, delegate: 'GPU' | 'CPU'): Promise<void> {
  const fileset = await FilesetResolver.forVisionTasks(new URL('wasm', base).href, true);
  const create = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: new URL('models/hand_landmarker.task', base).href, delegate },
      canvas: new OffscreenCanvas(1, 1),
      runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.5,
    });
  let lm: HandLandmarker;
  try {
    lm = await create(delegate);
  } catch {
    delegate = 'CPU';
    lm = await create('CPU');
  }
  resolveModel(lm);
  scope.postMessage({ type: 'ready', delegate });
}

async function run(stream: ReadableStream<VideoFrame>): Promise<void> {
  const mine = ++generation;
  const lm = await model;
  const reader = stream.getReader();
  const assigner = new HandAssigner();
  const mapper = new ClassicMapper();
  let lastTs = 0;
  let fps = 0;
  let previous = 0;
  while (mine === generation) {
    const { value: frame, done } = await reader.read();
    if (done || !frame) break;
    const start = performance.now();
    const ts = Math.max(lastTs + 1, start);
    lastTs = ts;
    let result;
    try {
      result = lm.detectForVideo(shrink(frame), ts);
    } finally {
      frame.close();
    }
    const seconds = start / 1000;
    const raw = result.landmarks.map((landmarks, i) => {
      const c = result.handedness[i]?.[0];
      return { landmarks, label: c?.categoryName === 'Left' ? ('Left' as const) : ('Right' as const), score: c?.score ?? 0 };
    });
    const hands = assigner.assign(raw, seconds, swap);
    const control = mapper.next(hands, range, seconds);
    audio?.postMessage(control); // Arayüz iş parçacığına uğramadan doğrudan sese.
    if (previous) fps += 0.1 * (1000 / Math.max(1, start - previous) - fps);
    previous = start;
    scope.postMessage({ type: 'frame', hands, control, inferMs: performance.now() - start, fps });
  }
  await reader.cancel().catch(() => undefined);
}

const fail = (e: unknown) => scope.postMessage({ type: 'error', message: e instanceof Error ? e.message : String(e) });

scope.onmessage = ({ data }) => {
  if (data.type === 'init') {
    audio = data.audio;
    init(data.base, data.delegate).catch(fail);
  } else if (data.type === 'config') {
    range = data.range;
    swap = data.swap;
  } else {
    run(data.stream).catch(fail);
  }
};
