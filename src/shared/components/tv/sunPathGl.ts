import { SunDay, sunVector, Vec3 } from '../../utils/sunPath';
import { baseMesh, LAMPS, MAT, mosqueMesh, PLATFORM, VERTEX_FLOATS } from './sunPathModel';

/**
 * Paints the 3D sun path with WebGL: sunlight and its shadows, the sky, the mosque's
 * materials and its lights at night. Written by hand for this one scene, as a 3D library
 * would add more to the app than all of its screens. Names and times are drawn over it by
 * sunPathScene.ts, which also draws everything itself on devices without WebGL 2.
 */

/** Where the camera is, and what it shows: the same projection as the labels drawn on top */
export interface GlView {
  width: number;
  height: number;
  /** Canvas pixels per layout pixel */
  ratio: number;
  fit: { scale: number; x: number; y: number };
  right: Vec3;
  up: Vec3;
  forward: Vec3;
  distance: number;
  yaw: number;
}

export interface GlMoment {
  /** Compass bearing of the Qibla, in degrees */
  qibla: number;
  altitude: number;
  azimuth: number;
  /** Fraction of the day the sun is at, and at Fajr and Isha */
  at: number;
  fajr: number;
  isha: number;
  /** Seconds, for the drifting clouds and the water */
  time: number;
  /** Line widths, in layout pixels */
  px: (size: number) => number;
}

const RAD = Math.PI / 180;
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/**
 * Light by the sun's altitude. The sky's colours are as seen on screen (0-255); the sunlight
 * and the light of the sky are strengths. The sky stays deep enough for white labels.
 */
interface Light {
  zenith: Vec3;
  horizon: Vec3;
  below: Vec3;
  sun: Vec3;
  sky: Vec3;
}
const LIGHT: [number, Light][] = [
  [-20, { zenith: [5, 9, 22], horizon: [17, 27, 54], below: [6, 10, 22], sun: [0, 0, 0], sky: [0.03, 0.042, 0.085] }],
  [-12, { zenith: [9, 17, 44], horizon: [48, 52, 96], below: [12, 16, 36], sun: [0, 0, 0], sky: [0.045, 0.058, 0.12] }],
  [-5, { zenith: [22, 42, 88], horizon: [172, 104, 96], below: [36, 36, 66], sun: [0, 0, 0], sky: [0.14, 0.14, 0.22] }],
  [0, { zenith: [36, 70, 122], horizon: [226, 142, 88], below: [70, 66, 92], sun: [0.95, 0.36, 0.11], sky: [0.2, 0.19, 0.25] }],
  [7, { zenith: [38, 88, 146], horizon: [206, 170, 128], below: [84, 100, 122], sun: [1.45, 0.86, 0.43], sky: [0.2, 0.22, 0.29] }],
  [20, { zenith: [28, 76, 134], horizon: [126, 160, 182], below: [56, 92, 122], sun: [1.55, 1.2, 0.8], sky: [0.19, 0.23, 0.31] }],
  [90, { zenith: [23, 72, 132], horizon: [108, 150, 180], below: [50, 90, 124], sun: [1.36, 1.17, 0.9], sky: [0.2, 0.24, 0.31] }]
];

function lightAt(altitude: number): Light {
  const i = LIGHT.findIndex(([deg]) => altitude <= deg);
  if (i === 0) return LIGHT[0][1];
  const [[d0, a], [d1, b]] = [LIGHT[i - 1], LIGHT[i]];
  const t = (altitude - d0) / (d1 - d0);
  const mix = (k: keyof Light) => a[k].map((v, n) => v + (b[k][n] - v) * t) as Vec3;
  return { zenith: mix('zenith'), horizon: mix('horizon'), below: mix('below'), sun: mix('sun'), sky: mix('sky') };
}

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
`;

/** Shared by everything the sun shines on */
const LIT = `
uniform vec3 uKey, uKeyColor, uSky, uZenith, uHorizon, uEye;
uniform mat4 uShadowView;
uniform mat2 uTurn;
uniform float uNight, uSoft, uTime;
uniform sampler2DShadow uShadow;
uniform sampler2D uNoise, uOpen;
uniform vec2 uLamps[${LAMPS.length}];
float noise(vec2 p) { return texture(uNoise, p).r; }
float layers(vec2 p) { return noise(p) * .5 + noise(p * 2.03) * .27 + noise(p * 4.1) * .15 + noise(p * 8.3) * .08; }
float shadow(vec3 p, vec3 n) {
  vec4 q = uShadowView * vec4(p + n * .0035, 1.);
  vec3 s = q.xyz * .5 + .5;
  s.z = min(s.z, .9999) - .0006;
  float sum = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) sum += texture(uShadow, vec3(s.xy + vec2(x, y) * uSoft, s.z));
  return sum / 9.;
}
vec3 around(vec3 r) { return mix(uHorizon, uZenith, smoothstep(-.05, .7, r.z)); }
float gloss(vec3 n, vec3 v, float rough) {
  vec3 h = normalize(uKey + v);
  float a = rough * rough, d = max(dot(n, h), 0.);
  float k = d * d * (a * a - 1.) + 1.;
  return min(a * a / (3.14 * k * k), 30.) * .25;
}
/** Warm pools of light round the lamp posts and the lit building */
vec3 lamps(vec2 local) {
  float sum = 0.;
  for (int i = 0; i < ${LAMPS.length}; i++) { vec2 d = local - uLamps[i]; sum += exp(-dot(d, d) * 260.); }
  vec2 b = max(abs(local) - vec2(.29, .4), 0.);
  return uNight * vec3(1., .62, .27) * (sum * .5 + exp(-length(b) * 15.) * .34);
}
/** From light to screen: bright parts roll off as on film */
vec3 film(vec3 c) {
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  return c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
}
`;

const MODEL_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal; layout(location=2) in vec2 aUv; layout(location=3) in vec2 aMat;
uniform mat4 uView; uniform mat2 uTurn;
out vec3 vPos, vLocal, vNormal; out vec2 vUv; out float vOpen; flat out int vMat;
void main() {
  vLocal = aPos; vUv = aUv; vMat = int(aMat.x + .5); vOpen = aMat.y;
  vPos = vec3(uTurn * aPos.xy, aPos.z);
  vNormal = vec3(uTurn * aNormal.xy, aNormal.z);
  gl_Position = uView * vec4(vPos, 1.);
}`;

