/** Model içeride 192 ve 224 piksellik karelerle çalışır; büyük kareyi okumak boşa zaman. */
export const WORK_WIDTH = 480;
type Layout = readonly { offset: number; stride: number }[];

/** Kameranın ham YUV karesini doğrudan küçük RGBA kareye çevirir. Tuvalden geri okumak bunun on katı sürer. */
export function fromYuv(src: Uint8Array, layout: Layout, packed: boolean, width: number, height: number, full: boolean): ImageData {
  const w = WORK_WIDTH; const h = Math.round((w * height) / width / 2) * 2; const out = new Uint32Array(w * h);
  const [Y, U, V] = layout; const k = full ? 256 : 298; const base = full ? 0 : 16; const [ub, ug, vg, vr_] = full ? [454, 88, 183, 359] : [517, 100, 208, 409];
  const xs = Int32Array.from({ length: w }, (_, x) => Math.min(width - 2, Math.floor((x * width) / w)));
  const byte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(height - 2, Math.floor((y * height) / h)); const row = Y!.offset + sy * Y!.stride; const c = sy >> 1;
    const ur = U!.offset + c * U!.stride; const vr = packed ? ur + 1 : V!.offset + c * V!.stride;
    for (let x = 0; x < w; x++) {
      const s = xs[x]!; const i = row + s; const l = ((src[i]! + src[i + 1]! + src[i + Y!.stride]! + src[i + Y!.stride + 1]!) >> 2) - base;
      const at = packed ? s & ~1 : s >> 1; const u = src[ur + at]! - 128; const v = src[vr + at]! - 128; const g = l * k;
      out[y * w + x] = 0xff000000 | (byte((g + ub! * u) >> 8) << 16) | (byte((g - ug! * u - vg! * v) >> 8) << 8) | byte((g + vr_! * v) >> 8);
    }
  }
  return new ImageData(new Uint8ClampedArray(out.buffer), w, h);
}

/** Kareyi küçültür. Bilinmeyen biçimlerde tuval yoluna düşer. */
export class Shrinker {
  private buffer = new Uint8Array(0);
  private canvas = new OffscreenCanvas(WORK_WIDTH, 270);
  private pen = this.canvas.getContext('2d', { willReadFrequently: true })!;
  async read(frame: VideoFrame): Promise<ImageData> {
    const { format, displayWidth: w, displayHeight: h, visibleRect: r } = frame;
    if ((format === 'NV12' || format === 'I420') && r && r.width === w && r.height === h) try {
      const size = frame.allocationSize();
      if (this.buffer.length < size) this.buffer = new Uint8Array(size);
      return fromYuv(this.buffer, await frame.copyTo(this.buffer), format === 'NV12', w, h, frame.colorSpace.fullRange === true);
    } catch { /* tuvalden oku */ }
    const height = Math.round((WORK_WIDTH * h) / w / 2) * 2;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.pen.drawImage(frame, 0, 0, WORK_WIDTH, height);
    return this.pen.getImageData(0, 0, WORK_WIDTH, height);
  }
}
