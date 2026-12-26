/* Sahne birimi: yükseklik 1, orta nokta (0,0), y yukarı. */
export const noise = /* glsl */ `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float hash3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float noise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
/** Kor sıcaklığı: koyu kırmızı, turuncu, sarı, beyaza yakın. HDR. */
export const ember = /* glsl */ `
  vec3 ember(float t) {
    vec3 c = mix(vec3(.26, .012, .001), vec3(1.5, .22, .018), smoothstep(0., .4, t));
    c = mix(c, vec3(3., .98, .12), smoothstep(.35, .72, t));
    return mix(c, vec3(4.8, 3.3, 1.5), smoothstep(.72, 1., t));
  }
`;

/** Büyü başına sıcaklık skalası. k, SPELLS dizisindeki sıra; t soğuktan sıcağa. HDR. */
export const tone = /* glsl */ `
  vec3 ramp(vec3 a, vec3 b, vec3 c, vec3 d, float t) {
    return mix(mix(mix(a, b, smoothstep(0., .4, t)), c, smoothstep(.35, .72, t)), d, smoothstep(.72, 1., t));
  }
  vec3 tone(int k, float t) {
    if (k == 2) return ramp(vec3(.05, .08, .10), vec3(.40, .56, .62), vec3(1.6, 1.95, 2.0), vec3(3.8, 4.0, 4.0), t);
    if (k == 3) return ramp(vec3(.22, .004, .02), vec3(1.7, .05, .16), vec3(3.4, .55, .62), vec3(4.8, 3.3, 3.1), t);
    if (k == 4) return ramp(vec3(.004, .09, .03), vec3(.08, .95, .26), vec3(.75, 2.6, .62), vec3(2.8, 4.4, 2.2), t);
    if (k == 5) return ramp(vec3(.05, .07, .09), vec3(.36, .47, .54), vec3(1.35, 1.5, 1.5), vec3(3.5, 3.5, 3.2), t);
    if (k == 6) return ramp(vec3(.10, .008, .002), vec3(.75, .10, .012), vec3(2.0, .50, .06), vec3(3.6, 1.7, .5), t);
    return ember(t);
  }
`;
/** Kusurlu kor çizgisi: kullanan gölgelendirici uTime, uDraw, uPower ve uPx tanımlar. */
export const stroke = /* glsl */ `
  const float TAU = 6.2831853;
  float heat, glow;
  // Bir çizgi: d uzaklık, w yarı kalınlık, along çizgi boyunca konum (0..1), k ayrıntı sıklığı.
  void stroke(float d, float w, float along, float k, float seed, float strength) {
    d = abs(d);
    vec2 circle = vec2(cos(along * TAU), sin(along * TAU)) * k;
    float grain = noise3(vec3(circle * 2.6, uTime * 1.9 + seed));
    float gap = noise3(vec3(circle * .75 + seed, uTime * .55));
    float lit = smoothstep(.20, .36, gap + uPower * .12);
    float a = fract(along + seed * .37);
    float edge = uDraw * 1.04 - a;
    float drawn = smoothstep(0., .012, edge);
    float head = uDraw < .999 ? exp(-max(edge, 0.) * 26.) * drawn : 0.;
    w *= .45 + grain * 1.1 + head * 2.2;
    float core = smoothstep(w + uPx, max(0., w - uPx * .5), d);
    float hot = strength * drawn * (lit * (.35 + 1.1 * grain * grain) + head * 3.);
    heat += core * hot;
    glow += hot * .0062 / (d + .012) * smoothstep(.07, .0, d);
  }
`;

export const fullscreenVertex = /* glsl */ `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export const discVertex = /* glsl */ `
  uniform vec3 uU, uV, uN; uniform vec2 uC; uniform float uR, uZ, uAspect;
  out vec2 p; out float depth;
  void main() {
    p = position.xy * 1.5;
    vec3 q = (uU * p.x + uV * p.y + uN * uZ) * uR;
    depth = q.z;
    float w = max(.4, 1. - q.z * .55);
    vec2 s = uC * w + q.xy;
    gl_Position = vec4(s.x * 2. / uAspect, s.y * 2., 0., w);
  }
`;

