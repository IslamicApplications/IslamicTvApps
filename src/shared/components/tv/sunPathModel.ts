import { Vec3 } from '../../utils/sunPath';

/**
 * The mosque of the 3D sun path as triangles: prayer hall, courtyard with its arcades,
 * minarets and gardens. Made here rather than loaded, so it costs no download.
 *
 * Local axes: x = to the right when facing the Qibla, y = towards the Qibla, z = up,
 * with the round base having a radius of 1.
 */

/** What a surface is made of; the shader (sunPathGl.ts) knows them by the same numbers */
export const MAT = { stone: 0, marble: 1, dome: 2, gold: 3, window: 4, paving: 5, leaf: 6, frond: 7, trunk: 8, water: 9, wood: 10, tile: 11, base: 12, lamp: 13, shaft: 14 } as const;

/** Position (3), normal (3), surface coordinates (2), material, openness to the sky (0-1) */
export const VERTEX_FLOATS = 10;

/** Height of the two tall minarets: the "object" whose shadow sets Asr */
const MINARET = 0.62;
/** Top of the platform the mosque stands on */
export const PLATFORM = 0.012;

export const LAMPS: [number, number][] = [
  [-0.1, -0.5], [0.1, -0.5], [-0.42, -0.3], [0.42, -0.3], [-0.42, 0.1], [0.42, 0.1], [-0.3, 0.46], [0.3, 0.46]
];

type P2 = [number, number];
type Four<T> = [T, T, T, T];

const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** The same "random" numbers every time, so the trees never move */
function randomFrom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

class Mesh {
  readonly data: number[] = [];

