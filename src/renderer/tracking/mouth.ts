import type { Point } from '../../shared/types';

/** Dudak aralığının ağız genişliğine oranı: kapalı ağızda sıfıra yakın, "a" derken yarımdan büyük. */
export function openness(lm: Point[], aspect: number): number {
  const d = (a: number, b: number) => Math.hypot((lm[a]!.x - lm[b]!.x) * aspect, lm[a]!.y - lm[b]!.y);
  return d(13, 14) / Math.max(1e-4, d(78, 308));
}
export interface MouthState { open: boolean; /** Kapanmaya başladığı an; sonrası çizime ait değildir. */ until: number }

/** Konuşurken oynayan dudak ya da tek hatalı kare çizimi açıp kapatmasın diye eşikler ayrı, kapanış onaylıdır. */
export class Mouth implements MouthState {
  open = false; until = 0; amount = 0; seen = false;
  private pending = -1; private last = -9;
  next(amount: number | null, at: number, threshold: number): void {
    this.seen = amount !== null;
    if (amount === null) {
      // El yüzün önünden geçerken yüz kaybolabilir; açık ağız bir süre açık sayılır.
      if (this.open && at - this.last > 1.2) { this.open = false; this.until = this.last; this.amount = 0; this.pending = -1; }
      return;
    }
    this.amount = amount; this.last = at;
    const flip = this.open ? amount < threshold * 0.62 : amount > threshold;
    if (!flip) { this.pending = -1; return; }
    if (this.pending < 0) this.pending = at;
    if (!this.open && (at > this.pending || amount > threshold * 1.35)) { this.open = true; this.pending = -1; }
    else if (this.open && at > this.pending) { this.open = false; this.until = this.pending; this.pending = -1; }
  }
}
