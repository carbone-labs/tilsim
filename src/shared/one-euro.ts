/** One Euro filtresi (Casiez, Roussel, Vogel 2012): yavaşken titremeyi alır, hızlıyken gecikmez. */
export class OneEuro {
  private x = 0;
  private dx = 0;
  private t = -1;
  constructor(private minCutoff = 1.2, private beta = 6, private dCutoff = 1) {}

  private static alpha(cutoff: number, dt: number): number {
    const r = 2 * Math.PI * cutoff * dt;
    return r / (r + 1);
  }

  reset(): void { this.t = -1; }

  next(value: number, seconds: number): number {
    if (this.t < 0) {
      this.t = seconds; this.x = value; this.dx = 0;
      return value;
    }
    const dt = Math.max(1e-3, seconds - this.t);
    this.t = seconds;
    this.dx += OneEuro.alpha(this.dCutoff, dt) * ((value - this.x) / dt - this.dx);
    this.x += OneEuro.alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt) * (value - this.x);
    return this.x;
  }
}
