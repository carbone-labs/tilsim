import { HalfFloatType, LinearFilter, type ShaderMaterial, type Texture, Vector2, WebGLRenderTarget } from 'three';

export const SMOKE_GRID = { low: [128, 72, 6], medium: [160, 90, 10], high: [224, 126, 16] } as const;
type Pair = [WebGLRenderTarget, WebGLRenderTarget];
type Run = (m: ShaderMaterial, target: WebGLRenderTarget) => void;
export interface FluidMaterials { force: ShaderMaterial; divergence: ShaderMaterial; pressure: ShaderMaterial; project: ShaderMaterial; dye: ShaderMaterial }

/** Küçük bir sıvı çözücü: hız ızgarası kaba, boya ızgarası üç kat ince. Duman ve astral iz bununla akar. */
export class Fluid {
  private velocity!: Pair; private pressure!: Pair; private dyes!: Pair; private curl!: WebGLRenderTarget;
  private iterations = 10;
  constructor(readonly m: FluidMaterials) {}
  get dye(): Texture { return this.dyes[0].texture; }
  get flow(): Texture { return this.velocity[0].texture; }

  build(quality: keyof typeof SMOKE_GRID): void {
    const [w, h, n] = SMOKE_GRID[quality];
    this.iterations = n;
    for (const t of [...(this.velocity ?? []), ...(this.pressure ?? []), ...(this.dyes ?? []), this.curl]) t?.dispose();
    const make = (k: number) => new WebGLRenderTarget(w * k, h * k, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.velocity = [make(1), make(1)]; this.pressure = [make(1), make(1)]; this.dyes = [make(3), make(3)]; this.curl = make(1);
    for (const k of ['divergence', 'pressure', 'project'] as const) (this.m[k].uniforms.uCell!.value as Vector2).set(1 / w, 1 / h);
  }

  step(run: Run): void {
    const { force, divergence, pressure, project, dye } = this.m;
    force.uniforms.uVelocity!.value = this.velocity[0].texture;
    run(force, this.velocity[1]); this.velocity.reverse();
    divergence.uniforms.uVelocity!.value = this.velocity[0].texture;
    run(divergence, this.curl);
    pressure.uniforms.uDivergence!.value = this.curl.texture;
    for (let i = 0; i < this.iterations; i++) {
      pressure.uniforms.uPressure!.value = this.pressure[0].texture;
      run(pressure, this.pressure[1]); this.pressure.reverse();
    }
    project.uniforms.uPressure!.value = this.pressure[0].texture;
    project.uniforms.uVelocity!.value = this.velocity[0].texture;
    run(project, this.velocity[1]); this.velocity.reverse();
    dye.uniforms.uVelocity!.value = this.velocity[0].texture;
    dye.uniforms.uDye!.value = this.dyes[0].texture;
    run(dye, this.dyes[1]); this.dyes.reverse();
  }
}
