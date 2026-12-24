import type { InstrumentId } from './instruments';

/** Sıra önemlidir: gölgelendiriciler büyüyü bu dizideki yeriyle tanır. */
export const SPELLS = ['mandala', 'portal', 'mirror', 'whip', 'rings', 'astral', 'smoke'] as const;
export type SpellId = (typeof SPELLS)[number];
/** bound: büyüyü çalan ses seçer. */
export type SpellChoice = SpellId | 'bound' | 'off';
export const SPELL_CHOICES: readonly SpellChoice[] = ['bound', ...SPELLS, 'off'];

export const BOUND: Record<InstrumentId, SpellId> = {
  theremin: 'mandala', strings: 'whip', choir: 'astral', pad: 'rings', bass: 'smoke', lead: 'portal', bell: 'mirror', glass: 'mirror', organ: 'rings', flute: 'astral',
};
export const resolveSpell = (choice: SpellChoice, instrument: InstrumentId): SpellId | null =>
  choice === 'off' ? null : choice === 'bound' ? BOUND[instrument] : choice;
export const nextChoice = (choice: SpellChoice): SpellChoice => SPELL_CHOICES[(SPELL_CHOICES.indexOf(choice) + 1) % SPELL_CHOICES.length]!;