/** Kor Mandala. Her katman kendi derinliğinde ve hızında döner; çizgiler gürültüyle incelir, kopar, yeniden tutuşur. */
export const mandalaFragment = /* glsl */ `
  precision highp float;
  uniform int uLayer; uniform float uTime, uDraw, uPower, uSpin, uPx, uSeed, uFlash, uMix, uFan;
  uniform float uOrderA, uOrderB;
  in vec2 p; out vec4 o;
  ${noise}${ember}
  ${stroke}
  float seg(vec2 q, vec2 a, vec2 b) { vec2 e = b - a, w = q - a; return length(w - e * clamp(dot(w, e) / dot(e, e), 0., 1.)); }
  // Uydurma bir yazı: 3x3 düğüm arasında tohumdan seçilen vuruşlar. Ayna simetrisi, rastlantıyla
  // gerçek bir sembolün (özellikle gamalı haçın) ortaya çıkmasını engeller.
  float glyph(vec2 q, float id) {
    float d = 9.; q.x = abs(q.x);
    for (int i = 0; i < 4; i++) {
      float s = id * 7.13 + float(i) * 3.71 + uSeed;
      vec2 a = floor(vec2(hash(vec2(s, 1.)), hash(vec2(s, 2.))) * 2.99) - 1.;
      vec2 b = a + (hash(vec2(s, 3.)) < .5 ? vec2(a.x > 0. ? -1. : 1., 0.) : vec2(0., a.y > 0. ? -1. : 1.));
      if (hash(vec2(s, 4.)) > .72) b = -a + vec2(.0, .001);
      d = min(d, seg(q, a * vec2(.62, .72), b * vec2(.62, .72)));
    }
    return d;
  }
  void star(vec2 q, float n, float radius, float amount) {
    if (amount < .02) return;
    float skip = floor(n * .5 - .01), h = cos(3.14159265 * skip / n) * radius;
    for (float i = 0.; i < n; i++) {
      float a = TAU * i / n; vec2 nn = vec2(cos(a), sin(a)), t = vec2(-nn.y, nn.x);
      float len = sqrt(max(0., radius * radius - h * h)), x = dot(q, t);
      float d = max(abs(dot(q, nn) - h), abs(x) - len);
      stroke(d, .0052, fract((x / len * .5 + .5) * .9 + i / n), 3.5, i * .13 + .4, amount * 1.1);
    }
  }
  void main() {
    float r = length(p), at = atan(p.y, p.x);
    heat = 0.; glow = 0.;
    // Isı çizgileri çok az büker.
    float warp = noise3(vec3(p * 5., uTime * .8)) - .5;
    r += warp * .005;
    if (uLayer == 0) {
      float a = at + uSpin, f = fract(a / TAU);
      stroke(r - 1., .0095, f, 5., .0, 1.5);
      stroke(r - .945, .0035, f, 4., .31, .9);
      stroke(r - .775, .0055, fract(-f), 4., .57, 1.);
      float n = 30., c = floor(f * n), x = (fract(f * n) * 2. - 1.) * .098;
      float gd = glyph(vec2(x / .066, (r - .86) / .058), c) * .058;
      if (r > .79 && r < .935) stroke(gd, .0052, f, 9., .1, 1.15);
      float ticks = 90., tx = abs(fract(f * ticks) - .5) / ticks * TAU * r;
      if (r > 1.012 && r < (mod(floor(f * ticks), 5.) < .5 ? 1.062 : 1.034)) stroke(.5 / ticks * TAU * r - tx, .003, f, 6., .2, .8);
      // Kenardan teğet yönde savrulan alev telleri.
      if (r > .96) {
        float e = r - .985, b = a + e * 2.6;
        vec3 q = vec3(cos(b) * 4.6, sin(b) * 4.6, e * 5. - uTime * 1.7);
        float m = noise3(q) * .55 + noise3(q * 2.7 + 5.) * .3 + noise3(q * 6.1) * .15;
        float ridge = 1. - abs(m * 2. - 1.);
        float flame = pow(max(0., ridge - e * 1.5), 7.) * smoothstep(0., .03, e) * smoothstep(.46, .1, e);
        float drawn = smoothstep(0., .03, uDraw * 1.04 - f);
        glow += flame * drawn * (.45 + 1.25 * uPower);
      }
    } else if (uLayer == 1) {
      float a = uSpin; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
      float f = fract((at - a) / TAU);
      stroke(r - .70, .0045, f, 4., .7, .9);
      if (r < .72) { star(q, uOrderA, .70, 1. - uMix); star(q, uOrderB, .70, uMix); }
      // Köşelerdeki küçük halkalar.
      float n = uMix < .5 ? uOrderA : uOrderB, s = TAU / n, half_ = mod(floor(n * .5 - .01), 2.) < .5 ? .5 : 0.;
      float k = mod(atan(q.y, q.x) + s * half_, s) - s * .5; k = abs(k) - 0.;
      vec2 v = vec2(cos(k), sin(k)) * r - vec2(.70, 0.);
      stroke(length(v) - .052, .0045, fract(atan(v.y, v.x) / TAU), 2., .9, 1.1);
    } else {
      float a = uSpin; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
      float f = fract((at - a) / TAU);
      stroke(r - .40, .0065, f, 3., .15, 1.3);
      stroke(r - .365, .0028, fract(-f), 3., .45, .8);
      // İç içe geçen yaylar.
      for (float i = 0.; i < 6.; i++) {
        float t = TAU * i / 6.; vec2 c = vec2(cos(t), sin(t)) * .183;
        vec2 w = q - c;
        if (r < .37) stroke(length(w) - .183, .0032, fract(atan(w.y, w.x) / TAU), 2., i * .17, .75);
      }
      // Yelpaze gibi açılan kısa çubuklar: ses yükseldikçe uzar.
      float n = 24., x = (fract(f * n) - .5) / n * TAU * r;
      if (r > .43 && r < .45 + uFan * .17 * (.4 + .6 * hash(vec2(floor(f * n), floor(uTime * 9.))))) stroke(x, .0042, f, 5., .3, 1.);
      glow += uFlash * exp(-r * r * 60.) * .8;
    }
    float power = .5 + .8 * uPower;
    float core = min(heat, 2.6) * power, halo = min(glow, 2.5) * power;
    vec3 c = ember(clamp(.34 + core * .34, 0., 1.)) * core * .85 + ember(clamp(.16 + halo * .22, 0., .8)) * halo * .22;
    o = vec4(c, 1.);
  }
`;

