import {
  AddEquation, BufferGeometry, ClampToEdgeWrapping, CustomBlending, DynamicDrawUsage, FloatType, GLSL3, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry,
  LinearFilter, MaxEquation, Mesh, NearestFilter, NoBlending, OneFactor, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, type Texture, Vector2, Vector3,
  VideoTexture, WebGLRenderer, WebGLRenderTarget, type BlendingEquation, type IUniform,
} from 'three';
import type { HandState, Side } from '../../shared/types';
import { Aura, type Music, toInput, type V3 } from './aura';
import * as glsl from './shaders';

export type Quality = 'low' | 'medium' | 'high';
export interface SpellSettings { left: boolean; right: boolean; size: number; power: number; sparks: number; light: number; quality: Quality }
const QUALITY = { low: { spell: 0.68, side: 64, dpr: 0.85 }, medium: { spell: 0.75, side: 104, dpr: 1 }, high: { spell: 1, side: 168, dpr: 1.5 } };
const LEVELS = 5;
const BONES: [number, number, number][] = [
  [0, 5, 1.7], [0, 9, 1.7], [0, 13, 1.7], [0, 17, 1.7], [5, 17, 1.4], [0, 1, 1.3], [1, 2, 1.25], [2, 3, 1.05], [3, 4, 0.9],
  [5, 6, 1], [6, 7, 0.9], [7, 8, 0.8], [9, 10, 1], [10, 11, 0.9], [11, 12, 0.8], [13, 14, 0.95], [14, 15, 0.85], [15, 16, 0.75], [17, 18, 0.85], [18, 19, 0.75], [19, 20, 0.7],
];
type Uniforms = Record<string, IUniform>;
const u = (o: Record<string, unknown>): Uniforms => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));

function shader(vertexShader: string, fragmentShader: string, uniforms: Uniforms, blend: 'none' | 'add' | 'max' = 'none'): ShaderMaterial {
  const equation: BlendingEquation = blend === 'max' ? MaxEquation : AddEquation;
  return new ShaderMaterial({
    glslVersion: GLSL3, vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, transparent: blend !== 'none',
    blending: blend === 'none' ? NoBlending : CustomBlending, blendEquation: equation, blendSrc: OneFactor, blendDst: OneFactor, side: 2,
  });
}

