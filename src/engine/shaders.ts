const FRAME = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow; precision highp sampler2DArray; precision highp usampler2D;
layout(std140) uniform Frame {
  mat4 uVP; mat4 uSVP;
  vec4 uCam;      // xyz, time
  vec4 uSun;      // light direction, strength
  vec4 uSunCol;
  vec4 uDisc;     // where the sun hangs in the sky, glow
  vec4 uTop; vec4 uMid; vec4 uHor; vec4 uAmbS; vec4 uAmbG;
  vec4 uW;        // night, rain, snow cover, wind
  vec4 uF;        // seconds since the words began to gather, language filter, fog, exposure
  vec4 uPulse;    // a ripple: centre, age
  vec4 uLamp[16];
};
const float PI = 3.14159265;
vec3 sky(vec3 d) {
  float y = max(d.y, 0.); vec3 c = mix(uHor.rgb, uMid.rgb, smoothstep(0., .17, y)); c = mix(c, uTop.rgb, smoothstep(.07, .6, y));
  float s = max(dot(d, uDisc.xyz), 0.); return c + uSunCol.rgb * (pow(s, 5.) * .16 + pow(s, 40.) * .3) * uDisc.w;
}
vec3 tone(vec3 c) { c = 1. - exp(-max(c, 0.) * uF.w); c = max(mix(vec3(dot(c, vec3(.3, .55, .15))), c, 1.24), 0.); c = pow(c, vec3(1. / 2.2)); return mix(c, c * c * (3. - 2. * c), .42); }
vec3 fog(vec3 c, vec3 p) { vec3 v = p - uCam.xyz; float d = length(v); float k = 1. - exp(-pow(d * uF.z, 1.7)); return mix(c, sky(normalize(vec3(v.x, max(v.y, 0.) + d * mix(.2, .012, k), v.z))) * mix(.62, 1., k * k), k); }
vec3 lampLight(vec3 p, vec3 n) { vec3 s = vec3(0.); if (uW.x > .01) for (int i = 0; i < 16; i++) { vec3 v = uLamp[i].xyz - p; float q = dot(v, v); s += vec3(1., .62, .28) * (max(dot(n, v) / sqrt(q + .01), 0.) * .75 + .25) / (1. + q * .32); } return s * uW.x * 1.5; }
`;
const SHADE = /* glsl */ `
uniform sampler2DShadow uShadow;
float shade(vec3 p, vec3 n) {
  vec4 q = uSVP * vec4(p + n * .16 + uSun.xyz * .1, 1.); vec3 s = q.xyz * .5 + .5; if (s.x < .01 || s.y < .01 || s.x > .99 || s.y > .99 || s.z > 1.) return 1.;
  const float e = .0007; return (textureLod(uShadow, s + vec3(e, e * .4, 0.), 0.) + textureLod(uShadow, s + vec3(-e * .4, e, 0.), 0.) + textureLod(uShadow, s + vec3(-e, -e * .4, 0.), 0.) + textureLod(uShadow, s + vec3(e * .4, -e, 0.), 0.)) * .25;
}`;
const WORDTEX = /* glsl */ `
uniform usampler2D uRects; uniform sampler2D uFlags;
out vec2 vUV; out vec3 vFace; out vec3 vEdge; flat out float vOl; flat out float vThin; flat out float vBold;
mat3 rot(vec4 q) { vec3 a = q.xyz * 2.; float x = q.x * a.x, y = q.y * a.y, z = q.z * a.z, xy = q.x * a.y, xz = q.x * a.z, yz = q.y * a.z, wx = q.w * a.x, wy = q.w * a.y, wz = q.w * a.z; return mat3(1. - y - z, xy + wz, xz - wy, xy - wz, 1. - x - z, yz + wx, xz + wy, yz - wx, 1. - x - y); }
`;

/** Every word in the village. Variants: (normal), SHADOW, PICK. */
export const wordVS = (def = '') => FRAME + (def ? `#define ${def}\n` : '') + WORDTEX + (def ? '' : SHADE) + /* glsl */ `
layout(location = 0) in vec3 iPos; layout(location = 1) in vec4 iRot; layout(location = 2) in vec2 iSize; layout(location = 3) in vec4 iCol; layout(location = 4) in uvec2 iId;
uniform mat4 uModel; uniform vec4 uGait; uniform int uSeg; uniform int uBase; uniform int uHover; uniform float uLod;
#ifdef PICK
flat out uint vPick;
#endif
void main() {
  int id = int(iId.x & 4095u), mat = int(iId.x >> 12); ivec2 tc = ivec2(id & 1023, id >> 10); vec4 r = vec4(texelFetch(uRects, tc, 0));
  float T = uCam.w, flex = iCol.a, bend = (float(iId.y) - 32768.) / 32767. * PI * 1.2; int me = uBase + gl_InstanceID;
  float seed = fract(sin(float(me % 9973) * 12.9898) * 43758.5453), seed2 = fract(seed * 57.31);
  vec2 sz = iSize * 16. * uLod; if (mat == 4 && flex > 0.) sz *= 1. + .35 * flex * sin(T * (1. + seed * 2.2) + seed2 * 40.);
  sz *= smoothstep(.25, .8, length(uCam.xyz - (uModel * vec4(iPos, 1.)).xyz));
  vec2 full = r.zw * sz / (r.zw - 12.); float fi = float(gl_VertexID >> 1) / float(uSeg) - .5, fj = float(gl_VertexID & 1) - .5;
  mat3 R = rot(iRot); vec3 cW = (uModel * vec4(iPos, 1.)).xyz, nC = mat3(uModel) * R[2]; float back = dot(uCam.xyz - cW, nC) < 0. ? -1. : 1.;
  vec3 l = vec3(fi * full.x, fj * full.y, 0.), ln = vec3(0., 0., 1.);
  if (abs(bend) > .01 && sz.x > 1e-5) { float k = bend / sz.x, a = l.x * k; l.x = sin(a) / k; l.z = (cos(a) - 1.) / k; ln = vec3(sin(a), 0., cos(a)); }
  bool thin = mat == 2 || mat == 7;
  if (thin) l.z += l.x * sin(T * 2.6 + seed * 6.28) * flex * .55 * uW.w;
  vec3 p = iPos + R * l, n = R * ln;
  // ---- bodies in motion
  int g = int(uGait.w); float ph = uGait.x, am = uGait.y;
  if (g == 1 || g == 2) { float e = clamp((uGait.z - p.y) / uGait.z, 0., 1.); bool diag = g == 1 ? iPos.x * iPos.z > 0. : iPos.z > 0.; float a = ph + (diag ? 0. : PI); p.z += sin(a) * am * e; p.y += max(0., cos(a)) * am * .55 * e; if (flex > .03) p.x += sin(T * 7. + iPos.z * 3.) * flex * .22; }
  else if (g == 3) { float a = sin(ph) * am * (iPos.x > 0. ? 1. : -1.) * step(.035, abs(iPos.x)), c = cos(a), s = sin(a); p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y); }
  else if (g == 4) { float sd = iPos.x > 0. ? 1. : -1., e = clamp((uGait.z - p.y) / uGait.z, 0., 1.); p.z += sin(ph) * am * sd * e; p.y += max(0., cos(ph) * sd) * am * .3 * e; float h = step(.2, abs(iPos.x)) * clamp((1.44 - p.y) / .6, 0., 1.); p.z -= sin(ph) * am * .75 * sd * h; }
  else if (g == 5 || g == 7) { // children and players. 5: running, knees bend and arms swing. 7: both arms turn at the shoulder by ph
    float H = uGait.z, sd = iPos.x > 0. ? 1. : -1., a = 0., u = 0., kn = 0., at = H; bool kid = H < .6;
    if (iPos.y < H) { if (g == 5) { a = sin(ph) * am * sd; kn = max(0., cos(ph) * sd) * am * 1.5; } }
    else if (abs(iPos.x) > (kid ? .122 : .2) && iPos.y < (kid ? 1.1 : 1.75)) { at = kid ? .76 : 1.43; a = g == 5 ? -sin(ph) * am * .9 * sd : ph + am * sd; }
    if (a != 0. || kn != 0.) {
      u = at - p.y; float h2 = iPos.y < H ? H * .5 : 99., z0 = p.z, ny = n.y, nz = n.z, c = cos(a), s = sin(a);
      if (u < h2) { p.y = at - c * u + s * z0; p.z = s * u + c * z0; }
      else { float b = a - kn; p.y = at - c * h2; p.z = s * h2; c = cos(b); s = sin(b); p.y += -c * (u - h2) + s * z0; p.z += s * (u - h2) + c * z0; }
      n.y = c * ny + s * nz; n.z = -s * ny + c * nz;
    }
  }
  else if (g == 6 && iPos.x < -.29 && iPos.y > 1.37) { float a = sin(ph) * am, c = cos(a), s = sin(a); vec2 e = vec2(-.345, 1.35), q = p.xy - e; p.xy = e + vec2(c * q.x - s * q.y, s * q.x + c * q.y); n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y); }
  else if (g == 8) { // two people dancing: feet stay down while hips and heads sway, and the free foot lifts a little
    float e = clamp((uGait.z - p.y) / uGait.z, 0., 1.), sd = iPos.z > 0. ? 1. : -1., w = sin(ph); p.z += w * am * smoothstep(0., 1.1, p.y) + sin(ph - .5) * am * .5 * smoothstep(1., 1.7, p.y); p.y += max(0., -w * sd) * am * .5 * e * smoothstep(0., .08, abs(iPos.z));
  }
  p = (uModel * vec4(p, 1.)).xyz; n = normalize(mat3(uModel) * n);
  // ---- wind and breath
  float w0 = cW.x * .32 + cW.z * .27, gust = sin(T * .9 - w0) * .6 + sin(T * 2.1 - w0 * 2.3 + seed * 2.) * .4;
  if (mat == 5) p += n * sin(T * 1.55 + uModel[3].x + cW.x * .4) * .0045;
  if (flex > 0. && mat != 4 && g != 1 && g != 2) p += vec3(.9, .12 * sin(T * 1.7 + seed * 6.28), .42) * (gust + .35) * flex * uW.w * .42;
  if (mat == 3) p += n * sin(T * .5 + cW.x * .2 + seed * 3.) * .12;
  if (mat == 6) p.y += sin(T * 2.4 + cW.x * 3. + cW.z * 2.3) * .025;
  float glow = 0.;
  // ---- the gathering: words fly in and find their places
  if (uF.x < 16.) { float born = length(cW.xz - vec2(0., 4.)) * .062 + seed * 1.5 + cW.y * .05, k = clamp((uF.x - born) / 2.2, 0., 1.); k = 1. - pow(1. - k, 3.); float a = (1. - k) * (2. + seed * 3.); vec3 o = vec3(seed - .5, seed2 * .9 + .15, fract(seed * 91.7) - .5) * vec3(26., 18., 26.); o.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * o.xz; p = mix(cW + o + (p - cW) * k, p, k); if (k <= 0.) p = vec3(0., -999., 0.); glow += (1. - k) * .5; }
  // ---- a ripple from a touched word
  if (uPulse.w < 3.5) { float d = length(cW - uPulse.xyz) - uPulse.w * 6.5, k = exp(-d * d * .55) * exp(-uPulse.w * 1.05); p += n * back * k * (mat == 5 ? .05 : .15); glow += k * .85; }
  if (me == uHover) { p = cW + (p - cW) * 1.28 + nC * back * .03; glow += .45; }
  bool found = true; if (uF.y > 0.) { found = texelFetch(uFlags, tc, 0).r > .5; if (found) { p = cW + (p - cW) * (1. + uF.y * (.3 + .06 * sin(T * 3. + seed * 6.))) + n * back * uF.y * .05; glow += uF.y * .5; } }
  gl_Position = uVP * vec4(p, 1.);
  vUV = vec2(r.x + (.5 + fi * back) * r.z, r.y + (.5 - fj) * r.w); vThin = 0.; vBold = 1.;
  vOl = mat == 3 ? 5.2 : mat == 2 ? 1.9 : mat == 4 ? 1.2 : mat == 7 ? 3.4 : mat == 1 ? 3.2 : 4.1;