export const bridgeVertex = /* glsl */ `
  uniform vec2 uA, uB; uniform float uAspect; out vec2 q; out float len;
  void main() {
    vec2 d = uB - uA; len = max(1e-3, length(d)); vec2 t = d / len, n = vec2(-t.y, t.x);
    q = vec2(uv.x * 1.2 - .1, position.y * .3);
    vec2 s = uA + t * q.x * len + n * q.y; gl_Position = vec4(s.x * 2. / uAspect, s.y * 2., 0., 1.);
  }
`;
export const bridgeFragment = /* glsl */ `
  precision highp float;
  uniform float uTime, uPower, uPx; uniform int uKinds[2]; in vec2 q; in float len; out vec4 o;
  ${noise}${ember}${tone}
  void main() {
    float s = clamp(q.x, 0., 1.), arch = sin(s * 3.14159), sum = 0.;
    for (float i = 0.; i < 7.; i++) {
      float t = uTime * (1.3 + i * .23), off = (noise2(vec2(s * 3.2 + i * 9., t)) - .5) * .23 + (noise2(vec2(s * 13. - t * 2., i * 5.)) - .5) * .045;
      float d = abs(q.y - off * arch - (i - 3.) * .009 * arch);
      float w = .0009 + .0022 * noise2(vec2(s * 22. - t * 7., i));
      float on = smoothstep(.3, .5, noise2(vec2(s * 5. - t * 1.6, i * 3.1 + 2.)) + uPower * .25);
      sum += on * (smoothstep(w + uPx * 1.2, w * .4, d) * 1.5 + .0005 / (d + .003) * smoothstep(.06, 0., d));
    }
    sum *= smoothstep(-.02, .05, q.x) * smoothstep(1.02, .95, q.x) * uPower * .42;
    float hot = clamp(.3 + sum * .33, 0., 1.);
    o = vec4(mix(tone(uKinds[0], hot), tone(uKinds[1], hot), smoothstep(.3, .7, s + (noise2(vec2(s * 9., uTime * 3.)) - .5) * .3)) * sum, 1.);
  }
`;