const MODEL_FS = `${HEAD}${LIT}
in vec3 vPos, vLocal, vNormal; in vec2 vUv; in float vOpen; flat in int vMat;
out vec4 color;
/** 1 on a line every 1.0, as thin as it can be drawn, and gone where lines would run together */
float line(float x, float w) {
  float f = fwidth(x);
  float d = abs(fract(x - .5) - .5);
  return (1. - smoothstep(w, w + f * 1.2, d)) * (1. - smoothstep(.25, .7, f));
}
/** Eight-pointed stars, the app's own pattern */
float stars(vec2 p) {
  p = abs(fract(p) - .5);
  float a = max(p.x, p.y), b = (p.x + p.y) * .7071;
  return min(a, b);
}
void main() {
  vec3 n = normalize(vNormal), v = normalize(uEye - vPos);
  vec3 base = vec3(.7), glow = vec3(0.);
  float rough = .9, shine = .04, metal = 0., open = vOpen, through = 0.;
  // The inside of a wall, seen through its arches
  if (vMat <= ${MAT.marble} && dot(n, v) < -.05) { n = -n; open *= .75; }
  if (vMat == ${MAT.stone} || vMat == ${MAT.marble} || vMat == ${MAT.shaft}) {
    float blotch = layers(vUv * 1.7 + vLocal.xy * .9);
    if (vMat != ${MAT.marble}) {
      base = vec3(.74, .585, .4);
      vec2 b = vMat == ${MAT.stone} ? vec2(vUv.x / .03, vUv.y / .0125) : vec2(vUv.x * 6., vLocal.z / .0125);
      b.x += floor(b.y) * .5;
      float tone = fract(sin(dot(floor(b), vec2(41.3, 289.1))) * 4375.85);
      base *= 1. + (tone - .5) * .17 * (1. - smoothstep(.3, .9, fwidth(b.y)));
      base *= 1. - .3 * max(line(b.y, .035), line(b.x, .018));
    } else base = vec3(.83, .76, .65);
    base *= .8 + .4 * blotch;
    // Weather streaks under the ledges
    base *= .93 + .12 * noise(vec2(vUv.x * 9. + vLocal.y * 5., vLocal.z * .4));
  } else if (vMat == ${MAT.dome}) {
    float rib = vUv.x * 6.2832 * 24.;
    vec3 side = normalize(vec3(-n.y, n.x, 1e-4));
    n = normalize(n + side * sin(rib) * .2 * smoothstep(1., .75, vUv.y));
    base = mix(vec3(.012, .15, .098), vec3(.03, .25, .165), layers(vUv * vec2(3., 1.5)));
    base *= 1. - .28 * line(vUv.y * 26., .06);
    base *= .8 + .2 * smoothstep(-1., -.4, cos(rib));
    rough = .3; shine = .06;
  } else if (vMat == ${MAT.gold}) {
    base = vec3(1., .66, .24); metal = 1.; rough = .28;
  } else if (vMat == ${MAT.window}) {
    vec2 g = vUv * vec2(3., 7.);
    float lattice = max(line(g.x, .11), line(g.y, .11));
    base = mix(vec3(.02, .03, .04), vec3(.34, .25, .15), lattice);
    shine = .1 * (1. - lattice); rough = .12;
    float warm = .75 + .5 * fract(sin(dot(floor(vLocal.xy * 21.), vec2(12.7, 78.1))) * 437.5);
    glow = uNight * warm * vec3(1.9, 1.02, .36) * (1. - .75 * lattice) * (1.15 - .5 * abs(vUv.x - .5));
  } else if (vMat == ${MAT.wood}) {
    vec2 g = vUv * vec2(4., 7.);
    base = vec3(.16, .075, .032) * (.75 + .5 * noise(vUv * vec2(9., .7)));
    base *= 1. - .55 * max(line(g.x, .06), line(g.y, .05));
    float knob = 1. - smoothstep(.1, .16, length(fract(g) - .5));
    base = mix(base, vec3(.62, .4, .13), knob * .8);
    rough = .5;
    // The fanlight over the doors
    glow = uNight * vec3(1.7, .95, .36) * smoothstep(.7, .74, vUv.y) * (1. - .7 * line(vUv.x * 7., .1));
  } else if (vMat == ${MAT.tile}) {
    float s = stars(vUv / .0205);
    float f = fwidth(vUv.x / .0205) * 1.5;
    base = mix(vec3(.72, .62, .42), vec3(.015, .15, .21), 1. - smoothstep(.27, .27 + f, s));
    base = mix(base, vec3(.04, .34, .3), 1. - smoothstep(.15, .15 + f, s));
    base = mix(base, vec3(.8, .55, .2), 1. - smoothstep(.06, .06 + f, s));
    rough = .25; shine = .06;
  } else if (vMat == ${MAT.paving}) {
    vec2 g = vLocal.xy / .024;
    base = vec3(.66, .57, .45) * (.84 + .32 * layers(vLocal.xy * 4.)) * (1. - .2 * max(line(g.x, .02), line(g.y, .02)));
    // Dark and light marble in the courtyard
    vec2 c = vLocal.xy - vec2(0., -.145);
    float inside = step(abs(c.x), .2) * step(abs(c.y), .16);
    float s = stars(c / .08);
    float f = fwidth(c.x / .08) * 1.5;
    float bands = smoothstep(.31, .31 + f, s) + 1. - smoothstep(.27, .27 + f, s);
    base = mix(base, mix(vec3(.2, .13, .09), vec3(.78, .72, .62), clamp(bands, 0., 1.)), inside * .85);
    open *= texture(uOpen, vLocal.xy * .5 + .5).r;
    rough = .4; shine = .045;
    glow = lamps(vLocal.xy) * base;
  } else if (vMat == ${MAT.leaf}) {
    float leaf = noise(vUv * 9. + vLocal.xy * 5.);
    n = normalize(n + (vec3(noise(vLocal.xz * 11.), noise(vLocal.yz * 11. + .3), leaf) - .5) * 1.5);
    base = mix(vec3(.026, .06, .016), vec3(.12, .19, .045), leaf);
    through = .22;
  } else if (vMat == ${MAT.frond}) {
    if (dot(n, v) < 0.) n = -n;
    base = mix(vec3(.05, .1, .022), vec3(.17, .23, .06), vUv.y) * (.8 + .4 * noise(vUv * 3. + vLocal.xy * 9.));
    base *= 1. - .35 * line(vUv.x * 17. - vUv.y * 2., .12);
    through = .4; rough = .5;
  } else if (vMat == ${MAT.trunk}) {
    base = vec3(.2, .135, .08) * (.65 + .7 * noise(vec2(vUv.x, vLocal.z * 40.)));
  } else if (vMat == ${MAT.water}) {
    vec2 w = vLocal.xy * 9.;
    n = normalize(vec3(noise(w + uTime * .021) - .5, noise(w.yx - uTime * .017 + .4) - .5, 3.2));
    base = vec3(.015, .09, .1); shine = .05; rough = .07;
  } else if (vMat == ${MAT.lamp}) {
    base = vec3(.8, .72, .55); glow = uNight * vec3(3.4, 2.1, .85);
  } else {
    base = vec3(.27, .235, .2) * (.7 + .6 * layers(vec2(vUv.x * 9., vLocal.z * 3.)));
    base *= 1. - .3 * line(vUv.x * 48., .012);
    rough = .55;
  }

  float facing = dot(n, uKey);
  float lit = max(facing, 0.);
  float sunny = lit > 0. || through > 0. ? shadow(vPos, normalize(vNormal) * (dot(vNormal, uKey) < 0. ? -1. : 1.)) : 0.;
  vec3 direct = uKeyColor * sunny * (mix(lit, facing * .5 + .5, through));
  vec3 ground = uKeyColor * max(uKey.z, 0.) * vec3(.21, .17, .115) + uSky * .4;
  vec3 ambient = mix(ground, uSky, n.z * .5 + .5) * open;
  // Lights at the foot of the walls, on the balconies and round the dome
  if (uNight > 0. && (vMat <= ${MAT.gold} || vMat == ${MAT.tile} || vMat == ${MAT.wood} || vMat == ${MAT.shaft})) {
    float up = exp(-max(vLocal.z - ${PLATFORM}, 0.) * 5.5) * (.35 + .65 * (1. - abs(n.z)));
    // Each stage of a minaret is lit from the foot of that stage
    float tower = vMat == ${MAT.shaft} ? .3 + .9 * exp(-vUv.y * 2.4) : smoothstep(.24, .3, abs(vLocal.x)) * smoothstep(.2, .26, vLocal.z) * .75;
    float crown = smoothstep(.155, .18, vLocal.z) * (1. - smoothstep(.2, .275, abs(vLocal.x))) * smoothstep(-.02, .06, vLocal.y) * exp(-(vLocal.z - .19) * 7.);
    glow += uNight * base * vec3(1., .66, .33) * (up * 1. + tower * .75 + crown * .85) * open;
  }

  vec3 r = reflect(-v, n);
  float fresnel = shine + (1. - shine) * pow(1. - max(dot(n, v), 0.), 5.) * (1. - rough);
  vec3 tint = mix(vec3(1.), base, metal);
  vec3 c = base * (1. - metal) * (direct + ambient) + glow;
  c += tint * mix(fresnel, 1., metal) * (around(r) * open * (1. - rough * .6) + uKeyColor * sunny * lit * gloss(n, v, rough));
  if (metal > 0.) c += base * uNight * .22;
  color = vec4(film(c), 1.);
}`;

