(window as any).bench = async (px: number[], w: number, h: number, delegate: string, hands: number, count: number) => {
  const img = new ImageData(new Uint8ClampedArray(px), w, h);
  const ws = Array.from({ length: count }, () => new Worker(new URL('./speed.worker.ts', import.meta.url), { type: 'module' }));
  const once = (k: Worker, m: unknown) => new Promise<any>((r, j) => { k.onmessage = (e) => r(e.data); k.onerror = (e) => j(e.message); k.postMessage(m); });
  for (const k of ws) await once(k, { init: 1, img, delegate, hands });
  const r = await Promise.all(ws.map((k) => once(k, {}))); ws.forEach((k) => k.terminate()); return r;
};