#ifdef PICK
  vPick = uint(me + 1);
#endif
#ifndef SHADOW
#ifndef PICK
  vec3 col = pow(iCol.rgb, vec3(2.2)), lit, N = thin ? n * back : n, V = normalize(uCam.xyz - p); float up = N.y * .5 + .5;
  if (mat == 4) { lit = col * (1.5 + glow); vEdge = tone(lit * .8); vFace = tone(lit); return; }
  if (mat != 1 && mat != 3) col = mix(col, vec3(.93, .96, 1.), uW.z * smoothstep(.25, .75, N.y + (seed - .5) * .3) * .92);
  float sh = shade(cW + (p - cW) * .6, N), ndl = dot(N, uSun.xyz), dif = clamp((ndl + .3) / 1.3, 0., 1.); if (thin) dif = max(dif, .45 * clamp(-ndl, 0., 1.) + .18); if (mat == 3) { dif = dif * .55 + .42; sh = 1.; }
  vec3 amb = mix(uAmbG.rgb, uAmbS.rgb, up); float rim = pow(1. - clamp(dot(N, V), 0., 1.), 3.);
  lit = col * (amb + uSunCol.rgb * uSun.w * dif * mix(.12, 1., sh) + lampLight(p, N)) + (mat == 5 || mat == 0 ? rim * .16 * uAmbS.rgb : vec3(0.));
  if (mat == 3) lit += uMid.rgb * .16;
  if (mat == 6) lit += sky(reflect(-V, vec3(0., 1., 0.))) * .25;
  if (mat == 1) { float on = smoothstep(.12, .5, uW.x) * (.92 + .08 * sin(T * 1.3 + seed * 20.)); lit = mix(lit * .9 + uHor.rgb * .12 * col, vec3(1.7, 1.02, .42) * (.8 + .4 * iCol.g), on); }
  if (back < 0. && !thin) lit *= .36;
  if (uF.y > 0. && !found) lit = mix(lit, vec3(dot(lit, vec3(.3, .5, .2))) * .34, uF.y * .8);
  if (uF.y > 0. && found) lit = mix(lit, vec3(2.1, 1.35, .5) * (.8 + .2 * sin(T * 3. + seed * 6.)), uF.y * .8);
  lit += (col * .8 + .25) * glow * vec3(1., .9, .72);
  vec3 edge = mat == 3 ? lit * .93 : mat == 1 ? lit * mix(.55, .2, smoothstep(.12, .5, uW.x)) : thin ? lit * .5 : lit * mix(.4, .5, up) + uAmbG.rgb * .02;
  vFace = tone(fog(lit, p)); vEdge = tone(fog(edge, p));