export class Stage {
  readonly auras: Record<Side, Aura> = { left: new Aura('left'), right: new Aura('right') };
  settings: SpellSettings = { left: true, right: true, size: 0.5, power: 0.5, sparks: 0.5, light: 0.5, quality: 'medium' };
  private renderer: WebGLRenderer;
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad = new PlaneGeometry(2, 2);
  private pass = new Scene();
  private passMesh = new Mesh<BufferGeometry, ShaderMaterial>(this.quad);
  private spellScene = new Scene();
  private maskScene = new Scene();
  private composite = shader(glsl.fullscreenVertex, glsl.compositeFragment, u({
    map: null, uSpell: null, uBloom: null, uWide: null, uMask: null, cover: new Vector2(1, 1), uTexel: new Vector2(), uShock: new Vector3(), presence: 0, time: 0, uDim: 0, uLight: 1, uAspect: 1,
  }));
  private sim = shader(glsl.fullscreenVertex, glsl.simFragment, u({
    uPos: null, uVel: null, uDt: 0, uTime: 0, uBurst: 0, uBridge: 0, uC: [new Vector2(), new Vector2()], uHV: [new Vector2(), new Vector2()],
    uU: [new Vector3(), new Vector3()], uV: [new Vector3(), new Vector3()], uR: [0, 0], uRate: [0, 0], uDrawn: [0, 0], uSpinV: [0, 0], uPull: [0, 0], uSpinA: [0, 0],
  }));
  private trail = shader(glsl.fullscreenVertex, glsl.trailFragment, u({ uNow: null, uOld: null, uFade: new Vector3() }));
  private down = shader(glsl.fullscreenVertex, glsl.downFragment, u({ uTex: null, uStep: new Vector2() }));
  private up = shader(glsl.fullscreenVertex, glsl.upFragment, u({ uTex: null, uStep: new Vector2(), uGain: 1 }), 'add');
  private spark = shader(glsl.sparkVertex, glsl.sparkFragment, u({ uPos: null, uVel: null, uSide: 1, uAspect: 1, uPx: 0.001, uShutter: 1 / 40 }), 'add');
  private bridge = shader(glsl.bridgeVertex, glsl.bridgeFragment, u({ uA: new Vector2(), uB: new Vector2(), uAspect: 1, uTime: 0, uPower: 0, uPx: 0.001 }), 'add');
  private bridgeMesh = new Mesh(this.quad, this.bridge);
  private discs: { aura: Aura; layer: number; mesh: Mesh<PlaneGeometry, ShaderMaterial> }[] = [];
  private sparkGeometry = new InstancedBufferGeometry();
  private segs = new InstancedBufferAttribute(new Float32Array(BONES.length * 2 * 4), 4).setUsage(DynamicDrawUsage);
  private rads = new InstancedBufferAttribute(new Float32Array(BONES.length * 2 * 2), 2).setUsage(DynamicDrawUsage);
  private maskGeometry = new InstancedBufferGeometry();
  private spellTarget!: WebGLRenderTarget; private trails!: [WebGLRenderTarget, WebGLRenderTarget]; private mips!: WebGLRenderTarget[]; private maskTarget!: WebGLRenderTarget;
  private particles!: [WebGLRenderTarget, WebGLRenderTarget];
  private videoAspect = 16 / 9;
  private cover = new Vector2(1, 1);
  private seen = -1; private last = 0; private quiet = 99;
  private burstFrames = 0; private shock = 0; private bridgePower = 0; private dim = 0;
  private built = '';

  constructor(canvas: HTMLCanvasElement, readonly video: HTMLVideoElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.pass.add(this.passMesh);
    this.passMesh.frustumCulled = false;
    for (const aura of [this.auras.left, this.auras.right]) {
      for (let layer = 0; layer < 3; layer++) {
        const material = shader(glsl.discVertex, glsl.mandalaFragment, u({
          uU: new Vector3(), uV: new Vector3(), uN: new Vector3(), uC: new Vector2(), uR: 0, uZ: 0, uAspect: 1, uLayer: layer, uTime: 0, uDraw: 0, uPower: 0, uSpin: 0,
          uPx: 0.01, uSeed: aura.side === 'left' ? 11 : 47, uFlash: 0, uMix: 0, uFan: 0, uOrderA: 7, uOrderB: 7,
        }), 'add');
        const mesh = new Mesh(this.quad, material);
        this.discs.push({ aura, layer, mesh });
        this.spellScene.add(mesh);
      }
    }
    this.sparkGeometry.setIndex(this.quad.index);
    this.sparkGeometry.setAttribute('position', this.quad.getAttribute('position'));
    this.spellScene.add(this.bridgeMesh, new Mesh(this.sparkGeometry, this.spark));
    this.maskGeometry.setIndex(this.quad.index);
    for (const k of ['position', 'uv']) this.maskGeometry.setAttribute(k, this.quad.getAttribute(k));
    this.maskGeometry.setAttribute('seg', this.segs);
    this.maskGeometry.setAttribute('rad', this.rads);
    this.maskGeometry.instanceCount = 0;
    this.maskScene.add(new Mesh(this.maskGeometry, shader(glsl.maskVertex, glsl.maskFragment, u({ uAspect: 1 }), 'max')));
    for (const s of [this.spellScene, this.maskScene]) s.traverse((o) => (o.frustumCulled = false));
    const host = canvas.parentElement!;
    new ResizeObserver(() => this.build()).observe(host);
    this.build();
  }

  private get aspect() { const c = this.renderer.domElement; return c.width / Math.max(1, c.height); }

