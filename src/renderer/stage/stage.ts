import {
  AddEquation, BufferAttribute, BufferGeometry, ClampToEdgeWrapping, CustomBlending, DynamicDrawUsage, FloatType, GLSL3, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry,
  LinearFilter, MaxEquation, Mesh, NearestFilter, NoBlending, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, type Texture, Vector2, Vector3, Vector4,
  VideoTexture, WebGLRenderer, WebGLRenderTarget, type BlendingEquation, type IUniform,
} from 'three';
import { type SpellId, SPELLS } from '../../shared/spells';
import { CAST_SECONDS, type CastId, CASTS } from '../../shared/casts';
import type { HandState, Side, Strokes } from '../../shared/types';
import { Aura, type Music, toInput, type V2, type V3 } from './aura';
import { castBend, castFragment, castSpawn, inkFragment } from './casts';
import { Fluid } from './fluid';
import * as glsl from './shaders';
import * as magic from './spells';

export type Quality = 'low' | 'medium' | 'high';
export interface SpellSettings { left: SpellId | null; right: SpellId | null; size: number; power: number; sparks: number; light: number; quality: Quality }
const QUALITY = { low: { spell: 0.68, side: 64, dpr: 0.85 }, medium: { spell: 0.75, side: 104, dpr: 1 }, high: { spell: 1, side: 168, dpr: 1.5 } };
const LEVELS = 5;
const BONES: [number, number, number][] = [
  [0, 5, 1.7], [0, 9, 1.7], [0, 13, 1.7], [0, 17, 1.7], [5, 17, 1.4], [0, 1, 1.3], [1, 2, 1.25], [2, 3, 1.05], [3, 4, 0.9],
  [5, 6, 1], [6, 7, 0.9], [7, 8, 0.8], [9, 10, 1], [10, 11, 0.9], [11, 12, 0.8], [13, 14, 0.95], [14, 15, 0.85], [15, 16, 0.75], [17, 18, 0.85], [18, 19, 0.75], [19, 20, 0.7],
];
/** Elin büyüyü ne kadar örttüğü. Geçit elin arkasındadır; belirtilmeyenler elin önünde durur. */
const COVER: Partial<Record<SpellId, number>> = { portal: 0.96, smoke: 0.5, mirror: 0.45, whip: 0.1, astral: 0.12 };
/** Büyünün arka planı ne kadar kararttığı. */
const DIM: Record<SpellId, number> = { mandala: 1, portal: 0.95, mirror: 0.45, whip: 0.95, rings: 0.9, astral: 0.9, smoke: 0.55 };
const RATE: Record<SpellId, number> = { mandala: 1, portal: 1.9, mirror: 0.3, whip: 0.7, rings: 0.18, astral: 0.12, smoke: 0.1 };
const SPIN = { mandala: [1, -1.35, 2.1], rings: [1.5, -2.2, 1.1] };
type Uniforms = Record<string, IUniform>;
const u = (o: Record<string, unknown>): Uniforms => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));

function shader(vertexShader: string, fragmentShader: string, uniforms: Uniforms, blend: 'none' | 'add' | 'max' | 'over' = 'none'): ShaderMaterial {
  const equation: BlendingEquation = blend === 'max' ? MaxEquation : AddEquation;
  return new ShaderMaterial({
    glslVersion: GLSL3, vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, transparent: blend !== 'none',
    blending: blend === 'none' ? NoBlending : CustomBlending, blendEquation: equation, blendSrc: OneFactor, blendDst: blend === 'over' ? OneMinusSrcAlphaFactor : OneFactor, side: 2,
  });
}

type Part = Mesh<BufferGeometry, ShaderMaterial>;
/** Bir elin bütün büyülerinin parçaları; yalnızca taşınan büyününkiler çizilir. */
interface Rig { aura: Aura; mandala: Part[]; rings: Part[]; rim: Part; window: Part; glint: Part; shards: Part; core: Part; whip: Part; whipPoints: BufferAttribute }
const two = <T>(make: () => T): [T, T] => [make(), make()];
const v2s = () => two(() => new Vector2());

const INK = 160;
/** Çizilen işaretin izi: çizilirken büyür, tanınınca parlayıp söner, tanınmazsa sessizce kaybolur. */
interface Ink { mesh: Part; points: BufferAttribute; info: BufferAttribute; path: V2[]; tip: V2 | null; flare: number; fade: number; live: boolean }
function inkMesh(): Pick<Ink, 'mesh' | 'points' | 'info'> {
  const geometry = new BufferGeometry(); const index: number[] = [];
  for (let i = 1; i < INK; i++) { const b = i * 2; index.push(b - 2, b - 1, b, b - 1, b + 1, b); }
  const points = new BufferAttribute(new Float32Array(INK * 4), 2).setUsage(DynamicDrawUsage); const info = new BufferAttribute(new Float32Array(INK * 8), 4).setUsage(DynamicDrawUsage);
  geometry.setAttribute('point', points); geometry.setAttribute('info', info); geometry.setIndex(index);
  return { points, info, mesh: new Mesh(geometry, shader(magic.whipVertex, inkFragment, u({ uAspect: 1, uTime: 0, uPx: 0.001, uFlare: 0, uFade: 0, uKind: 0 }), 'add')) };
}
interface Cast { kind: number; t: number; long: number; at: V2; size: number; seed: number }

