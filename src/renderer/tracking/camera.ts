export type CameraProblem = 'none' | 'denied' | 'busy';

export function classify(error: unknown): CameraProblem {
  const name = error instanceof Error || error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'none';
  return 'busy';
}

export async function openCamera(deviceId: string): Promise<MediaStream> {
  const base: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
  try {
    return await navigator.mediaDevices.getUserMedia({ video: deviceId ? { ...base, deviceId: { exact: deviceId } } : base });
  } catch (e) {
    // Seçili kamera sökülmüşse başka bir kamerayla devam et.
    if (deviceId && e instanceof DOMException && (e.name === 'OverconstrainedError' || e.name === 'NotFoundError')) return openCamera('');
    throw e;
  }
}

/** Kareler arayüz iş parçacığına uğramadan worker'a akar; geride kalınırsa eski kare atılır. */
export function frameStream(track: MediaStreamTrack): ReadableStream<VideoFrame> {
  const Processor = (globalThis as unknown as { MediaStreamTrackProcessor: new (o: { track: MediaStreamTrack; maxBufferSize: number }) => { readable: ReadableStream<VideoFrame> } }).MediaStreamTrackProcessor;
  return new Processor({ track, maxBufferSize: 1 }).readable;
}
