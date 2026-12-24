import { ember, noise, stroke, tone } from './shaders';

const camera = /* glsl */ `uniform sampler2D map; uniform vec2 cover; vec3 cam(vec2 v) { vec2 u = (v - .5) * cover + .5; return texture(map, vec2(1. - u.x, u.y)).rgb; }`;
const fbm = /* glsl */ `float fbm(vec2 q) { return noise2(q) * .52 + noise2(q * 2.07 + 13.1) * .27 + noise2(q * 4.3 + 31.7) * .14 + noise2(q * 8.9 + 7.9) * .07; }`;

/* ---- Kıvılcım Geçidi ---- */
// Kenarın biçimi iki geçişte de aynı olmalı: pencere ile alev aynı eğriyi izler.
const rim = /* glsl */ `
  float rimAt(vec2 d, float t) { return 1. + (noise2(d * 1.7 + t * .9) - .5) * .10 + (noise2(d * 5.5 - t * 2.1) - .5) * .045; }
`;
/** Geçidin öteki yanı: sıradağlar, sis ve alçak bir ay. Katmanlar elin konumuna göre farklı hızda kayar. */
export const windowFragment = /* glsl */ `
  precision highp float; uniform float uTime, uR, uPitch, uPower, uPx; uniform vec2 uC; uniform vec3 uN; in vec2 p; out vec4 o;
  ${noise}${fbm}${rim}
  void main() {
    float r = length(p); vec2 d = p / max(r, 1e-3); float edge = rimAt(d, uTime);
    if (r > edge + .01) discard;
    // Kenara doğru mercek gibi bükülür; eğim bakış yönünü değiştirir.
    vec2 q = p * (1. - .16 * r * r) * uR * 1.55 + uN.xy * .34;
    float yaw = uC.x * .5 + uPitch * .9;
    vec2 sky = vec2(q.x + yaw * .25, q.y);
    float h = q.y + .10 + uC.y * .10;
    vec3 c = mix(vec3(.30, .50, .52), vec3(.015, .055, .085), smoothstep(-.05, .46, h));
    c = mix(c, vec3(.85, .74, .52), .55 * exp(-max(h, 0.) * 9.));
    vec2 star = floor(sky * 150.); float s = hash(star);
    c += step(.992, s) * smoothstep(.16, .4, h) * (.5 + .5 * sin(uTime * (2. + s * 900.))) * .8 * smoothstep(.5, .1, length(fract(sky * 150.) - .5));
    float moon = length(sky - vec2(yaw * .25 + .12, .24));
    c = mix(c, vec3(.92, .88, .76) * (.45 + .75 * fbm(sky * 30.)) * (.55 + .45 * smoothstep(-.05, .04, sky.x - yaw * .25 - .12 + sky.y - .24)), smoothstep(.057, .053, moon)); c += vec3(.30, .38, .36) * exp(-moon * 11.) * smoothstep(.05, .06, moon);
    float veil = fbm(vec2(sky.x * 3.2 - uTime * .035, sky.y * 9.));
    c = mix(c, vec3(.42, .54, .53), smoothstep(.48, .8, veil) * .4 * smoothstep(.36, .08, h));
    for (float i = 0.; i < 5.; i++) {
      float near = i / 4., x = q.x * (1.6 + i * .65) + yaw * (.5 + i * .75) + i * 17.3;
      float ridge = 1. - abs(noise2(vec2(x * 2.6, i)) * 2. - 1.);
      float top = .105 - i * .085 + (ridge * .13 + noise2(vec2(x * 8., i + 3.)) * .035 + noise2(vec2(x * 26., i + 9.)) * .010) * (1. + near * .35);
      float below = top - h;
      if (below < -.004) continue;
      vec3 rock = mix(vec3(.17, .29, .31), vec3(.008, .018, .024), pow(near, .7));
      // Ay ışığı sırtları yalar, vadileri sis doldurur.
      rock += vec3(.55, .54, .44) * smoothstep(.022, .0, below) * (1. - near * .6) * noise2(vec2(x * 15., 2.));
      float mist = smoothstep(.02, .20, below) * (.55 + .45 * noise2(vec2(x * 2. - uTime * .12, h * 14.)));
      rock = mix(rock, vec3(.33, .46, .46) * (1. - near * .62), mist * (.85 - near * .3));
      c = mix(c, rock, smoothstep(-.003, .003, below));
    }
    // Kenardaki ateş içeriyi yalar.
    c += vec3(1.3, .36, .05) * exp(-(edge - r) * 9.) * (.35 + .7 * uPower);
    c *= .75 + .5 * smoothstep(1., .2, r);
    float a = smoothstep(edge + .005, edge - .012, r); o = vec4(c * a, a);
  }
`;
export const rimFragment = /* glsl */ `
  precision highp float; uniform float uTime, uPower, uPx, uFlash, uSpin, uDraw; in vec2 p; out vec4 o;
  ${noise}${ember}${rim}
  void main() {
    float r = length(p); if (r < .55) discard;
    vec2 d = p / r; float edge = rimAt(d, uTime), e = r - edge, core = 0., glow = 0.;
    // Birbirine dolanan akkor teller.
    for (float i = 0.; i < 5.; i++) {
      float a = uSpin * (1. + i * .16); vec2 k = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
      float off = (noise2(k * (2.6 + i) + i * 7. + uTime * .7) - .5) * .11 + (noise2(k * 11. + i * 3. - uTime * 1.6) - .5) * .028;
      float w = .003 + .011 * pow(noise2(k * 6. + i * 11.), 2.), x = abs(e - off);
      float lit = smoothstep(.26, .46, noise2(k * 4.2 + i * 5. + uTime));
      core += smoothstep(w + uPx, w * .3, x) * lit * 1.25; glow += lit * .0052 / (x + .012) * smoothstep(.10, 0., x);
    }
    // Teğet yönde uzayan alevler; dışa uzun, içe kısa.
    float reach = e > 0. ? 1. : 3.2, l = abs(e) * reach, b = atan(d.y, d.x) - uSpin * 1.15 + e * 3.4;
    vec3 q = vec3(cos(b) * 4.4, sin(b) * 4.4, l * 4. - uTime * 2.1);
    float m = noise3(q) * .52 + noise3(q * 2.6 + 5.) * .3 + noise3(q * vec3(6.7, 6.7, 3.)) * .18;
    float tongue = pow(max(0., 1. - abs(m * 2. - 1.) - l * 1.25), 5.) * smoothstep(.5, .06, l);
    glow += tongue * (1. + 2. * uPower);
    float power = .5 + .75 * uPower + uFlash;
    core = min(core, 2.6) * power; glow = min(glow, 2.6) * power;
    o = vec4(ember(clamp(.36 + core * .34, 0., 1.)) * core * .85 + ember(clamp(.14 + glow * .24, 0., .85)) * glow * .32, 1.);
  }
`;

