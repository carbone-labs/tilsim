import type { SpellId } from '../../shared/spells';
import type { HandState, Point, Side } from '../../shared/types';
import { Rope } from './rope';

export type V2 = [number, number];
export type V3 = [number, number, number];
export interface AuraInput { center: V2; size: number; u: V3; v: V3; facing: number; pinch: number; closed: boolean }
export interface Music { pitch: number; level: number; energy: number; note: number }

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Eklem noktalarından avuç düzlemi. Noktalar sahne birimindedir: yükseklik 1, y yukarı, z izleyiciye doğru. */
export function palmPlane(p: V3[], side: Side): Pick<AuraInput, 'u' | 'v' | 'size' | 'center' | 'facing'> {
  const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const v = unit(sub(p[9]!, p[0]!));
  const across = side === 'right' ? sub(p[17]!, p[5]!) : sub(p[5]!, p[17]!);
  const k = dot(across, v);
  const u = unit([across[0] - v[0] * k, across[1] - v[1] * k, across[2] - v[2] * k]);
  const size = Math.max(Math.hypot(...sub(p[9]!, p[0]!)), Math.hypot(...across) * 1.25);
  const center: V2 = [0, 0];
  for (const i of [0, 5, 9, 9, 13, 17]) { center[0] += p[i]![0] / 6; center[1] += p[i]![1] / 6; }
  // Avuç kameraya dönükse normal izleyiciye bakar (z > 0).
  return { u, v, size, center, facing: cross(u, v)[2] };
}

/** Yarıçapın avuç boyuna oranı ve merkezin parmaklara doğru kayması. */
const SHAPE: Record<SpellId, { radius: number; lift: number }> = {
  mandala: { radius: 1.75, lift: 0 }, portal: { radius: 2.05, lift: 0.35 }, mirror: { radius: 2.2, lift: 0.1 }, whip: { radius: 0.7, lift: 0.3 },
  rings: { radius: 1.45, lift: -0.62 }, astral: { radius: 1.3, lift: 0.3 }, smoke: { radius: 1.3, lift: 0.1 },
};

/** Bir elin taşıdığı büyü: takip kareleri arasında akıcı, el kapanınca avuca çekilen. */
export class Aura {
  center: V2 = [0, 0]; velocity: V2 = [0, 0];
  u: V3 = [1, 0, 0]; v: V3 = [0, 1, 0]; n: V3 = [0, 0, 1];
  radius = 0; facing = 1; draw = 0; life = 0; spin = 0; spinSpeed = 0; pull = 0; flash = 0; power = 0; fan = 0;
  orderA = 8; orderB = 8; mix = 1; kick = 0;
  spell: SpellId = 'mandala';
  /** Yumuşatılmış eklemler ve yakın geçmişleri. */
  points: V2[] = [];
  size = 0.2; pinch = 0;
  /** Astral kopyanın elden uzaklığı. */
  shift: V2 = [0, 0];
  readonly rope = new Rope();
  private past: { at: number; points: V2[] }[] = [];
  private aimPoints: V2[] = [];
  private shiftSpeed: V2 = [0, 0];
  private target: AuraInput | null = null;
  private targetVelocity: V2 = [0, 0];
  private heard = 0;
  readonly dir: 1 | -1;
  constructor(readonly side: Side) { this.dir = side === 'right' ? 1 : -1; }

  /** Büyünün merkezi: geçit parmakların önünde, zaman halkaları bilekte durur. */
  get anchor(): V2 { const k = SHAPE[this.spell].lift * this.size; return [this.center[0] + this.v[0] * k, this.center[1] + this.v[1] * k]; }
  /** Elin verilen süre önceki eklemleri. */
  ago(seconds: number, now: number): V2[] {
    for (let i = this.past.length - 1; i >= 0; i--) if (now - this.past[i]!.at >= seconds) return this.past[i]!.points;
    return this.past[0]?.points ?? this.points;
  }
  /** Tutulan büyü değişirse yenisi baştan doğar. */
  carry(spell: SpellId): void {
    if (spell === this.spell) return;
    this.spell = spell;
    this.draw = 0; this.pull = 0; this.flash = 0; this.life = Math.min(this.life, 0.15);
    this.rope.reset(this.center);
  }
  burst(): void {
    this.kick = 1;
    const d = Math.hypot(this.v[0], this.v[1]) || 1;
    this.rope.crack([this.v[0] / d + this.dir * 0.7, this.v[1] / d], 5);
    this.shiftSpeed = [this.shiftSpeed[0] + this.dir * 1.6, this.shiftSpeed[1] + 1];
  }

  see(input: AuraInput | null, now: number, points: V3[] = []): void {
    if (input && this.target) {
      const dt = Math.max(0.01, now - this.heard);
      for (const i of [0, 1] as const) this.targetVelocity[i] += 0.6 * ((input.center[i] - this.target.center[i]) / dt - this.targetVelocity[i]);
    } else this.targetVelocity = [0, 0];
    if (input && this.life <= 0) { this.center = [...input.center]; this.points = []; }
    if (points.length) this.aimPoints = points.map((p) => [p[0], p[1]]);
    this.target = input;
    this.heard = now;
  }

  get alive() { return this.life > 0 || this.flash > 0.01; }

