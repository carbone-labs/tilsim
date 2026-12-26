import { ember, noise, tone } from './shaders';

/** Büyü etkilerinin ışıklı yüzü. Tür sırası CASTS dizisiyle aynıdır; bükülme ve karartma birleştirme gölgelendiricisindedir. */
export const castFragment = /* glsl */ `
  precision highp float;
  uniform int uKind; uniform float uT, uLong, uSize, uSeed, uAspect, uPx, uTime; uniform vec2 uAt;
  in vec2 vUv; out vec4 o; ${noise}${ember}${tone}
  const float TAU = 6.2831853;
  float fbm(vec2 p) { return noise2(p) * .55 + noise2(p * 2.1 + 7.) * .28 + noise2(p * 4.3 + 19.) * .17; }
  float line(float d, float w) { d = abs(d); return smoothstep(w + uPx * 1.2, w * .3, d) + .0011 / (d + .005) * smoothstep(.09, .0, d); }
  // Tepeden inen kırık yol: aynı y için hep aynı x. Uçta hedefe varır.
  float bolt(float y, float top, float seed, float k) {
    float s = clamp((top - y) / (top - uAt.y), 0., 1.);
    float off = (noise2(vec2(s * 5., seed)) - .5) * .34 + (noise2(vec2(s * 17., seed + 3.)) - .5) * .11 + (noise2(vec2(s * 61., seed + 8.)) - .5) * .03;
    return mix(uAt.x + k, uAt.x, s) + off * sin(s * 3.1416);
  }
  void main() {
    vec2 p = (vUv - .5) * vec2(uAspect, 1.), d = p - uAt; float age = uT / uLong, r = length(d); vec3 c = vec3(0.);
    float in_ = smoothstep(0., .08, age), out_ = smoothstep(1., .7, age);
    if (uKind == 0) {
      // Üç ateş çemberi ayrı eksenlerde yalpalayarak çizilen boydan taşar.
      float R = max(uSize, .12) * (1. + .75 * (1. - exp(-uT * 2.6)) + smoothstep(.72, 1., age) * 1.5), sum = 0.;
      for (float i = 0.; i < 3.; i++) {
        float a = uSeed + i * 2.1 + uT * (.5 + i * .23), tilt = mix(1., .30 + .28 * i, smoothstep(.1, .9, uT) * (.65 + .35 * sin(uT * (1.4 + i * .5) + i)));
        vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * d; q.y /= max(.16, tilt); float l = length(q), an = atan(q.y, q.x);
        float n = fbm(vec2(an * 3. + i * 9., uT * 2.6 - l * 5.)), scale = mix(1., max(.16, tilt), abs(sin(an)));
        float e = (l - R * (1. - i * .13)) * scale, lick = exp(-max(e, 0.) * 26.) * pow(n, 2.4) * step(0., e) * 2.6;
        sum += line(e + (n - .5) * .012, .0035 + .004 * n) * (.45 + n) + lick;
      }
      sum = min(sum, 3.) * in_ * out_; c = tone(0, clamp(.2 + sum * .33, 0., 1.)) * sum * .62;
    } else if (uKind == 1) {
      // Alev duvarı: diller aşağıdan yükselir, uçları kopar.
      float y = p.y + .5, high = (.30 + .42 * noise2(vec2(p.x * 2.6 + uSeed, uT * 1.3)) + .22 * exp(-pow((p.x - uAt.x) * 2.6, 2.))) * smoothstep(0., .22, age) * out_;
      vec2 q = vec2(p.x * 9. + (noise2(vec2(p.x * 4., y * 4. - uT * 2.4)) - .5) * 2.6, y * 3.6 - uT * 3.4);
      float n = fbm(q) * .7 + fbm(q * 2.4 - vec2(0., uT * 1.7)) * .3, f = clamp((n * 1.55 - y / max(high, .02)) * 1.9, 0., 1.);
      float ridge = pow(1. - abs(fbm(q * vec2(1.3, .75) + 31.) * 2. - 1.), 5.), fine = pow(1. - abs(fbm(q * vec2(2.9, 1.3) + 5.) * 2. - 1.), 6.);
      float fire = f * (.10 + .95 * ridge + .45 * fine * f); c = tone(0, clamp(.12 + fire * .62, 0., 1.)) * fire * .42;
    } else if (uKind == 2) {
      // Üç kez çakar; her çakışta yol değişir.
      float hit = uT < .11 ? 0. : uT < .30 ? 1. : 2., since = uT - (hit < .5 ? 0. : hit < 1.5 ? .11 : .30), seed = uSeed + hit * 13.7;
      float power = exp(-since * (hit > 1.5 ? 4.2 : 9.)) * (hit > 1.5 ? 1. : .75), top = .56, sum = 0.;
      float slant = (hash(vec2(seed, 2.)) - .5) * .7;
      if (p.y > uAt.y) {
        // Yolun eğimine bölününce dik ve yatık parçalar aynı kalınlıkta görünür.
        float x0 = bolt(p.y, top, seed, slant), g = (bolt(p.y + .004, top, seed, slant) - x0) / .004;
        sum += line((p.x - x0) / sqrt(1. + g * g), .0042) * 1.9;
        for (float i = 0.; i < 5.; i++) {
          float y0 = mix(top, uAt.y, .12 + .15 * i + .1 * hash(vec2(seed, i))), len = .16 + .24 * hash(vec2(seed + 4., i)), k = (y0 - p.y) / len;
          if (k < 0. || k > 1.) continue;
          float way = hash(vec2(seed + 9., i)) < .5 ? -1. : 1., x = bolt(y0, top, seed, slant) + way * k * len * .85 + (noise2(vec2(k * 9., seed + i * 5.)) - .5) * .09 * sin(k * 3.14 + .4);
          sum += line((p.x - x) * .76, .0022 * (1. - k * .7)) * (1. - k) * .8;
        }
      }
      // Vurduğu yerde yere yayılan damarlar.
      float an = atan(d.y, d.x), web = abs(noise2(vec2(an * 3.2 + seed, r * 9.)) - .5);
      sum += smoothstep(.035, .0, web) * exp(-r * 13.) * .6 * smoothstep(.0, .05, r) + exp(-r * 44.);
      sum *= power; c = tone(2, clamp(.3 + sum * .4, 0., 1.)) * min(sum, 2.4) * .62 + vec3(.10, .13, .15) * power * exp(-length(p - vec2(uAt.x, .5)) * 1.1);
    } else if (uKind == 3) {
      // Girdap: logaritmik sarmal boyunca uzayan ince kül telleri, ortada karanlık göz.
      float R = .30 + uSize * 1.25, env = in_ * out_, an = atan(d.y, d.x), s = an / TAU * 3. + log(r + .02) * 2.1 + uT * 1.6;
      float grain = noise2(vec2(s * 14. + hash(vec2(floor(s * 3.), 1.)), log(r + .02) * 3. - uT * .8)), thread = pow(1. - abs(fract(s * 2.) * 2. - 1.), 9.);
      float body = smoothstep(R * 1.5, R * .5, r) * smoothstep(.03, .15, r), sum = (thread * (.3 + 1.2 * grain) + pow(grain, 5.) * .8) * body * env;
      sum += line(r - .055 - .012 * grain, .002) * .5 * env;
      c = tone(5, clamp(.15 + sum * .5, 0., 1.)) * sum * .55;
    } else if (uKind == 5) {
      // Zaman kayması: kayan disklerin kenarları kazınmış kadran çizgileri.
      float env = in_ * out_, R = .66 * smoothstep(0., .16, age), sum = 0.;
      for (float i = 1.; i < 6.; i++) {
        float rr = i * .125; if (rr > R + .02) break;
        float n = 18. + i * 12., a = atan(d.y, d.x) + uT * (mod(i, 2.) < .5 ? .5 : -.7), t = abs(fract(a / TAU * n) - .5) / n * TAU * r;
        float cut = smoothstep(.25, .5, noise2(vec2(a * 2.5 + i * 7., uT * .8)));
        sum += line(r - rr, .0016) * cut * .9;
        if (r < rr - .006 && r > rr - (mod(floor(a / TAU * n), 6.) < .5 ? .034 : .018)) sum += smoothstep(.0022 + uPx, .0008, t) * .8 * cut;
      }
      sum *= env; c = tone(4, clamp(.25 + sum * .35, 0., 1.)) * min(sum, 2.) * .75;
    } else if (uKind == 6) {
      // Karanlıkta parmak ucundan ayrılan tek alev.
      float env = smoothstep(0., .05, age) * smoothstep(1., .82, age); vec2 q = d - vec2(sin(uT * 1.7) * .012, .03 + uT * .022);
      float s = max(uSize, .1) * .42; q /= s; q.x += (noise2(vec2(q.y * 1.6 - uT * 3.2, uSeed)) - .5) * .5 * smoothstep(-.4, 1.2, q.y);
      float w = .34 * sqrt(max(0., 1. - pow((q.y - .25) / .95, 2.))) * mix(1., .28, smoothstep(-.2, 1.2, q.y)), f = smoothstep(w, w * .15, abs(q.x)) * step(abs(q.y - .25), .95);
      float cool = smoothstep(-.1, -.7, q.y);
      c = tone(0, .38 + .5 * f * (1. - .5 * smoothstep(.2, 1.1, q.y))) * f * (1. - cool * .75) * env * 1.15;
      c += tone(2, .7) * exp(-r * 26.) * exp(-uT * 16.) * 1.6 + tone(0, .5) * exp(-length(q) * 1.6) * .22 * env;
    } else if (uKind == 7) {
      float front = uT * 1.5, e = r - front, n = noise2(vec2(atan(d.y, d.x) * 7., uT * 3. + uSeed));
      c = tone(0, .55) * (exp(-pow(e / .012, 2.)) * pow(n, 3.) * 2.2 + exp(-pow(e / .05, 2.)) * pow(n, 2.) * .25) * exp(-uT * 2.6);
    }
    o = vec4(c, 1.);
  }
`;

