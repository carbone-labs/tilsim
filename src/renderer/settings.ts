import type { Lang } from './ui/i18n';

export interface Settings {
  cameraId: string; outputId: string; lowMidi: number; octaves: number; swap: boolean;
  master: number; lang: Lang; naming: 'letters' | 'solfege'; setupOpen: boolean;
}
const DEFAULTS: Settings = {
  cameraId: '', outputId: '', lowMidi: 48, octaves: 3, swap: false, master: 0.7, lang: 'tr', naming: 'solfege', setupOpen: true,
};
const KEY = 'settings.v1';

/** Bozuk ya da eski kayıt uygulamanın açılmasını engellemesin: yalnızca türü tutan alanlar alınır. */
export function parseSettings(json: string | null): Settings {
  const out: Settings = { ...DEFAULTS };
  try {
    const saved = JSON.parse(json ?? '{}') as Record<string, unknown>;
    for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) {
      if (saved && typeof saved[k] === typeof DEFAULTS[k]) (out as unknown as Record<string, unknown>)[k] = saved[k];
    }
  } catch { /* varsayılanlar */ }
  out.octaves = Math.min(4, Math.max(1, Math.round(out.octaves)));
  out.lowMidi = Math.min(60, Math.max(36, Math.round(out.lowMidi)));
  out.master = Math.min(1, Math.max(0, out.master));
  return out;
}
export const loadSettings = () => parseSettings(localStorage.getItem(KEY));
export const saveSettings = (s: Settings) => localStorage.setItem(KEY, JSON.stringify(s));