  vertex(p: Vec3, n: Vec3, u: number, v: number, mat: number, open: number): void {
    this.data.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v, mat, open);
  }

  quad(p: Four<Vec3>, n: Vec3 | Four<Vec3>, uv: Four<P2>, mat: number, open: number | Four<number> = 1): void {
    const each = Array.isArray(n[0]) ? (n as Four<Vec3>) : ([n, n, n, n] as Four<Vec3>);
    for (const i of [0, 1, 2, 0, 2, 3]) this.vertex(p[i], each[i], uv[i][0], uv[i][1], mat, typeof open === 'number' ? open : open[i]);
  }

  /** Upright box; walls darken a little towards the ground */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: number, low = 0.85): void {
    const side = (ax: number, ay: number, bx: number, by: number) => {
      const l = Math.hypot(bx - ax, by - ay);
      this.quad([[ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z1]], [(by - ay) / l, (ax - bx) / l, 0], [[0, z0], [l, z0], [l, z1], [0, z1]], mat, [low, low, 1, 1]);
    };
    side(x0, y0, x1, y0);
    side(x1, y0, x1, y1);
    side(x1, y1, x0, y1);
    side(x0, y1, x0, y0);
    this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], mat);
  }

  /** A turned shape: rings of [radius, height] around (x, y), bottom to top */
  turned(x: number, y: number, rings: P2[], sides: number, mat: number, open: (t: number) => number = () => 1, arc = 1, from = 0): void {
    const slopes = rings.map((_, i): P2 => {
      const [a, b] = [rings[Math.max(0, i - 1)], rings[Math.min(rings.length - 1, i + 1)]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
    });
    const point = (i: number, s: number): [Vec3, Vec3] => {
      const a = from + (s / sides) * arc * 2 * Math.PI;
      const [r, z] = rings[i];
      const [out, up] = slopes[i];
      return [[x + r * Math.cos(a), y + r * Math.sin(a), z], [out * Math.cos(a), out * Math.sin(a), up]];
    };
    const last = rings.length - 1;
    for (let i = 0; i < last; i++) {
      for (let s = 0; s < sides; s++) {
        const [a, b, c, d] = [point(i, s), point(i, s + 1), point(i + 1, s + 1), point(i + 1, s)];
        const [u0, u1] = [(s / sides) * arc, ((s + 1) / sides) * arc];
        const [v0, v1] = [i / last, (i + 1) / last];
        this.quad([a[0], b[0], c[0], d[0]], [a[1], b[1], c[1], d[1]], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], mat, [open(v0), open(v0), open(v1), open(v1)]);
      }
    }
  }

  /**
   * A wall from `a` to `b` with a pointed arch in every bay. Going anticlockwise round a
   * building (seen from above) it faces outwards. With `pane` the arches are windows or doors
   * set back into the wall; without, they stand open and the wall has a back.
   */
  arches(a: P2, b: P2, z0: number, z1: number, bays: number, o: { width: number; sill: number; height: number; depth: number; pane?: number; mat?: number }): void {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [dx, dy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    const out: Vec3 = [dy, -dx, 0];
    const back: Vec3 = [-dy, dx, 0];
    const mat = o.mat ?? MAT.stone;
    const at = (u: number, z: number, deep = 0): Vec3 => [a[0] + dx * u - out[0] * deep, a[1] + dy * u - out[1] * deep, z];
    const open = (z: number) => 0.72 + 0.28 * Math.min(1, (z - z0) / 0.05);
    const face = (u0: number, u1: number, za0: number, zb0: number, za1: number, zb1: number) => {
      const uv: Four<P2> = [[u0, za0], [u1, zb0], [u1, zb1], [u0, za1]];
      this.quad([at(u0, za0), at(u1, zb0), at(u1, zb1), at(u0, za1)], out, uv, mat, [open(za0), open(zb0), open(zb1), open(za1)]);
      if (o.pane === undefined) this.quad([at(u0, za0, o.depth), at(u1, zb0, o.depth), at(u1, zb1, o.depth), at(u0, za1, o.depth)], back, uv, mat, 0.6);
    };

    const w = length / bays;
    const half = o.width / 2;
    // Two arcs that meet in a point
    const radius = o.width * 0.75;
    const centre = radius - half;
    const rise = Math.sqrt(radius * radius - centre * centre);
    const sill = z0 + o.sill;
    const spring = sill + o.height - rise;
    const tip = Math.acos(centre / radius);
    const left = Array.from({ length: 6 }, (_, i): P2 => {
      const t = (i / 5) * tip;
      return [centre - radius * Math.cos(t), spring + radius * Math.sin(t)];
    });
    const curve: P2[] = [...left, ...left.slice(0, -1).reverse().map(([x, z]): P2 => [-x, z])];

    for (let i = 0; i < bays; i++) {
      const mid = (i + 0.5) * w;
      face(i * w, mid - half, z0, z0, z1, z1);
      face(mid + half, (i + 1) * w, z0, z0, z1, z1);
      if (o.sill > 0) face(mid - half, mid + half, z0, z0, sill, sill);
      for (let k = 1; k < curve.length; k++) face(mid + curve[k - 1][0], mid + curve[k][0], curve[k - 1][1], curve[k][1], z1, z1);

      const edge: P2[] = [[-half, sill], ...curve, [half, sill]];
      for (let k = 1; k < edge.length; k++) {
        const [p, q] = [edge[k - 1], edge[k]];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const [nu, nz] = [(q[1] - p[1]) / l, (p[0] - q[0]) / l];
        this.quad([at(mid + p[0], p[1]), at(mid + q[0], q[1]), at(mid + q[0], q[1], o.depth), at(mid + p[0], p[1], o.depth)], [dx * nu, dy * nu, nz], [[0, p[1]], [0, q[1]], [o.depth, q[1]], [o.depth, p[1]]], mat, [0.9, 0.9, 0.5, 0.5]);
      }
      if (o.sill > 0) this.quad([at(mid - half, sill), at(mid + half, sill), at(mid + half, sill, o.depth), at(mid - half, sill, o.depth)], [0, 0, 1], [[0, 0], [0, 0], [0, 0], [0, 0]], mat, [0.9, 0.9, 0.55, 0.55]);
      if (o.pane === undefined) continue;
      for (let k = 1; k < curve.length; k++) {
        const [p, q] = [curve[k - 1], curve[k]];
        const uv = ([x, z]: P2): P2 => [x / o.width + 0.5, (z - sill) / o.height];
        this.quad([at(mid + p[0], sill, o.depth), at(mid + q[0], sill, o.depth), at(mid + q[0], q[1], o.depth), at(mid + p[0], p[1], o.depth)], out, [uv([p[0], sill]), uv([q[0], sill]), uv(q), uv(p)], o.pane, 0.75);
      }
    }
  }
}