  /** Boyut veya kalite değişince ara dokuları kurar. */
  build(): void {
    const host = this.renderer.domElement.parentElement!;
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    const q = QUALITY[this.settings.quality];
    const dpr = Math.min(devicePixelRatio, q.dpr);
    const key = `${w}x${h}@${dpr}${this.settings.quality}`;
    if (key !== this.built) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      const sw = Math.round(w * dpr * q.spell); const sh = Math.round(h * dpr * q.spell);
      const hdr = (x: number, y: number) => new WebGLRenderTarget(Math.max(1, Math.round(x)), Math.max(1, Math.round(y)), { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping });
      for (const t of [this.spellTarget, ...(this.trails ?? []), ...(this.mips ?? []), this.maskTarget]) t?.dispose();
      this.spellTarget = hdr(sw, sh);
      this.trails = [hdr(sw, sh), hdr(sw, sh)];
      this.mips = Array.from({ length: LEVELS }, (_, i) => hdr(sw / 2 ** (i + 1), sh / 2 ** (i + 1)));
      this.maskTarget = new WebGLRenderTarget(Math.round(sw / 2), Math.round(sh / 2), { depthBuffer: false });
      if (this.sparkGeometry.instanceCount !== q.side ** 2) {
        for (const t of this.particles ?? []) t.dispose();
        const make = () => new WebGLRenderTarget(q.side, q.side, { count: 2, type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
        this.particles = [make(), make()];
        this.sparkGeometry.instanceCount = q.side ** 2;
        this.spark.uniforms.uSide!.value = q.side;
      }
      this.built = key;
    }
    const view = w / h;
    this.cover.set(view > this.videoAspect ? 1 : view / this.videoAspect, view > this.videoAspect ? this.videoAspect / view : 1);
    (this.composite.uniforms.cover!.value as Vector2).copy(this.cover);
    this.quiet = 0;
  }

  attach(): void {
    const tex = new VideoTexture(this.video);
    tex.minFilter = tex.magFilter = LinearFilter;
    (this.composite.uniforms.map!.value as VideoTexture | null)?.dispose();
    this.composite.uniforms.map!.value = tex;
    this.videoAspect = this.video.videoWidth / this.video.videoHeight || 16 / 9;
    this.build();
  }

  /** Kamera koordinatı (0..1) kırpılmış sahnede nereye düşüyor? */
  toView(x: number, y: number) { return { x: (x - 0.5) / this.cover.x + 0.5, y: (y - 0.5) / this.cover.y + 0.5 }; }

  setHands(hands: HandState[], now: number): void {
    const aspect = this.aspect;
    const project = (p: { x: number; y: number; z: number }): V3 => {
      const v = this.toView(p.x, p.y);
      return [(v.x - 0.5) * aspect, 0.5 - v.y, (-p.z * aspect * 0.8) / this.cover.x];
    };
    let n = 0;
    for (const side of ['left', 'right'] as const) {
      const hand = hands.find((h) => h.side === side);
      if (!hand || !this.settings[side]) { this.auras[side].see(null, now); continue; }
      const { input, points } = toInput(hand, project);
      this.auras[side].see(input, now);
      // Avuç kameraya bakarken büyü elin önündedir; el dönünce parmaklar büyünün önüne geçer.
      const cover = 0.28 + 0.67 * Math.min(1, Math.max(0, 0.5 - input.facing * 1.4));
      for (const [a, b, w] of BONES) {
        this.segs.setXYZW(n, points[a]![0], points[a]![1], points[b]![0], points[b]![1]);
        this.rads.setXY(n++, input.size * 0.115 * w, cover);
      }
    }
    this.maskGeometry.instanceCount = n;
    this.segs.needsUpdate = this.rads.needsUpdate = true;
  }

  burst(): void {
    this.burstFrames = 3;
    this.shock = 1;
    for (const a of Object.values(this.auras)) a.kick = 1;
  }

  private run(material: ShaderMaterial, target: WebGLRenderTarget | null): void {
    this.passMesh.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.pass, this.camera);
  }