function whipGeometry(aura: Aura): { geometry: BufferGeometry; points: BufferAttribute } {
  const { strands } = aura.rope; const info: number[] = []; const index: number[] = [];
  for (const [n, s] of strands.entries()) for (let i = 0; i < s.count; i++) {
    const k = i / (s.count - 1); const base = info.length / 4;
    for (const side of [-1, 1]) info.push(k, side, 0, n);
    if (i) index.push(base - 2, base - 1, base, base - 1, base + 1, base);
  }
  const geometry = new BufferGeometry();
  const points = new BufferAttribute(new Float32Array(info.length / 2), 2).setUsage(DynamicDrawUsage);
  geometry.setAttribute('point', points);
  geometry.setAttribute('info', new BufferAttribute(new Float32Array(info), 4).setUsage(DynamicDrawUsage));
  geometry.setIndex(index);
  return { geometry, points };
}

export class Stage {
  private cover: Vector2 = new Vector2(1, 1);
  readonly auras: Record<Side, Aura> = { left: new Aura('left'), right: new Aura('right') };
  settings: SpellSettings = { left: 'mandala', right: 'mandala', size: 0.5, power: 0.5, sparks: 0.5, light: 0.5, quality: 'medium' };
  private renderer: WebGLRenderer;
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad = new PlaneGeometry(2, 2);
  private pass = new Scene();
  private passMesh = new Mesh<BufferGeometry, ShaderMaterial>(this.quad);
  private spellScene = new Scene();
  private maskScene = new Scene();
  private composite = shader(glsl.fullscreenVertex, glsl.compositeFragment.replace('/*CAST*/', castBend), u({
    map: null, uSpell: null, uBloom: null, uWide: null, uMask: null, cover: new Vector2(1, 1), uTexel: new Vector2(), uShock: new Vector3(), presence: 0, time: 0, uDim: 0, uLight: 1, uAspect: 1,
    uField: null, uVeil: null, uShockKind: 0, uCracked: 0, uVeiled: 0, uCK: [-1, -1], uCA: two(() => new Vector4()), uCT: [0, 0],
  }));
  private sim = shader(glsl.fullscreenVertex, glsl.simFragment.replace('/*CAST*/', castSpawn), u({
    uPos: null, uVel: null, uDt: 0, uTime: 0, uBurst: 0, uBridge: 0, uC: [new Vector2(), new Vector2()], uHV: [new Vector2(), new Vector2()],
    uU: [new Vector3(), new Vector3()], uV: [new Vector3(), new Vector3()], uR: [0, 0], uRate: [0, 0], uDrawn: [0, 0], uSpinV: [0, 0], uPull: [0, 0], uSpinA: [0, 0],
    uKind: [0, 0], uRope: Array.from({ length: 32 }, () => new Vector2()), uShift: v2s(), uE: Array.from({ length: 4 }, () => new Vector4()), uEK: [0, 0, 0, 0], uAspect: 1,
  }));
  private trail = shader(glsl.fullscreenVertex, glsl.trailFragment, u({ uNow: null, uOld: null, uFade: new Vector3() }));
  private down = shader(glsl.fullscreenVertex, glsl.downFragment, u({ uTex: null, uStep: new Vector2() }));
  private up = shader(glsl.fullscreenVertex, glsl.upFragment, u({ uTex: null, uStep: new Vector2(), uGain: 1 }), 'add');
  private casts: Cast[] = two(() => ({ kind: -1, t: 0, long: 1, at: [0, 0] as V2, size: 0, seed: 0 }));
  private castParts: Part[] = this.casts.map(() => new Mesh<BufferGeometry, ShaderMaterial>(this.quad, shader(glsl.fullscreenVertex, castFragment, u({ uKind: 0, uT: 0, uLong: 1, uAt: new Vector2(), uSize: 0, uSeed: 0, uAspect: 1, uPx: 0.001, uTime: 0 }), 'add')));
  private inks: Record<Side, Ink> = { left: { ...inkMesh(), path: [], tip: null, flare: 0, fade: 0, live: false }, right: { ...inkMesh(), path: [], tip: null, flare: 0, fade: 0, live: false } };
  private spark = shader(glsl.sparkVertex, glsl.sparkFragment, u({ uPos: null, uVel: null, uSide: 1, uAspect: 1, uPx: 0.001, uShutter: 1 / 40 }), 'add');
  private bridge = shader(glsl.bridgeVertex, glsl.bridgeFragment, u({ uA: new Vector2(), uB: new Vector2(), uAspect: 1, uTime: 0, uPower: 0, uPx: 0.001, uKinds: [0, 0] }), 'add');
  private bridgeMesh = new Mesh(this.quad, this.bridge);
  private rigs: Rig[] = [];
  private veilScene = new Scene();
  private fieldScene = new Scene();
  private ghostScene = new Scene();
  private hands2 = { uC: v2s(), uHV: v2s(), uShift: v2s(), uR: [0, 0], uSpinV: [0, 0], uPull: [0, 0], uKick: [0, 0], uLife: [0, 0], uPower: [0, 0], uFlash: [0, 0], uGrow: [1, 1], uKind: [0, 0] };
  private echo = shader(glsl.fullscreenVertex, magic.echoFragment, u({ uGhost: null, uAmount: new Vector4(), uKinds: this.hands2.uKind, uTime: 0, uAspect: 1 }), 'add');
  private echoMesh = new Mesh(this.quad, this.echo);
  private ghost = shader(magic.ghostVertex, magic.ghostFragment, u({ uAspect: 1 }), 'max');
  private ghostSegs = new InstancedBufferAttribute(new Float32Array(BONES.length * 4 * 4), 4).setUsage(DynamicDrawUsage);
  private ghostRads = new InstancedBufferAttribute(new Float32Array(BONES.length * 4 * 2), 2).setUsage(DynamicDrawUsage);
  private ghostGeometry = new InstancedBufferGeometry();
  private veil = shader(glsl.fullscreenVertex, magic.veilFragment, u({ uDye: null, uFlow: null, uGhost: null, map: null, cover: this.cover0(), uTime: 0, uAspect: 1, uFade: 1, ...this.hands2 }), 'over');
  private veilMesh = new Mesh(this.quad, this.veil);
  private fluid = new Fluid({
    force: shader(glsl.fullscreenVertex, magic.forceFragment, u({ uVelocity: null, uDye: null, uGhost: null, uDt: 0, uTime: 0, uAspect: 1, ...this.hands2 })),
    divergence: shader(glsl.fullscreenVertex, magic.divergenceFragment, u({ uVelocity: null, uCell: new Vector2() })),
    pressure: shader(glsl.fullscreenVertex, magic.pressureFragment, u({ uPressure: null, uDivergence: null, uCell: new Vector2() })),
    project: shader(glsl.fullscreenVertex, magic.projectFragment, u({ uPressure: null, uVelocity: null, uCell: new Vector2() })),
    dye: shader(glsl.fullscreenVertex, magic.dyeFragment, u({ uVelocity: null, uDye: null, uGhost: null, uDt: 0, uTime: 0, uAspect: 1, ...this.hands2 })),
  });
  /** Son dumanın dağılması için kalan süre. */
  private smoking = 0;
  private sparkGeometry = new InstancedBufferGeometry();
  private segs = new InstancedBufferAttribute(new Float32Array((BONES.length + 1) * 2 * 4), 4).setUsage(DynamicDrawUsage);
  private rads = new InstancedBufferAttribute(new Float32Array((BONES.length + 1) * 2 * 2), 2).setUsage(DynamicDrawUsage);
  private maskGeometry = new InstancedBufferGeometry();
  private spellTarget!: WebGLRenderTarget; private trails!: [WebGLRenderTarget, WebGLRenderTarget]; private mips!: WebGLRenderTarget[]; private maskTarget!: WebGLRenderTarget;
  private veilTarget!: WebGLRenderTarget; private fieldTarget!: WebGLRenderTarget; private ghostTarget!: WebGLRenderTarget;
  private particles!: [WebGLRenderTarget, WebGLRenderTarget];
  private videoAspect = 16 / 9;
  private seen = -1; private last = 0; private quiet = 99;
  private burstFrames = 0; private shock = 0; private bridgePower = 0; private dim = 0;
  private built = '';
  private fluidQuality: Quality | null = null;