/* ---- Ayna Kırığı ---- */
const shards = /* glsl */ `
  uniform float uTime, uDraw, uPower, uPitch, uKick, uPull, uPx, uSeed, uFlash;
  const float TAU = 6.2831853;
  struct Shard { float id, edge, live; vec2 mid; };
  float cut(float j, float s) { return j < .5 ? .0 : j < 1.5 ? .20 + .10 * hash(vec2(s, 1.)) : j < 2.5 ? .42 + .14 * hash(vec2(s, 2.)) : j < 3.5 ? .70 + .16 * hash(vec2(s, 3.)) : .94 + .46 * hash(vec2(s, 4.)); }
  float spoke(float i) { return (i + .72 * (hash(vec2(mod(i, 15.), uSeed)) - .5)) / 15. * TAU; }
  // Camdaki gerçek kırık: merkezden çıkan düzensiz ışınlar ve aralarındaki düz kirişler.
  Shard shardAt(vec2 q) {
    float a = mod(atan(q.y, q.x), TAU), i = floor(a / TAU * 15.);
    if (a < spoke(i)) i--; else if (a >= spoke(i + 1.)) i++;
    float a0 = spoke(i), a1 = spoke(i + 1.), s = mod(i, 15.) + uSeed * 3.;
    float am = (a0 + a1) * .5, half_ = (a1 - a0) * .5; vec2 m = vec2(cos(am), sin(am));
    float tilt = (hash(vec2(s, 8.)) - .5) * .9, along = dot(q, m) + dot(q, vec2(-m.y, m.x)) * tilt;
    float j = 0.; for (float k = 1.; k < 4.; k++) if (along > cut(k, s)) j = k;
    float lo = cut(j, s), hi = cut(j + 1., s), r = length(q);
    float side = min(r * sin(clamp(abs(a - a0), 0., 1.5)), r * sin(clamp(abs(a1 - a), 0., 1.5)));
    Shard x; x.id = hash(vec2(s * 5.3, j + 2.)); x.edge = min(side, min(j < .5 ? 9. : along - lo, hi - along)); x.mid = m * (lo + hi) * .5;
    // Bazı büyük parçalar bir kez daha çatlar.
    if (j > .5 && x.id > .45) {
      float t = x.id * 40.; vec2 n = vec2(cos(t), sin(t)); float c = dot(q - x.mid, n);
      x.edge = min(x.edge, abs(c)); if (c > 0.) { x.id = fract(x.id * 7.7); x.mid += n * .06; } else x.mid -= n * .06;
    }
    float front = uDraw * 1.7 - length(x.mid) - x.id * .18;
    x.live = along > hi ? 0. : smoothstep(0., .12, front) * (1. - uPull * smoothstep(.2, .9, length(x.mid) + x.id * .3));
    return x;
  }
`;
/** Kamera görüntüsünün nereden okunacağını yazar: xy kayma, z parça parlaklığı, w kapsama. */
export const shardFragment = /* glsl */ `
  precision highp float; uniform vec3 uU, uV; uniform float uR, uAspect; in vec2 p; out vec4 o; ${noise}${shards}
  void main() {
    Shard s = shardAt(p); if (s.live < .02) discard;
    float amount = s.live * (.35 + .9 * uPower + uKick * 1.6), h = s.id * TAU, wob = sin(uTime * (.5 + s.id) + h);
    // Parça yerinden oynar: dışa kayar, kendi çevresinde döner; kimisi görüntüyü ayna gibi katlar.
    vec2 shift = normalize(s.mid + 1e-4) * (.05 + .16 * s.id + wob * .025) * amount;
    float t = (s.id - .5) * .8 * amount + wob * .05; vec2 x = p - s.mid;
    x = mat2(cos(t), -sin(t), sin(t), cos(t)) * x;
    if (fract(s.id * 13.) < .42) { float f = h + uPitch * 2.4; vec2 n = vec2(cos(f), sin(f)); x -= 2. * dot(x, n) * n * smoothstep(.2, .7, s.live); }
    vec2 e = (s.mid + x - shift - p) * smoothstep(.06, .34, length(p)) * uR;
    vec2 v = uU.xy * e.x + uV.xy * e.y;
    float facet = .5 + .5 * sin(h * 3. + uTime * .7 + uPitch * 5.);
    o = vec4(v / vec2(uAspect, 1.), mix(1., mix(.62, 1.42, facet * facet), smoothstep(.12, .45, length(p))), s.live);
  }
`;
export const glintFragment = /* glsl */ `
  precision highp float; in vec2 p; out vec4 o; ${noise}${shards}
  void main() {
    Shard s = shardAt(p); if (s.live < .02) discard;
    float r = length(p), along = atan(p.y, p.x);
    // Kırık yüzeyi ışığı yer yer yakalar: çizgi her yerde aynı parlaklıkta değildir.
    float catch_ = pow(noise2(p * 4.5 + vec2(uTime * .35, s.id * 9.)), 4.) * 5. * smoothstep(.04, .4, r);
    float w = .0006 + .0040 * hash(vec2(s.id, 3.)) * noise2(p * 13.);
    float line = smoothstep(w + uPx * 1.1, w * .3, s.edge) * (.07 + catch_);
    float bevel = exp(-s.edge * 60.) * catch_ * .16;
    float sweep = fract(uTime * .11 + s.id * 3.), flare = exp(-pow((sweep - .5) * 14., 2.)) * smoothstep(.02, .09, s.edge) * .16;
    float k = s.id * 6.28 + along * 2. + s.edge * 30.;
    vec3 prism = .55 + .45 * cos(k + vec3(0., 2.1, 4.2));
    float front = exp(-abs(uDraw * 1.7 - r) * 16.) * step(uDraw, .999) * exp(-s.edge * 60.) * 4.;
    float power = .45 + .9 * uPower + uFlash * 2.;
    vec3 c = vec3(1.35, 1.5, 1.5) * (line * 1.5 + front) + mix(vec3(1.), prism * 1.7, .75) * (bevel + flare);
    o = vec4(c * power * s.live, 1.);
  }
`;

