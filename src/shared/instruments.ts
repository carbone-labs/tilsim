/** Seslerin tarifi. Hepsi kodla sentezlenir, örnek kayıt yoktur. */
export type InstrumentId = 'theremin' | 'strings' | 'choir' | 'pad' | 'bass' | 'lead' | 'bell' | 'glass' | 'organ' | 'flute';

/** Osilatör katmanı. shape: 0 testere, 1 kare, 2 üçgen. */
interface Osc { shape: 0 | 1 | 2; ratio: number; level: number; voices: number; detune: number }
/** Sinüs kısmi: decay saniyede kaç dB söner (0 = sönmez). */
interface Partial { ratio: number; level: number; decay: number }

export interface Patch {
  id: InstrumentId;
  partials: Partial[]; oscs: Osc[];
  /** Sabit duran gövde rezonansları [Hz, genişlik, kazanç]. */
  body: [number, number, number][];
  noise: number; noiseHz: number;
  attack: number; release: number;
  /** Süzgeç: temel frekansın katı olarak kesim, zarfın açtığı miktar (oktav), zarf sönme süresi. */
  cutoff: number; envelope: number; decay: number; resonance: number;
  drive: number; vibratoHz: number; vibratoCents: number; vibratoDelay: number;
  glide: number; width: number; gain: number;
  /** Oktav kaydırma, yarım ton. */
  transpose: number;
}

const series = (levels: number[], decay = 0): Partial[] => levels.map((level, i) => ({ ratio: i + 1, level, decay }));
const base = {
  partials: [], oscs: [], body: [], noise: 0, noiseHz: 2000, attack: 0.015, release: 0.018, cutoff: 40, envelope: 0, decay: 0.3, resonance: 0.1,
  drive: 0, vibratoHz: 5.4, vibratoCents: 0, vibratoDelay: 0.3, glide: 0.012, width: 0.2, gain: 1, transpose: 0,
} satisfies Omit<Patch, 'id'>;

export const PATCHES: Patch[] = [
  { ...base, id: 'theremin', partials: series([1, 0.42, 0.3, 0.16, 0.1, 0.06, 0.035, 0.02]), body: [[620, 380, 1.1], [1150, 420, 0.8], [2700, 700, 0.45]], vibratoCents: 9, gain: 0.95 },
  { ...base, id: 'strings', oscs: [{ shape: 0, ratio: 1, level: 1, voices: 3, detune: 9 }, { shape: 0, ratio: 2, level: 0.25, voices: 2, detune: 6 }], body: [[280, 120, 0.8], [520, 200, 0.6], [2600, 900, 0.5]], noise: 0.035, noiseHz: 3600, attack: 0.07, release: 0.035, cutoff: 7, envelope: 0.6, decay: 0.5, vibratoHz: 5.7, vibratoCents: 16, width: 0.7, gain: 0.8 },
  { ...base, id: 'choir', partials: series([1, 0.75, 0.62, 0.5, 0.42, 0.34, 0.28, 0.22, 0.18, 0.14, 0.11, 0.08]), oscs: [{ shape: 0, ratio: 1, level: 0.35, voices: 3, detune: 14 }], body: [[700, 130, 2.6], [1150, 160, 1.8], [2700, 260, 0.8], [3400, 300, 0.4]], noise: 0.05, noiseHz: 2400, attack: 0.11, release: 0.05, cutoff: 9, vibratoHz: 5.1, vibratoCents: 20, vibratoDelay: 0.5, width: 0.9, gain: 0.85 },
  { ...base, id: 'pad', oscs: [{ shape: 0, ratio: 1, level: 0.7, voices: 3, detune: 13 }, { shape: 1, ratio: 0.5, level: 0.4, voices: 2, detune: 8 }, { shape: 2, ratio: 2, level: 0.35, voices: 1, detune: 0 }], attack: 0.28, release: 0.09, cutoff: 3.5, envelope: 1.2, decay: 1.6, resonance: 0.2, glide: 0.03, vibratoHz: 0.4, vibratoCents: 6, width: 1, gain: 0.8 },
  { ...base, id: 'bass', partials: [{ ratio: 1, level: 1, decay: 0 }], oscs: [{ shape: 0, ratio: 1, level: 0.75, voices: 2, detune: 6 }, { shape: 1, ratio: 1, level: 0.35, voices: 1, detune: 0 }], attack: 0.006, cutoff: 3, envelope: 2.4, decay: 0.22, resonance: 0.35, drive: 0.5, transpose: -24, width: 0.1, gain: 1 },
  { ...base, id: 'lead', oscs: [{ shape: 0, ratio: 1, level: 0.9, voices: 3, detune: 11 }, { shape: 1, ratio: 0.5, level: 0.45, voices: 1, detune: 0 }], attack: 0.006, cutoff: 5, envelope: 2, decay: 0.35, resonance: 0.4, drive: 0.35, glide: 0.022, vibratoCents: 10, width: 0.5, gain: 0.72 },
  { ...base, id: 'bell', partials: [{ ratio: 0.5, level: 0.3, decay: 4 }, { ratio: 1, level: 0.9, decay: 6 }, { ratio: 1.19, level: 0.4, decay: 9 }, { ratio: 1.5, level: 0.3, decay: 13 }, { ratio: 2, level: 0.75, decay: 11 }, { ratio: 2.74, level: 0.4, decay: 20 }, { ratio: 3.76, level: 0.3, decay: 28 }, { ratio: 5.4, level: 0.2, decay: 44 }], attack: 0.002, release: 0.09, glide: 0.006, width: 0.6, gain: 1.05 },
  { ...base, id: 'glass', partials: [{ ratio: 1, level: 1, decay: 0 }, { ratio: 1.003, level: 0.5, decay: 0 }, { ratio: 2.32, level: 0.2, decay: 3 }, { ratio: 4.25, level: 0.14, decay: 7 }, { ratio: 6.63, level: 0.1, decay: 16 }], noise: 0.02, noiseHz: 6500, attack: 0.05, release: 0.07, vibratoHz: 4.2, vibratoCents: 5, width: 0.8, gain: 0.95 },
  { ...base, id: 'organ', partials: [{ ratio: 0.5, level: 0.6, decay: 0 }, { ratio: 1, level: 1, decay: 0 }, { ratio: 1.5, level: 0.45, decay: 0 }, { ratio: 2, level: 0.7, decay: 0 }, { ratio: 3, level: 0.4, decay: 0 }, { ratio: 4, level: 0.32, decay: 0 }, { ratio: 6, level: 0.16, decay: 0 }, { ratio: 8, level: 0.16, decay: 0 }], attack: 0.006, release: 0.012, drive: 0.25, vibratoHz: 6.4, vibratoCents: 7, vibratoDelay: 0, width: 0.6, gain: 0.85 },
  { ...base, id: 'flute', partials: series([1, 0.34, 0.14, 0.05, 0.03]), noise: 0.13, noiseHz: 1500, attack: 0.045, release: 0.025, vibratoHz: 5, vibratoCents: 11, vibratoDelay: 0.45, width: 0.25, gain: 0.95 },
];
export const patchOf = (id: InstrumentId): Patch => PATCHES.find((p) => p.id === id) ?? PATCHES[0]!;

export interface SoundParams {
  instrument: InstrumentId;
  cutoff: number; resonance: number; drive: number; chorus: number;
  delayTime: number; delayFeedback: number; delayMix: number;
  reverbSize: number; reverbMix: number; vibrato: number; master: number;
}