  constructor(canvas: HTMLCanvasElement, readonly video: HTMLVideoElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.pass.add(this.passMesh);
    this.passMesh.frustumCulled = false;
    for (const aura of [this.auras.left, this.auras.right]) {
      const part = (scene: Scene, fragment: string, blend: 'none' | 'add' | 'over', layer = 0): Part => {
        const material = shader(glsl.discVertex, fragment, u({
          uU: new Vector3(), uV: new Vector3(), uN: new Vector3(), uC: new Vector2(), uR: 0, uZ: 0, uAspect: 1, uLayer: layer, uTime: 0, uDraw: 0, uPower: 0, uSpin: 0,
          uPx: 0.01, uSeed: aura.side === 'left' ? 11 : 47, uFlash: 0, uMix: 0, uFan: 0, uOrderA: 7, uOrderB: 7, uPitch: 0, uKick: 0, uPull: 0, uMask: null, uRes: new Vector2(1, 1),
        }), blend);
        const mesh = new Mesh<BufferGeometry, ShaderMaterial>(this.quad, material);
        scene.add(mesh);
        return mesh;
      };
      const layers = (fragment: string) => [0, 1, 2].map((i) => part(this.spellScene, fragment, 'add', i));
      const { geometry, points } = whipGeometry(aura);
      const whip: Part = new Mesh(geometry, shader(magic.whipVertex, magic.whipFragment, u({ uAspect: 1, uTime: 0, uPower: 0, uPx: 0.001, uKick: 0 }), 'add'));
      this.spellScene.add(whip);
      this.rigs.push({
        aura, whip, whipPoints: points, mandala: layers(glsl.mandalaFragment), rings: layers(magic.ringFragment), rim: part(this.spellScene, magic.rimFragment, 'add'),
        glint: part(this.spellScene, magic.glintFragment, 'add'), core: part(this.spellScene, magic.coreFragment, 'add'),
        window: part(this.veilScene, magic.windowFragment, 'over'), shards: part(this.fieldScene, magic.shardFragment, 'none'),
      });
    }
    this.spellScene.add(this.echoMesh, ...this.castParts, this.inks.left.mesh, this.inks.right.mesh);
    this.veilScene.add(this.veilMesh);
    for (const k of ['position', 'uv']) this.ghostGeometry.setAttribute(k, this.quad.getAttribute(k));
    this.ghostGeometry.setIndex(this.quad.index);
    this.ghostGeometry.setAttribute('seg', this.ghostSegs);
    this.ghostGeometry.setAttribute('rad', this.ghostRads);
    this.ghostGeometry.instanceCount = 0;
    this.ghostScene.add(new Mesh(this.ghostGeometry, this.ghost));
    this.sparkGeometry.setIndex(this.quad.index);
    this.sparkGeometry.setAttribute('position', this.quad.getAttribute('position'));
    this.spellScene.add(this.bridgeMesh, new Mesh(this.sparkGeometry, this.spark));
    this.maskGeometry.setIndex(this.quad.index);
    for (const k of ['position', 'uv']) this.maskGeometry.setAttribute(k, this.quad.getAttribute(k));
    this.maskGeometry.setAttribute('seg', this.segs);
    this.maskGeometry.setAttribute('rad', this.rads);
    this.maskGeometry.instanceCount = 0;
    this.maskScene.add(new Mesh(this.maskGeometry, shader(glsl.maskVertex, glsl.maskFragment, u({ uAspect: 1 }), 'max')));
    for (const s of [this.spellScene, this.maskScene, this.veilScene, this.fieldScene, this.ghostScene]) s.traverse((o) => (o.frustumCulled = false));
    const host = canvas.parentElement!;
    new ResizeObserver(() => this.build()).observe(host);
    this.build();
    this.warmUp();
  }
  private warm: (() => void)[] = [];
  /** Sürücü bir programı asıl ilk çizimde derler (2 saniyeye varan donma). Hepsi yükleme sırasında, kare başına bir tane çizdirilir. */
  private warmUp(): void {
    const targets: [Scene, () => WebGLRenderTarget][] = [[this.spellScene, () => this.spellTarget], [this.veilScene, () => this.veilTarget], [this.fieldScene, () => this.fieldTarget], [this.ghostScene, () => this.ghostTarget], [this.maskScene, () => this.maskTarget]];
    const seen = new Set<string>();
    for (const [scene, target] of targets) for (const mesh of scene.children as Part[]) {
      if (seen.has(mesh.material.fragmentShader)) continue; // Aynı kaynak aynı programı paylaşır.
      seen.add(mesh.material.fragmentShader);
      this.warm.push(() => {
        const shown = scene.children.map((m) => m.visible);
        const geometry = mesh.geometry as InstancedBufferGeometry; const count = geometry.instanceCount;
        for (const m of scene.children) m.visible = m === mesh;
        if (count === 0) geometry.instanceCount = 1;
        this.renderer.setRenderTarget(target()); this.renderer.render(scene, this.camera);
        geometry.instanceCount = count;
        scene.children.forEach((m, i) => { m.visible = shown[i]!; });
      });
    }
    this.warm.push(() => this.fluid.step((m, target) => this.run(m, target)));
  }
  get warming() { return this.warm.length > 0; }
  private cover0() { return this.cover ?? (this.cover = new Vector2(1, 1)); }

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
      for (const t of [this.spellTarget, ...(this.trails ?? []), ...(this.mips ?? []), this.maskTarget, this.veilTarget, this.fieldTarget, this.ghostTarget]) t?.dispose();
      this.spellTarget = hdr(sw, sh);
      this.trails = [hdr(sw, sh), hdr(sw, sh)];
      this.mips = Array.from({ length: LEVELS }, (_, i) => hdr(sw / 2 ** (i + 1), sh / 2 ** (i + 1)));
      this.maskTarget = new WebGLRenderTarget(Math.round(sw / 2), Math.round(sh / 2), { depthBuffer: false });
      this.veilTarget = hdr(sw * 0.75, sh * 0.75);
      this.fieldTarget = hdr(sw, sh);
      // Komşu parçaların kayması birbirine karışmasın.
      this.fieldTarget.texture.minFilter = this.fieldTarget.texture.magFilter = NearestFilter;
      this.ghostTarget = new WebGLRenderTarget(Math.round(sw / 2), Math.round(sh / 2), { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
      if (this.fluidQuality !== this.settings.quality) { this.fluid.build(this.settings.quality); this.fluidQuality = this.settings.quality; this.smoking = 0; }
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
    this.composite.uniforms.map!.value = this.veil.uniforms.map!.value = tex;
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
      const spell = this.settings[side];
      if (spell) this.auras[side].carry(spell);
      if (!hand || !spell) { this.auras[side].see(null, now); continue; }
      const { input, points } = toInput(hand, project);
      this.auras[side].see(input, now, points);
      // Avuç kameraya bakarken büyü elin önündedir; el dönünce parmaklar büyünün önüne geçer.
      const cover = COVER[spell] ?? 0.28 + 0.67 * Math.min(1, Math.max(0, 0.5 - input.facing * 1.4));
      for (const [a, b, w] of BONES) {
        this.segs.setXYZW(n, points[a]![0], points[a]![1], points[b]![0], points[b]![1]);
        this.rads.setXY(n++, input.size * 0.115 * w, cover);
      }
      if (spell === 'portal' || spell === 'rings') { // Ön kol da büyünün önünde ya da içinde kalır.
        const [x, y] = points[0]!; const k = input.size * 2.6;
        this.segs.setXYZW(n, x, y, x - input.v[0] * k, y - input.v[1] * k);
        this.rads.setXY(n++, input.size * 0.27, cover);
      }
    }
    this.maskGeometry.instanceCount = n;
    this.segs.needsUpdate = this.rads.needsUpdate = true;
  }