/* ---- Enerji Kırbacı ---- */
export const whipVertex = /* glsl */ `
  in vec2 point; in vec4 info; uniform float uAspect; out vec4 v;
  void main() { v = info; gl_Position = vec4(point.x * 2. / uAspect, point.y * 2., 0., 1.); }
`;
export const whipFragment = /* glsl */ `
  precision highp float; uniform float uTime, uPower, uPx, uKick; in vec4 v; out vec4 o; ${noise}${ember}${tone}
  void main() {
    // v: ip boyunca konum, enine konum (-1..1), yarı genişlik, çatal numarası.
    float s = v.x, x = v.y * v.z, sum = 0., halo = 0., thick = mix(1., .3, s);
    for (float i = 0.; i < 5.; i++) {
      float t = uTime * (2.2 + i * .5) + v.w * 9.;
      float off = ((noise2(vec2(s * 9. - t, i * 7. + v.w)) - .5) * .9 + (noise2(vec2(s * 34. - t * 2.4, i * 3.)) - .5) * .32) * v.z * mix(1., .45, s);
      float d = abs(x - off), w = (.0006 + .0017 * noise2(vec2(s * 26. - t * 3., i))) * thick;
      float on = smoothstep(.28, .5, noise2(vec2(s * 6. - t * 1.3, i * 5. + 2.)) + uPower * .2 + (i < 1. ? .4 : 0.));
      sum += on * smoothstep(w + uPx * 1.2, w * .3, d) * (i < 1. ? 1.4 : .6);
      halo += on * .0004 / (d + .0035) * smoothstep(v.z, 0., d);
    }
    // İp boyunca akan yük paketleri.
    float pulse = pow(.5 + .5 * sin(s * 21. - uTime * 13.), 6.) * (.4 + uPower);
    float fade = smoothstep(0., .03, s) * mix(1., smoothstep(1., .72, s), step(.5, v.w)) * smoothstep(1., .8, abs(v.y));
    float power = (.5 + .8 * uPower + uKick) * fade;
    sum = min(sum * (1. + pulse), 2.2) * power; halo = min(halo * (1. + pulse), 2.5) * power;
    o = vec4(tone(3, clamp(.34 + sum * .3, 0., 1.)) * sum * .9 + tone(3, clamp(.12 + halo * .22, 0., .8)) * halo * .17, 1.);
  }
`;