/** A smooth curve through some [radius, height] points */
function smooth(points: P2[], steps: number): P2[] {
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
  return Array.from({ length: steps + 1 }, (_, s): P2 => {
    const x = (s / steps) * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(x));
    const t = x - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const mix = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    return [Math.max(0, mix(0)), mix(1)];
  });
}

const DOME: P2[] = [[0.94, 0], [1, 0.2], [0.965, 0.48], [0.8, 0.8], [0.5, 1.07], [0.17, 1.24], [0, 1.36]];
const domeRings = (r: number, z: number, steps: number) => smooth(DOME, steps).map(([a, b]): P2 => [a * r, z + b * r]);

/** Gold balls and an open crescent on a point */
function finial(m: Mesh, x: number, y: number, z: number, size: number): void {
  m.turned(x, y, smooth([[0.1, 0], [0.34, 0.3], [0.1, 0.62], [0.24, 0.84], [0.08, 1.06], [0.07, 1.5]], 10).map(([r, h]): P2 => [r * size, z + h * size]), 8, MAT.gold);
  const [r, centre] = [0.62 * size, z + 2.1 * size];
  const steps = 14;
  const ring = (i: number, k: number): [Vec3, Vec3] => {
    // From one horn round the bottom to the other, thinnest at the horns
    const a = (-230 + (i / steps) * 280) * (Math.PI / 180);
    const thick = size * (0.03 + 0.17 * Math.sin((i / steps) * Math.PI));
    const b = (k / 5) * 2 * Math.PI;
    const n: Vec3 = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
    return [[x + Math.cos(a) * r + n[0] * thick, y + n[1] * thick, centre + Math.sin(a) * r + n[2] * thick], n];
  };
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < 5; k++) {
      const [a, b, c, d] = [ring(i, k), ring(i + 1, k), ring(i + 1, k + 1), ring(i, k + 1)];
      m.quad([a[0], b[0], c[0], d[0]], [a[1], b[1], c[1], d[1]], [[0, 0], [0, 0], [0, 0], [0, 0]], MAT.gold);
    }
  }
}