  burst(): void {
    this.burstFrames = 3;
    this.shock = 1;
    for (const a of Object.values(this.auras)) a.burst();
  }

  /** Kamera koordinatındaki nokta, sahne biriminde. */
  private toScene([x, y]: V2): V2 { const v = this.toView(x, y); return [(v.x - 0.5) * this.aspect, 0.5 - v.y]; }

  /** Çizilmekte olan işaretler; takip karesi başına bir kez gelir. */
  setStrokes(strokes: Strokes): void {
    for (const side of ['left', 'right'] as const) {
      const ink = this.inks[side]; const path = strokes[side];
      ink.live = !!path;
      if (!path) { ink.tip = null; continue; }
      ink.path = path.map((p) => this.toScene(p)); ink.tip = ink.path.at(-1)!; ink.fade = 1; ink.flare = 0;
    }
  }

  /** Bir büyü etkisi başlatır. at kamera koordinatı; path verilirse çizilen iz parlayarak söner. */
  cast(id: CastId | null, at: { x: number; y: number; size: number; paths?: Strokes }): void {
    for (const side of ['left', 'right'] as const) { const path = at.paths?.[side]; if (!path?.length) continue; const ink = this.inks[side]; ink.path = path.map((p) => this.toScene(p)); ink.live = false; ink.flare = id ? 1 : 0.2; ink.fade = 1; }
    if (!id) return;
    // Aynı etki yeniden başlar; yoksa en eski yuva kullanılır.
    const kind = CASTS.indexOf(id); const left = (c: Cast) => (c.kind < 0 ? -1 : c.kind === kind ? -0.5 : c.long - c.t);
    const slot = left(this.casts[0]!) <= left(this.casts[1]!) ? this.casts[0]! : this.casts[1]!;
    const other = this.casts.find((c) => c !== slot && c.kind === kind); if (other) other.kind = -1;
    Object.assign(slot, { kind, t: 0, long: CAST_SECONDS[id], at: this.toScene([at.x, at.y]), size: Math.min(0.42, at.size / this.cover.y), seed: Math.random() * 50 });
    this.quiet = 0;
  }
  private get casting() { return this.casts.some((c) => c.kind >= 0) || this.inks.left.fade > 0 || this.inks.right.fade > 0; }