/* ---- Zaman Halkaları ---- */
export const ringFragment = /* glsl */ `
  precision highp float;
  uniform int uLayer; uniform float uTime, uDraw, uPower, uSpin, uPx, uFlash, uFan; uniform sampler2D uMask; uniform vec2 uRes;
  in vec2 p; in float depth; out vec4 o; ${noise}${ember}${tone}${stroke}
  void main() {
    float r = length(p), at = atan(p.y, p.x); heat = 0.; glow = 0.;
    if (r < .6 || r > 1.2) discard;
    float a = at + uSpin, f = fract(a / TAU), id = float(uLayer);
    stroke(r - 1., .016, f, 4., id * .21, 2.2);
    stroke(r - .80, .010, fract(-f), 4., .4 + id * .13, 1.7);
    // Kadran: yalnızca çentikler, geçen zaman kadarı yanar.
    float n = uLayer == 1 ? 36. : 60., x = abs(fract(f * n) - .5) / n * TAU * r, c = floor(f * n), big = step(mod(c, uLayer == 1 ? 3. : 5.), .5);
    float past = smoothstep(.0, .25, fract(f - uTime * .07 * (1. + id * .5))), inner = mix(.91, .845, big);
    if (r > inner && r < .975) stroke(x, .008 + .006 * big, f, 9., .15, 1.7 * (.35 + .9 * past) * (.7 + .5 * big));
    // Tarayan ibre.
    float sweep = fract(f - uTime * (.11 + id * .05)); 
    float band = smoothstep(.80, .83, r) * smoothstep(1., .97, r);
    glow += band * pow(sweep, 18.) * .16 * (.4 + .6 * noise2(vec2(f * 90., r * 30.))); heat += band * smoothstep(.996, 1., sweep);
    if (r > 1.02 && r < 1.04 + .12 * uFan * hash(vec2(c, floor(uTime * 8.)))) stroke(x, .005, f, 7., .6, .8);
    // Bileğin arkasında kalan yarı örtülür.
    float behind = depth < 0. ? 1. - smoothstep(.02, .22, texture(uMask, gl_FragCoord.xy / uRes).r) : 1.;
    float power = (.7 + .9 * uPower + uFlash) * behind * (depth < 0. ? .6 : 1.), core = min(heat, 2.6) * power, halo = min(glow, 1.6) * power;
    o = vec4(tone(4, clamp(.32 + core * .32, 0., 1.)) * core * .85 + tone(4, clamp(.15 + halo * .22, 0., .8)) * halo * .26, 1.);
  }
`;

