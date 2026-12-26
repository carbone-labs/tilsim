# Tılsım

Dokunmadan çalınan bir enstrüman. Kamera ellerini izler: sağ el notayı, sol el ses düzeyini belirler; ellerinin çevresinde büyüler belirir. Windows masaüstü uygulaması olarak Electron ile yazıldı.

Kamera görüntüsü bilgisayardan çıkmaz. El ve yüz modelleri uygulamanın içindedir, çalışırken internet gerekmez.

## Çalıştırma

[Node.js](https://nodejs.org) gerekir.

```
npm install
npm start
```

Testler: `npm test`

## Kullanım

- **Çal:** sağ elini aç, nota başlar; yumruk yap, susar. Sol elini kaldırıp indirerek ses düzeyini ayarla.
- **Büyü seç:** Büyüler sekmesinde yedi büyüden birini iki ele birlikte ya da ayrı ayrı ver.
- **İşaret çiz:** ağzını aç, bir ya da iki elinle havaya çiz, ağzını kapat. Çember, üçgen, zikzak, sarmal, dalga, sonsuz, kare, kalp, kum saati ve V tanınır. Parmak şıklatma ve avuçla itme de etki başlatır.
- **Kaydet:** çaldığını kaydet, dinle, WAV olarak sakla.

Arayüz Türkçe ve İngilizcedir.

## Durum

Geliştirme sürüyor. Kurulum dosyası, döngü istasyonu, davul ve MIDI henüz yok.

## In English

Tılsım ("talisman") is a touchless instrument for Windows. Your webcam tracks your hands: the right hand sets the pitch, the left hand sets the volume, and spells form around them. Open your mouth and draw a sign in the air to cast an effect. Camera images never leave your computer. Run it with `npm install` and `npm start`.

## Üçüncü taraf lisansları / Third-party licences

| Bileşen | Lisans |
|---|---|
| MediaPipe Tasks Vision; `hand_landmarker.task` ve `face_landmarker.task` modelleri (Google) | Apache-2.0 ([metin](LICENSE-APACHE-2.0.txt)) |
| three.js | MIT |
| Electron, Vite, Vitest, electron-builder | MIT |
| TypeScript, Playwright | Apache-2.0 |
| Grenze, IBM Plex Sans Condensed yazı tipleri | OFL-1.1 |

Sesler uygulamanın içinde üretilir, hazır ses örneği kullanılmaz.