/** Parçacık fiziği tamamen GPU'da: konum/yaş ve hız iki dokuda tutulur. */
export const simFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uPos, uVel; uniform float uDt, uTime, uBurst, uBridge;
  uniform vec2 uC[2], uHV[2]; uniform vec3 uU[2], uV[2]; uniform float uR[2], uRate[2], uDrawn[2], uSpinV[2], uPull[2], uSpinA[2]; uniform int uKind[2]; uniform vec2 uRope[32], uShift[2];
  in vec2 vUv; layout(location = 0) out vec4 oPos; layout(location = 1) out vec4 oVel;
  ${noise}/*CAST*/
  void main() {
    vec4 a = texture(uPos, vUv), v = texture(uVel, vUv);
    vec2 key = vUv * 917.3 + fract(uTime * .731) * 113.;
    float r0 = hash(key), r1 = hash(key + 17.1), r2 = hash(key + 41.7), r3 = hash(key + 73.9), r4 = hash(key + 101.3);
    a.z += uDt;
    int h = hash(vUv * 391. + 3.) < .5 ? 0 : 1;
    if (uRate[h] <= 0.) h = 1 - h;
    bool dead = a.z >= a.w;
    bool blast = uBurst > 0. && r0 < .13 && uR[h] > .01;
    if (dead && castBorn(key, a, v)) { /* Etkiden doğdu. */ }
    else if (blast || (dead && r0 < uRate[h] * uDt)) {
      float draw = uDrawn[h];
      // Halka çizilirken kıvılcım, çizen uçtan çıkar.
      float turn = draw < .999 && r4 < .8 ? draw - .5 - (uSpinA[h] / 6.2831853) + r1 * .012 : r1;
      float an = turn * 6.2831853, ring = r2 < .72 ? 1. : (r2 < .88 ? .775 : .40);
      vec3 e3 = uU[h] * cos(an) + uV[h] * sin(an); vec2 e = e3.xy, t = uV[h].xy * cos(an) - uU[h].xy * sin(an);
      float R = uR[h], q = r3 * r3;
      a.xy = uC[h] + e * R * ring / max(.4, 1. - e3.z * R * ring * .55);
      v.xy = t * sign(uSpinV[h]) * R * (.7 + 3.4 * q) * (.6 + abs(uSpinV[h]) * .28) + e * R * (r4 - .25) * 1.1 + uHV[h] * .55;
      a.w = .25 + 1.15 * r4 * r4; v.z = .35 + 1.0 * q;
      if (draw < .999) { v.xy *= 1.5; a.w *= .8; }
      if (uPull[h] > .01) { v.xy = -e * R * (5. + 5. * r3) + t * R * 2.; a.w = .16 + .08 * r4; v.z = .4; }
      if (blast) { v.xy = e * (.35 + 2.5 * q) + t * (r4 - .5) * .7; a.w = .5 + 1.3 * r4; v.z = .6 + 1.5 * q; }
      if (uBridge > .05 && r1 < uBridge * .14 && !blast) {
        float s = r2; a.xy = mix(uC[0], uC[1], s) + (vec2(r3, r4) - .5) * .05;
        v.xy = (vec2(hash(key + 5.), hash(key + 9.)) - .5) * .55; a.w = .2 + .5 * r3; v.z = .45;
      }
      int kind = uKind[h];
      if (kind == 1 && !blast) {
        // Geçidin kenarı: bütün kıvılcımlar aynı çemberden, çok hızlı ve teğet yönde.
        a.xy = uC[h] + e * R * (1. + (r2 - .5) * .10) / max(.4, 1. - e3.z * R * .55);
        v.xy = t * sign(uSpinV[h]) * R * (2.2 + 5.2 * q) + e * R * (r4 - .35) * 2.2 + uHV[h] * .5; a.w = .22 + .8 * r4 * r4; v.z = .4 + 1.2 * q;
      } else if (kind == 2) {
        a.xy = uC[h] + e * R * (.15 + .95 * r2); if (!blast) { v.xy = e * (.05 + .35 * q) + uHV[h] * .3; a.w = .4 + .9 * r4; } v.z = .35 + .8 * q;
      } else if (kind == 3) {
        int n = int(min(15., r2 * r2 > .35 ? 12. + r1 * 4. : r1 * 12.)) + h * 16; a.xy = uRope[n] + (vec2(r3, r4) - .5) * .008;
        vec2 out_ = vec2(hash(key + 5.), hash(key + 9.)) - .5; v.xy = out_ * (blast ? 3.2 : .3 + 1.1 * q) + uHV[h] * .3; a.w = .12 + .5 * r4 * r4; v.z = .4 + .7 * q;
      } else if (kind == 4) {
        a.xy = uC[h] + e * R * (.78 + .5 * r2) * vec2(1., .55); if (!blast) { v.xy = vec2(-e.y, e.x) * sign(uSpinV[h]) * R * (.6 + 1.6 * q) + uHV[h] * .7; a.w = .4 + 1.1 * r4; } v.z = .3 + .5 * q;
      } else if (kind == 5) {
        a.xy = uC[h] + uShift[h] + (vec2(r1, r2) - .5) * R * vec2(.9, 1.5); if (!blast) { v.xy = uShift[h] * .5 + (vec2(r3, r4) - .5) * .12; a.w = .7 + 1.6 * r4; } v.z = .25 + .45 * q;
      } else if (kind == 6) {
        a.xy = uC[h] + e * R * .55 * sqrt(r2); if (!blast) { v.xy = e * .10 + vec2(0., .08 + .3 * q) + uHV[h] * .5; a.w = .8 + 2.2 * r4 * r4; } v.z = .35 + .7 * q;
      }
      if (kind != 0 && uPull[h] > .01) { v.xy = (uC[h] - a.xy) * 7.; a.w = .14 + .1 * r4; }
      v.w = float(kind);
      a.z = 0.;
    } else if (!dead) {
      int kind = int(v.w + .5);
      vec2 n = vec2(noise2(a.xy * 9. + uTime * .7), noise2(a.xy * 9. + 40. - uTime * .7)) - .5;
      float fall = kind == 2 ? -1.7 : kind == 4 ? 0. : kind == 5 ? .05 : kind == 6 ? .32 : -.95, stir = kind == 6 ? 3.4 : kind == 5 ? 1.3 : kind == 2 ? .5 : 2.2;
      v.xy += (n * stir + vec2(0., fall)) * uDt;
      v.xy *= exp(-uDt * (kind == 6 ? 1.8 : 1.15));
      a.xy += v.xy * uDt;
      if (a.y < -.5 && v.y < 0.) { v.xy *= vec2(.6, -.32); a.y = -.499; }
    }
    oPos = a; oVel = v;
  }