/* ---- Elin geçmişteki ve astral siluetleri: dört kanal, dört ayrı an ---- */
export const ghostVertex = /* glsl */ `
  in vec4 seg; in vec2 rad; uniform float uAspect; out vec2 q; out vec4 s; flat out float r; flat out int chan;
  void main() {
    vec2 d = seg.zw - seg.xy; float l = length(d); vec2 t = l > 1e-5 ? d / l : vec2(1., 0.), n = vec2(-t.y, t.x);
    q = mix(seg.xy - t * rad.x, seg.zw + t * rad.x, uv.x) + n * position.y * rad.x; s = seg; r = rad.x; chan = int(rad.y);
    gl_Position = vec4(q.x * 2. / uAspect, q.y * 2., 0., 1.);
  }
`;
export const ghostFragment = /* glsl */ `
  precision highp float; in vec2 q; in vec4 s; flat in float r; flat in int chan; out vec4 o;
  void main() { vec2 e = s.zw - s.xy, w = q - s.xy; float d = length(w - e * clamp(dot(w, e) / max(1e-7, dot(e, e)), 0., 1.));
    o = vec4(chan == 0, chan == 1, chan == 2, chan == 3) * clamp(1. - d / r, 0., 1.); }
`;
export const echoFragment = /* glsl */ `
  precision highp float; uniform sampler2D uGhost; uniform vec4 uAmount; uniform int uKinds[2]; uniform float uTime, uAspect; in vec2 vUv; out vec4 o;
  ${noise}${ember}${tone}
  void main() {
    vec2 q = (vUv - .5) * vec2(uAspect, 1.); vec3 c = vec3(0.);
    vec2 jitter = (vec2(noise2(q * 11. + uTime * .6), noise2(q * 11. + 37. - uTime * .5)) - .5) * .016 / vec2(uAspect, 1.);
    vec4 sharp = texture(uGhost, vUv + jitter * .25), loose = texture(uGhost, vUv + jitter);
    for (int i = 0; i < 4; i++) {
      if (uAmount[i] < .01) continue;
      int kind = uKinds[i / 2]; float f = kind == 4 ? sharp[i] : loose[i]; if (f <= .0) continue;
      float n = noise2(q * 9. + vec2(uTime * .4, float(i) * 9.));
      if (kind == 4) {
        // Geçmiş an: dış çizgi ve zaman dilimleri gibi yatay tarama.
        float line = smoothstep(.03, .09, f) * smoothstep(.26, .12, f), slice = smoothstep(.55, .9, sin(q.y * 330. + uTime * 5.) * .5 + .5);
        c += tone(4, .30 + .28 * line * n) * (line * (.35 + .9 * n) + slice * .10 * smoothstep(.1, .4, f)) * uAmount[i];
      } else {
        float line = smoothstep(.0, .10, f) * smoothstep(.42, .08, f);
        c += tone(5, .32 + .34 * n * line) * line * (.05 + 1.5 * n * n * n) * uAmount[i];
      }
    }
    o = vec4(c, 1.);
  }
`;