function minaret(m: Mesh, x: number, y: number, height: number): void {
  const z = (part: number) => part * height;
  const b = 0.026;
  m.box(x - b, x + b, y - b, y + b, 0, z(0.27), MAT.stone, 0.7);
  m.box(x - b - 0.003, x + b + 0.003, y - b - 0.003, y + b + 0.003, z(0.27), z(0.28), MAT.marble);
  // From the square foot to the round shaft
  m.turned(x, y, [[b * 1.25, z(0.28)], [0.0205, z(0.325)]], 8, MAT.stone, undefined, 1, Math.PI / 8);
  const balcony = (r: number, at: number) => {
    m.turned(x, y, [[r, at - 0.022], [r + 0.004, at - 0.014], [r + 0.0075, at - 0.007], [r + 0.0135, at]], 16, MAT.marble, (t) => 0.55 + 0.25 * t);
    m.turned(x, y, [[r + 0.0135, at], [r + 0.0135, at + 0.011]], 16, MAT.marble);
    m.turned(x, y, [[r + 0.0135, at + 0.011], [r + 0.0105, at + 0.011], [r + 0.0105, at + 0.001], [r * 0.8, at + 0.001]], 16, MAT.marble, () => 0.7);
  };
  m.turned(x, y, [[0.0205, z(0.325)], [0.018, z(0.6)]], 16, MAT.shaft);
  balcony(0.018, z(0.6));
  m.turned(x, y, [[0.0145, z(0.6)], [0.013, z(0.78)]], 16, MAT.shaft);
  balcony(0.013, z(0.78));
  // An open lantern under the cap
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI;
    m.turned(x + 0.0095 * Math.cos(a), y + 0.0095 * Math.sin(a), [[0.0017, z(0.78)], [0.0017, z(0.86)]], 5, MAT.marble, () => 0.8);
  }
  m.turned(x, y, [[0.005, z(0.78)], [0.005, z(0.86)]], 8, MAT.lamp);
  m.turned(x, y, [[0.0135, z(0.858)], [0.0135, z(0.868)]], 16, MAT.marble);
  m.turned(x, y, smooth([[0.0125, 0], [0.0145, 0.12], [0.0115, 0.42], [0.0045, 0.78], [0, 1]], 12).map(([r, t]): P2 => [r, z(0.868) + t * z(0.085)]), 16, MAT.dome);
  finial(m, x, y, z(0.95), z(0.05) / 2.75);
}