`;
export const sparkVertex = /* glsl */ `
  precision highp float;
  uniform sampler2D uPos, uVel; uniform int uSide; uniform float uAspect, uPx, uShutter;
  out vec2 q; out float hot; flat out int kind;
  void main() {
    ivec2 id = ivec2(gl_InstanceID % uSide, gl_InstanceID / uSide);
    vec4 a = texelFetch(uPos, id, 0), v = texelFetch(uVel, id, 0);
    float k = a.z / a.w; kind = int(v.w + .5);
    if (k >= 1. || a.w <= 0.) { gl_Position = vec4(9.); return; }
    hot = pow(1. - k, .8); q = position.xy;
    float speed = length(v.xy); vec2 t = speed > 1e-4 ? v.xy / speed : vec2(1., 0.), n = vec2(-t.y, t.x);
    // Deklanşör süresi kadar uzayan iz: hareket bulanıklığı.
    float w = max(uPx * .75, .0011 * v.z) * (.55 + .45 * hot), l = w + speed * uShutter * .5;
    vec2 s = a.xy - t * (l - w) + t * position.x * l + n * position.y * w;
    gl_Position = vec4(s.x * 2. / uAspect, s.y * 2., 0., 1.);
  }
`;
export const sparkFragment = /* glsl */ `
  precision highp float; in vec2 q; in float hot; flat in int kind; out vec4 o; ${ember}${tone}
  void main() { float e = (1. - q.y * q.y) * smoothstep(-1., .7, q.x) * smoothstep(1., .85, q.x); o = vec4(tone(kind, hot) * e * (.35 + hot * 1.5) * (kind == 2 || kind == 5 ? .6 : 1.), 1.); }
