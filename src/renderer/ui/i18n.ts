const tr = {
  appName: 'Hava Piyanosu', setup: 'Ayarlar', devices: 'Aygıtlar', camera: 'Kamera', output: 'Ses çıkışı',
  defaultOutput: 'Sistem varsayılanı', field: 'Çalma alanı', lowNote: 'En pes nota', octaves: 'Oktav sayısı',
  swap: 'Sağ ve sol eli değiştir', out: 'Çıkış', display: 'Görünüm', language: 'Dil', noteNames: 'Nota adları',
  retry: 'Yeniden dene', openWindowsSettings: 'Windows kamera izinlerini aç',
  loading: 'El takibi yükleniyor', starting: 'Kamera açılıyor', noHands: 'Çalmak için sağ elini kadraja sok',
  addLeft: 'Sol elini kaldırıp indirerek ses yüksekliğini değiştir', level: 'ses',
  frames: 'kare/sn', perFrame: 'ms konum', perModel: 'ms parmak',
  noneTitle: 'Kamera bulunamadı', noneBody: 'Bir kamera bağla, ardından yeniden dene. Kamera takılınca burası kendiliğinden de yenilenir.',
  deniedTitle: 'Kamera izni kapalı', deniedBody: 'Windows bu uygulamanın kamerayı kullanmasına izin vermiyor. Ayarlar > Gizlilik ve güvenlik > Kamera bölümünde masaüstü uygulamalarına izin ver.',
  busyTitle: 'Kamera açılamadı', busyBody: 'Kamerayı başka bir uygulama kullanıyor olabilir. O uygulamayı kapat ya da ayarlardan başka bir kamera seç.',
  panels: 'Panelleri gizle', panelsShow: 'Panelleri göster', sounds: 'Sesler', spells: 'Büyüler', bound: 'Sese bağlı', off: 'Kapalı', left: 'Sol', right: 'Sağ',
  mandala: 'Kor Mandala', portal: 'Kıvılcım Geçidi', mirror: 'Ayna Kırığı', whip: 'Enerji Kırbacı', rings: 'Zaman Halkaları', astral: 'Astral İz', smoke: 'Duman ve Kül', leftHand: 'Sol el', rightHand: 'Sağ el',
  signs: 'İşaretler', tryIt: 'Dene', circle: 'Çember', triangle: 'Üçgen', zigzag: 'Zikzak', spiral: 'Sarmal', wave: 'Dalga', infinity: 'Sonsuz', square: 'Kare', heart: 'Kalp', hourglass: 'Kum saati', vee: 'V', flick: 'Şıklatma', push: 'İtme',
  ring: 'Ateş Çemberi', flame: 'Alev Duvarı', lightning: 'Yıldırım', vortex: 'Girdap', ripple: 'Su Aynası', clock: 'Zaman Kayması', dark: 'Karartma', force: 'Kuvvet Dalgası', cube: 'Rün Küpü', blossom: 'Kor Çiçeği', sand: 'Kum Fırtınası', wings: 'Alev Kanatlar',
  drawing: 'Çizim', byMouth: 'Ağız açıkken', byFinger: 'Tek parmakla', mouthLimit: 'Ağız eşiği', mouthName: 'Ağız', mouthOpen: 'açık, çiziyor', mouthClosed: 'kapalı', writing: 'Çiz, bitince ağzını kapat', missed: 'Okunamadı. En yakını:', none: 'Kapalı',
  spellPower: 'Güç', spellSize: 'Boy', sparks: 'Kıvılcım', light: 'Işık', burst: 'Patlat', space: 'Boşluk', quality: 'Büyü kalitesi', auto: 'Otomatik', low: 'Düşük', medium: 'Orta', high: 'Yüksek',
  scale: 'Gam', snap: 'Oturtma', vibrato: 'Vibrato', filter: 'Filtre', cutoff: 'Kesim', resonance: 'Rezonans', drive: 'Sürme',
  delay: 'Yankı', delayTime: 'Süre', delayFeedback: 'Tekrar', delayMix: 'Miktar', space_: 'Mekân', chorus: 'Koro', reverbSize: 'Oda', reverbMix: 'Miktar',
  chromatic: 'Kromatik', major: 'Majör', minor: 'Minör', harmonic: 'Armonik minör', pentatonic: 'Pentatonik', blues: 'Blues', hicaz: 'Hicaz',
  theremin: 'Theremin', strings: 'Yaylı', choir: 'Koro', pad: 'Pad', bass: 'Bas', lead: 'Lead', bell: 'Çan', glass: 'Cam', organ: 'Org', flute: 'Flüt',
  record: 'Kaydet', stopRecord: 'Kaydı bitir', play: 'Dinle', stop: 'Durdur', exportWav: 'WAV olarak kaydet', saved: 'Kaydedildi', saveFailed: 'Dosya kaydedilemedi',
  gOpen: 'açık', gFist: 'yumruk', gTwo: 'iki parmak, nota tutuluyor', gPinch: 'kıstırma, filtre', gTilt: 'eğik, vibrato', gPoint: 'işaret çiziyor', gLocked: 'yumruk, ses kilitli', gNone: 'görünmüyor', held: 'nota tutuluyor',
  openHand: 'Avucunu aç, nota ve büyü başlasın',
  trackerTitle: 'El takibi başlatılamadı', trackerBody: 'Uygulamayı kapatıp yeniden aç. Sorun sürerse ekran kartı sürücüsünü güncelle.',
};
const en: typeof tr = {
  appName: 'Hava Piyanosu', setup: 'Setup', devices: 'Devices', camera: 'Camera', output: 'Audio output',
  defaultOutput: 'System default', field: 'Playing field', lowNote: 'Lowest note', octaves: 'Octaves',
  swap: 'Swap left and right hands', out: 'Output', display: 'Display', language: 'Language', noteNames: 'Note names',
  retry: 'Try again', openWindowsSettings: 'Open Windows camera permissions',
  loading: 'Loading hand tracking', starting: 'Opening camera', noHands: 'Bring your right hand into view to play',
  addLeft: 'Raise or lower your left hand to change the volume', level: 'level',
  frames: 'fps', perFrame: 'ms position', perModel: 'ms fingers',
  noneTitle: 'No camera found', noneBody: 'Connect a camera, then try again. This screen also refreshes by itself when one is plugged in.',
  deniedTitle: 'Camera access is off', deniedBody: 'Windows is not letting this app use the camera. Allow desktop apps under Settings > Privacy & security > Camera.',
  busyTitle: 'Could not open the camera', busyBody: 'Another app may be using it. Close that app, or choose a different camera in Setup.',
  panels: 'Hide panels', panelsShow: 'Show panels', sounds: 'Sounds', spells: 'Spells', bound: 'Follow sound', off: 'Off', left: 'Left', right: 'Right',
  mandala: 'Ember Mandala', portal: 'Spark Gate', mirror: 'Broken Mirror', whip: 'Energy Whip', rings: 'Time Rings', astral: 'Astral Trace', smoke: 'Smoke and Ash', leftHand: 'Left hand', rightHand: 'Right hand',
  signs: 'Signs', tryIt: 'Try', circle: 'Circle', triangle: 'Triangle', zigzag: 'Zigzag', spiral: 'Spiral', wave: 'Wave', infinity: 'Infinity', square: 'Square', heart: 'Heart', hourglass: 'Hourglass', vee: 'V', flick: 'Snap', push: 'Push',
  ring: 'Ring of Fire', flame: 'Wall of Flame', lightning: 'Lightning', vortex: 'Vortex', ripple: 'Water Mirror', clock: 'Time Slip', dark: 'Blackout', force: 'Force Wave', cube: 'Rune Cube', blossom: 'Ember Blossom', sand: 'Sandstorm', wings: 'Wings of Flame',
  drawing: 'Draw', byMouth: 'Mouth open', byFinger: 'One finger', mouthLimit: 'Mouth level', mouthName: 'Mouth', mouthOpen: 'open, drawing', mouthClosed: 'closed', writing: 'Draw, then close your mouth', missed: 'Not recognised. Closest:', none: 'Off',
  spellPower: 'Power', spellSize: 'Size', sparks: 'Sparks', light: 'Light', burst: 'Burst', space: 'Space', quality: 'Spell quality', auto: 'Automatic', low: 'Low', medium: 'Medium', high: 'High',
  scale: 'Scale', snap: 'Snap', vibrato: 'Vibrato', filter: 'Filter', cutoff: 'Cutoff', resonance: 'Resonance', drive: 'Drive',
  delay: 'Delay', delayTime: 'Time', delayFeedback: 'Repeat', delayMix: 'Mix', space_: 'Space', chorus: 'Chorus', reverbSize: 'Room', reverbMix: 'Mix',
  chromatic: 'Chromatic', major: 'Major', minor: 'Minor', harmonic: 'Harmonic minor', pentatonic: 'Pentatonic', blues: 'Blues', hicaz: 'Hijaz',
  theremin: 'Theremin', strings: 'Strings', choir: 'Choir', pad: 'Pad', bass: 'Bass', lead: 'Lead', bell: 'Bell', glass: 'Glass', organ: 'Organ', flute: 'Flute',
  record: 'Record', stopRecord: 'Stop recording', play: 'Play', stop: 'Stop', exportWav: 'Save as WAV', saved: 'Saved', saveFailed: 'Could not save the file',
  gOpen: 'open', gFist: 'fist', gTwo: 'two fingers, holding note', gPinch: 'pinch, filter', gTilt: 'tilted, vibrato', gPoint: 'drawing a sign', gLocked: 'fist, level locked', gNone: 'not visible', held: 'holding note',
  openHand: 'Open your palm to start the note and the spell',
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