#endif
#endif
}`;

export const wordFS = (def = '') => `#version 300 es
precision highp float;
${def ? `#define ${def}\n` : ''}uniform sampler2D uAtlas; uniform vec2 uInv;
in vec2 vUV; in vec3 vFace; in vec3 vEdge; flat in float vOl; flat in float vThin; flat in float vBold;
#ifdef PICK
flat in highp uint vPick;
#endif
layout(location = 0) out vec4 o;
void main() {
  float d = (texture(uAtlas, vUV * uInv).r - .5) * 12. - vThin * 7.;         // texels inside the stroke
#ifdef SHADOW
  if (d + vOl < 0.) discard; o = vec4(1.);
#elif defined(PICK)
  if (d + 5.4 < 0.) discard; o = vec4(float(vPick & 255u), float((vPick >> 8) & 255u), float((vPick >> 16) & 255u), 255.) / 255.;
#else
  float t = max(length(dFdx(vUV)), length(dFdy(vUV))) + 1e-4, far = smoothstep(1.8, 6.5, t) * vBold;   // atlas texels per pixel
  float a = clamp((d + vOl + far * 2.5) / t + .5, 0., 1.); if (a < .04) discard;               // far away, words grow bolder until they close up
  o = vec4(mix(vEdge, vFace, mix(clamp(d / t + .5, 0., 1.), .68, far)), a);
#endif
}`;

/** Rain, snow, smoke, water, petals, dreams: one small program, motion solved from time alone. */
export const moverVS = FRAME + WORDTEX + /* glsl */ `
layout(location = 0) in vec4 iSeed; layout(location = 1) in vec4 iBase; layout(location = 2) in float iId;
uniform int uType; uniform float uAmt;
vec3 wrap(vec3 q, vec3 box) { return mod(q - uCam.xyz + box * .5, box) - box * .5 + uCam.xyz; }
void main() {
  int id = int(iId); vec4 r = vec4(texelFetch(uRects, ivec2(id & 1023, id >> 10), 0)); float T = uCam.w, h = iBase.w, fade = uAmt, spin = 0., em = 0.; vec4 s = iSeed;
  vec3 p, t = vec3(1., 0., 0.), u = vec3(0., 1., 0.), col = vec3(1.); vec3 V; bool face = true;
  if (s.w > uAmt && (uType == 0 || uType == 1 || uType == 5)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (uType == 0) { vec3 box = vec3(34., 20., 34.), v = vec3(1.2, -13. - s.w * 4., .5); p = wrap(s.xyz * box + v * T, box); t = normalize(-v); col = vec3(.62, .8, .98); fade = 1.; }
  else if (uType == 1) { vec3 box = vec3(30., 18., 30.); p = wrap(s.xyz * box + vec3(.5 * T + sin(T * .7 + s.w * 9.) * .8, -(.9 + s.w * .7) * T, .25 * T + cos(T * .6 + s.x * 9.) * .8), box); float a = T * (.4 + s.y) + s.z * 20.; t = vec3(cos(a), .35 * sin(a * 1.3), sin(a)); face = false; col = vec3(.96, .98, 1.); fade = 1.; }
  else if (uType == 2) { float a = fract(T * .055 + s.x + floor(s.y * 13.) / 13.); p = iBase.xyz + vec3(a * a * 2.6 + sin(T * .6 + a * 5. + s.z * 6.) * .35 * a, a * 4.6, a * a * 1.1 + cos(T * .5 + a * 4. + s.w * 6.) * .3 * a); h *= .55 + a * .95; fade = smoothstep(0., .1, a) * (1. - smoothstep(.3, .95, a)) * .86; col = vec3(.80, .82, .90); spin = sin(T * .4 + s.z * 9.) * .35; }
  else if (uType == 3) { bool mid = int(s.x * 3.) == 0; float a = fract(T * (mid ? .85 : .62) + s.y), q = s.z * 6.2832, sp = mid ? .12 : 1.05; float vy = mid ? 3.2 : 1.7, tt = a * (mid ? 1.05 : 1.1); p = iBase.xyz + vec3(cos(q) * sp * tt * 1.6, vy * tt - 2.9 * tt * tt, sin(q) * sp * tt * 1.6); t = normalize(vec3(cos(q) * sp, vy - 5.8 * tt, sin(q) * sp)); fade = smoothstep(0., .1, a) * (1. - smoothstep(.85, 1., a)); col = vec3(.72, .91, 1.); }
  else if (uType == 4 || uType == 7) { float L = uType == 4 ? 9. : 5., a = fract(T * .05 + s.x), q = s.y * 6.2832 + a * 2.; p = iBase.xyz + vec3(cos(q) * L * sqrt(s.z) + sin(T * .7 + s.w * 9.) * .6, (uType == 4 ? 4.6 : 6.5) * (1. - a) + .05, sin(q) * L * sqrt(s.z)); float b = T * (1. + s.w) + s.x * 20.; t = vec3(cos(b), sin(b * .7) * .6, sin(b)); u = vec3(.2 * sin(b), .8, .5 * cos(b)); face = false; fade = smoothstep(0., .1, a) * (1. - smoothstep(.93, 1., a)); col = uType == 4 ? mix(vec3(.95, .35, .48), vec3(1., .8, .84), s.w) : mix(vec3(.55, .75, .4), vec3(.93, .83, .45), s.w); }
  else if (uType == 5) { p = iBase.xyz + vec3(sin(T * .23 + s.x * 30.), sin(T * .4 + s.y * 30.) * .5, cos(T * .19 + s.z * 30.)) * 1.3; fade = smoothstep(-.35, .5, sin(T * .7 + s.x * 60.)) * .9 + .1; em = 1.; col = vec3(1., .86, .5); }
  else { float a = fract(T * .03 + s.x), z = (s.y - .5) * 80.; p = vec3(-58. + a * 116., 2.2 + s.z * 8. + sin(a * 22. + s.w * 9.) * .9, z + sin(a * 9. + s.z * 5.) * 4.); t = normalize(vec3(1., cos(a * 22. + s.w * 9.) * .17, cos(a * 9. + s.z * 5.) * .3)); fade = smoothstep(0., .15, a) * (1. - smoothstep(.8, 1., a)) * .75; col = vec3(1.); }
  V = normalize(uCam.xyz - p); if (uType == 2 || uType == 5) { t = normalize(cross(vec3(0., 1., 0.), V)); t = normalize(t + vec3(0., spin, 0.)); }
  vec3 n = face ? normalize(V - t * dot(V, t)) : normalize(cross(t, u)); u = cross(n, t); if (dot(t, vec3(uVP[0][0], uVP[1][0], uVP[2][0])) < 0.) { t = -t; u = cross(dot(n, V) < 0. ? -n : n, t); }
  vec2 ink = r.zw - 12., full = r.zw * h / ink.y; if (uType == 0) full.x *= 1.5; float fi = float(gl_VertexID >> 1) - .5, fj = float(gl_VertexID & 1) - .5;
  float born = smoothstep(7., 11., uF.x); p += t * fi * full.x + u * fj * full.y; gl_Position = uVP * vec4(p, 1.);
  vUV = vec2(r.x + (.5 + fi) * r.z, r.y + (.5 - fj) * r.w); vOl = uType == 5 || uType == 6 || uType == 0 ? .6 : 2.; vBold = 0.; vThin = 1. - fade * born * smoothstep(1.2, 3.6, length(uCam.xyz - p));
  if (uF.y > 0. && texelFetch(uFlags, ivec2(id & 1023, id >> 10), 0).r > .5) em = 1.;
  vec3 lit = em > 0. ? col * 1.7 : pow(col, vec3(2.2)) * (uAmbS.rgb * 1.15 + uSunCol.rgb * uSun.w * .55 + lampLight(p, V)); vFace = tone(fog(lit, p)); vEdge = tone(fog(lit * (em > 0. ? .8 : .72), p));
}`;

/** The land, the road, the river: endless lines of words read from ribbons of text. */
export const groundVS = FRAME + /* glsl */ `
layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aUV;
out vec3 vP; out vec3 vN; out vec2 vT; flat out int vK;
void main() { vP = aPos; vN = aN; vT = aUV.xy; vK = int(aUV.z + .5); gl_Position = uVP * vec4(aPos, 1.); }`;
export const groundFS = FRAME + SHADE + /* glsl */ `
uniform sampler2DArray uRib; uniform vec4 uRibInfo; // metres per loop, texels, layer height
in vec3 vP; in vec3 vN; in vec2 vT; flat in int vK; out vec4 o;
float hash(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float blot(vec2 p) { return sin(p.x * .21 + sin(p.y * .17) * 1.6) * cos(p.y * .19 + sin(p.x * .13) * 1.4) * .5 + .5; }
void main() {
  float T = uCam.w, row = floor(vT.y), fy = fract(vT.y), h = hash(row + float(vK) * 31.); float layer = float(vK == 6 ? 0 : vK * 3) + floor(hash(row * 1.7 + 3.) * 3.);
  float flow = vK == 2 ? T * (.022 + .016 * h) * (1. + uW.y) : 0., u = vT.x / uRibInfo.x + h * 7.31 - flow; vec2 q = vec2(vT.x / uRibInfo.x, vT.y), gx = dFdx(q), gy = dFdy(q);
  float wob = vK == 2 ? sin(vT.x * .9 + row + T * 1.3) * .07 : 0.; fy = clamp(1. - fy + wob, 0., 1.);
  float d = (textureGrad(uRib, vec3(u, fy, layer), gx, gy).r - .5) * 12.; vec2 tx = vec2(uRibInfo.y, uRibInfo.z); float tpp = max(length(gx * tx), length(gy * tx)) + 1e-4, far = smoothstep(2.6, 8.5, tpp);
  float a = mix(clamp(d / tpp + .5, 0., 1.), .46, far); vec3 bg, fg, N = normalize(vN); float m = blot(vP.xz), m2 = blot(vP.zx * 2.7 + 9.), r1 = hash(row * 3.1 + floor(u * 35.) * 7.);
  if (vK == 0) { bg = mix(vec3(.085, .245, .125), vec3(.14, .31, .12), m); fg = mix(mix(vec3(.27, .55, .23), vec3(.49, .68, .27), m), vec3(.38, .65, .36), m2 * .5); }
  else if (vK == 1) { bg = vec3(.43, .28, .18); fg = mix(vec3(.84, .66, .45), vec3(.95, .80, .59), r1); }
  else if (vK == 3) { bg = vec3(.46, .33, .30); fg = mix(vec3(.90, .75, .67), vec3(.97, .88, .78), r1); }
  else if (vK == 4) { bg = vec3(.19, .115, .08); fg = vec3(.36, .235, .165); }
  else if (vK == 5) { bg = vec3(.60, .45, .28); fg = mix(vec3(.95, .80, .55), vec3(.99, .90, .69), r1); }
  else if (vK == 6) { float s = smoothstep(.46, .54, abs(fract(vP.x / 4.) - .5) * 2.); bg = mix(vec3(.08, .25, .11), vec3(.12, .33, .14), s); fg = mix(vec3(.30, .58, .26), vec3(.46, .74, .36), s); }
  else { bg = vec3(.055, .26, .33); fg = mix(vec3(.30, .66, .72), vec3(.62, .88, .90), r1); }
  vec3 col = mix(bg, fg, a); float sn = uW.z * smoothstep(.55, .95, N.y); if (vK != 2) col = mix(col, mix(vec3(.60, .68, .82), vec3(.94, .97, 1.), a), sn * (vK == 1 ? .6 : .93));
  float cl = .82 + .18 * smoothstep(.2, .6, blot(vP.xz * .22 + T * .05)), sh = shade(vP, N), dif = clamp((dot(N, uSun.xyz) + .25) / 1.25, 0., 1.);
  vec3 lit = col * (mix(uAmbG.rgb, uAmbS.rgb, N.y * .5 + .5) + uSunCol.rgb * uSun.w * dif * mix(.1, 1., sh) * cl + lampLight(vP + vec3(0., .05, 0.), N));
  vec3 V = normalize(uCam.xyz - vP);
  if (vK == 2) { vec3 w = normalize(vec3(sin(vP.x * 1.3 + T * 1.1) * .05, 1., cos(vP.z * 1.7 + T * .9) * .05)); float fr = .04 + .7 * pow(1. - max(dot(V, w), 0.), 4.); lit = mix(lit, sky(reflect(-V, w)), fr * (1. - a * .55)); lit += uSunCol.rgb * uSun.w * a * .06; }
  if (uPulse.w < 3.5) { float e = length(vP - uPulse.xyz) - uPulse.w * 6.5; lit += fg * exp(-e * e * .5) * exp(-uPulse.w * 1.1) * .8 * a; }
  if (uF.x < 16.) { float b = clamp((uF.x * 13. - length(vP.xz - vec2(0., 4.)) + 6.) / 10., 0., 1.); lit = mix(sky(normalize(vec3(-V.x, .02, -V.z))), lit, b); }
  if (uF.y > 0.) lit *= mix(1., .42, uF.y);
  o = vec4(tone(fog(lit, vP)), 1.);
}`;

export const skyVS = FRAME + /* glsl */ `uniform mat3 uBasis; out vec3 vD; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2. - 1.; vD = uBasis * vec3(p, 1.); gl_Position = vec4(p, 1., 1.); }`;
export const skyFS = FRAME + /* glsl */ `in vec3 vD; out vec4 o; void main() { vec3 d = normalize(vD), c = sky(d); float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); o = vec4(tone(c) + (n - .5) / 200., 1.); }`;

/** Soft contact shadows under everything that walks. */
export const blobVS = FRAME + /* glsl */ `layout(location = 0) in vec4 iBlob; out vec2 vQ; void main() { vQ = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.; gl_Position = uVP * vec4(iBlob.xyz + vec3(vQ.x, 0., vQ.y) * iBlob.w, 1.); }`;
export const blobFS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform float uK; void main() { float d = 1. - length(vQ); if (d <= 0.) discard; o = vec4(.06, .1, .14, smoothstep(0., .9, d) * uK); }`;