/** Pointed battlements along the top of a wall */
function battlements(m: Mesh, a: P2, b: P2, z: number): void {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const count = Math.round(length / 0.019);
  const [dx, dy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  const [w, d, h] = [0.0055, 0.0025, 0.013];
  for (let i = 0; i < count; i++) {
    const u = ((i + 0.5) / count) * length;
    const p = (across: number, deep: number, up: number): Vec3 => [a[0] + dx * (u + across) + dy * deep, a[1] + dy * (u + across) - dx * deep, z + up];
    for (const s of [1, -1]) {
      const n: Vec3 = [dy * s, -dx * s, 0];
      m.quad([p(-w, d * s, 0), p(w, d * s, 0), p(w, d * s, h * 0.55), p(-w, d * s, h * 0.55)], n, [[0, 0], [0, 0], [0, 0], [0, 0]], MAT.marble);
      m.quad([p(-w, d * s, h * 0.55), p(w, d * s, h * 0.55), p(0, d * s, h), p(0, d * s, h)], n, [[0, 0], [0, 0], [0, 0], [0, 0]], MAT.marble);
      m.quad([p(w * s, -d, 0), p(w * s, d, 0), p(w * s, d, h * 0.55), p(w * s, -d, h * 0.55)], [dx * s, dy * s, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], MAT.marble);
      m.quad([p(w * s, -d, h * 0.55), p(w * s, d, h * 0.55), p(0, d, h), p(0, -d, h)], unit([dx * s, dy * s, 1]), [[0, 0], [0, 0], [0, 0], [0, 0]], MAT.marble);
    }
  }
}

const [SIDE, HALL_FRONT, HALL_BACK, COURT_FRONT] = [0.27, 0.02, 0.37, -0.37];
const HALL_TOP = 0.165;
const COURT_TOP = 0.094;

function prayerHall(m: Mesh): void {
  const window = { width: 0.034, sill: 0.03, height: 0.095, depth: 0.012, pane: MAT.window };
  const [l, r, f, b] = [-SIDE, SIDE, HALL_FRONT, HALL_BACK];
  m.arches([l, f], [r, f], 0, HALL_TOP, 5, { width: 0.062, sill: 0, height: 0.128, depth: 0.018, pane: MAT.wood });
  m.arches([r, f], [r, b], 0, HALL_TOP, 6, window);
  m.arches([r, b], [l, b], 0, HALL_TOP, 9, window);
  m.arches([l, b], [l, f], 0, HALL_TOP, 6, window);
  // Buttresses between the windows
  const strip = 0.0045;
  for (let i = 0; i <= 6; i++) {
    const y = f + ((b - f) * i) / 6;
    for (const s of [-1, 1]) m.box(Math.min(s * SIDE, s * (SIDE + 0.006)), Math.max(s * SIDE, s * (SIDE + 0.006)), y - strip, y + strip, 0, HALL_TOP, MAT.stone, 0.7);
  }
  for (let i = 0; i <= 9; i++) {
    const x = l + ((r - l) * i) / 9;
    m.box(x - strip, x + strip, b, b + 0.006, 0, HALL_TOP, MAT.stone, 0.7);
  }
  m.box(l - 0.009, r + 0.009, f - 0.009, b + 0.009, HALL_TOP, HALL_TOP + 0.009, MAT.marble);
  const top = HALL_TOP + 0.009;
  const e = 0.006;
  battlements(m, [l - e, f - e], [r + e, f - e], top);
  battlements(m, [r + e, f - e], [r + e, b + e], top);
  battlements(m, [r + e, b + e], [l - e, b + e], top);
  battlements(m, [l - e, b + e], [l - e, f - e], top);

  // The mihrab shows on the outside of the Qibla wall
  m.turned(0, b, [[0.04, 0], [0.04, 0.115]], 12, MAT.stone, (t) => 0.7 + 0.3 * t, 0.5);
  m.turned(0, b, smooth([[0.043, 0], [0.04, 0.012], [0.026, 0.029], [0, 0.038]], 8).map(([a, z]): P2 => [a, 0.115 + z]), 12, MAT.dome, undefined, 0.5);

  const middle = (f + b) / 2;
  /** A dome on a ring of windows */
  const dome = (x: number, y: number, radius: number, z: number, drum: number, sides: number) => {
    const corner = (i: number): P2 => [x + radius * Math.cos((i / sides) * 2 * Math.PI), y + radius * Math.sin((i / sides) * 2 * Math.PI)];
    const w = (2 * Math.PI * radius) / sides;
    for (let i = 0; i < sides; i++) m.arches(corner(i), corner(i + 1), z, z + drum, 1, { width: w * 0.46, sill: drum * 0.2, height: drum * 0.62, depth: radius * 0.05, pane: MAT.window, mat: MAT.marble });
    m.turned(x, y, [[radius, z + drum], [radius * 1.05, z + drum + radius * 0.02], [radius * 1.05, z + drum + radius * 0.06], [radius * 0.95, z + drum + radius * 0.07]], sides * 2, MAT.marble);
    const foot = z + drum + radius * 0.06;
    m.turned(x, y, domeRings(radius, foot, radius > 0.1 ? 28 : 14), radius > 0.1 ? 56 : 28, MAT.dome, (t) => 0.8 + 0.2 * Math.min(1, t * 4));
    finial(m, x, y, foot + 1.34 * radius, 0.008 + radius * 0.085);
  };
  m.box(-0.15, 0.15, middle - 0.15, middle + 0.15, top, top + 0.018, MAT.stone);
  m.box(-0.153, 0.153, middle - 0.153, middle + 0.153, top + 0.018, top + 0.023, MAT.marble);
  dome(0, middle, 0.128, top + 0.023, 0.05, 20);
  for (const x of [-0.205, 0.205]) for (const y of [f + 0.062, b - 0.062]) dome(x, y, 0.04, top, 0.022, 10);
}

function courtyard(m: Mesh): void {
  const [l, r, f, b] = [-SIDE, SIDE, COURT_FRONT, HALL_FRONT];
  const deep = 0.068;
  const window = { width: 0.022, sill: 0.034, height: 0.038, depth: 0.007, pane: MAT.window };
  m.arches([l, f], [r, f], 0, COURT_TOP, 11, window);
  m.arches([r, f], [r, b], 0, COURT_TOP, 8, window);
  m.arches([l, b], [l, f], 0, COURT_TOP, 8, window);
  // The arcades, open to the courtyard
  const arcade = { width: 0.046, sill: 0, height: 0.07, depth: 0.01, mat: MAT.marble };
  m.arches([r - deep, f + deep], [l + deep, f + deep], 0, COURT_TOP, 7, arcade);
  m.arches([l + deep, f + deep], [l + deep, b], 0, COURT_TOP, 6, arcade);
  m.arches([r - deep, b], [r - deep, f + deep], 0, COURT_TOP, 6, arcade);
  const roof = (x0: number, x1: number, y0: number, y1: number) => {
    m.box(x0, x1, y0, y1, COURT_TOP, COURT_TOP + 0.006, MAT.marble);
    // Ceiling, seen through the arches
    m.quad([[x0, y0, COURT_TOP], [x1, y0, COURT_TOP], [x1, y1, COURT_TOP], [x0, y1, COURT_TOP]], [0, 0, -1], [[0, 0], [0, 0], [0, 0], [0, 0]], MAT.marble, 0.3);
  };
  roof(l - 0.005, r + 0.005, f - 0.005, f + deep + 0.004);
  roof(l - 0.005, l + deep + 0.004, f + deep, b);
  roof(r - deep - 0.004, r + 0.005, f + deep, b);
  const top = COURT_TOP + 0.006;
  const e = 0.002;
  battlements(m, [l - e, f - e], [r + e, f - e], top);
  battlements(m, [r + e, f - e], [r + e, b], top);
  battlements(m, [l - e, b], [l - e, f - e], top);

  const small = (x: number, y: number) => {
    m.turned(x, y, [[0.0245, top], [0.0245, top + 0.005]], 14, MAT.marble);
    m.turned(x, y, domeRings(0.0235, top + 0.005, 9).map(([a, z]): P2 => [a, top + 0.005 + (z - top - 0.005) * 0.78]), 14, MAT.marble);
  };
  for (let i = 0; i < 9; i++) if (Math.abs(i - 4) > 1) small(l + deep / 2 + ((r - l - deep) * i) / 8, f + deep / 2);
  for (let i = 1; i < 6; i++) for (const x of [l + deep / 2, r - deep / 2]) small(x, f + deep / 2 + ((b - f - deep / 2) * i) / 5.6);

  // The gate: a tall arch in a frame of tiles
  const gate = 0.062;
  const face = f - 0.022;
  m.box(-gate, gate, face + 0.001, f + deep * 0.6, 0, 0.158, MAT.stone, 0.7);
  m.arches([-gate, face], [gate, face], 0, 0.158, 1, { width: 0.064, sill: 0, height: 0.122, depth: 0.0005, pane: MAT.wood, mat: MAT.tile });
  m.box(-gate - 0.004, gate + 0.004, face - 0.004, f + deep * 0.6 + 0.004, 0.158, 0.165, MAT.marble);
  battlements(m, [-gate - 0.002, face - 0.002], [gate + 0.002, face - 0.002], 0.165);
  battlements(m, [gate + 0.002, f + deep * 0.6], [-gate - 0.002, f + deep * 0.6], 0.165);

  // The fountain for wudu
  const [fx, fy] = [0, -0.145];
  m.turned(fx, fy, [[0.044, 0], [0.044, PLATFORM + 0.011], [0.039, PLATFORM + 0.012], [0.038, PLATFORM + 0.007]], 8, MAT.marble);
  m.turned(fx, fy, [[0.0385, PLATFORM + 0.0085], [0, PLATFORM + 0.0086]], 24, MAT.water);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * 2 * Math.PI;
    m.turned(fx + 0.026 * Math.cos(a), fy + 0.026 * Math.sin(a), [[0.0022, PLATFORM], [0.0022, 0.058]], 6, MAT.marble);
  }
  m.turned(fx, fy, [[0.025, 0.058], [0.034, 0.059], [0.034, 0.063], [0.029, 0.064]], 16, MAT.marble);
  m.turned(fx, fy, domeRings(0.028, 0.064, 12), 20, MAT.dome);
  finial(m, fx, fy, 0.064 + 1.34 * 0.028, 0.0065);
}

