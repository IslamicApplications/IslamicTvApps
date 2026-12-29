import { calculateQiblaBearing } from '../../utils/prayerTimes';
import { SunDay, SunMarkName, SunPosition, sunPosition, sunVector, Vec3 } from '../../utils/sunPath';
import { SunPathGl } from './sunPathGl';

/**
 * The 3D sun path: a mosque on a compass, the sun's circle through its sky, and the prayers
 * marked on it. sunPathGl.ts paints the picture, and this canvas on top of it holds the
 * names and times. On a TV without WebGL 2, or too slow for it, a plainer picture is drawn
 * here instead, with the same projection.
 *
 * World axes: x = east, y = north, z = up; the sky is a sphere of radius 1.
 */

const RAD = Math.PI / 180;
const DAY = 86_400_000;
const FRAME_MS = 1000 / 30;
/** A view that is replaced at once (the Iqamah countdown by the Azan popup, at the Adhan) is never set up */
const START_MS = 150;
/** Between two pictures at rest: only the sun moves, too slowly to see */
const REST_MS = 1000;
/** Time the day takes to play through */
const PLAY_MS = 26_000;
const CAMERA_DISTANCE = 4;
const CAMERA_TILT = 21;
/** Largest canvas drawn, in pixels: a 4K TV draws it smaller and scales it up */
const MAX_PIXELS = 1_700_000;
/** Sizes of the WebGL picture, from full down; past the last one the plain drawing takes over */
const QUALITY = [1, 0.75, 0.55];
/** When most frames in SAMPLE_MS take longer than this, the next size down is used */
const SLOW_MS = 50;
const SAMPLE_MS = 1500;
/** What this device can keep up with, remembered until the app is reloaded */
let quality = 0;

type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB, alpha = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Sky by the sun's altitude: [degrees, top, horizon]. Dark enough at every hour for white labels. */
const SKY: [number, RGB, RGB][] = [
  [-20, [6, 10, 20], [12, 18, 36]],
  [-12, [9, 16, 34], [28, 34, 62]],
  [-5, [16, 30, 58], [88, 62, 72]],
  [0, [24, 50, 80], [150, 92, 58]],
  [9, [26, 68, 98], [98, 112, 108]],
  [25, [24, 72, 104], [62, 112, 132]],
  [90, [22, 72, 108], [58, 114, 140]]
];

function skyAt(altitude: number): [RGB, RGB] {
  if (altitude <= SKY[0][0]) return [SKY[0][1], SKY[0][2]];
  for (let i = 1; i < SKY.length; i++) {
    const [deg, top, low] = SKY[i];
    if (altitude > deg) continue;
    const t = (altitude - SKY[i - 1][0]) / (deg - SKY[i - 1][0]);
    return [mix(SKY[i - 1][1], top, t), mix(SKY[i - 1][2], low, t)];
  }
  return [SKY[SKY.length - 1][1], SKY[SKY.length - 1][2]];
}

const LIMESTONE: RGB = [236, 224, 198];
const DOME: RGB = [52, 136, 108];
const GOLD: RGB = [240, 190, 92];
const PATH_GOLD: RGB = [250, 204, 108];
const WHITE: RGB = [255, 255, 255];