  private placeCasts(dt: number, time: number, px: number): void {
    const c = this.composite.uniforms; const p = this.sim.uniforms; const emit = p.uE!.value as Vector4[]; const kinds = p.uEK!.value as number[];
    p.uAspect!.value = this.aspect;
    this.casts.forEach((k, i) => {
      if (k.kind >= 0 && (k.t += dt) >= k.long) k.kind = -1;
      const on = k.kind >= 0; const age = k.t / k.long; const mesh = this.castParts[i]!; const m = mesh.material.uniforms;
      (c.uCK!.value as number[])[i] = k.kind; (c.uCT!.value as number[])[i] = k.t; (c.uCA!.value as Vector4[])[i]!.set(k.at[0], k.at[1], k.size, age);
      mesh.visible = on && CASTS[k.kind] !== 'ripple';
      m.uKind!.value = k.kind; m.uT!.value = k.t; m.uLong!.value = k.long; (m.uAt!.value as Vector2).set(...k.at); m.uSize!.value = k.size; m.uSeed!.value = k.seed; m.uAspect!.value = this.aspect; m.uPx!.value = px; m.uTime!.value = time;
      const rate = on ? this.settings.sparks * [2.2 * (1 - age), 2.6 * (1 - age), k.t < 0.42 ? 2 : 0, 2.2 * (1 - age), k.t < 0.3 ? 2.4 : 0, 0.9 * (1 - age), age < 0.7 ? 0.10 : 0, k.t < 0.12 ? 14 : 0, 0.35 * (1 - age), 0.45 * (1 - age), 3 * Math.min(1, age * 6) * (1 - age), 0.9 * (1 - age)][k.kind]! : 0;
      emit[i]!.set(k.at[0], k.at[1], k.size, rate); kinds[i] = Math.max(0, k.kind);
    });
    (['left', 'right'] as const).forEach((side, i) => {
      const ink = this.inks[side]; const tone = this.hands2.uKind[i]!;
      if (!ink.live) { ink.fade = Math.max(0, ink.fade - dt / (ink.flare > 0.05 ? 1.1 : 0.35)); ink.flare *= Math.exp(-dt / 0.5); }
      emit[2 + i]!.set(ink.tip?.[0] ?? 0, ink.tip?.[1] ?? 0, 0.1, ink.live ? this.settings.sparks * 0.5 : 0); kinds[2 + i] = 20 + tone;
      ink.mesh.visible = ink.fade > 0 && ink.path.length > 2;
      if (!ink.mesh.visible) return;
      // Köşeleri yumuşat, tampona sığacak kadar seyrelt.
      const step = Math.max(1, (ink.path.length - 1) / (INK - 1)); const n = Math.min(INK, Math.floor((ink.path.length - 1) / step) + 1);
      const at = (k: number): V2 => { const j = Math.min(ink.path.length - 1, Math.max(0, Math.round(k * step))); const a = ink.path[Math.max(0, j - 1)]!; const b = ink.path[j]!; const d = ink.path[Math.min(ink.path.length - 1, j + 1)]!; return [(a[0] + 2 * b[0] + d[0]) / 4, (a[1] + 2 * b[1] + d[1]) / 4]; };
      const half = 0.017 * (1 + 0.5 * ink.flare);
      for (let k = 0; k < n; k++) {
        const p0 = at(k - 1); const q = at(k); const p1 = at(k + 1); let tx = p1[0] - p0[0]; let ty = p1[1] - p0[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        for (const s of [0, 1]) { const w = (s * 2 - 1) * half; ink.points.setXY(k * 2 + s, q[0] - ty * w, q[1] + tx * w); ink.info.setXYZW(k * 2 + s, k / INK, s * 2 - 1, half, ink.live ? k / (n - 1) : 0.7); }
      }
      ink.points.needsUpdate = ink.info.needsUpdate = true; ink.mesh.geometry.setDrawRange(0, (n - 1) * 6);
      const m = ink.mesh.material.uniforms; m.uAspect!.value = this.aspect; m.uTime!.value = time; m.uPx!.value = px; m.uFlare!.value = ink.flare; m.uFade!.value = ink.fade; m.uKind!.value = tone;
    });
  }

  private run(material: ShaderMaterial, target: WebGLRenderTarget | null): void {
    this.passMesh.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.pass, this.camera);
  }

