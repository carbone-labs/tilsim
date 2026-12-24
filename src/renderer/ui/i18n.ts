const tr = {
  appName: 'Hava Piyanosu', setup: 'Ayarlar', devices: 'Aygıtlar', camera: 'Kamera', output: 'Ses çıkışı',
  defaultOutput: 'Sistem varsayılanı', field: 'Çalma alanı', lowNote: 'En pes nota', octaves: 'Oktav sayısı',
  swap: 'Sağ ve sol eli değiştir', out: 'Çıkış', display: 'Görünüm', language: 'Dil', noteNames: 'Nota adları',
  retry: 'Yeniden dene', openWindowsSettings: 'Windows kamera izinlerini aç',
  loading: 'El takibi yükleniyor', starting: 'Kamera açılıyor', noHands: 'Çalmak için sağ elini kadraja sok',
  addLeft: 'Sol elini kaldırıp indirerek ses yüksekliğini değiştir', level: 'ses',
  frames: 'kare/sn', perFrame: 'ms takip',
  noneTitle: 'Kamera bulunamadı', noneBody: 'Bir kamera bağla, ardından yeniden dene. Kamera takılınca burası kendiliğinden de yenilenir.',
  deniedTitle: 'Kamera izni kapalı', deniedBody: 'Windows bu uygulamanın kamerayı kullanmasına izin vermiyor. Ayarlar > Gizlilik ve güvenlik > Kamera bölümünde masaüstü uygulamalarına izin ver.',
  busyTitle: 'Kamera açılamadı', busyBody: 'Kamerayı başka bir uygulama kullanıyor olabilir. O uygulamayı kapat ya da ayarlardan başka bir kamera seç.',
  trackerTitle: 'El takibi başlatılamadı', trackerBody: 'Uygulamayı kapatıp yeniden aç. Sorun sürerse ekran kartı sürücüsünü güncelle.',
};
const en: typeof tr = {
  appName: 'Hava Piyanosu', setup: 'Setup', devices: 'Devices', camera: 'Camera', output: 'Audio output',
  defaultOutput: 'System default', field: 'Playing field', lowNote: 'Lowest note', octaves: 'Octaves',
  swap: 'Swap left and right hands', out: 'Output', display: 'Display', language: 'Language', noteNames: 'Note names',
  retry: 'Try again', openWindowsSettings: 'Open Windows camera permissions',
  loading: 'Loading hand tracking', starting: 'Opening camera', noHands: 'Bring your right hand into view to play',
  addLeft: 'Raise or lower your left hand to change the volume', level: 'level',
  frames: 'fps', perFrame: 'ms tracking',
  noneTitle: 'No camera found', noneBody: 'Connect a camera, then try again. This screen also refreshes by itself when one is plugged in.',
  deniedTitle: 'Camera access is off', deniedBody: 'Windows is not letting this app use the camera. Allow desktop apps under Settings > Privacy & security > Camera.',
  busyTitle: 'Could not open the camera', busyBody: 'Another app may be using it. Close that app, or choose a different camera in Setup.',
  trackerTitle: 'Hand tracking did not start', trackerBody: 'Close the app and open it again. If it keeps happening, update your graphics driver.',
};
export type Key = keyof typeof tr;
export type Lang = 'tr' | 'en';
export const dictionaries = { tr, en };
let current: Lang = 'tr';
export const t = (k: Key) => dictionaries[current][k];
export function setLang(l: Lang): void {
  current = l;
  document.documentElement.lang = l;
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = t(el.dataset.t as Key);
}