/* ---- Duman ve Kül: elin çevresindeki kor ---- */
export const coreFragment = /* glsl */ `
  precision highp float; uniform float uTime, uPower, uFlash, uDraw, uSpin; in vec2 p; out vec4 o; ${noise}${ember}${tone}
  void main() {
    float r = length(p); if (r > 1.) discard;
    float a = uSpin * .6 + r * 2.2; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
    // Soğuyan kabuğun altındaki kor damarları.
    float n = noise3(vec3(q * 5., uTime * .5)) * .6 + noise3(vec3(q * 12., uTime * .8)) * .4;
    float vein = pow(1. - abs(n * 2. - 1.), 9.) * smoothstep(.95, .1, r);
    float beat = .7 + .3 * noise2(vec2(uTime * 5., 1.)), power = (.4 + uPower) * uDraw * beat;
    o = vec4(tone(6, .35 + vein * .45) * vein * power * .8 + tone(6, .4) * exp(-r * r * 11.) * power * .30 + tone(6, .8) * uFlash * exp(-r * r * 30.) * 1.4, 1.);
  }
`;

/* ---- Sıvı çözücü ---- */
export const forceFragment = /* glsl */ `
  precision highp float; uniform sampler2D uVelocity, uDye, uGhost; uniform float uDt, uTime, uAspect;
  uniform vec2 uC[2], uHV[2]; uniform float uR[2], uSpinV[2], uPull[2], uKick[2], uLife[2]; uniform int uKind[2]; in vec2 vUv; out vec4 o; ${noise}
  void main() {
    vec2 k = vec2(uAspect, 1.), v = texture(uVelocity, vUv - texture(uVelocity, vUv).xy * uDt / k).xy, q = (vUv - .5) * k;
    vec4 dye = texture(uDye, vUv), g = texture(uGhost, vUv);
    v.y += (dye.r * .55 + dye.b * 1.3 + dye.g * .35) * uDt;
    vec2 n = vec2(noise2(q * 8. + uTime * .5), noise2(q * 8. + 51. - uTime * .6)) + .6 * vec2(noise2(q * 19. - uTime), noise2(q * 19. + 23. + uTime)) - .8;
    v += n * (dye.r + dye.g) * 2.6 * uDt;
    for (int h = 0; h < 2; h++) {
      if (uKind[h] < 5) continue;
      vec2 d = q - uC[h]; float l = length(d) + 1e-3, near = exp(-l * l / (uR[h] * uR[h] * .5 + 1e-4));
      float m = h == 0 ? max(g.r, g.g) : max(g.b, g.a);
      v += (uHV[h] * .8 - v) * min(1., smoothstep(0., .35, m) * uDt * 14.);
      v += vec2(-d.y, d.x) / l * near * uSpinV[h] * .55 * uDt * uLife[h];
      v -= d / l * near * uPull[h] * 16. * uDt;
      v += d / l * exp(-l * 3.4) * uKick[h] * 11. * uDt;
    }
    v *= exp(-uDt * .7); vec2 e = min(vUv, 1. - vUv); v *= smoothstep(0., .03, min(e.x, e.y) + .012);
    o = vec4(clamp(v, -4., 4.), 0., 1.);
  }
`;
export const divergenceFragment = /* glsl */ `
  precision highp float; uniform sampler2D uVelocity; uniform vec2 uCell; in vec2 vUv; out vec4 o;
  void main() { o = vec4(.5 * (texture(uVelocity, vUv + vec2(uCell.x, 0.)).x - texture(uVelocity, vUv - vec2(uCell.x, 0.)).x + texture(uVelocity, vUv + vec2(0., uCell.y)).y - texture(uVelocity, vUv - vec2(0., uCell.y)).y), 0., 0., 1.); }
`;
export const pressureFragment = /* glsl */ `
  precision highp float; uniform sampler2D uPressure, uDivergence; uniform vec2 uCell; in vec2 vUv; out vec4 o;
  void main() { o = vec4((texture(uPressure, vUv + vec2(uCell.x, 0.)).x + texture(uPressure, vUv - vec2(uCell.x, 0.)).x + texture(uPressure, vUv + vec2(0., uCell.y)).x + texture(uPressure, vUv - vec2(0., uCell.y)).x - texture(uDivergence, vUv).x) * .25, 0., 0., 1.); }
`;
export const projectFragment = /* glsl */ `
  precision highp float; uniform sampler2D uPressure, uVelocity; uniform vec2 uCell; in vec2 vUv; out vec4 o;
  void main() { vec2 g = .5 * vec2(texture(uPressure, vUv + vec2(uCell.x, 0.)).x - texture(uPressure, vUv - vec2(uCell.x, 0.)).x, texture(uPressure, vUv + vec2(0., uCell.y)).x - texture(uPressure, vUv - vec2(0., uCell.y)).x);
    o = vec4(texture(uVelocity, vUv).xy - g, 0., 1.); }
`;
/** Boya: r duman, g astral iz, b sıcaklık. */
export const dyeFragment = /* glsl */ `
  precision highp float; uniform sampler2D uVelocity, uDye, uGhost; uniform float uDt, uTime, uAspect;
  uniform vec2 uC[2]; uniform float uR[2], uLife[2], uPower[2], uFlash[2]; uniform int uKind[2]; in vec2 vUv; out vec4 o; ${noise}
  void main() {
    vec2 k = vec2(uAspect, 1.), q = (vUv - .5) * k; vec4 d = texture(uDye, vUv - texture(uVelocity, vUv).xy * uDt / k), g = texture(uGhost, vUv);
    d.rgb *= exp(-uDt * vec3(.42, 1.1, 2.2));
    for (int h = 0; h < 2; h++) {
      float m = h == 0 ? g.r : g.b, l = length(q - uC[h]) / max(uR[h], .02);
      float puff = noise2(q * 14. + vec2(uTime * 1.3, -uTime * 1.9) + float(h) * 40.);
      if (uKind[h] == 6) {
        float src = smoothstep(.0, .45, m) * .55 + exp(-l * l * 2.4) * .8;
        d.r += src * (.35 + 1.3 * puff) * (.7 + 1.5 * uPower[h]) * 4.2 * uLife[h] * uDt; d.b += (exp(-l * l * 9.) * 3.2 * uPower[h] * uLife[h] + uFlash[h] * exp(-l * l * 3.) * 9.) * uDt;
      } else if (uKind[h] == 5) d.g += smoothstep(.02, .5, m) * (.3 + 1.2 * puff) * (.6 + 1.1 * uPower[h]) * 2.6 * uLife[h] * uDt;
    }
    o = vec4(min(d.rgb, vec3(2.2, 1.6, 2.5)), 1.);
  }
`;
/** Dumanı ve astral izi örtü katmanına çizer (önceden çarpılmış alfa). */
export const veilFragment = /* glsl */ `
  precision highp float; uniform sampler2D uDye, uFlow, uGhost; uniform float uTime, uAspect, uFade;
  uniform vec2 uC[2], uShift[2]; uniform float uLife[2], uPower[2], uFlash[2], uGrow[2]; uniform int uKind[2]; in vec2 vUv; out vec4 o;
  ${noise}${ember}${tone}${camera}
  float puffs(vec2 q) { return noise2(q * 9.) * .5 + noise2(q * 21. + 3.) * .3 + noise2(q * 47. + 9.) * .2; }
  void main() {
    vec2 k = vec2(uAspect, 1.), q = (vUv - .5) * k; vec4 d = texture(uDye, vUv); vec2 v = texture(uFlow, vUv).xy;
    vec3 c = vec3(0.); float a = 0.;
    if (d.r + d.g > .004) {
      // Ayrıntı akışla taşınır; iki evre dönüşümlü yenilenir, doku sündürülmez.
      float t = uTime * .8, f0 = fract(t), f1 = fract(t + .5), w = abs(1. - 2. * f0);
      float n = mix(puffs(q - v * f0 * .5 + floor(t) * 3.7), puffs(q - v * f1 * .5 + floor(t + .5) * 5.3), w);
      if (d.r > .004) {
        float rho = max(0., d.r * 2.3 - (1.05 - n) * .60) , alpha = 1. - exp(-rho * 3.);
        vec3 light = vec3(0.);
        for (int h = 0; h < 2; h++) {
          if (uKind[h] != 6) continue;
          vec2 to = uC[h] - q; float dist = length(to), tau = 0.;
          for (float i = 1.; i < 6.; i++) tau += texture(uDye, vUv + to * (i / 6.) * min(1., .22 / max(dist, 1e-3)) / k).r;
          // Avuçtaki kor dumanı içeriden aydınlatır; yoğun yerlerde ışık boğulur.
          light += tone(6, .78 - dist * 1.1) * (.35 + 1.5 * uPower[h]) * uLife[h] * exp(-tau * .30) / (1. + dist * dist * 20.) * (.15 + 1.5 * n * n) * 1.7 + tone(6, .8) * uFlash[h] * exp(-dist * 8.);
        }
        light += tone(6, .3 + d.b * .4) * d.b * .30 * n;
        vec2 e = vec2(.006) / k; float slope = texture(uDye, vUv + e * vec2(-1., 1.6)).r - texture(uDye, vUv - e * vec2(-1., 1.6)).r;
        vec3 ash = vec3(.052, .048, .047) * (.55 + n * .9) * clamp(1. - slope * 3.4, .25, 2.4);
        a = alpha * .95; c = (ash + light * .55) * alpha;
      }
      if (d.g > .004) {
        float m = max(0., d.g * 1.5 - (1.05 - n) * .42), h = 1. - exp(-m * 1.15);
        c += tone(5, .30 + .34 * h * n) * h * .50 * (1. - a); a += h * .20 * (1. - a);
      }
    }
    // Astral kopyanın içi: elin o anki görüntüsü, ışığa çevrilmiş.
    vec4 g = texture(uGhost, vUv);
    for (int h = 0; h < 2; h++) {
      if (uKind[h] != 5 || uLife[h] < .01) continue;
      vec2 back = (q - uC[h] - uShift[h]) / uGrow[h] + uC[h] + (vec2(noise2(q * 13. + uTime), noise2(q * 13. + 9. - uTime)) - .5) * .008;
      float l = dot(cam(back / k + .5), vec3(.3, .6, .1)), m = smoothstep(.02, .22, h == 0 ? g.r : g.b) * uLife[h] * (.75 + .25 * sin(q.y * 60. - uTime * 3.) * noise2(q * 6.));
      // Yer yer dumana çözülür; kenara doğru yoğunlaşır, ortası neredeyse boştur.
      float f = h == 0 ? g.r : g.b, eaten = smoothstep(.30, .62, puffs(q * .55 - vec2(0., uTime * .05)) + .18), shell = mix(1., .34, smoothstep(.05, .6, f));
      vec2 e = vec2(.004) / k; float relief = l - dot(cam((back + vec2(.004, -.004)) / k + .5), vec3(.3, .6, .1));
      vec3 body = mix(vec3(.62, .70, .74), vec3(1.05, 1.0, .88), l) * (.10 + l * l * 1.5 + abs(relief) * 5.) * (.55 + .7 * uPower[h]);
      m *= shell * (.25 + .75 * eaten); c = c * (1. - m * .4) + body * m * .75; a = a * (1. - m * .4) + m * .22;
    }
    o = vec4(c, a) * uFade;
  }
`;