/** A date palm */
function palm(m: Mesh, x: number, y: number, height: number, random: () => number): void {
  const [lean, turn] = [height * (0.04 + 0.1 * random()), random() * 2 * Math.PI];
  const spine = (t: number): Vec3 => [x + Math.cos(turn) * lean * t * t, y + Math.sin(turn) * lean * t * t, height * t];
  for (let i = 0; i < 6; i++) {
    const [p, q] = [spine(i / 6), spine((i + 1) / 6)];
    const r = (t: number) => 0.0042 - 0.0014 * t + (t === 0 ? 0.0012 : 0);
    for (let s = 0; s < 6; s++) {
      const n = (k: number): Vec3 => [Math.cos((k / 6) * 2 * Math.PI), Math.sin((k / 6) * 2 * Math.PI), 0];
      const on = (c: Vec3, k: number, w: number): Vec3 => [c[0] + n(k)[0] * w, c[1] + n(k)[1] * w, c[2]];
      m.quad([on(p, s, r(i / 6)), on(p, s + 1, r(i / 6)), on(q, s + 1, r((i + 1) / 6)), on(q, s, r((i + 1) / 6))], [n(s), n(s + 1), n(s + 1), n(s)], [[0, p[2]], [1, p[2]], [1, q[2]], [0, q[2]]], MAT.trunk);
    }
  }
  const crown = spine(1);
  const fronds = 22;
  for (let i = 0; i < fronds; i++) {
    const a = i * 2.39996 + random() * 0.3;
    const lift = 1.1 - (i / fronds) * 1.35;
    const length = height * (0.42 + 0.12 * random());
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const steps = 6;
    let [out, up] = [0, 0];
    let [pitch, before] = [lift, null as null | [Vec3, Vec3, Vec3]];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const width = 0.0075 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)) * (height / 0.12);
      const c: Vec3 = [crown[0] + ca * out, crown[1] + sa * out, crown[2] + up];
      // Leaflets hang down on both sides of the rib
      const edge = (s: number): Vec3 => [c[0] - sa * width * s, c[1] + ca * width * s, c[2] - width * 0.55];
      const now: [Vec3, Vec3, Vec3] = [edge(-1), c, edge(1)];
      if (before) {
        const up3 = [-ca * Math.sin(pitch), -sa * Math.sin(pitch), Math.cos(pitch)];
        for (const s of [0, 1] as const) {
          const tilt = s ? 0.5 : -0.5;
          const n = unit([up3[0] - sa * tilt, up3[1] + ca * tilt, up3[2]]);
          m.quad([before[s], before[s + 1], now[s + 1], now[s]], n, [[t, s ? 0 : 1], [t, s ? 1 : 0], [t, s ? 1 : 0], [t, s ? 0 : 1]], MAT.frond, 0.55 + 0.45 * t);
        }
      }
      before = now;
      out += (length / steps) * Math.cos(pitch);
      up += (length / steps) * Math.sin(pitch);
      pitch -= 0.36;
    }
  }
}

