import { PATCHES, type SoundParams } from '../shared/instruments';
import { CAST_CHOICES, type CastMap, DEFAULT_CASTS, SIGNS } from '../shared/casts';
import { SCALES } from '../shared/scales';
import { SPELL_CHOICES, type SpellChoice } from '../shared/spells';
import type { DrawMode, ScaleId } from '../shared/types';
import type { Quality } from './stage/stage';
import type { Lang } from './ui/i18n';

/** auto: el takibi yavaşlayınca büyü kendini hafifletir. */
export type QualityChoice = Quality | 'auto';

export interface Settings extends SoundParams {
  cameraId: string; outputId: string; lowMidi: number; octaves: number; swap: boolean; lang: Lang; naming: 'letters' | 'solfege'; panels: boolean;
  root: number; scale: ScaleId; snap: number;
  casts: CastMap; draw: DrawMode; mouth: number;
  spellLeft: SpellChoice; spellRight: SpellChoice; spellPower: number; spellSize: number; sparks: number; light: number; quality: QualityChoice;
}
export const DEFAULTS: Settings = {
  cameraId: '', outputId: '', lowMidi: 48, octaves: 2, swap: false, lang: 'tr', naming: 'solfege', panels: true,
  root: 9, scale: 'minor', snap: 0.55,
  casts: DEFAULT_CASTS, draw: 'mouth', mouth: 0.28,
  spellLeft: 'bound', spellRight: 'bound', spellPower: 0.6, spellSize: 0.5, sparks: 0.55, light: 0.55, quality: 'auto',
  instrument: 'theremin', cutoff: 1, resonance: 0.15, drive: 0, chorus: 0.2, delayTime: 0.38, delayFeedback: 0.35, delayMix: 0.18, reverbSize: 0.6, reverbMix: 0.32, vibrato: 0.6, master: 0.7,
};
export type NumberKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];
const KEY = 'settings.v2';
const LIMITS: Partial<Record<NumberKey, [number, number]>> = { lowMidi: [36, 60], octaves: [1, 4], mouth: [0.1, 0.7], root: [0, 11], delayTime: [0.05, 1], delayFeedback: [0, 0.85] };
export const limitsOf = (k: NumberKey): [number, number] => LIMITS[k] ?? [0, 1];
const CHOICES: Partial<Record<keyof Settings, readonly string[]>> = {
  draw: ['mouth', 'finger'], instrument: PATCHES.map((p) => p.id), scale: Object.keys(SCALES), quality: ['auto', 'low', 'medium', 'high'], lang: ['tr', 'en'], spellLeft: SPELL_CHOICES, spellRight: SPELL_CHOICES, naming: ['letters', 'solfege'],
};

/** Bozuk ya da eski kayıt uygulamanın açılmasını engellemesin: yalnızca geçerli alanlar alınır. */
export function parseSettings(json: string | null): Settings {
  const out: Settings = { ...DEFAULTS };
  let saved: Record<string, unknown> | null = null;
  try { saved = JSON.parse(json ?? '{}') as Record<string, unknown> | null; } catch { /* varsayılanlar */ }
  for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) {
    let v = saved?.[k];
    if (k === 'casts') { const m = (v && typeof v === 'object' ? v : {}) as Partial<CastMap>; out.casts = Object.fromEntries(SIGNS.map((s) => [s, CAST_CHOICES.includes(m[s]!) ? m[s] : DEFAULT_CASTS[s]])) as CastMap; continue; }
    if (typeof v !== typeof DEFAULTS[k] || (CHOICES[k] && !CHOICES[k].includes(v as string))) continue;
    if (typeof v === 'number') {
      const [min, max] = limitsOf(k as NumberKey);
      v = Math.min(max, Math.max(min, k === 'octaves' || k === 'lowMidi' || k === 'root' ? Math.round(v) : v));
    }
    (out as unknown as Record<string, unknown>)[k] = v;
  }
  return out;
}
export const loadSettings = () => parseSettings(localStorage.getItem(KEY));
export const saveSettings = (s: Settings) => localStorage.setItem(KEY, JSON.stringify(s));