  /** Astral kopyayı ve elin geçmiş anlarını kanal kanal siluete çevirir. */
  private drawGhosts(now: number): boolean {
    let n = 0;
    const amount = this.echo.uniforms.uAmount!.value as Vector4;
    amount.set(0, 0, 0, 0);
    for (const [h, { aura }] of this.rigs.entries()) {
      if (aura.life <= 0 || !aura.points.length || !['rings', 'astral', 'smoke'].includes(aura.spell)) continue;
      const draw = (points: V2[], channel: number, map: (p: V2) => V2, size: number) => {
        for (const [a, b, w] of BONES) {
          const p = map(points[a]!); const q = map(points[b]!);
          this.ghostSegs.setXYZW(n, p[0], p[1], q[0], q[1]);
          this.ghostRads.setXY(n++, size * 0.15 * w, h * 2 + channel);
        }
      };
      const visible = aura.life * (0.55 + 0.6 * aura.power);
      if (aura.spell === 'rings') {
        // Duran elin izi üstüne biner; yalnızca hareket ederken görünür.
        for (const [i, delay] of [0.2, 0.45].entries()) {
          const old = aura.ago(delay, now); const far = Math.hypot(old[9]![0] - aura.points[9]![0], old[9]![1] - aura.points[9]![1]);
          draw(old, i, (p) => p, aura.size * 0.9);
          amount.setComponent(h * 2 + i, visible * [1, 0.6][i]! * Math.min(1, (far / aura.size) * 3));
        }
      } else {
        const g = this.hands2.uGrow[h]!; const [cx, cy] = aura.center; const s = aura.spell === 'astral' ? aura.shift : [0, 0] as V2;
        draw(aura.points, 0, (p) => [cx + (p[0] - cx) * g + s[0], cy + (p[1] - cy) * g + s[1]], aura.size * g);
        if (aura.spell === 'astral') amount.setComponent(h * 2, visible);
      }
    }
    this.ghostGeometry.instanceCount = n;
    if (!n) return false;
    this.ghostSegs.needsUpdate = this.ghostRads.needsUpdate = true;
    this.ghost.uniforms.uAspect!.value = this.aspect;
    this.renderer.setClearColor(0, 0);
    this.renderer.setRenderTarget(this.ghostTarget); this.renderer.clear(); this.renderer.render(this.ghostScene, this.camera);
    return true;
  }

  private place(mesh: Part, aura: Aura, time: number, px: number, o: { r?: number; z?: number; u?: V3; v?: V3; n?: V3; spin?: number; draw?: number } = {}): void {
    mesh.visible = true;
    const m = mesh.material.uniforms; const r = Math.max(o.r ?? aura.radius, aura.life > 0 ? 0.002 : 0.12);
    (m.uU!.value as Vector3).set(...(o.u ?? aura.u)); (m.uV!.value as Vector3).set(...(o.v ?? aura.v)); (m.uN!.value as Vector3).set(...(o.n ?? aura.n));
    (m.uC!.value as Vector2).set(...aura.anchor);
    m.uR!.value = r; m.uPx!.value = px / r; m.uAspect!.value = this.aspect; m.uTime!.value = time; m.uZ!.value = o.z ?? 0;
    m.uDraw!.value = aura.life > 0 ? (o.draw ?? aura.draw) : 0; m.uPower!.value = aura.power * (0.5 + this.settings.power); m.uSpin!.value = o.spin ?? aura.spin;
    m.uFlash!.value = aura.flash; m.uFan!.value = aura.fan; m.uMix!.value = aura.mix; m.uOrderA!.value = aura.orderA; m.uOrderB!.value = aura.orderB;
    m.uPitch!.value = this.pitch; m.uKick!.value = aura.kick; m.uPull!.value = aura.pull;
  }
  private pitch = 0;