/** Çizilen işaretin yanan izi. v: yol boyunca, enine (-1..1), yarı genişlik, noktanın yeniliği. */
export const inkFragment = /* glsl */ `
  precision highp float; uniform float uTime, uPx, uFlare, uFade; uniform int uKind; in vec4 v; out vec4 o; ${noise}${ember}${tone}
  void main() {
    float x = v.y * v.z, along = v.x * 60., sum = 0.;
    for (float i = 0.; i < 3.; i++) {
      float n = noise2(vec2(along * (1.1 + i * .7) - uTime * (3. + i), i * 11.)), off = (n - .5) * v.z * (.30 + i * .30), w = (.0012 + .0026 * n) * (1. + uFlare * .5);
      float d = abs(x - off); sum += (smoothstep(w + uPx * 1.2, w * .3, d) * (i < 1. ? 1.4 : .55) + .0007 / (d + .004) * smoothstep(v.z, 0., d)) * smoothstep(.12, .42, n + v.w * .5 + uFlare + (i < 1. ? .25 : 0.));
    }
    sum *= uFade * (.55 + 1.3 * pow(v.w, 6.) + uFlare * .45);
    o = vec4(tone(uKind, clamp(.26 + sum * .3, 0., 1.)) * min(sum, 3.) * .85, 1.);
  }
`;