const GROUND_VS = `${HEAD}
layout(location=0) in vec2 aPos;
uniform mat4 uView; uniform mat2 uTurn;
out vec3 vPos; out vec2 vLocal;
void main() { vPos = vec3(aPos, 0.); vLocal = aPos * uTurn; gl_Position = uView * vec4(vPos, 1.); }`;

const GROUND_FS = `${HEAD}${LIT}
in vec3 vPos; in vec2 vLocal;
out vec4 color;
float square(vec2 p, float s) { p = abs(p); return max(p.x, p.y) - s; }
void main() {
  float r = length(vPos.xy), px = fwidth(r) + 1e-5;
  #define INK(d) (1. - smoothstep(-px, px, d))
  vec2 l = vLocal;
  // Lawn
  float patches = layers(l * 1.3), blades = noise(l * 14.) * .6 + noise(l * 31.) * .4;
  vec3 grass = mix(vec3(.05, .085, .018), vec3(.15, .185, .05), patches * .65 + blades * .45);
  // Paving in rings of light stone round the mosque
  vec2 q = vec2(atan(l.x, l.y) * 9.5493, length(l) / .031);
  float row = floor(q.y);
  float n = max(6., floor(row * 3.1));
  vec2 g = vec2(fract(q.x / 60. + row * .37) * n * 2., q.y);
  float fw = fwidth(q.y);
  float joint = max(1. - smoothstep(.03, .03 + fw, abs(fract(g.y - .5) - .5)), (1. - smoothstep(.02, .02 + fw * .8, abs(fract(g.x - .5) - .5))));
  float tone = fract(sin(dot(vec2(floor(g.x), row), vec2(41.3, 289.1))) * 4375.85);
  vec3 stone = vec3(.6, .505, .385) * (.86 + .2 * tone * (1. - smoothstep(.3, 1., fw)) + .14 * layers(l * 3.)) * (1. - .24 * joint * (1. - smoothstep(.3, .9, fw)));
  float plaza = r - .575;
  // The eight-pointed star of the app's pattern, laid round the mosque
  float star = min(square(l, .44), square(mat2(.7071, .7071, -.7071, .7071) * l, .44));
  vec3 base = mix(stone, stone * vec3(.8, .73, .66), INK(star));
  float edge = abs(star) - .0045;
  float isBrass = INK(edge);
  // The way to the gate
  float way = max(abs(l.x) - .052, max(l.y, r - .87));
  float hard = max(INK(plaza), INK(way));
  float kerb = max(INK(abs(plaza) - .006) * (1. - INK(way + .01)), INK(abs(way) - .004) * step(.575, r));
  base = mix(grass, base, hard);
  base = mix(base, vec3(.7, .62, .5), kerb);
  // The compass ring
  float ring = .865 - r;
  vec3 pale = vec3(.62, .54, .43) * (.86 + .28 * layers(l * 4.));
  base = mix(base, pale, INK(ring));
  float soil = INK(abs(ring) - .004);
  float a = atan(vPos.x, vPos.y) * 57.29578;
  float step15 = abs(mod(a + 7.5, 15.) - 7.5) * .0174533 * r;
  float step5 = abs(mod(a + 2.5, 5.) - 2.5) * .0174533 * r;
  float cardinal = 1. - step(1., abs(mod(a + 45., 90.) - 45.));
  float marks = INK(max(step15 - mix(.0022, .006, cardinal), mix(.93, .885, cardinal) - r));
  marks = max(marks, INK(max(step5 - .0012, .957 - r)));
  marks = max(marks, INK(abs(r - .985) - .0016));
  float rim = step(r, .992);
  isBrass = max(isBrass * INK(plaza), max(marks * INK(ring), soil) * rim);
  // Towards the Kaaba
  float line = max(abs(l.x) - .0075, max(.445 - l.y, l.y - .77));
  float head = max(abs(l.x) * .88 + (l.y - .85) * .48, .755 - l.y);
  float arrow = max(INK(line), INK(head));
  float bed = max(INK(max(abs(l.x) - .021, max(.445 - l.y, l.y - .78))), INK(max(abs(l.x) * .88 + (l.y - .877) * .48, .738 - l.y)));
  base = mix(base, vec3(.13, .1, .075), bed * (1. - INK(ring)));
  isBrass = max(isBrass, arrow);
  float grassy = (1. - hard) * (1. - INK(ring)) * (1. - bed);

  vec3 normal = normalize(vec3((noise(l * 23.) - .5) * grassy * .9, (noise(l.yx * 23. + .5) - .5) * grassy * .9, 1.));
  vec3 v = normalize(uEye - vPos);
  float open = texture(uOpen, l * .5 + .5).r;
  open = mix(open, 1., smoothstep(.93, 1., r));
  float sunny = shadow(vPos, vec3(0., 0., 1.));
  vec3 direct = uKeyColor * sunny * max(dot(normal, uKey), 0.);
  vec3 c = base * (direct + uSky * open + lamps(l));
  vec3 brass = vec3(.95, .6, .2);
  vec3 metal = brass * (around(reflect(-v, normal)) * .75 * open + direct * .42 + uKeyColor * sunny * gloss(normal, v, .42) * .6 + lamps(l) * .5 + uNight * .1);
  c = mix(c, metal, isBrass);
  color = vec4(film(c), 1.);
}`;