`;

export const maskVertex = /* glsl */ `
  in vec4 seg; in vec2 rad; uniform float uAspect; out vec2 q; out vec4 s; out vec2 r;
  void main() {
    vec2 d = seg.zw - seg.xy; float l = length(d); vec2 t = l > 1e-5 ? d / l : vec2(1., 0.), n = vec2(-t.y, t.x);
    float w = rad.x * 1.5; q = mix(seg.xy - t * w, seg.zw + t * w, uv.x) + n * position.y * w; s = seg; r = rad;
    gl_Position = vec4(q.x * 2. / uAspect, q.y * 2., 0., 1.);
  }
`;
export const maskFragment = /* glsl */ `
  precision highp float; in vec2 q; in vec4 s; in vec2 r; out vec4 o;
  void main() { vec2 e = s.zw - s.xy, w = q - s.xy; float d = length(w - e * clamp(dot(w, e) / max(1e-7, dot(e, e)), 0., 1.)); o = vec4(smoothstep(r.x * 1.12, r.x * .78, d) * r.y); }
`;

export const trailFragment = /* glsl */ `
  precision highp float; uniform sampler2D uNow, uOld; uniform vec3 uFade; in vec2 vUv; out vec4 o;
  void main() { o = vec4(max(min(texture(uNow, vUv).rgb, vec3(24.)), texture(uOld, vUv).rgb * uFade - .0004), 1.); }
`;
export const downFragment = /* glsl */ `
  precision highp float; uniform sampler2D uTex; uniform vec2 uStep; in vec2 vUv; out vec4 o;
  void main() { vec3 c = texture(uTex, vUv).rgb * 4.;
    c += texture(uTex, vUv + uStep).rgb + texture(uTex, vUv - uStep).rgb + texture(uTex, vUv + vec2(uStep.x, -uStep.y)).rgb + texture(uTex, vUv + vec2(-uStep.x, uStep.y)).rgb; o = vec4(c / 8., 1.); }
`;
export const upFragment = /* glsl */ `
  precision highp float; uniform sampler2D uTex; uniform vec2 uStep; uniform float uGain; in vec2 vUv; out vec4 o;
  void main() { vec2 s = uStep; vec3 c = vec3(0.);
    c += texture(uTex, vUv + vec2(-s.x * 2., 0.)).rgb + texture(uTex, vUv + vec2(s.x * 2., 0.)).rgb + texture(uTex, vUv + vec2(0., s.y * 2.)).rgb + texture(uTex, vUv - vec2(0., s.y * 2.)).rgb;
    c += 2. * (texture(uTex, vUv + s).rgb + texture(uTex, vUv - s).rgb + texture(uTex, vUv + vec2(s.x, -s.y)).rgb + texture(uTex, vUv + vec2(-s.x, s.y)).rgb);
    o = vec4(c / 12. * uGain, 1.); }