/** Birleştirme gölgelendiricisine eklenen bölüm: etkiler görüntüyü büker, karartır, parlatır. */
export const castBend = /* glsl */ `
  uniform int uCK[2]; uniform vec4 uCA[2]; uniform float uCT[2];
  float castDark, castShade; vec3 castGlint;
  vec2 bend(vec2 uv) {
    castDark = 0.; castShade = 1.; castGlint = vec3(0.);
    vec2 asp = vec2(uAspect, 1.);
    for (int i = 0; i < 2; i++) {
      int k = uCK[i]; if (k < 0) continue;
      vec2 d = (uv - .5) * asp - uCA[i].xy; float size = uCA[i].z, age = uCA[i].w, t = uCT[i], r = length(d); vec2 n = d / max(r, 1e-3);
      float env = smoothstep(0., .14, age) * smoothstep(1., .68, age);
      if (k == 3) {
        float R = .34 + size * 1.25, f = env * exp(-pow(r / R, 2.) * 1.7), a = f * 4.6; d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d * (1. + f * .55);
        uv = uCA[i].xy / asp + .5 + d / asp; castShade *= 1. - .85 * env * smoothstep(.13, .02, r) - .3 * f;
      } else if (k == 4) {
        // Su yüzeyi: çizilen yerden yayılan halkalar, eğim ışığı yakalar.
        float front = t * .62, wave = r - front, amp = exp(-t * .75) * smoothstep(.02, -.03, wave) * exp(wave * 2.6) * smoothstep(0., .05, t) * smoothstep(1., .7, age), s = sin(wave * 52.);
        uv += n * s * amp * .020 / asp; castGlint += vec3(.62, .72, .74) * pow(max(0., s * dot(n, normalize(vec2(-.5, .8)))), 5.) * amp * .85; castShade *= 1. - .30 * amp * max(0., -s);
      } else if (k == 5) {
        // Sahne eş merkezli disklere ayrılır; her disk kendi yönünde, dişli gibi kademeli döner.
        float R = .66 * smoothstep(0., .16, age), ring = floor(r / .125);
        if (r < R && ring < 5.) {
          float turn = env * (1.1 + ring * .32) + .10 * env * smoothstep(.35, .5, fract(t * 2.5)) * (1. - smoothstep(.5, .95, fract(t * 2.5))), a = (mod(ring, 2.) < .5 ? 1. : -1.) * turn;
          d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d; uv = uCA[i].xy / asp + .5 + d / asp;
          float edge = fract(r / .125); castShade *= mix(1., .62 + .38 * smoothstep(0., .22, edge) * smoothstep(1.02, .86, edge), env);
        }
      } else if (k == 6) castDark = max(castDark, smoothstep(0., .035, age) * smoothstep(1., .82, age));
      else if (k == 7) {
        float e = r - t * 1.5, f = exp(-pow(e / .09, 2.)) * exp(-t * 2.1); uv -= n * f * .11 / asp; castGlint += vec3(.5, .46, .4) * f * f * .16; castShade *= 1. - .35 * exp(-pow((e + .11) / .06, 2.)) * exp(-t * 2.5);
      } else if (k == 2) castGlint += vec3(.30, .36, .40) * exp(-t * 9.) * .5;
    }
    // Kadrajın dışına taşan örnekler kenardan geri yansır; kenar pikseli uzamaz.
    return 1. - abs(1. - abs(uv));
  }
`;