  update(dt: number, now: number, music: Music, scale: number): void {
    const t = this.target;
    const summoned = !!t && !t.closed;
    if (summoned) {
      if (this.life <= 0) { this.draw = 0; this.radius = 0; this.shift = [0, 0]; this.past = []; this.rope.reset(this.center); }
      this.life = Math.min(1, this.life + dt / 0.3);
      this.draw = Math.min(1, this.draw + dt / 0.85);
      this.pull = Math.max(0, this.pull - dt * 6);
    } else if (this.life > 0) {
      this.pull = 1;
      this.life = Math.max(0, this.life - dt / (t ? 0.24 : 0.5));
      if (this.life === 0) { this.flash = t ? 1 : 0.35; this.pull = 0; }
    }
    this.flash *= Math.exp(-dt / 0.13);
    this.kick *= Math.exp(-dt / 0.35);
    if (t) {
      // Takip kareleri seyrek gelir: elin hızı kısa süre ileri taşınır.
      const ahead = Math.min(0.07, now - this.heard + 0.02);
      const k = 1 - Math.exp(-dt * 34);
      const before: V2 = [...this.center];
      for (const i of [0, 1] as const) this.center[i] += k * (t.center[i] + this.targetVelocity[i] * ahead - this.center[i]);
      this.velocity = [(this.center[0] - before[0]) / Math.max(dt, 1e-3), (this.center[1] - before[1]) / Math.max(dt, 1e-3)];
      if (this.points.length !== this.aimPoints.length) this.points = this.aimPoints.map((p) => [...p]);
      else this.points = this.points.map((p, n) => { const a = this.aimPoints[n]!; return [p[0] + k * (a[0] + this.targetVelocity[0] * ahead - p[0]), p[1] + k * (a[1] + this.targetVelocity[1] * ahead - p[1])]; });
      if (!t.closed) { // Yumrukta avuç düzlemi güvenilmez; son açı korunur.
        const q = 1 - Math.exp(-dt * 9);
        const blend = (a: V3, b: V3) => unit([a[0] + q * (b[0] - a[0]), a[1] + q * (b[1] - a[1]), a[2] + q * (b[2] - a[2])]);
        this.v = blend(this.v, t.v);
        const u = blend(this.u, t.u);
        const d = dot(u, this.v);
        this.u = unit([u[0] - this.v[0] * d, u[1] - this.v[1] * d, u[2] - this.v[2] * d]);
        this.n = cross(this.u, this.v);
        this.size += q * (t.size - this.size);
        this.facing += q * (t.facing - this.facing);
      }
      this.pinch += (1 - Math.exp(-dt * 14)) * (t.pinch - this.pinch);
    }
    const grown = summoned ? 1 - (1 - this.life) ** 3 : this.life ** 1.6;
    // Geçit bir noktadan yırtılarak açılır; öteki büyüler tam boyda çizilir.
    const opened = this.spell === 'portal' ? 0.08 + 0.92 * (1 - (1 - this.draw) ** 3) : 1;
    this.radius = this.size * SHAPE[this.spell].radius * scale * grown * opened * (1 - 0.55 * this.pinch) * (1 + 0.1 * music.level + 0.5 * this.kick);
    this.spinSpeed = this.dir * (0.1 + 0.55 * music.pitch + 3 * this.pinch + 9 * this.pull + 5 * this.kick);
    this.spin += this.spinSpeed * dt;
    this.power += (1 - Math.exp(-dt * 10)) * (0.18 + 0.62 * music.level + 0.35 * music.energy + 0.25 * this.pinch + 0.35 * this.kick - this.power);
    this.fan += (1 - Math.exp(-dt * 16)) * (Math.min(1, music.energy * 1.6) - this.fan);
    // Her nota kendi yıldızını çizer; geçişte biri sönerken öteki doğar.
    // 7-11 köşe: beş ve altı köşeli yıldızlar bilinen simgelerdir, kullanılmaz.
    const order = 7 + (((Math.round(music.note) % 12) + 12) % 12) % 5;
    if (order !== this.orderB && this.mix >= 1) { this.orderA = this.orderB; this.orderB = order; this.mix = 0; }
    this.mix = Math.min(1, this.mix + dt / 0.22);
    if (this.life > 0) this.remember(now);
    if (this.spell === 'whip' && this.alive) {
      const root = this.points[9] ?? this.center;
      const reach = this.size * 3.9 * scale * grown * Math.min(1, this.draw * 1.6) * (1 - 0.6 * this.pinch);
      this.rope.update(dt, root, [this.v[0], this.v[1]], reach, 0.35 + 1.1 * music.level);
    }
    if (this.spell === 'astral') {
      // Kopya elden yayla bağlı ayrılır: dışa ve yukarı süzülür, yumrukta geri çekilir.
      const away = summoned ? this.size * scale * (0.75 + 0.6 * music.level) * this.draw * (1 - 0.75 * this.pinch) : 0;
      const sway = 0.5 + 0.22 * Math.sin(this.spin * 1.4);
      const want: V2 = [this.dir * away * Math.cos(sway), away * Math.sin(sway) * 1.3];
      for (const i of [0, 1] as const) {
        this.shiftSpeed[i] += ((want[i] - this.shift[i]) * (summoned ? 34 : 160) - this.shiftSpeed[i] * (summoned ? 7 : 22) - this.velocity[i] * 6) * dt;
        this.shift[i] += this.shiftSpeed[i] * dt;
      }
    }
  }
  private remember(now: number) {
    this.past.push({ at: now, points: this.points });
    while (this.past.length > 2 && now - this.past[0]!.at > 0.8) this.past.shift();
  }
}

export function toInput(hand: HandState, project: (p: Point) => V3): { input: AuraInput; points: V3[] } {
  const points = hand.landmarks.map(project);
  return { points, input: { ...palmPlane(points, hand.side), pinch: hand.pinch, closed: hand.shape === 'fist' || hand.shape === 'point' } };
}