`;

/** Kamera, büyünün ışığı, ısı kırılması ve büyünün kendisi burada birleşir. */
export const compositeFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D map, uSpell, uBloom, uWide, uMask, uField, uVeil; uniform int uShockKind; uniform float uCracked, uVeiled;
  uniform vec2 cover, uTexel; uniform vec3 uShock; uniform float presence, time, uDim, uLight, uAspect;
  in vec2 vUv; out vec4 o; ${noise}${ember}${tone}/*CAST*/
  float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
  // Işık haritası çok küçük; kareleri görünmesin diye geniş ve yumuşak örneklenir.
  vec3 lightAt(vec2 v) { vec2 e = vec2(.022 / uAspect, .022); vec3 c = texture(uWide, v).rgb * 2.;
    c += texture(uWide, v + vec2(e.x, 0.)).rgb + texture(uWide, v - vec2(e.x, 0.)).rgb + texture(uWide, v + vec2(0., e.y)).rgb + texture(uWide, v - vec2(0., e.y)).rgb;
    e *= 1.6; c += (texture(uWide, v + e).rgb + texture(uWide, v - e).rgb + texture(uWide, v + vec2(e.x, -e.y)).rgb + texture(uWide, v + vec2(-e.x, e.y)).rgb) * .5;
    return c / 8.; }
  vec3 cam(vec2 v) { vec2 u = (v - .5) * cover + .5; return texture(map, vec2(1. - u.x, u.y)).rgb; }
  void main() {
    vec2 uv = bend(vUv); float shock = 0.;
    if (uShock.z > 0.) {
      vec2 d = (vUv - .5) * vec2(uAspect, 1.) - uShock.xy; float r = length(d), front = (1. - uShock.z) * 1.7;
      shock = exp(-pow((r - front) / .045, 2.)) * uShock.z;
      uv -= d / max(r, 1e-3) * shock * .05 / vec2(uAspect, 1.);
    }
    // Sıcak hava büyünün biraz üstünde titreşir.
    float hot = min(1., lum(texture(uWide, uv - vec2(0., .05)).rgb) * 2.2);
    vec2 n = vec2(noise2(uv * vec2(uAspect, 1.) * 26. - vec2(0., time * 2.6)), noise2(uv * vec2(uAspect, 1.) * 26. + vec2(31., -time * 2.2))) - .5;
    uv += n * hot * .0085;

    vec4 shard = uCracked > 0. ? texture(uField, uv) : vec4(0., 0., 1., 0.);
    vec2 at = uv + shard.xy; vec3 raw = cam(at); float l = lum(raw);
    // Camın kenarında renkler birbirinden ayrılır.
    if (shard.w > 0.) { raw = mix(raw, vec3(cam(at + shard.xy * .09).r, raw.g, cam(at - shard.xy * .09).b), shard.w); l = lum(raw); }
    vec3 c = pow(mix(vec3(l), raw, .6), vec3(1.16)) * vec3(.84, .81, .76);
    vec2 k = (vUv - .5) * vec2(1.05, 1.15);
    c *= (1. - smoothstep(.2, .86, length(k)) * .78) * mix(1., .5, uDim) * mix(1., .035, castDark) * castShade * mix(1., shard.z, shard.w);
    // Görüntünün parlaklık eğiminden kaba bir yüzey yönü çıkarılır; ışık büyünün geldiği taraftan vurur.
    vec2 e = uTexel * 3.;
    vec2 slope = vec2(lum(cam(uv + vec2(e.x, 0.))) - lum(cam(uv - vec2(e.x, 0.))), lum(cam(uv + vec2(0., e.y))) - lum(cam(uv - vec2(0., e.y))));
    vec3 wide = lightAt(uv); wide = mix(vec3(lum(wide)), wide, .74);
    vec2 toward = vec2(lum(texture(uWide, uv + vec2(.03, 0.)).rgb) - lum(texture(uWide, uv - vec2(.03, 0.)).rgb), lum(texture(uWide, uv + vec2(0., .05)).rgb) - lum(texture(uWide, uv - vec2(0., .05)).rgb));
    float side = clamp(.75 - dot(slope * 5., toward / (length(toward) + .05)), .15, 1.9);
    c += pow(mix(vec3(l), raw, .75), vec3(.9)) * wide * side * uLight * (1.25 + castDark * 1.6);
    c += castGlint * (.35 + l);

    float behind = 1. - texture(uMask, uv).r;
    vec3 s = texture(uSpell, uv).rgb * behind + texture(uBloom, uv).rgb * .15 * mix(.55, 1., behind) + tone(uShockKind, .5) * shock * shock * .5 * pow(noise2(vUv * vec2(uAspect, 1.) * 16. + time), 2.);
    if (uVeiled > 0.) { vec4 veil = texture(uVeil, uv) * behind; c = c * (1. - veil.a) + veil.rgb; }
    c = 1. - (1. - clamp(c, 0., 1.)) * exp(-s);
    c += (hash(gl_FragCoord.xy + fract(time) * 61.) - .5) * .02;
    o = vec4(mix(vec3(.040, .042, .043), c, presence), 1.);
  }
`;