/** Parçacıkların etkilerden doğuşu. 0-1 etkiler, 2-3 çizen parmak uçları. */
export const castSpawn = /* glsl */ `
  uniform vec4 uE[4]; uniform int uEK[4]; uniform float uAspect;
  bool castBorn(vec2 key, inout vec4 a, inout vec4 v) {
    for (int i = 0; i < 4; i++) {
      if (uE[i].w <= 0. || hash(key + 211.7 + float(i) * 31.) > uE[i].w * uDt) continue;
      float r1 = hash(key + 5.3), r2 = hash(key + 23.9), r3 = hash(key + 57.1), r4 = hash(key + 88.8), an = r1 * 6.2831853; vec2 e = vec2(cos(an), sin(an)), t = vec2(-e.y, e.x), c = uE[i].xy; float R = max(uE[i].z, .1), kind = 0.; int k = uEK[i];
      a.w = .4 + 1.2 * r4 * r4; v.z = .4 + r3 * r3;
      if (k == 0) { a.xy = c + e * R * 1.5; v.xy = t * (.8 + 1.8 * r2) * R * 3. + e * (r3 - .3) * .9; }
      else if (k == 1) { a.xy = vec2((r1 - .5) * uAspect, -.5 + r2 * .22); v.xy = vec2((r3 - .5) * .3, .45 + 1.1 * r2); a.w = .5 + 1.1 * r4; }
      else if (k == 2) { a.xy = c + e * R * .5 * r3; v.xy = e * (.3 + 2.4 * r2 * r2) + vec2(0., .4); kind = 2.; }
      else if (k == 3) { float d = (.30 + R * 1.25) * (.7 + .7 * r2); a.xy = c + e * d; v.xy = t * d * 3.4 - e * d * 1.5; a.w = .5 + .5 * r4; v.z *= .8; kind = 5.; }
      else if (k == 4) { a.xy = c + e * R * r2; v.xy = vec2((r3 - .5) * .6, .5 + .9 * r4); a.w = .5 + .5 * r3; kind = 2.; v.z *= .7; }
      else if (k == 5) { float d = .125 * (1. + floor(r2 * 5.)); a.xy = c + e * d; v.xy = t * d * (r3 < .5 ? 1.5 : -1.5); kind = 4.; }
      else if (k == 6) { a.xy = (vec2(r1, r2) - .5) * vec2(uAspect, 1.); v.xy = (vec2(r3, r4) - .5) * .05; a.w = 1. + 2.2 * r3; v.z = .25 + .3 * r4; kind = 6.; }
      else if (k == 7) { a.xy = c + e * R * .6; v.xy = e * (1.2 + 2.4 * r2); a.w = .25 + .5 * r4; }
      else { a.xy = c; v.xy = e * (.05 + .45 * r2 * r2); a.w = .25 + .7 * r4; kind = float(k - 10); }
      a.z = 0.; v.w = kind; return true;
    }
    return false;
  }
`;
