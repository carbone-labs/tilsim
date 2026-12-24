/** 16 bit stereo PCM parçalarını WAV dosyasına çevirir. */
export function encodeWav(chunks: Int16Array[], rate: number): Uint8Array<ArrayBuffer> {
  const bytes = chunks.reduce((s, c) => s + c.byteLength, 0);
  const out = new Uint8Array(44 + bytes);
  const v = new DataView(out.buffer);
  const text = (at: number, s: string) => [...s].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  text(36, 'data'); v.setUint32(40, bytes, true);
  let at = 44;
  for (const c of chunks) { out.set(new Uint8Array(c.buffer, c.byteOffset, c.byteLength), at); at += c.byteLength; }
  return out;
}
