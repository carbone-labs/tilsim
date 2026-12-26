import type { PlayConfig, TrackerEvent } from '../../shared/types';
import { pyramid } from './flow';
import type { FaceCommand, FaceEvent } from './face.worker';
import { Follower } from './follower';
import { Performer } from './gestures';
import { HandAssigner } from './hands';
import { Shrinker } from './pixels';
import { Mouth } from './mouth';
import type { ModelCommand, ModelEvent } from './model.worker';

export type TrackerCommand =
  | { type: 'init'; base: string; audio: MessagePort; delegate: 'GPU' | 'CPU' }
  | { type: 'frames'; stream: ReadableStream<VideoFrame> }
  | { type: 'config'; config: PlayConfig };

const scope = self as unknown as { postMessage(m: TrackerEvent): void; onmessage: ((e: MessageEvent<TrackerCommand>) => void) | null };
const fail = (e: unknown) => scope.postMessage({ type: 'error', message: e instanceof Error ? e.message : String(e) });

let audio: MessagePort | null = null;
let config: PlayConfig = { lowMidi: 48, octaves: 3, swap: false, root: 0, scale: 'chromatic', snap: 0 };
let generation = 0;
let follower = new Follower();
/** Modelin bir eli çözme süresi (parmak hareketlerinin gecikmesi). */
let modelMs = 0;
let ids = 0;

/** Her yuvanın kendi modeli var; iki el iki çekirdekte aynı anda çözülür. */
class Eye {
  private worker = new Worker(new URL('./model.worker.ts', import.meta.url), { type: 'module' });
  private busy = true; private looked = -10;
  readonly ready: Promise<'GPU' | 'CPU'>;
  constructor(private slot: 0 | 1, base: string, delegate: 'GPU' | 'CPU') {
    this.ready = new Promise((resolve, reject) => {
      this.worker.onerror = (e) => { reject(new Error(e.message)); fail(new Error(e.message)); };
      this.worker.onmessage = ({ data }: MessageEvent<ModelEvent>) => {
        this.busy = false;
        if (data.type === 'ready') resolve(data.delegate);
        else if (data.type === 'error') { reject(new Error(data.message)); fail(new Error(data.message)); }
        else { if (data.hand) modelMs += 0.15 * (data.ms - modelMs); follower.result(this.slot, data.id, data.hand); }
      };
    });
    this.send({ type: 'init', base, delegate });
  }
  private send(c: ModelCommand, transfer: Transferable[] = []) { this.worker.postMessage(c, transfer); }
  look(id: number, image: ImageData, seconds: number): void {
    const mine = follower.has(this.slot); const other = follower.has(this.slot ? 0 : 1);
    // Bir el varken ikincisini aramak seyrek yapılır, hiç el yokken yalnızca birinci model arar: işlemci boşa ısınmaz.
    const pause = mine ? 0 : other ? 0.16 : this.slot ? Infinity : 0.05;
    if (this.busy || seconds - this.looked < pause) return;
    this.busy = true; this.looked = seconds;
    const { width: w, height: h } = image; const pixels = image.data.slice();
    const b = follower.block(this.slot);
    if (b) {
      const clamp = (v: number, max: number) => Math.min(max, Math.max(0, Math.round(v)));
      const x0 = clamp(b.x0 * w, w); const x1 = clamp(b.x1 * w, w); const words = new Uint32Array(pixels.buffer);
      for (let y = clamp(b.y0 * h, h); y < clamp(b.y1 * h, h); y++) words.fill(0xff5a5a5a, y * w + x0, y * w + x1);
    }
    this.send({ type: 'look', id, width: w, height: h, pixels: pixels.buffer }, [pixels.buffer]);
  }
}
/** Yüz modeli yalnızca ağızla çizim seçiliyken yüklenir ve bakar. Bozulursa çalma sürer. */
class Face {
  readonly mouth = new Mouth();
  private worker: Worker | null = null; private busy = true; private looked = -10; private broken = false;
  constructor(private base: string) {}
  private send(c: FaceCommand, transfer: Transferable[] = []) { this.worker!.postMessage(c, transfer); }
  look(image: ImageData, seconds: number): void {
    if (config.draw === 'finger' || this.broken) return;
    if (!this.worker) {
      this.worker = new Worker(new URL('./face.worker.ts', import.meta.url), { type: 'module' });
      const stop = (m: string) => { this.broken = true; this.mouth.open = false; console.error('yüz takibi:', m); };
      this.worker.onerror = (e) => stop(e.message);
      this.worker.onmessage = ({ data }: MessageEvent<FaceEvent>) => { this.busy = false; if (data.type === 'mouth') this.mouth.next(data.amount, data.at, config.mouth ?? 0.28); else if (data.type === 'error') stop(data.message); };
      this.send({ type: 'init', base: this.base });
    }
    if (this.busy || seconds - this.looked < 0.06) return;
    this.busy = true; this.looked = seconds; const pixels = image.data.slice();
    this.send({ type: 'look', at: seconds, width: image.width, height: image.height, pixels: pixels.buffer }, [pixels.buffer]);
  }
  get report() { return config.draw === 'finger' ? null : { open: this.mouth.open, seen: this.mouth.seen, amount: this.mouth.amount }; }
}
let face: Face;
let begin!: (e: Eye[]) => void;
const eyes = new Promise<Eye[]>((r) => (begin = r));

async function run(stream: ReadableStream<VideoFrame>): Promise<void> {
  const mine = ++generation;
  const looking = await eyes;
  const reader = stream.getReader();
  const assigner = new HandAssigner();
  const performer = new Performer();
  const shrinker = new Shrinker();
  follower = new Follower();
  let fps = 0;
  let previous = 0;
  while (mine === generation) {
    const { value: frame, done } = await reader.read();
    if (done || !frame) break;
    const start = performance.now();
    const seconds = start / 1000;
    const id = ++ids;
    let image: ImageData;
    const aspect = frame.displayWidth / frame.displayHeight;
    try { image = await shrinker.read(frame); } finally { frame.close(); }
    follower.frame(id, seconds, pyramid(image.data, image.width, image.height));
    for (const e of looking) e.look(id, image, seconds);
    face.look(image, seconds);
    const { hands, control, casts, strokes, missed } = performer.next(assigner.assign(follower.hands, seconds, config.swap), config, seconds, aspect, face.mouth);
    audio?.postMessage(control); // Arayüz iş parçacığına uğramadan doğrudan sese.
    if (previous) fps += 0.1 * (1000 / Math.max(1, start - previous) - fps);
    previous = start;
    scope.postMessage({ type: 'frame', hands, control, casts, strokes, missed, mouth: face.report, stepMs: performance.now() - start, modelMs, fps });
  }
  await reader.cancel().catch(() => undefined);
}

async function init(base: string, delegate: 'GPU' | 'CPU'): Promise<void> {
  face = new Face(base);
  const pair = [new Eye(0, base, delegate), new Eye(1, base, delegate)];
  const [first] = await Promise.all(pair.map((e) => e.ready));
  begin(pair);
  scope.postMessage({ type: 'ready', delegate: first! });
}

scope.onmessage = ({ data }) => {
  if (data.type === 'init') {
    audio = data.audio;
    init(data.base, data.delegate).catch(fail);
  } else if (data.type === 'config') {
    config = data.config;
  } else {
    run(data.stream).catch(fail);
  }
};