  render(now: number, live: boolean, music: Music, chord: number): void {
    const dt = Math.min(0.05, now - this.last || 0.016);
    this.last = now;
    const { left, right } = this.auras;
    const s = this.settings;
    for (const a of [left, right]) a.update(dt, now, music, 0.6 + s.size * 0.8);
    const busy = left.alive || right.alive || this.shock > 0.01;
    this.quiet = busy ? 0 : this.quiet + dt;
    const frames = this.video.getVideoPlaybackQuality().totalVideoFrames;
    const fresh = frames !== this.seen;
    this.seen = frames;
    const c = this.composite.uniforms;
    c.presence!.value += ((live ? 1 : 0) - c.presence!.value) * 0.08;
    // Büyü yokken ve kamera yeni kare vermemişken ekran kartını takibe bırak.
    if (this.quiet > 2.5 && !fresh) return;

    const aspect = this.aspect;
    const px = 1 / this.spellTarget.height;
    const time = now % 1000;
    const p = this.sim.uniforms;
    [left, right].forEach((a, i) => {
      (p.uC!.value as Vector2[])[i]!.set(...a.center);
      (p.uHV!.value as Vector2[])[i]!.set(...a.velocity);
      (p.uU!.value as Vector3[])[i]!.set(...a.u);
      (p.uV!.value as Vector3[])[i]!.set(...a.v);
      (p.uR!.value as number[])[i] = Math.max(a.radius, a.flash > 0.3 ? 0.05 : 0);
      const making = a.draw < 1 ? 1.6 : 0.28 + 0.9 * a.power;
      (p.uRate!.value as number[])[i] = a.life > 0 ? s.sparks * 2.4 * (making + a.pull * 0.8) : 0;
      (p.uDrawn!.value as number[])[i] = a.draw;
      (p.uSpinV!.value as number[])[i] = a.spinSpeed || a.dir;
      (p.uSpinA!.value as number[])[i] = a.spin;
      (p.uPull!.value as number[])[i] = a.pull;
    });
    const both = left.life > 0.5 && right.life > 0.5;
    const gap = Math.hypot(left.center[0] - right.center[0], left.center[1] - right.center[1]);
    const want = both ? Math.max(Math.min(1, Math.max(0, (0.62 - gap) / 0.2)), chord) : 0;
    this.bridgePower += (1 - Math.exp(-dt * 6)) * (want - this.bridgePower);
    p.uBridge!.value = this.bridgePower;
    p.uBurst!.value = this.burstFrames > 0 ? 1 : 0;
    this.burstFrames--;
    p.uDt!.value = dt;
    p.uTime!.value = time;
    const [from, to] = this.particles;
    p.uPos!.value = from.textures[0]; p.uVel!.value = from.textures[1];
    this.run(this.sim, to);
    this.particles = [to, from];

    const k = this.spark.uniforms;
    k.uPos!.value = to.textures[0]; k.uVel!.value = to.textures[1]; k.uAspect!.value = aspect; k.uPx!.value = px;
    for (const { aura, layer, mesh } of this.discs) {
      mesh.visible = aura.alive && (aura.life > 0 || layer === 2);
      if (!mesh.visible) continue;
      const m = mesh.material.uniforms;
      (m.uU!.value as Vector3).set(...aura.u); (m.uV!.value as Vector3).set(...aura.v); (m.uN!.value as Vector3).set(...aura.n);
      (m.uC!.value as Vector2).set(...aura.center);
      const r = Math.max(aura.radius, aura.life > 0 ? 0.002 : 0.12);
      m.uR!.value = r; m.uPx!.value = px / r; m.uAspect!.value = aspect; m.uTime!.value = time;
      m.uZ!.value = (aura.facing >= 0 ? 1 : -1) * [0, 0.16, 0.34][layer]! * aura.draw;
      m.uDraw!.value = aura.life > 0 ? Math.min(1, aura.draw * 1.5 - layer * 0.22) : 0;
      m.uPower!.value = aura.power * (0.5 + s.power);
      m.uSpin!.value = aura.spin * [1, -1.35, 2.1][layer]!;
      m.uFlash!.value = aura.flash; m.uFan!.value = aura.fan;
      m.uMix!.value = aura.mix; m.uOrderA!.value = aura.orderA; m.uOrderB!.value = aura.orderB;
    }
    this.bridgeMesh.visible = this.bridgePower > 0.02;
    const b = this.bridge.uniforms;
    (b.uA!.value as Vector2).set(...left.center); (b.uB!.value as Vector2).set(...right.center);
    b.uAspect!.value = aspect; b.uTime!.value = time; b.uPower!.value = this.bridgePower; b.uPx!.value = px;

    const gl = this.renderer;
    gl.setClearColor(0, 1);
    gl.setRenderTarget(this.spellTarget); gl.clear(); gl.render(this.spellScene, this.camera);
    (this.maskScene.children[0] as Mesh<BufferGeometry, ShaderMaterial>).material.uniforms.uAspect!.value = aspect;
    gl.setRenderTarget(this.maskTarget); gl.clear(); if (this.maskGeometry.instanceCount) gl.render(this.maskScene, this.camera);

    const [old, next] = this.trails;
    this.trail.uniforms.uNow!.value = this.spellTarget.texture;
    this.trail.uniforms.uOld!.value = old.texture;
    (this.trail.uniforms.uFade!.value as Vector3).set(0.5, 0.36, 0.28).toArray().forEach((v, i) => (this.trail.uniforms.uFade!.value as Vector3).setComponent(i, v ** (dt * 60)));
    this.run(this.trail, next);
    this.trails = [next, old];

    let source: Texture = next.texture;
    let size = [next.width, next.height];
    for (const m of this.mips) {
      this.down.uniforms.uTex!.value = source;
      (this.down.uniforms.uStep!.value as Vector2).set(1 / size[0]!, 1 / size[1]!);
      this.run(this.down, m);
      source = m.texture;
      size = [m.width, m.height];
    }
    // Geniş katman ışık haritasıdır; geri kalanlar üst üste toplanıp parlama olur.
    for (let i = LEVELS - 1; i > 0; i--) {
      const m = this.mips[i]!;
      this.up.uniforms.uTex!.value = m.texture;
      this.up.uniforms.uGain!.value = 0.6;
      (this.up.uniforms.uStep!.value as Vector2).set(0.5 / m.width, 0.5 / m.height);
      this.run(this.up, this.mips[i - 1]!);
    }

    this.shock = Math.max(0, this.shock - dt / 0.65);
    const energy = Math.max(left.life * (0.5 + left.power * 0.5), right.life * (0.5 + right.power * 0.5));
    this.dim += (1 - Math.exp(-dt * 5)) * (Math.min(1, energy) - this.dim);
    c.uSpell!.value = next.texture; c.uBloom!.value = this.mips[0]!.texture; c.uWide!.value = this.mips[LEVELS - 2]!.texture; c.uMask!.value = this.maskTarget.texture;
    (c.uTexel!.value as Vector2).set(1 / gl.domElement.width, 1 / gl.domElement.height);
    const cx = both ? (left.center[0] + right.center[0]) / 2 : right.life > 0 ? right.center[0] : left.center[0];
    const cy = both ? (left.center[1] + right.center[1]) / 2 : right.life > 0 ? right.center[1] : left.center[1];
    if (this.shock > 0.98) (c.uShock!.value as Vector3).set(cx, cy, this.shock); else (c.uShock!.value as Vector3).z = this.shock;
    c.time!.value = time; c.uDim!.value = this.dim; c.uLight!.value = s.light * 2; c.uAspect!.value = aspect;
    this.run(this.composite, null);
  }
}
