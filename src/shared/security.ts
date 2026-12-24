/** Uygulamanın tek içerik güvenlik ilkesi. connect-src yalnızca pakete izin verir:
 *  MediaPipe'ın odml.pa.googleapis.com adresine kullanım istatistiği göndermesi burada durur. */
export const CSP = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "connect-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const LOCAL_SCHEMES = new Set(['app:', 'blob:', 'data:', 'devtools:']);

/** İkinci kat: CSP bir gün gevşese bile ağa çıkan her istek iptal edilir. */
export function isLocalRequest(url: string): boolean {
  try {
    return LOCAL_SCHEMES.has(new URL(url).protocol);
  } catch {
    return false;
  }
}