interface Face {
  points: Vec3[];
  normal: Vec3;
  color: RGB;
  /** Windows and doors on this face: lit from inside at night */
  arches?: Vec3[][];
}
/** A convex solid: drawn without sorting its own faces */
interface Solid {
  faces: Face[];
  /** Outline points, for the shadow on the ground */
  points: Vec3[];
  center: Vec3;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function solid(faces: { points: Vec3[]; color: RGB; arches?: Vec3[][] }[]): Solid {
  const points = faces.flatMap((f) => f.points);
  const center = points.reduce<Vec3>((a, p) => [a[0] + p[0] / points.length, a[1] + p[1] / points.length, a[2] + p[2] / points.length], [0, 0, 0]);
  return {
    points,
    center,
    faces: faces.map((f) => {
      const normal = unit(cross(sub(f.points[1], f.points[0]), sub(f.points[2], f.points[0])));
      // Every face looks away from the middle of its solid
      return { ...f, normal: dot(normal, sub(f.points[0], center)) < 0 ? (normal.map((n) => -n) as Vec3) : normal };
    })
  };
}

/** A pointed arch standing on a wall that runs from `a` along the unit vector `along` */
function arch(a: Vec3, along: Vec3, at: number, width: number, base: number, height: number): Vec3[] {
  const p = (u: number, z: number): Vec3 => [a[0] + along[0] * (at + u * width), a[1] + along[1] * (at + u * width), z];
  const spring = base + height * 0.58;
  return [p(-0.5, base), p(-0.5, spring), p(-0.36, spring + height * 0.22), p(0, base + height), p(0.36, spring + height * 0.22), p(0.5, spring), p(0.5, base)];
}

type Place = (x: number, y: number, z: number) => Vec3;

function box(place: Place, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: RGB, windows?: { sides: number; ends: number }): Solid {
  const wall = (ax: number, ay: number, bx: number, by: number, count: number) => {
    const a = place(ax, ay, z0);
    const b = place(bx, by, z0);
    const along = unit(sub(b, a));
    const length = Math.hypot(...sub(b, a));
    const height = (z1 - z0) * 0.62;
    const arches = Array.from({ length: count }, (_, i) => arch(a, along, ((i + 0.5) * length) / count, Math.min(0.05, (length / count) * 0.5), z0 + (z1 - z0) * 0.14, height));
    return { points: [a, b, place(bx, by, z1), place(ax, ay, z1)], color, arches };
  };
  return solid([
    wall(x0, y0, x1, y0, windows?.ends ?? 0),
    wall(x1, y0, x1, y1, windows?.sides ?? 0),
    wall(x1, y1, x0, y1, windows?.ends ?? 0),
    wall(x0, y1, x0, y0, windows?.sides ?? 0),
    { points: [place(x0, y0, z1), place(x1, y0, z1), place(x1, y1, z1), place(x0, y1, z1)], color }
  ]);
}

/** A turned shape (dome, minaret, drum): rings of [radius, height] around (x, y) */
function turned(place: Place, x: number, y: number, rings: [number, number][], sides: number, color: RGB): Solid {
  const ring = ([r, z]: [number, number]) =>
    Array.from({ length: sides }, (_, i) => place(x + r * Math.cos((i / sides) * 2 * Math.PI), y + r * Math.sin((i / sides) * 2 * Math.PI), z));
  const levels = rings.map(ring);
  const faces: { points: Vec3[]; color: RGB }[] = [];
  for (let l = 0; l < levels.length - 1; l++) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const [a, b, c, d] = [levels[l][i], levels[l][j], levels[l + 1][j], levels[l + 1][i]];
      faces.push({ points: rings[l + 1][0] === 0 ? [a, b, c] : [a, b, c, d], color });
    }
  }
  const last = rings[rings.length - 1];
  if (last[0] > 0) faces.push({ points: levels[levels.length - 1], color });
  return solid(faces);
}

interface Mosque3D {
  /** Prayer hall and domes, drawn in this order */
  hall: Solid[];
  /** On the entrance side of the hall: each minaret and the portal, bottom to top */
  entrance: Solid[][];
  finials: Vec3[];
  /** Whether the camera (from above, on this compass vector) is on the entrance side */
  entranceFirst: (toCamera: Vec3) => boolean;
}

const DOME_PROFILE: [number, number][] = [[0.9, 0], [1, 0.24], [0.95, 0.56], [0.74, 0.9], [0.42, 1.16], [0.12, 1.36], [0, 1.52]];
const domeRings = (r: number, z: number) => DOME_PROFILE.map(([a, b]) => [a * r, z + b * r] as [number, number]);
/** Height of the minarets: the "object" whose shadow sets Asr */
const MINARET = 0.56;
const ENTRANCE_Y = -0.15;

/** The mosque, its prayer hall facing the Qibla. */
function buildMosque(qibla: number): Mosque3D {
  const [s, c] = [Math.sin(qibla * RAD), Math.cos(qibla * RAD)];
  // Local x = to the right when facing the Qibla, y = towards it
  const place: Place = (x, y, z) => [x * c + y * s, -x * s + y * c, z];
  const minaret = (x: number) => {
    const y = ENTRANCE_Y - 0.045;
    return [
      turned(place, x, y, [[0.034, 0], [0.03, 0.34]], 8, LIMESTONE),
      turned(place, x, y, [[0.03, 0.34], [0.046, 0.358], [0.046, 0.374]], 8, LIMESTONE),
      turned(place, x, y, [[0.023, 0.374], [0.021, 0.455]], 8, LIMESTONE),
      turned(place, x, y, [[0.029, 0.455], [0.02, 0.5], [0, MINARET]], 8, DOME)
    ];
  };
  const small = (x: number) => turned(place, x, 0, domeRings(0.046, 0.168), 10, DOME);
  return {
    hall: [
      box(place, -0.2, 0.2, ENTRANCE_Y, 0.15, 0, 0.15, LIMESTONE, { sides: 4, ends: 5 }),
      box(place, -0.21, 0.21, ENTRANCE_Y - 0.01, 0.16, 0.15, 0.166, LIMESTONE),
      small(-0.148),
      small(0.148),
      turned(place, 0, 0, [[0.098, 0.166], [0.098, 0.205]], 14, LIMESTONE),
      turned(place, 0, 0, domeRings(0.105, 0.205), 14, DOME)
    ],
    entrance: [
      minaret(-0.21),
      [box(place, -0.055, 0.055, ENTRANCE_Y - 0.035, ENTRANCE_Y, 0, 0.2, LIMESTONE, { sides: 0, ends: 1 })],
      minaret(0.21)
    ],
    finials: [place(0, 0, 0.205 + 1.52 * 0.105), place(-0.21, ENTRANCE_Y - 0.045, MINARET), place(0.21, ENTRANCE_Y - 0.045, MINARET)],
    entranceFirst: (toCamera) => toCamera[0] * s + toCamera[1] * c > 0
  };
}