/** Cypresses (tall) and round trees: an uneven turned shape, so the outline looks like leaves */
function tree(m: Mesh, x: number, y: number, height: number, cypress: boolean, random: () => number): void {
  const trunk = cypress ? 0.006 : height * 0.3;
  m.turned(x, y, [[0.0032, 0], [0.0024, trunk + 0.012]], 6, MAT.trunk);
  const profile: P2[] = cypress ? [[0.1, 0], [0.155, 0.12], [0.16, 0.32], [0.12, 0.62], [0.06, 0.86], [0, 1]] : [[0.12, 0], [0.42, 0.14], [0.52, 0.42], [0.42, 0.74], [0.2, 0.94], [0, 1]];
  const rings = smooth(profile, 11);
  const sides = 13;
  const tall = height - trunk;
  const bumps = rings.map(() => Array.from({ length: sides }, () => 0.8 + 0.4 * random()));
  const at = (i: number, s: number): Vec3 => {
    const [r, h] = rings[i];
    const a = (s / sides) * 2 * Math.PI + i * 0.5;
    const w = r * tall * bumps[i][s % sides];
    return [x + w * Math.cos(a), y + w * Math.sin(a), trunk + h * tall + (bumps[i][(s + 3) % sides] - 1) * 0.02 * tall];
  };
  const middle = trunk + tall * 0.42;
  const normal = (p: Vec3): Vec3 => unit([p[0] - x, p[1] - y, (p[2] - middle) * (cypress ? 0.18 : 0.9)]);
  for (let i = 0; i < rings.length - 1; i++) {
    for (let s = 0; s < sides; s++) {
      const p: Four<Vec3> = [at(i, s), at(i, s + 1), at(i + 1, s + 1), at(i + 1, s)];
      const open = (k: number) => 0.45 + 0.55 * (k / (rings.length - 1));
      m.quad(p, [normal(p[0]), normal(p[1]), normal(p[2]), normal(p[3])], p.map((v): P2 => [v[0] + v[1], v[2]]) as Four<P2>, MAT.leaf, [open(i), open(i), open(i + 1), open(i + 1)]);
    }
  }
}

