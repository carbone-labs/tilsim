import { LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, VideoTexture, WebGLRenderer } from 'three';

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
// Kamera bir "oda" gibi durur: renk çekilir, kenarlar kararır. Işık ve renk 3. aşamada büyülere kalır.
const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform vec2 cover;
  uniform float presence;
  uniform float time;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec2 uv = (vUv - 0.5) * cover + 0.5;
    vec3 c = texture2D(map, vec2(1.0 - uv.x, uv.y)).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, 0.55);
    c = pow(c, vec3(1.18)) * vec3(0.80, 0.77, 0.72);
    vec2 d = (vUv - 0.5) * vec2(1.05, 1.2);
    c *= 1.0 - smoothstep(0.18, 0.85, length(d)) * 0.8;
    c += (hash(gl_FragCoord.xy + fract(time) * 61.0) - 0.5) * 0.022;
    gl_FragColor = vec4(mix(vec3(0.045, 0.047, 0.05), c, presence), 1.0);
  }
`;

export class Stage {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material = new ShaderMaterial({
    vertexShader, fragmentShader, depthTest: false,
    uniforms: { map: { value: null }, cover: { value: new Vector2(1, 1) }, presence: { value: 0 }, time: { value: 0 } },
  });
  private aspect = 16 / 9;
  private cover = new Vector2(1, 1);
  private seen = -1;

  constructor(canvas: HTMLCanvasElement, readonly video: HTMLVideoElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.scene.add(new Mesh(new PlaneGeometry(2, 2), this.material));
    const host = canvas.parentElement!;
    new ResizeObserver(() => this.resize(host.clientWidth, host.clientHeight)).observe(host);
    this.resize(host.clientWidth, host.clientHeight);
  }

  /** Sayaç aynı kalmışsa ekrandaki kamera karesi değişmemiştir. */
  hasNewFrame(): boolean {
    const n = this.video.getVideoPlaybackQuality().totalVideoFrames;
    const fresh = n !== this.seen;
    this.seen = n;
    return fresh;
  }

  attach(): void {
    const tex = new VideoTexture(this.video);
    tex.minFilter = tex.magFilter = LinearFilter;
    (this.material.uniforms.map!.value as VideoTexture | null)?.dispose();
    this.material.uniforms.map!.value = tex;
    this.aspect = this.video.videoWidth / this.video.videoHeight || 16 / 9;
    this.resize(this.renderer.domElement.clientWidth, this.renderer.domElement.clientHeight);
  }

  private resize(w: number, h: number): void {
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
    this.renderer.setSize(w, h, false);
    const view = w / h;
    this.cover.set(view > this.aspect ? 1 : view / this.aspect, view > this.aspect ? this.aspect / view : 1);
    (this.material.uniforms.cover!.value as Vector2).copy(this.cover);
  }

  /** Kamera koordinatı (0..1) kırpılmış sahnede nereye düşüyor? */
  toView(x: number, y: number) { return { x: (x - 0.5) / this.cover.x + 0.5, y: (y - 0.5) / this.cover.y + 0.5 }; }

  render(seconds: number, live: boolean): void {
    const u = this.material.uniforms;
    u.presence!.value += ((live ? 1 : 0) - u.presence!.value) * 0.08;
    u.time!.value = seconds % 100;
    this.renderer.render(this.scene, this.camera);
  }
}