/** The smallest outline around some points on the ground (always turning the same way) */
function hull(points: [number, number][]): [number, number][] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]) => {
    const out: [number, number][] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** Stars, the same ones every time: across (0-1), down (0-1) and size */
const STARS = Array.from({ length: 130 }, (_, i) => {
  const random = (n: number) => mod(Math.sin(i * 127.1 + n * 311.7) * 43758.5453, 1);
  return { x: random(1), y: random(2) ** 1.3, size: 0.6 + random(3) * 1.2 };
});

export interface SunSceneText {
  rtl: boolean;
  /** North, East, South, West */
  compass: [string, string, string, string];
  qibla: string;
  /** Name and time of each prayer (no time on a phone) */
  marks: Record<SunMarkName, { name: string; time?: string }>;
  next: SunMarkName;
}

export type SunTarget = 'live' | 'play' | SunMarkName;

export interface SunReading extends SunPosition {
  epoch: number;
}

interface Point2 {
  x: number;
  y: number;
  /** Pixels per world unit at this depth */
  scale: number;
  depth: number;
}

export class SunPathScene {
  private ctx: CanvasRenderingContext2D;
  private frame = 0;
  private starting: ReturnType<typeof setTimeout> | undefined;
  private lastDraw = 0;
  private width = 0;
  private height = 0;
  private fit = { scale: 1, x: 0, y: 0 };

  private yaw: number;
  private yawTarget: number;
  private tilt = CAMERA_TILT;
  private swayTime = 0;
  private dragging = false;
  private right: Vec3 = [1, 0, 0];
  private up: Vec3 = [0, 0, 1];
  private forward: Vec3 = [0, 1, 0];

  /** Milliseconds after the day's midnight that the sun is shown at (may run past a day) */
  private shown: number;
  private target: SunTarget = 'live';
  private move: { from: number; to: number; start: number; ms: number } | null = null;
  private playFrom: { shown: number; start: number } | null = null;
  /** Where each label stands beside its point: side (-1 left, 1 right) as wanted and as shown, and height */
  private labels = new Map<SunMarkName, { side: number; shownSide: number; shift: number }>();
  private mosque: Mosque3D;
  private qibla: number;
  private font: string;
  private gl: SunPathGl | null = null;
  private pace = { frames: 0, slow: 0, ms: 0 };

  constructor(
    private canvas: HTMLCanvasElement,
    private day: SunDay,
    private place: { lat: number; lng: number },
    private text: SunSceneText,
    private options: { still: boolean; resting: boolean; glideIn: boolean; onReading: (r: SunReading) => void; onPlayed: () => void }
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.font = getComputedStyle(canvas).fontFamily;
    this.qibla = calculateQiblaBearing(place.lat, place.lng);
    this.mosque = buildMosque(this.qibla);
    // Seen from the side opposite the midday sun, so its arc stands behind the mosque
    const noon = day.path.reduce((a, b) => (b.altitude > a.altitude ? b : a));
    const facingNorth = noon.azimuth < 90 || noon.azimuth > 270;
    this.yaw = this.yawTarget = (facingNorth ? 180 : 0) + 24;
    this.shown = this.now();
    if (options.glideIn && !options.still && !options.resting) this.glide(this.shown, 2800, this.shown - 7 * 3_600_000);
  }

  start(): void {
    const loop = (t: number) => {
      this.frame = requestAnimationFrame(loop);
      const elapsed = t - this.lastDraw;
      const resting = this.options.resting && !this.move;
      if (elapsed < (resting ? REST_MS : FRAME_MS - 4)) return;
      this.lastDraw = t;
      if (!resting) this.keepPace(elapsed);
      this.step(t, Math.min(elapsed, 100));
      this.draw();
    };
    this.starting = setTimeout(() => {
      this.createGl();
      this.frame = requestAnimationFrame(loop);
    }, START_MS);
  }

  private createGl(): void {
    if (quality < QUALITY.length) this.gl = SunPathGl.create();
    if (!this.gl) return;
    Object.assign(this.gl.canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
    this.canvas.before(this.gl.canvas);
  }

  /** At rest the view doesn't sway and is drawn once a second */
  rest(resting: boolean): void {
    this.options.resting = resting;
  }

  stop(): void {
    clearTimeout(this.starting);
    cancelAnimationFrame(this.frame);
    this.dropGl();
  }

  private dropGl(): void {
    this.gl?.dispose();
    this.gl = null;
  }

  /** Draws smaller on a device that can't keep up, and without WebGL if that is not enough */
  private keepPace(elapsed: number): void {
    // A very long gap is a hidden page or the start, not a slow device
    if (!this.gl || elapsed > 2500) return;
    this.pace.frames++;
    if (elapsed > SLOW_MS) this.pace.slow++;
    this.pace.ms += elapsed;
    if (this.pace.ms < SAMPLE_MS || this.pace.frames < 3) return;
    if (this.pace.slow > this.pace.frames * 0.7 && ++quality >= QUALITY.length) this.dropGl();
    this.pace = { frames: 0, slow: 0, ms: 0 };
  }

  update(day: SunDay, text: SunSceneText): void {
    this.day = day;
    this.text = text;
  }

  setTarget(target: SunTarget): void {
    this.target = target;
    this.playFrom = null;
    if (target === 'play') {
      this.move = null;
      this.playFrom = { shown: this.shown, start: performance.now() };
      return;
    }
    const to = target === 'live' ? this.now() : this.day.marks.find((m) => m.name === target)!.epoch - this.day.start;
    // The shorter way round the circle
    const shown = mod(this.shown, DAY);
    const from = to - shown > DAY / 2 ? shown + DAY : shown - to > DAY / 2 ? shown - DAY : shown;
    this.glide(to, this.options.still ? 0 : 700 + (Math.abs(to - from) / DAY) * 2600, from);
  }

  /** A quarter turn, for remotes */
  turn(): void {
    this.yawTarget += 90;
    if (this.options.still) this.yaw = this.yawTarget;
  }

  drag(dx: number, dy: number): void {
    this.dragging = true;
    this.yaw = this.yawTarget = this.yaw - dx * 0.35;
    this.tilt = clamp(this.tilt + dy * 0.2, 8, 70);
  }

  endDrag(): void {
    this.dragging = false;
  }

  private now(): number {
    return Date.now() - this.day.start;
  }

  private glide(to: number, ms: number, from: number): void {
    this.move = { from, to, start: performance.now(), ms };
  }

  private step(t: number, elapsed: number): void {
    if (this.playFrom) {
      const progress = (t - this.playFrom.start) / PLAY_MS;
      this.shown = this.playFrom.shown + clamp(progress) * DAY;
      if (progress >= 1) {
        this.options.onPlayed();
        this.setTarget('live');
      }
    } else if (this.move) {
      const { from, to, start, ms } = this.move;
      const progress = ms ? clamp((t - start) / ms) : 1;
      this.shown = from + (to - from) * ease(progress);
      if (progress >= 1) this.move = null;
    } else if (this.target === 'live') {
      this.shown = this.now();
    }

    if (!this.dragging) {
      if (!this.options.still && !this.options.resting) this.swayTime += elapsed;
      this.yaw += (this.yawTarget - this.yaw) * (1 - Math.exp(-elapsed / 260));
    }
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    // The TV layout is scaled to the screen: draw at the size actually shown
    const shownRatio = ((rect.width / w || 1) * (window.devicePixelRatio || 1));
    const ratio = Math.min(shownRatio, Math.sqrt(MAX_PIXELS / Math.max(1, w * h)));
    const [pw, ph] = [Math.round(w * ratio), Math.round(h * ratio)];
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.width = w;
    this.height = h;
  }

  private look(yaw: number, tilt: number): void {
    const [ca, sa, ct, st] = [Math.cos(yaw * RAD), Math.sin(yaw * RAD), Math.cos(tilt * RAD), Math.sin(tilt * RAD)];
    this.forward = [-sa * ct, -ca * ct, -st];
    this.right = [-ca, sa, 0];
    this.up = cross(this.right, this.forward);
  }

  private project(p: Vec3): Point2 {
    const depth = CAMERA_DISTANCE + dot(p, this.forward);
    const scale = (this.fit.scale * CAMERA_DISTANCE) / depth;
    return { x: this.fit.x + dot(p, this.right) * scale, y: this.fit.y - dot(p, this.up) * scale, scale, depth };
  }

  /** Sizes the scene so the ground and the sun's whole circle fit, whichever way it is turned */
  private fitScene(): void {
    const points: Vec3[] = [...this.day.path.map(sunVector), [0, 0, 0.7]];
    for (let a = 0; a < 360; a += 30) points.push([Math.sin(a * RAD) * 1.12, Math.cos(a * RAD) * 1.12, 0]);
    this.fit = { scale: 1, x: 0, y: 0 };
    let [reach, top, bottom] = [0, Infinity, -Infinity];
    for (let yaw = 0; yaw < 360; yaw += 45) {
      this.look(yaw, CAMERA_TILT);
      for (const p of points) {
        const q = this.project(p);
        reach = Math.max(reach, Math.abs(q.x));
        top = Math.min(top, q.y);
        bottom = Math.max(bottom, q.y);
      }
    }
    // Room for the labels beside the circle and above its top
    const small = this.width < 600;
    const [side, above, below] = small ? [56, 30, 12] : [150, 88, 34];
    const scale = Math.min((this.width / 2 - side) / reach, (this.height - above - below) / (bottom - top));
    // On a phone it sits low, clear of the time written above it
    const spare = this.height - above - below - (bottom - top) * scale;
    this.fit = { scale, x: this.width / 2, y: above + (small ? spare : spare / 2) - top * scale };
  }

  private trace(points: Vec3[]): void {
    points.forEach((p, i) => {
      const { x, y } = this.project(p);
      if (i) this.ctx.lineTo(x, y);
      else this.ctx.moveTo(x, y);
    });
  }

  private circle(altitude: number, radius = 1, z = 0): Vec3[] {
    return Array.from({ length: 73 }, (_, i) => {
      const [x, y, h] = sunVector({ altitude, azimuth: i * 5 });
      return [x * radius, y * radius, h * radius + z];
    });
  }

  private draw(): void {
    this.resize();
    if (!this.width || !this.height) return;
    this.fitScene();
    this.look(this.yaw + 11 * Math.sin(this.swayTime / 9000), this.tilt);

    const epoch = this.day.start + this.shown;
    const sun = sunPosition(epoch, this.place.lat, this.place.lng);
    this.options.onReading({ epoch, ...sun });
    const light = sunVector(sun);

    if (this.gl?.lost) this.dropGl();
    if (this.gl) {
      this.paint(this.gl, sun);
      this.ctx.clearRect(0, 0, this.width, this.height);
      this.drawLabels();
      return;
    }
    /** 0 at night, 1 by day */
    const daylight = clamp((sun.altitude + 7) / 17);

    this.drawSky(sun, daylight);
    this.drawGround(light, sun, daylight);
    this.drawDome();
    this.drawPath(true);
    if (sun.altitude <= 0 || !this.inFront(light)) this.drawSun(light, sun);
    this.drawMosque(light, sun, daylight);
    this.drawPath(false);
    if (sun.altitude > 0 && this.inFront(light)) this.drawSun(light, sun);
    this.drawLabels();
  }

  private paint(gl: SunPathGl, sun: SunPosition): void {
    const { width, height, fit, right, up, forward, yaw, day } = this;
    const part = (name: SunMarkName) => (day.marks.find((m) => m.name === name)!.epoch - day.start) / DAY;
    gl.setDay(day);
    gl.draw(
      { width, height, ratio: (this.canvas.width / width) * QUALITY[quality], fit, right, up, forward, distance: CAMERA_DISTANCE, yaw },
      { ...sun, qibla: this.qibla, at: mod(this.shown, DAY) / DAY, fajr: part('Fajr'), isha: part('Isha'), time: this.swayTime / 1000, px: (size) => this.px(size) }
    );
  }

  private inFront(p: Vec3): boolean {
    return dot(p, this.forward) < 0;
  }

  /** Line widths and dots, in proportion to the scene */
  private px(size: number): number {
    return Math.max(size * 0.5, (size * this.fit.scale) / 330);
  }

  private drawSky(sun: SunPosition, daylight: number): void {
    const { ctx, width, height } = this;
    const [top, low] = skyAt(sun.altitude);
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, css(top));
    sky.addColorStop(0.72, css(low));
    sky.addColorStop(1, css(mix(low, top, 0.55)));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const night = clamp((-sun.altitude - 4) / 10);
    if (night <= 0 || daylight >= 1) return;
    ctx.fillStyle = '#fff';
    // Far away: they drift slowly past as the view turns
    const turn = Math.atan2(this.right[1], -this.right[0]) / (2 * Math.PI);
    for (const { x, y, size } of STARS) {
      ctx.globalAlpha = night * (0.2 + size * 0.3) * (1 - y * 0.7);
      ctx.fillRect(mod(x - turn * 2, 1) * width, y * height * 0.85, size * 1.4, size * 1.4);
    }
    ctx.globalAlpha = 1;
  }

  private drawGround(light: Vec3, sun: SunPosition, daylight: number): void {
    const { ctx } = this;
    const ground = mix([22, 30, 42], [118, 128, 104], daylight);
    const fill = (points: Vec3[], color: string) => {
      ctx.beginPath();
      this.trace(points);
      ctx.fillStyle = color;
      ctx.fill();
    };
    // A slab: its edge shows below the near side
    fill(this.circle(0, 1, -0.045), css(mix(ground, [0, 0, 0], 0.5)));
    fill(this.circle(0), css(ground));

    const line = (points: Vec3[], color: string, w: number) => {
      ctx.beginPath();
      this.trace(points);
      ctx.strokeStyle = color;
      ctx.lineWidth = this.px(w);
      ctx.stroke();
    };
    line(this.circle(0), css(WHITE, 0.5), 1.6);
    line(this.circle(0, 0.93), css(WHITE, 0.14), 1);
    for (let a = 0; a < 360; a += 15) {
      const inner = a % 90 === 0 ? 0.87 : a % 45 === 0 ? 0.9 : 0.93;
      const [x, y] = [Math.sin(a * RAD), Math.cos(a * RAD)];
      line([[x * inner, y * inner, 0], [x, y, 0]], css(WHITE, a % 90 === 0 ? 0.6 : 0.28), a % 90 === 0 ? 2 : 1);
    }

    // The courtyard: the eight-pointed star of the app's pattern, turned to the Qibla
    const { qibla } = this;
    const star = Array.from({ length: 16 }, (_, i): Vec3 => {
      const r = i % 2 ? 0.46 * 0.765 : 0.46;
      const a = (qibla + 22.5 * i + 45) * RAD;
      return [Math.sin(a) * r, Math.cos(a) * r, 0];
    });
    fill(star, css(mix(ground, LIMESTONE, 0.16 + 0.14 * daylight)));
    line([...star, star[0]], css(GOLD, 0.4), 1.2);

    // Towards the Kaaba
    const q: Vec3 = [Math.sin(qibla * RAD), Math.cos(qibla * RAD), 0];
    const along = (r: number, across = 0): Vec3 => [q[0] * r + q[1] * across, q[1] * r - q[0] * across, 0];
    ctx.setLineDash([this.px(7), this.px(6)]);
    line([along(0.18), along(0.79)], css(GOLD, 0.85), 2);
    ctx.setLineDash([]);
    fill([along(0.85), along(0.78, 0.03), along(0.78, -0.03)], css(GOLD, 0.95));

    // Shadows on the ground, fading in as the sun clears the horizon
    const strength = clamp((sun.altitude - 0.8) / 5);
    if (strength <= 0) return;
    ctx.save();
    ctx.beginPath();
    this.trace(this.circle(0));
    ctx.clip();
    ctx.beginPath();
    for (const part of [...this.mosque.hall, ...this.mosque.entrance.flat()]) {
      const fallen = part.points.map(([x, y, z]): [number, number] => [x - (light[0] * z) / light[2], y - (light[1] * z) / light[2]]);
      this.trace(hull(fallen).map(([x, y]): Vec3 => [x, y, 0]));
      ctx.closePath();
    }
    ctx.fillStyle = `rgba(16,22,26,${0.42 * strength})`;
    ctx.fill('nonzero');
    ctx.restore();
  }

  /** The sky's sphere: faint rings at 30° and 60°, and the lines overhead from N to S and E to W */
  private drawDome(): void {
    const { ctx } = this;
    ctx.strokeStyle = css(WHITE, 0.13);
    ctx.lineWidth = this.px(1);
    ctx.beginPath();
    this.trace(this.circle(30));
    this.trace(this.circle(60));
    for (const azimuth of [0, 90]) {
      this.trace(Array.from({ length: 37 }, (_, i) => sunVector({ altitude: i <= 18 ? i * 5 : 180 - i * 5, azimuth: i <= 18 ? azimuth : azimuth + 180 })));
    }
    ctx.stroke();
  }

  private drawPath(behind: boolean): void {
    const { ctx } = this;
    const [fajr, isha] = [this.day.marks[0].epoch, this.day.marks[5].epoch];
    const at = this.day.start + mod(this.shown, DAY);
    const { path } = this.day;
    ctx.lineCap = 'round';
    // Neighbouring pieces that look alike are one stroke, so see-through ones don't overlap
    let style = '';
    const finish = () => {
      if (style) ctx.stroke();
      style = '';
    };
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]];
      const vb = sunVector(b);
      const below = (a.altitude + b.altitude) / 2 < 0;
      // Under the horizon it is seen through the ground, so always before the mosque
      if ((below || !this.inFront(vb)) !== behind || (below && i % 2)) {
        finish();
        continue;
      }
      const night = b.epoch < fajr || a.epoch > isha;
      const passed = b.epoch <= at && b.epoch >= fajr;
      const look = below ? (night ? 'night' : 'twilight') : passed ? 'passed' : 'ahead';
      const q = this.project(vb);
      if (look !== style) {
        finish();
        style = look;
        ctx.strokeStyle = below ? css(WHITE, night ? 0.16 : 0.5) : css(PATH_GOLD, passed ? 1 : 0.55);
        ctx.lineWidth = this.px(below ? 1.8 : passed ? 4 : 2.6);
        const p = this.project(sunVector(a));
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
      }
      ctx.lineTo(q.x, q.y);
    }
    finish();
    ctx.lineCap = 'butt';
  }

  private drawSun(light: Vec3, sun: SunPosition): void {
    const { ctx } = this;
    const p = this.project(light);
    const r = this.px(15) * (p.scale / this.fit.scale);
    if (sun.altitude <= 0) {
      // Out of sight below the horizon
      const fade = clamp(1 + sun.altitude / 30, 0.45, 1);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.86, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(226,150,86,${0.5 * fade})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(255,214,160,${0.9 * fade})`;
      ctx.lineWidth = this.px(1.8);
      ctx.stroke();
      return;
    }
    const core = mix([255, 170, 84], [255, 240, 196], clamp(sun.altitude / 30));
    const top = this.project([0, 0, 0.36]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(top.x, top.y);
    ctx.strokeStyle = css(core, 0.28);
    ctx.lineWidth = this.px(1.4);
    ctx.setLineDash([this.px(3), this.px(7)]);
    ctx.stroke();
    ctx.setLineDash([]);

    const halo = ctx.createRadialGradient(p.x, p.y, r * 0.6, p.x, p.y, r * 3.4);
    halo.addColorStop(0, css(core, 0.5));
    halo.addColorStop(0.4, css(core, 0.14));
    halo.addColorStop(1, css(core, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(p.x - r * 3.4, p.y - r * 3.4, r * 6.8, r * 6.8);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = css(core);
    ctx.fill();
  }

  private drawMosque(light: Vec3, sun: SunPosition, daylight: number): void {
    const { ctx } = this;
    const camera: Vec3 = [-this.forward[0] * CAMERA_DISTANCE, -this.forward[1] * CAMERA_DISTANCE, -this.forward[2] * CAMERA_DISTANCE];
    const warm = mix([255, 196, 140], [255, 250, 238], clamp(sun.altitude / 25));
    const ambient = mix([66, 80, 116], [196, 190, 182], daylight);
    const direct = clamp((sun.altitude + 0.5) / 6);
    const window = mix([255, 206, 120], [70, 82, 88], clamp((sun.altitude + 2) / 8));

    const paint = (part: Solid) => {
      for (const { points, normal, color, arches } of part.faces) {
        if (dot(normal, sub(camera, points[0])) <= 0) continue;
        const sunlit = Math.max(0, dot(normal, light)) * direct * 0.42;
        // A little light from the sky keeps faces turned from the sun apart from each other
        const sky = 0.72 + 0.28 * normal[2] + 0.08 * normal[0];
        const shaded = color.map((c, i) => Math.min(255, (c * (ambient[i] * sky + warm[i] * sunlit)) / 255)) as RGB;
        ctx.beginPath();
        this.trace(points);
        ctx.closePath();
        ctx.fillStyle = ctx.strokeStyle = css(shaded);
        ctx.lineWidth = 0.7;
        ctx.fill();
        ctx.stroke();
        for (const a of arches ?? []) {
          ctx.beginPath();
          this.trace(a);
          ctx.fillStyle = css(window);
          ctx.fill();
        }
      }
    };

    const towards = (part: Solid) => dot(part.center, this.forward);
    const hall = () => {
      const [walls, cornice, left, right, drum, dome] = this.mosque.hall;
      paint(walls);
      paint(cornice);
      const [far, near] = towards(left) > towards(right) ? [left, right] : [right, left];
      paint(far);
      paint(drum);
      paint(dome);
      paint(near);
    };
    const entrance = () => [...this.mosque.entrance].sort((a, b) => towards(b[0]) - towards(a[0])).forEach((parts) => parts.forEach(paint));
    if (this.mosque.entranceFirst([-this.forward[0], -this.forward[1], 0])) {
      entrance();
      hall();
    } else {
      hall();
      entrance();
    }

    // Crescents on the dome and the minarets
    ctx.strokeStyle = css(mix(GOLD, [150, 120, 70], 1 - Math.max(0.5, daylight)));
    ctx.lineWidth = this.px(1.6);
    this.mosque.finials.forEach((base, i) => {
      const size = i ? 0.012 : 0.02;
      const [foot, tip] = [this.project(base), this.project([base[0], base[1], base[2] + size])];
      const r = size * tip.scale * 0.75;
      ctx.beginPath();
      ctx.moveTo(foot.x, foot.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.moveTo(tip.x + r * Math.cos(-0.9), tip.y - r + r * Math.sin(-0.9));
      ctx.arc(tip.x, tip.y - r, r, -0.9, Math.PI + 0.9);
      ctx.stroke();
    });
  }

  private write(text: string, x: number, y: number, size: number, weight: number, color: string): void {
    const { ctx } = this;
    ctx.font = `${weight} ${size}px ${this.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = this.text.rtl ? 'rtl' : 'ltr';
    // A dark edge keeps labels readable over the sunset and the ground
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.22;
    ctx.strokeStyle = 'rgba(6,12,22,0.5)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  private drawLabels(): void {
    const { ctx, text } = this;
    const small = this.width < 600;
    text.compass.forEach((letter, i) => {
      const a = i * 90 * RAD;
      const p = this.project([Math.sin(a) * 1.09, Math.cos(a) * 1.09, 0]);
      this.write(letter, p.x, p.y, small ? 12 : 22, 600, i ? 'rgba(255,255,255,0.72)' : '#ffd98a');
    });

    // Beside its point, on the outside of the circle; the midday label goes above
    const middle = this.project([0, 0, 0.3]);
    const lineHeight = small ? 16 : 27;
    const gap = small ? 10 : 24;
    const labels = this.day.marks.map((mark) => {
      const p = this.project(sunVector(mark));
      const top = mark.name === 'Dhuhr';
      const { name, time } = text.marks[mark.name];
      const lines = [{ text: name, size: small ? 12.5 : 23, weight: 600, width: 0 }];
      if (time) lines.push({ text: time, size: 20, weight: 500, width: 0 });
      for (const line of lines) {
        ctx.font = `${line.weight} ${line.size}px ${this.font}`;
        line.width = ctx.measureText(line.text).width;
      }
      // Near the middle it keeps the side it is on, or the slow sway would flip it back and forth
      const known = this.labels.get(mark.name);
      const offset = p.x - middle.x;
      const side = known && Math.abs(offset) < this.fit.scale * 0.22 ? known.side : offset < 0 ? -1 : 1;
      const height = lineHeight * lines.length;
      const y = top ? p.y - (small ? 18 : 28) - (height - lineHeight) / 2 : p.y;
      return { mark, p, top, side, lines, height, width: Math.max(...lines.map((l) => l.width)), y };
    });

    // Labels on one side that would overlap (Fajr and sunrise, Maghrib and Isha) move apart
    for (const side of [-1, 1]) {
      const column = labels.filter((l) => !l.top && l.side === side).sort((a, b) => a.p.y - b.p.y);
      for (let i = 1; i < column.length; i++) {
        const overlap = column[i - 1].y + column[i].height + (small ? 3 : 8) - column[i].y;
        if (overlap > 0) {
          column[i - 1].y -= overlap / 2;
          column[i].y += overlap / 2;
        }
      }
    }
    // ... and off the other prayers' points
    for (const label of labels) {
      if (label.top) continue;
      for (const other of labels) {
        const across = (other.p.x - label.p.x) * label.side;
        const clear = label.height / 2 + this.px(9);
        if (other === label || across < 0 || across > gap + label.width || Math.abs(other.p.y - label.y) >= clear) continue;
        label.y = other.p.y + (label.y < other.p.y ? -clear : clear);
      }
    }

    // "Qibla" above its arrow, or below it when a prayer's label is there
    const q = this.qibla * RAD;
    const arrow = this.project([Math.sin(q) * 0.7, Math.cos(q) * 0.7, 0]);
    const lift = small ? 9 : 18;
    const taken = labels.some((l) => {
      const x = l.top ? l.p.x : l.p.x + l.side * (gap + l.width / 2);
      return Math.abs(x - arrow.x) < l.width / 2 + lift * 1.8 && Math.abs(l.y - (arrow.y - lift)) < l.height / 2 + lift * 0.6;
    });
    this.write(text.qibla, arrow.x, arrow.y + (taken ? lift * 1.1 : -lift), small ? 10 : 18, 500, '#ffe2a6');

    for (const { mark, p, top, side, lines, height, y } of labels) {
      const next = mark.name === text.next;
      const chosen = mark.name === this.target;
      const r = this.px(next || chosen ? 8 : 6);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = next ? '#fbbf24' : mark.altitude < -2 ? '#c9d2e6' : '#fff';
      ctx.fill();
      ctx.lineWidth = this.px(3);
      ctx.strokeStyle = 'rgba(8,14,26,0.75)';
      ctx.stroke();
      if (chosen) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2);
        ctx.lineWidth = this.px(2);
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      }

      // Eased, so labels slide rather than jump as the view turns
      const wanted = y - p.y;
      const at = this.labels.get(mark.name) ?? { side, shownSide: side, shift: wanted };
      at.side = side;
      at.shownSide += (side - at.shownSide) * 0.2;
      at.shift += (wanted - at.shift) * 0.2;
      this.labels.set(mark.name, at);
      lines.forEach((line, i) => {
        const x = top ? p.x : p.x + at.shownSide * (gap + line.width / 2);
        const color = next ? '#ffd466' : i ? 'rgba(255,255,255,0.86)' : '#fff';
        this.write(line.text, x, p.y + at.shift + i * lineHeight - (height - lineHeight) / 2, line.size, line.weight, color);
      });
    }
  }
}