function gardens(m: Mesh): void {
  const random = randomFrom(7);
  // Palms along the way to the gate, and beside the courtyard
  for (const y of [-0.6, -0.69, -0.78]) for (const x of [-0.082, 0.082]) palm(m, x, y, 0.125 + 0.03 * random(), random);
  for (const y of [-0.27, -0.12, 0.2]) for (const x of [-0.365, 0.365]) palm(m, x, y, 0.13 + 0.03 * random(), random);
  // Trees round the lawn, leaving the way to the gate and the Qibla line clear
  for (let deg = 20; deg < 345; deg += 13) {
    if (Math.abs(deg - 180) < 22) continue;
    const a = (deg + 5 * random()) * (Math.PI / 180);
    const r = 0.69 + 0.1 * random();
    const cypress = random() < 0.55;
    tree(m, Math.sin(a) * r, Math.cos(a) * r, cypress ? 0.105 + 0.045 * random() : 0.062 + 0.03 * random(), cypress, random);
  }
  for (const [x, y] of LAMPS) {
    m.turned(x, y, [[0.0032, 0], [0.0016, 0.01], [0.0013, 0.052]], 6, MAT.trunk);
    m.turned(x, y, [[0.0015, 0.052], [0.0042, 0.056], [0.0042, 0.061], [0, 0.066]], 8, MAT.lamp);
  }
}

let built: Float32Array | null = null;

/** Everything that stands on the ground, as triangles of VERTEX_FLOATS numbers a corner */
export function mosqueMesh(): Float32Array {
  if (built) return built;
  const m = new Mesh();
  m.box(-0.33, 0.33, -0.43, 0.435, 0, PLATFORM / 2, MAT.paving);
  m.box(-0.32, 0.32, -0.42, 0.425, PLATFORM / 2, PLATFORM, MAT.paving);
  prayerHall(m);
  courtyard(m);
  for (const x of [-SIDE - 0.02, SIDE + 0.02]) {
    minaret(m, x, HALL_FRONT, MINARET);
    minaret(m, x, COURT_FRONT, MINARET * 0.78);
  }
  gardens(m);
  return (built = new Float32Array(m.data));
}

/** The round stone base, below the ground's own surface */
export function baseMesh(): Float32Array {
  const m = new Mesh();
  m.turned(0, 0, [[0.9, -0.075], [0.985, -0.062], [1, -0.05], [1, -0.012], [1.006, -0.008], [1.006, -0.003], [1, 0]], 128, MAT.base, (t) => 0.35 + 0.65 * t);
  return new Float32Array(m.data);
}
