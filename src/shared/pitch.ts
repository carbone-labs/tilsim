import type { PlayRange } from './types';

/** Kadrajın kenarlarında el yarım göründüğü için çalınan alan biraz içeriden başlar. */
export const FIELD = { left: 0.08, right: 0.92, top: 0.16, bottom: 0.84 };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
export const xToMidi = (x: number, r: PlayRange) => r.lowMidi + clamp01((x - FIELD.left) / (FIELD.right - FIELD.left)) * r.octaves * 12;
export const midiToX = (midi: number, r: PlayRange) => FIELD.left + ((midi - r.lowMidi) / (r.octaves * 12)) * (FIELD.right - FIELD.left);
export const yToLevel = (y: number) => clamp01((FIELD.bottom - y) / (FIELD.bottom - FIELD.top));

/** Seviye (0..1) duyuluşa yakın dağılsın: 0 tam sessiz, üst uç 0 dB. */
export const levelToGain = (level: number) => (level <= 0 ? 0 : level ** 2.2);

const LETTERS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const SOLFEGE = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];

export function describe(midi: number, naming: 'letters' | 'solfege') {
  const nearest = Math.round(midi);
  const pc = ((nearest % 12) + 12) % 12;
  return { name: (naming === 'solfege' ? SOLFEGE : LETTERS)[pc]!, octave: Math.floor(nearest / 12) - 1, cents: Math.round((midi - nearest) * 100), pc };
}
