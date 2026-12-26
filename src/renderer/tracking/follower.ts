import type { Point } from '../../shared/types';
import { apply, carry, type Pyramid, type Shift, type Step } from './flow';
import { palmOf, type RawHand } from './hands';

interface Slot { hand: RawHand; at: number; misses: number; shift: Shift; /** Kare numarasına göre, o kareye gelirken yapılan hareket. */ steps: Map<number, Step | null> }
interface Moment { id: number; seconds: number; view: Pyramid }
export interface Followed extends RawHand { at: number }
const HISTORY = 16;
/** Akış elle birlikte bu kadar süre yalnız gidebilir; model doğrulamazsa el bırakılır. */
const ALONE = 0.45;

/**
 * İki yuva, her birinde en çok bir el. Model sonuçları geç gelir: ait oldukları kareden bugüne,
 * saklanan kareler üzerinden taşınırlar. Böylece konum her kamera karesinde güncellenir.
 */
export class Follower {
  private slots: [Slot | null, Slot | null] = [null, null];
  private history: Moment[] = [];

  /** Yeni kamera karesi: elde olan eller bu kareye taşınır. */
  frame(id: number, seconds: number, view: Pyramid): void {
    const last = this.history.at(-1);
    if (last && last.view[0]!.w !== view[0]!.w) { this.history = []; this.slots = [null, null]; }
    this.history.push({ id, seconds, view });
    if (this.history.length > HISTORY) this.history.shift();
    if (!last) return;
    this.slots.forEach((s, i) => {
      if (!s) return;
      this.move(s, last.view, view, id);
      const p = palmOf(s.hand.landmarks);
      if (seconds - s.at > ALONE || p.x < -0.02 || p.x > 1.02 || p.y < -0.02 || p.y > 1.05) this.slots[i] = null;
    });
  }
  private move(s: Slot, from: Pyramid, to: Pyramid, id: number): void {
    const r = carry(from, to, s.hand.landmarks, s.shift) ?? (s.shift.dx || s.shift.dy ? carry(from, to, s.hand.landmarks) : null);
    s.shift = r?.shift ?? { dx: 0, dy: 0 };
    s.steps.set(id, r?.step ?? null);
    s.steps.delete(id - HISTORY);
    if (r) s.hand = { ...s.hand, landmarks: r.landmarks };
  }

  /** Yuvanın modeli, id numaralı kare için sonucunu bildirdi. */
  result(slot: 0 | 1, id: number, hand: RawHand | null): void {
    const start = this.history.findIndex((m) => m.id === id);
    if (start < 0) return;
    const old = this.slots[slot];
    if (!hand) {
      // Hızlı harekette tek karelik kayıp olağandır; ikincisinde el gerçekten gitmiştir.
      if (old && ++old.misses >= 2) this.slots[slot] = null;
      return;
    }
    const fresh: Slot = { hand, at: this.history[start]!.seconds, misses: 0, shift: old?.shift ?? { dx: 0, dy: 0 }, steps: old?.steps ?? new Map() };
    for (let i = start; i + 1 < this.history.length; i++) {
      // El zaten izleniyorsa o karelerdeki hareketi bilinir; görüntü yeniden taranmaz.
      const next = this.history[i + 1]!; const step = old?.steps.get(next.id);
      if (step) fresh.hand = { ...fresh.hand, landmarks: apply(step, fresh.hand.landmarks) };
      else if (step === undefined) this.move(fresh, this.history[i]!.view, next.view, next.id);
    }
    const other = this.slots[1 - slot];
    if (other) {
      const a = palmOf(fresh.hand.landmarks); const b = palmOf(other.hand.landmarks); const size = span(other.hand.landmarks);
      // İki model aynı eli bulduysa eski sahibi korur.
      if (Math.hypot(a.x - b.x, a.y - b.y) < size * 0.35) { if (old) this.slots[slot] = null; return; }
    }
    this.slots[slot] = fresh;
  }

  get hands(): Followed[] { return this.slots.flatMap((s) => (s ? [{ ...s.hand, at: s.at }] : [])); }
  has(slot: 0 | 1) { return !!this.slots[slot]; }
  /** Öteki elin kapladığı alan: bu yuvanın modeline kapatılır ki aynı eli bulmasın. */
  block(slot: 0 | 1): { x0: number; y0: number; x1: number; y1: number } | null {
    const other = this.slots[1 - slot];
    if (!other) return null;
    const xs = other.hand.landmarks.map((p) => p.x); const ys = other.hand.landmarks.map((p) => p.y); const m = span(other.hand.landmarks) * 0.22;
    return { x0: Math.min(...xs) - m, y0: Math.min(...ys) - m * 1.6, x1: Math.max(...xs) + m, y1: Math.max(...ys) + m * 1.6 };
  }
}
const span = (lm: Point[]) => Math.max(Math.hypot(lm[0]!.x - lm[9]!.x, lm[0]!.y - lm[9]!.y), Math.hypot(lm[5]!.x - lm[17]!.x, lm[5]!.y - lm[17]!.y) * 1.25);