const SCREEN_VS = `${HEAD}
out vec2 vUv;
void main() { vUv = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.); gl_Position = vec4(vUv * 2. - 1., 1., 1.); }`;

/** Clouds: thin ones above, a floor of them far below. Painted small, as they are soft anyway */
const CLOUDS_FS = `${HEAD}
in vec2 vUv; out vec4 color;
uniform sampler2D uNoise; uniform float uAspect, uTime, uDrift; uniform vec2 uSun;
float layers(vec2 p) {
  float s = 0., a = .5;
  for (int i = 0; i < 5; i++) { s += a * texture(uNoise, p).r; p = p * 2.07 + .13; a *= .52; }
  return s;
}
void main() {
  float h = vUv.y - .33;
  float far = 1. / (abs(h) + .16);
  vec2 p = vec2((vUv.x - .5) * uAspect * far * .0062 + uDrift * .12, far * .0115) + vec2(uTime * .00012, h > 0. ? .37 : 0.);
  vec2 toSun = (uSun - vUv) * vec2(uAspect, 1.);
  toSun *= .0016 / (length(toSun) + .2);
  float d = layers(p), e = layers(p + vec2(toSun.x, -toSun.y * 1.4));
  float thick = h > 0. ? smoothstep(.5, .74, d) * .5 : smoothstep(.36, .7, d) * .6;
  thick *= smoothstep(0., .16, abs(h));
  float lit = clamp(.5 + (d - e) * 5., 0., 1.);
  color = vec4(thick, lit, 0., 1.);
}`;

const SKY_FS = `${HEAD}
in vec2 vUv; out vec4 color;
uniform sampler2D uClouds; uniform vec3 uZenith, uHorizon, uBelow, uGlow, uCloudLit, uCloudDark;
uniform float uAspect, uDark, uDrift, uLow; uniform vec2 uSun, uSize;
void main() {
  float h = vUv.y - .33;
  vec3 c = h > 0. ? mix(uHorizon, uZenith, pow(smoothstep(-.02, .72, h), .62)) : mix(uHorizon, uBelow, smoothstep(0., .3, -h));
  vec2 d = (vUv - uSun) * vec2(uAspect, 1.);
  float s = length(d);
  // Low sun: its colour spreads along the horizon on its own side of the sky
  float side = exp(-d.x * d.x * 1.6);
  c = mix(c, c * vec3(.62, .66, .82), uLow * (1. - side) * exp(-abs(h) * 3.));
  c += uGlow * uLow * side * exp(-abs(h) * 7.) * .3;
  vec2 cloud = texture(uClouds, vUv).rg;
  vec3 tint = mix(uCloudDark, uCloudLit, cloud.g) + uGlow * exp(-s * 3.2) * .35 * cloud.g;
  if (uDark > 0.) {
    vec2 g = vec2(vUv.x * uAspect + uDrift, vUv.y) * 34.;
    vec2 cell = floor(g);
    vec3 k = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5453);
    float size = .5 + 1.5 * k.z * k.z * k.z;
    float away = length(g - cell - .2 - k.xy * .6) * uSize.y / 34.;
    float star = step(.62, k.z) * (1. - smoothstep(size * .4, size * 1.3, away)) * (.25 + .75 * k.z * k.z);
    c += uDark * star * smoothstep(-.12, .3, h) * mix(vec3(1., .86, .7), vec3(.8, .9, 1.), k.x);
  }
  c = mix(c, tint, cloud.r);
  c += uGlow * (exp(-s * 9.) * .34 + exp(-s * 2.6) * .13);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 200.;
  color = vec4(c, 1.);
}`;