  private placeRings(rig: Rig, time: number, px: number): void {
    const { aura } = rig; const { u, v, n } = aura;
    rig.rings.forEach((mesh, i) => {
      // Her halkanın düzlemi ön kola dik, ama kendi yönünde yatık: eksenler ağır ağır yalpalar.
      const turn = i * 2.1 + aura.spin * [0.35, -0.28, 0.22][i]!; const lean = [0.42, 0.62, 0.5][i]!; const s = Math.sin(lean); const c = Math.cos(lean);
      const mix = (a: V3, p: number, b: V3, q: number): V3 => [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
      const side = mix(u, Math.cos(turn), n, Math.sin(turn)); const other = mix(u, -Math.sin(turn), n, Math.cos(turn));
      const face: V3 = mix(other, c, v, s);
      this.place(mesh, aura, time, px, { r: aura.radius * [1, 0.72, 1.3][i]!, u: side, v: face, n: v, z: [0, 0.28, -0.22][i]!, spin: aura.spin * SPIN.rings[i]!, draw: Math.min(1, aura.draw * 1.5 - i * 0.22) });
      mesh.material.uniforms.uMask!.value = this.maskTarget.texture;
      (mesh.material.uniforms.uRes!.value as Vector2).set(this.spellTarget.width, this.spellTarget.height);
    });
  }

  private placeWhip(rig: Rig, time: number, px: number): void {
    const { aura, whip, whipPoints } = rig; const { pos, strands, length } = aura.rope;
    const info = whip.geometry.getAttribute('info') as BufferAttribute;
    // Perde, ipte duran dalganın boğum sayısını belirler; ses yüksekliği genliğini.
    const lobes = 2 + this.pitch * 6; const swing = length * 0.028 * aura.power;
    let n = 0;
    for (const [id, s] of strands.entries()) for (let i = 0; i < s.count; i++) {
      const at = (s.start + i) * 2; const a = i ? at - 2 : at; const b = i < s.count - 1 ? at + 2 : at;
      let tx = pos[b]! - pos[a]!; let ty = pos[b + 1]! - pos[a + 1]!; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      const k = i / (s.count - 1); const wave = id ? 0 : Math.sin(k * Math.PI * lobes) * Math.sin(time * 17) * swing * Math.min(1, k * 4) * Math.min(1, (1 - k) * 5);
      const half = aura.size * (id ? 0.05 * (1 - k * 0.6) : 0.10 - 0.05 * k);
      for (const side of [-1, 1]) { whipPoints.setXY(n, pos[at]! - ty * (wave + side * half), pos[at + 1]! + tx * (wave + side * half)); info.setZ(n++, half); }
    }
    whipPoints.needsUpdate = info.needsUpdate = true;
    whip.visible = aura.life > 0;
    const m = whip.material.uniforms;
    m.uAspect!.value = this.aspect; m.uTime!.value = time; m.uPx!.value = px; m.uPower!.value = aura.power * (0.5 + this.settings.power) * aura.life; m.uKick!.value = aura.kick;
  }

  render(now: number, live: boolean, music: Music, chord: number): void {
    this.warm.shift()?.();
    const dt = Math.min(0.05, now - this.last || 0.016);
    this.last = now;
    const { left, right } = this.auras;
    const s = this.settings;
    for (const a of [left, right]) a.update(dt, now, music, 0.6 + s.size * 0.8);
    const busy = left.alive || right.alive || this.shock > 0.01 || this.smoking > 0 || this.casting;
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
    this.pitch += (1 - Math.exp(-dt * 8)) * (Math.min(1, Math.max(0, music.pitch)) - this.pitch);
    const p = this.sim.uniforms;
    const w = this.hands2;
    [left, right].forEach((a, i) => {
      const spell = a.alive ? a.spell : 'mandala';
      w.uC[i]!.set(...a.center); w.uHV[i]!.set(...a.velocity); w.uShift[i]!.set(...a.shift);
      w.uR[i] = a.radius; w.uSpinV[i] = a.spinSpeed; w.uPull[i] = a.pull; w.uKick[i] = a.kick; w.uLife[i] = a.life; w.uPower[i] = a.power * (0.5 + s.power); w.uFlash[i] = a.flash;
      w.uGrow[i] = 1.06 + 0.1 * a.power; w.uKind[i] = SPELLS.indexOf(spell);
      (p.uKind!.value as number[])[i] = w.uKind[i]!;
      (p.uShift!.value as Vector2[])[i]!.set(...a.shift);
      if (a.spell === 'whip') for (let n = 0; n < 16; n++) {
        // İlk 12 nokta gövdeye yayılır, son dördü çatalların ucudur.
        const at = n < 12 ? Math.round((n / 11) * 25) : a.rope.strands[1 + ((n - 12) % 3)]!.start + (n < 15 ? 8 : 6);
        (p.uRope!.value as Vector2[])[i * 16 + n]!.set(a.rope.pos[at * 2]!, a.rope.pos[at * 2 + 1]!);
      }
      (p.uC!.value as Vector2[])[i]!.set(...a.anchor);
      (p.uHV!.value as Vector2[])[i]!.set(...a.velocity);
      (p.uU!.value as Vector3[])[i]!.set(...a.u);
      (p.uV!.value as Vector3[])[i]!.set(...a.v);
      (p.uR!.value as number[])[i] = Math.max(a.radius, a.flash > 0.3 ? 0.05 : 0);
      const making = a.draw < 1 ? 1.6 : 0.28 + 0.9 * a.power;
      (p.uRate!.value as number[])[i] = a.life > 0 ? s.sparks * 2.4 * (making + a.pull * 0.8) * RATE[a.spell] : 0;
      (p.uDrawn!.value as number[])[i] = a.draw;
      (p.uSpinV!.value as number[])[i] = a.spinSpeed || a.dir;
      (p.uSpinA!.value as number[])[i] = a.spin;
      (p.uPull!.value as number[])[i] = a.pull;
    });
    this.placeCasts(dt, time, px);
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
    let cracked = false; let window = false;
    for (const rig of this.rigs) {
      const { aura } = rig; const on = aura.life > 0;
      for (const m of [...rig.mandala, ...rig.rings, rig.rim, rig.glint, rig.core, rig.window, rig.shards, rig.whip]) m.visible = false;
      if (!aura.alive) continue;
      if (aura.spell === 'mandala') rig.mandala.forEach((mesh, layer) => {
        if (on || layer === 2) this.place(mesh, aura, time, px, { z: (aura.facing >= 0 ? 1 : -1) * [0, 0.16, 0.34][layer]! * aura.draw, spin: aura.spin * SPIN.mandala[layer]!, draw: Math.min(1, aura.draw * 1.5 - layer * 0.22) });
      });
      else if (aura.spell === 'smoke') this.place(rig.core, aura, time, px, { r: aura.radius * 0.95 });
      else if (!on) { this.place(rig.mandala[2]!, aura, time, px); if (aura.spell !== 'portal') rig.mandala[2]!.visible = false; }
      else if (aura.spell === 'portal') { this.place(rig.rim, aura, time, px); this.place(rig.window, aura, time, px); window = true; }
      else if (aura.spell === 'mirror') { this.place(rig.shards, aura, time, px); this.place(rig.glint, aura, time, px); cracked = true; }
      else if (aura.spell === 'rings') this.placeRings(rig, time, px);
      else if (aura.spell === 'whip') this.placeWhip(rig, time, px);
    }
    const ghosts = this.drawGhosts(now);
    const astral = this.rigs.some((r) => r.aura.life > 0 && r.aura.spell === 'astral');
    const flowing = astral || this.rigs.some((r) => r.aura.alive && r.aura.spell === 'smoke');
    this.smoking = flowing ? 5 : Math.max(0, this.smoking - dt);
    const ghostMap = this.ghostTarget.texture;
    if (!ghosts && this.smoking > 0) { this.renderer.setClearColor(0, 0); this.renderer.setRenderTarget(this.ghostTarget); this.renderer.clear(); }
    this.echoMesh.visible = ghosts;
    Object.assign(this.echo.uniforms.uGhost!, { value: ghostMap }); this.echo.uniforms.uTime!.value = time; this.echo.uniforms.uAspect!.value = aspect;
    if (this.smoking > 0) {
      const { force, dye } = this.fluid.m;
      for (const m of [force, dye]) { m.uniforms.uGhost!.value = ghostMap; m.uniforms.uDt!.value = dt; m.uniforms.uTime!.value = time; m.uniforms.uAspect!.value = aspect; }
      force.uniforms.uDye!.value = this.fluid.dye;
      this.fluid.step((m, target) => this.run(m, target));
      const y = this.veil.uniforms;
      y.uDye!.value = this.fluid.dye; y.uFlow!.value = this.fluid.flow; y.uGhost!.value = ghostMap; y.uTime!.value = time; y.uAspect!.value = aspect; y.uFade!.value = Math.min(1, this.smoking);
    }
    this.veilMesh.visible = this.smoking > 0;
    this.bridgeMesh.visible = this.bridgePower > 0.02;
    const b = this.bridge.uniforms;
    (b.uA!.value as Vector2).set(...left.center); (b.uB!.value as Vector2).set(...right.center);
    b.uAspect!.value = aspect; b.uTime!.value = time; b.uPower!.value = this.bridgePower; b.uPx!.value = px; b.uKinds!.value = this.hands2.uKind;

    const gl = this.renderer;
    (this.maskScene.children[0] as Mesh<BufferGeometry, ShaderMaterial>).material.uniforms.uAspect!.value = aspect;
    gl.setRenderTarget(this.maskTarget); gl.clear(); if (this.maskGeometry.instanceCount) gl.render(this.maskScene, this.camera);
    gl.setClearColor(0, 1);
    gl.setRenderTarget(this.spellTarget); gl.clear(); gl.render(this.spellScene, this.camera);
    gl.setClearColor(0, 0);
    const veiled = window || this.smoking > 0;
    if (veiled) { gl.setRenderTarget(this.veilTarget); gl.clear(); gl.render(this.veilScene, this.camera); }
    if (cracked) { gl.setRenderTarget(this.fieldTarget); gl.clear(); gl.render(this.fieldScene, this.camera); }
    c.uVeiled!.value = veiled ? 1 : 0; c.uCracked!.value = cracked ? 1 : 0;
    c.uVeil!.value = this.veilTarget.texture; c.uField!.value = this.fieldTarget.texture;
    c.uShockKind!.value = this.hands2.uKind[right.life > 0 ? 1 : 0];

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
    const energy = Math.max(...[left, right].map((a) => a.life * (0.5 + a.power * 0.5) * DIM[a.spell]));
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
