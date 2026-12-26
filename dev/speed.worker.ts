import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
let lm: HandLandmarker; let img: ImageData; let ts = 1;
onmessage = async ({ data }) => {
  if (data.init) {
    const f = await FilesetResolver.forVisionTasks('app://airpiano/wasm', true);
    lm = await HandLandmarker.createFromOptions(f, { baseOptions: { modelAssetPath: 'app://airpiano/models/hand_landmarker.task', delegate: data.delegate }, canvas: new OffscreenCanvas(1, 1), runningMode: 'VIDEO', numHands: data.hands, minHandDetectionConfidence: .55, minHandPresenceConfidence: .55, minTrackingConfidence: .5 });
    img = data.img; for (let i = 0; i < 6; i++) lm.detectForVideo(img, (ts += 33)); postMessage(1); return;
  }
  const t: number[] = []; let n = 0; const end = performance.now() + 3500;
  while (performance.now() < end) { const a = performance.now(); n = lm.detectForVideo(img, (ts += 33)).landmarks.length; t.push(performance.now() - a); }
  t.sort((a, b) => a - b); postMessage({ n, med: +t[t.length >> 1]!.toFixed(1), p95: +t[Math.floor(t.length * .95)]!.toFixed(1), fps: +(t.length / 3.5).toFixed(1) });
};