/** The sun's circle and the faint rings of the sky: lines that keep their width at any size */
const LINE_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNext; layout(location=2) in vec4 aData;
uniform mat4 uView; uniform vec2 uHalf; uniform vec4 uWidth; uniform vec3 uDay;
out float vSide, vWidth; out vec3 vData; out float vPassed;
void main() {
  vec4 p = uView * vec4(aPos, 1.), q = uView * vec4(aNext, 1.);
  vec2 along = normalize((q.xy / q.w - p.xy / p.w) * uHalf);
  vPassed = aData.y <= uDay.x + 1e-4 && aData.y >= uDay.y ? 1. : 0.;
  float w = aData.z < 0. ? uWidth.z : mix(uWidth.y, uWidth.x, vPassed);
  vWidth = w * .5 + uWidth.w;
  vSide = aData.x * vWidth;
  vData = aData.yzw;
  p.xy += vec2(-along.y, along.x) * vSide / uHalf * p.w;
  gl_Position = p;
}`;
const LINE_FS = `${HEAD}
in float vSide, vWidth, vPassed; in vec3 vData; out vec4 color;
uniform vec4 uWidth; uniform vec3 uDay; uniform int uKind; uniform float uFaint;
void main() {
  float spread = uWidth.w, half_ = vWidth - spread;
  float d = abs(vSide);
  if (uKind == 0) { color = vec4(1., 1., 1., 1.) * uFaint * (1. - smoothstep(half_ - .5, half_ + .5, d)); return; }
  bool under = vData.y < 0.;
  if (under != (uKind == 1)) discard;
  float core = 1. - smoothstep(half_ - .6, half_ + .6, d);
  if (under) {
    bool night = vData.x < uDay.y || vData.x > uDay.z;
    float dash = smoothstep(.0, .06, .5 - abs(fract(vData.z * 72.) - .5) - .22);
    color = vec4(vec3(.86, .9, 1.), 1.) * core * dash * (night ? .2 : .62);
    return;
  }
  // The colour the sun itself has at that height
  vec3 tint = mix(vec3(1., .52, .2), vec3(1., .85, .5), smoothstep(0., 26., vData.y));
  float halo = exp(-max(d - half_, 0.) / spread * 3.4) * (1. - smoothstep(.7, 1., d / vWidth));
  float strength = mix(.55, 1., vPassed);
  color = vec4(mix(tint, vec3(1.), .35 * vPassed * core) * (core * strength), core * strength) + vec4(tint, 0.) * halo * mix(.05, .3, vPassed);
}`;

const SUN_VS = `${HEAD}
uniform vec4 uAt; uniform vec2 uSpan; out vec2 vP;
void main() { vP = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; gl_Position = vec4(uAt.xy + vP * uSpan * uAt.w, uAt.zw); }`;
const SUN_FS = `${HEAD}
in vec2 vP; out vec4 color; uniform vec3 uTint; uniform float uEdge; uniform int uKind;
void main() {
  float d = length(vP);
  if (uKind == 0) { color = vec4(uTint * (exp(-d * 5.) * .75 + pow(max(1. - d, 0.), 3.) * .22) * smoothstep(1., .8, d), 0.); return; }
  float disc = 1. - smoothstep(1. - uEdge, 1., d);
  if (uKind == 1) { color = vec4(mix(vec3(1., .99, .95), uTint, smoothstep(.55, 1., d) * .55), 1.) * disc; return; }
  float ringed = smoothstep(.72, .86, d) * disc;
  color = vec4(uTint, 1.) * disc * mix(.42, .95, ringed);
}`;

const DEPTH_VS = `${HEAD}
layout(location=0) in vec3 aPos; uniform mat4 uView; uniform mat2 uTurn;
void main() { gl_Position = uView * vec4(uTurn * aPos.xy, aPos.z, 1.); }`;
const DEPTH_FS = `${HEAD} void main() {}`;

/** How much of the sky each place on the ground sees: soft darkness beside walls and trees */
const OPEN_FS = `${HEAD}
in vec2 vUv; out vec4 color; uniform sampler2DShadow uShadow; uniform mat4 uShadowView; uniform float uPart;
void main() {
  vec3 s = (uShadowView * vec4(vUv * 2. - 1., ${PLATFORM + 0.0015}, 1.)).xyz * .5 + .5;
  color = vec4(texture(uShadow, vec3(s.xy, s.z - .002)) * uPart);
}`;

type Uniforms = Record<string, WebGLUniformLocation>;
interface Program {
  id: WebGLProgram;
  at: Uniforms;
}

const SHADOW_SIZE = 2048;
const SHADOW_REACH = 0.95;
const OPEN_SIZE = 512;
/** 255 / 51 = 5: each direction adds a whole step of an 8-bit picture */
const OPEN_DIRECTIONS = 51;
const CLOUD_SCALE = 1 / 3;

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A straight-on view of the model from the light, for its shadows (column by column) */
function lightView(light: Vec3): Float32Array {
  const side = unit(cross(Math.abs(light[2]) > 0.99 ? [0, 1, 0] : [0, 0, 1], light));
  const up = cross(light, side);
  const k = 1 / SHADOW_REACH;
  const middle: Vec3 = [0, 0, 0.12];
  const off = (a: Vec3) => a[0] * middle[0] + a[1] * middle[1] + a[2] * middle[2];
  const deep = 1 / 1.3;
  return new Float32Array([
    side[0] * k, up[0] * k, -light[0] * deep, 0,
    side[1] * k, up[1] * k, -light[1] * deep, 0,
    side[2] * k, up[2] * k, -light[2] * deep, 0,
    -off(side) * k, -off(up) * k, off(light) * deep, 1
  ]);
}

const turnTo = (qibla: number) => {
  const [s, c] = [Math.sin(qibla * RAD), Math.cos(qibla * RAD)];
  return new Float32Array([c, -s, s, c]);
};
const STILL = new Float32Array([1, 0, 0, 1]);

export class SunPathGl {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private programs: Record<'model' | 'ground' | 'sky' | 'clouds' | 'line' | 'sun' | 'depth' | 'open', Program>;
  private model: { vao: WebGLVertexArrayObject; count: number };
  private base: { vao: WebGLVertexArrayObject; count: number };
  private ground: { vao: WebGLVertexArrayObject; count: number };
  private rings: { vao: WebGLVertexArrayObject; count: number };
  private path: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer; count: number; day: SunDay | null };
  private empty: WebGLVertexArrayObject;
  private noise: WebGLTexture;
  private shadow: { texture: WebGLTexture; target: WebGLFramebuffer };
  private open: WebGLTexture;
  private clouds: { texture: WebGLTexture; target: WebGLFramebuffer; width: number; height: number };
  /** The light the shadows were last drawn for */
  private shadowFor: Vec3 = [0, 0, 0];
  private shadowTurn = NaN;
  lost = false;

  /** Null where WebGL 2 is missing or would run on the processor alone */
  static create(): SunPathGl | null {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, failIfMajorPerformanceCaveat: true, powerPreference: 'high-performance' });
    if (!gl) return null;
    try {
      return new SunPathGl(canvas, gl);
    } catch (error) {
      console.warn('Sun path: drawn without WebGL', error);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
    this.programs = {
      model: this.program(MODEL_VS, MODEL_FS),
      ground: this.program(GROUND_VS, GROUND_FS),
      sky: this.program(SCREEN_VS, SKY_FS),
      clouds: this.program(SCREEN_VS, CLOUDS_FS),
      line: this.program(LINE_VS, LINE_FS),
      sun: this.program(SUN_VS, SUN_FS),
      depth: this.program(DEPTH_VS, DEPTH_FS),
      open: this.program(SCREEN_VS, OPEN_FS)
    };
    this.empty = gl.createVertexArray()!;
    this.model = this.mesh(mosqueMesh());
    this.base = this.mesh(baseMesh());
    this.ground = this.disc();
    this.rings = this.lines(this.skyRings());
    this.path = { ...this.lines(new Float32Array(0)), day: null };
    this.noise = this.noiseTexture();
    this.shadow = this.shadowMap();
    this.open = this.openness();
    this.clouds = { ...this.target(2, 2), width: 2, height: 2 };
    const error = gl.getError();
    if (error) throw new Error(`WebGL error ${error}`);
  }

  /** Gives the memory back at once: the slide between the Hadiths comes and goes all day */
  dispose(): void {
    this.canvas.remove();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private program(vertex: string, fragment: string): Program {
    const { gl } = this;
    const id = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
      gl.attachShader(id, shader);
    }
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(id) ?? 'program');
    const at: Uniforms = {};
    for (let i = 0; i < gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(id, i)!.name.replace('[0]', '');
      at[name] = gl.getUniformLocation(id, name)!;
    }
    return { id, at };
  }

  private buffer(data: Float32Array, stride: number, parts: number[], usage: number) {
    const { gl } = this;
    const vao = gl.createVertexArray()!;
    const buffer = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    let offset = 0;
    parts.forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride * 4, offset * 4);
      offset += size;
    });
    gl.bindVertexArray(null);
    return { vao, buffer, count: data.length / stride };
  }

  private mesh(data: Float32Array) {
    return this.buffer(data, VERTEX_FLOATS, [3, 3, 2, 2], this.gl.STATIC_DRAW);
  }

  private lines(data: Float32Array) {
    return this.buffer(data, 10, [3, 3, 4], this.gl.DYNAMIC_DRAW);
  }

  private disc() {
    const points = [0, 0];
    for (let i = 0; i <= 128; i++) points.push(Math.sin((i / 128) * 2 * Math.PI), Math.cos((i / 128) * 2 * Math.PI));
    return this.buffer(new Float32Array(points), 2, [2], this.gl.STATIC_DRAW);
  }

  /** Points along a line, as a strip of triangles: position, the next position, side, and three numbers of its own */
  private strip(points: { p: Vec3; data: [number, number, number] }[]): number[] {
    const out: number[] = [];
    points.forEach(({ p, data }, i) => {
      const [a, b] = i < points.length - 1 ? [p, points[i + 1].p] : [points[i - 1].p, p];
      const next: Vec3 = [p[0] + b[0] - a[0], p[1] + b[1] - a[1], p[2] + b[2] - a[2]];
      for (const side of [-1, 1]) out.push(...p, ...next, side, ...data);
    });
    return out;
  }

  /** The sky's sphere: rings at 30° and 60°, and the lines overhead from N to S and E to W */
  private skyRings(): Float32Array {
    const out: number[] = [];
    const add = (points: Vec3[]) => {
      const strip = this.strip(points.map((p) => ({ p, data: [0, 1, 0] })));
      // Two corners doubled between lines, so the strip can jump to the next one
      if (out.length) out.push(...out.slice(-10), ...strip.slice(0, 10));
      out.push(...strip);
    };
    for (const altitude of [30, 60]) add(Array.from({ length: 97 }, (_, i) => sunVector({ altitude, azimuth: i * 3.75 })));
    for (const azimuth of [0, 90]) add(Array.from({ length: 61 }, (_, i) => sunVector({ altitude: i <= 30 ? i * 3 : 180 - i * 3, azimuth: i <= 30 ? azimuth : azimuth + 180 })));
    return new Float32Array(out);
  }

  private texture(format: number, width: number, height: number, from: number, type: number, data: ArrayBufferView | null, filter: number): WebGLTexture {
    const { gl } = this;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, width, height, 0, from, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private target(width: number, height: number) {
    const { gl } = this;
    const texture = this.texture(gl.RGBA8, width, height, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR);
    const target = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { texture, target };
  }

  private noiseTexture(): WebGLTexture {
    const { gl } = this;
    const size = 256;
    const data = new Uint8Array(size * size);
    let seed = 11;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      data[i] = seed / 16777216;
    }
    const texture = this.texture(gl.R8, size, size, gl.RED, gl.UNSIGNED_BYTE, data, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return texture;
  }

  private shadowMap() {
    const { gl } = this;
    const texture = this.texture(gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const target = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { texture, target };
  }

  private bind(slot: number, texture: WebGLTexture, at: WebGLUniformLocation | undefined): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (at) gl.uniform1i(at, slot);
  }

  private castShadows(view: Float32Array, turn: Float32Array): void {
    const { gl } = this;
    const { id, at } = this.programs.depth;
    // Not read from while it is drawn to
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.target);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    gl.useProgram(id);
    gl.uniformMatrix4fv(at.uView, false, view);
    gl.uniformMatrix2fv(at.uTurn, false, turn);
    gl.bindVertexArray(this.model.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.model.count);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Shadows from all over the sky, added together: once, as the building never moves */
  private openness(): WebGLTexture {
    const { gl } = this;
    const { texture, target } = this.target(OPEN_SIZE, OPEN_SIZE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (let i = 0; i < OPEN_DIRECTIONS; i++) {
      const up = Math.sqrt(1 - (i + 0.5) / OPEN_DIRECTIONS);
      const flat = Math.sqrt(1 - up * up);
      const view = lightView([flat * Math.cos(i * 2.39996), flat * Math.sin(i * 2.39996), Math.max(up, 0.12)]);
      this.castShadows(view, STILL);
      const { id, at } = this.programs.open;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, OPEN_SIZE, OPEN_SIZE);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(id);
      this.bind(0, this.shadow.texture, at.uShadow);
      gl.uniformMatrix4fv(at.uShadowView, false, view);
      gl.uniform1f(at.uPart, 1 / OPEN_DIRECTIONS);
      gl.bindVertexArray(this.empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return texture;
  }

  setDay(day: SunDay): void {
    if (this.path.day === day) return;
    this.path.day = day;
    const { gl } = this;
    const span = 86_400_000;
    const points = day.path.map((s) => ({ p: sunVector(s), data: [(s.epoch - day.start) / span, s.altitude, (s.epoch - day.start) / span] as [number, number, number] }));
    const data = new Float32Array(this.strip(points));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.path.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    this.path.count = data.length / 10;
  }

  /** The labels' projection (sunPathScene.ts) as a matrix, column by column */
  private viewMatrix(v: GlView): Float32Array {
    const { right: r, up: u, forward: f, distance: d } = v;
    const [ax, bx] = [(2 * v.fit.x) / v.width - 1, (2 * v.fit.scale * d) / v.width];
    const [ay, by] = [1 - (2 * v.fit.y) / v.height, (2 * v.fit.scale * d) / v.height];
    const [near, far] = [d - 1.7, d + 1.7];
    const k = (far + near) / (far - near);
    const column = (i: 0 | 1 | 2) => [ax * f[i] + bx * r[i], ay * f[i] + by * u[i], k * f[i], f[i]];
    return new Float32Array([...column(0), ...column(1), ...column(2), ax * d, ay * d, k * d - (2 * far * near) / (far - near), d]);
  }

  draw(v: GlView, m: GlMoment): void {
    const { gl } = this;
    if (this.lost) return;
    const [w, h] = [Math.max(1, Math.round(v.width * v.ratio)), Math.max(1, Math.round(v.height * v.ratio))];
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const aspect = w / h;
    const view = this.viewMatrix(v);
    const turn = turnTo(m.qibla);
    const light = lightAt(m.altitude);
    const linear = (c: Vec3) => c.map((x) => (x / 255) ** 2.2) as Vec3;
    const screen = (c: Vec3) => c.map((x) => x / 255) as Vec3;
    const sunAt = sunVector(m);

    /** The lamps come on as the light goes */
    const night = clamp((1.5 - m.altitude) / 7);
    const dark = clamp((-m.altitude - 5) / 9);
    // After dusk a pale light from the other side of the sky, so the night has shadows too
    const byDay = m.altitude > -3;
    const key = byDay ? sunVector({ altitude: Math.max(m.altitude, 1.2), azimuth: m.azimuth }) : sunVector({ altitude: 46, azimuth: m.azimuth + 150 });
    const keyColor: Vec3 = byDay ? (light.sun.map((c) => c * clamp((m.altitude + 0.6) / 2.2)) as Vec3) : ([0.075, 0.1, 0.17].map((c) => c * clamp((-m.altitude - 4) / 8)) as Vec3);

    if (this.shadowTurn !== m.qibla || this.shadowFor.some((x, i) => Math.abs(x - key[i]) > 0.0004)) {
      this.shadowFor = key;
      this.shadowTurn = m.qibla;
      this.castShadows(lightView(key), turn);
    }
    const shadowView = lightView(this.shadowFor);

    const p = [0, 1, 2, 3].map((row) => view[row] * sunAt[0] + view[4 + row] * sunAt[1] + view[8 + row] * sunAt[2] + view[12 + row]);
    const sun: [number, number] = [(p[0] / p[3]) * 0.5 + 0.5, (p[1] / p[3]) * 0.5 + 0.5];
    const warm = clamp(m.altitude / 24);
    const tint: Vec3 = [1, 0.55 + 0.38 * warm, 0.24 + 0.52 * warm];
    const shining = clamp((m.altitude + 9) / 9);
    const glow = tint.map((c) => c * shining) as Vec3;
    const low = clamp((m.altitude + 12) / 9) * clamp((16 - m.altitude) / 13);
    const drift = (v.yaw / 360) * 1.3;

    // Clouds, at a third of the size
    const [cw, ch] = [Math.max(2, Math.round(w * CLOUD_SCALE)), Math.max(2, Math.round(h * CLOUD_SCALE))];
    if (this.clouds.width !== cw || this.clouds.height !== ch) {
      gl.deleteTexture(this.clouds.texture);
      gl.deleteFramebuffer(this.clouds.target);
      this.clouds = { ...this.target(cw, ch), width: cw, height: ch };
    }
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.empty);
    const clouds = this.programs.clouds;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.clouds.target);
    gl.viewport(0, 0, cw, ch);
    gl.useProgram(clouds.id);
    this.bind(0, this.noise, clouds.at.uNoise);
    gl.uniform1f(clouds.at.uAspect, aspect);
    gl.uniform1f(clouds.at.uTime, m.time);
    gl.uniform1f(clouds.at.uDrift, drift);
    gl.uniform2fv(clouds.at.uSun, sun);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Sky
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    const sky = this.programs.sky;
    gl.useProgram(sky.id);
    this.bind(0, this.clouds.texture, sky.at.uClouds);
    const blend = (a: Vec3, b: Vec3, t: number) => a.map((x, i) => x + (b[i] - x) * t) as Vec3;
    gl.uniform3fv(sky.at.uZenith, screen(light.zenith));
    gl.uniform3fv(sky.at.uHorizon, screen(light.horizon));
    gl.uniform3fv(sky.at.uBelow, screen(light.below));
    gl.uniform3fv(sky.at.uGlow, glow);
    gl.uniform3fv(sky.at.uCloudLit, blend(screen(light.horizon), [0.86, 0.9, 0.94], 0.62 * warm));
    gl.uniform3fv(sky.at.uCloudDark, blend(screen(light.zenith), screen(light.horizon), 0.45));
    gl.uniform1f(sky.at.uAspect, aspect);
    gl.uniform1f(sky.at.uDark, dark);
    gl.uniform1f(sky.at.uDrift, drift * 1.4);
    gl.uniform1f(sky.at.uLow, low);
    gl.uniform2fv(sky.at.uSun, sun);
    gl.uniform2f(sky.at.uSize, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Ground, base and mosque
    const lit = ({ id, at }: Program) => {
      gl.useProgram(id);
      gl.uniformMatrix4fv(at.uView, false, view);
      gl.uniformMatrix2fv(at.uTurn, false, turn);
      gl.uniformMatrix4fv(at.uShadowView, false, shadowView);
      gl.uniform3fv(at.uKey, this.shadowFor);
      gl.uniform3fv(at.uKeyColor, keyColor);
      gl.uniform3fv(at.uSky, light.sky);
      gl.uniform3fv(at.uZenith, linear(light.zenith));
      gl.uniform3fv(at.uHorizon, linear(light.horizon));
      gl.uniform3f(at.uEye, -v.forward[0] * v.distance, -v.forward[1] * v.distance, -v.forward[2] * v.distance);
      gl.uniform1f(at.uNight, night);
      // The lower the sun, the softer the shadow's edge
      gl.uniform1f(at.uSoft, (0.8 + 1.1 * clamp(1 - m.altitude / 40)) / SHADOW_SIZE);
      gl.uniform2fv(at.uLamps, LAMPS.flat());
      if (at.uTime) gl.uniform1f(at.uTime, m.time);
      this.bind(0, this.noise, at.uNoise);
      this.bind(1, this.shadow.texture, at.uShadow);
      this.bind(2, this.open, at.uOpen);
    };
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    lit(this.programs.ground);
    gl.bindVertexArray(this.ground.vao);
    gl.drawArrays(gl.TRIANGLE_FAN, 0, this.ground.count);
    lit(this.programs.model);
    gl.bindVertexArray(this.base.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.base.count);

    // Under the horizon the sun is seen through the ground, but never through the mosque
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    this.drawLine(this.path, 1, view, v, m);
    if (m.altitude <= 0) this.drawSun(p, 2, 0.86, [0.98, 0.62, 0.36], v, m);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);

    gl.useProgram(this.programs.model.id);
    gl.bindVertexArray(this.model.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.model.count);

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    this.drawLine(this.rings, 0, view, v, m);
    this.drawLine(this.path, 2, view, v, m);
    if (m.altitude > 0) {
      this.drawSun(p, 1, 1, tint, v, m);
      // The glare is in the eye, not in the sky: it lies over whatever stands before the sun
      gl.disable(gl.DEPTH_TEST);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      this.drawSun(p, 0, 9, tint, v, m);
    }
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  private drawLine(line: { vao: WebGLVertexArrayObject; count: number }, kind: 0 | 1 | 2, view: Float32Array, v: GlView, m: GlMoment): void {
    const { gl } = this;
    const { id, at } = this.programs.line;
    const px = (size: number) => m.px(size) * v.ratio;
    gl.useProgram(id);
    gl.uniformMatrix4fv(at.uView, false, view);
    gl.uniform2f(at.uHalf, this.canvas.width / 2, this.canvas.height / 2);
    if (kind) gl.uniform4f(at.uWidth, px(4), px(2.4), px(1.9), px(9));
    else gl.uniform4f(at.uWidth, px(1.1), px(1.1), px(1.1), 1.5);
    gl.uniform3f(at.uDay, kind ? m.at : -1, m.fajr, m.isha);
    gl.uniform1i(at.uKind, kind);
    gl.uniform1f(at.uFaint, 0.11);
    gl.bindVertexArray(line.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, line.count);
  }

  /** `p`: where the sun is, in the picture's own coordinates; `size`: in suns */
  private drawSun(p: number[], kind: 0 | 1 | 2, size: number, tint: Vec3, v: GlView, m: GlMoment): void {
    const { gl } = this;
    const { id, at } = this.programs.sun;
    const r = m.px(15) * (v.distance / p[3]) * size * v.ratio;
    gl.useProgram(id);
    gl.uniform4f(at.uAt, p[0], p[1], p[2], p[3]);
    gl.uniform2f(at.uSpan, (2 * r) / this.canvas.width, (2 * r) / this.canvas.height);
    gl.uniform3fv(at.uTint, tint);
    gl.uniform1f(at.uEdge, 1.6 / r);
    gl.uniform1i(at.uKind, kind);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
