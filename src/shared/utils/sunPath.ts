import { Mosque, PrayerTimesResult, mosqueTimeToEpoch } from './prayerTimes';

/**
 * Where the sun is in the mosque's sky, for the 3D sun path. Worked out from the date and
 * the mosque's coordinates alone, then the mosque's own prayer times are placed on it.
 */

const RAD = Math.PI / 180;
const MINUTE = 60_000;
const J2000 = Date.UTC(2000, 0, 1, 12);

export type SunMarkName = 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
export const SUN_MARKS: SunMarkName[] = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

export interface SunPosition {
  /** Degrees above the horizon (negative below it) */
  altitude: number;
  /** Compass bearing in degrees, clockwise from true North */
  azimuth: number;
}

/** [east, north, up] */
export type Vec3 = [number, number, number];

/** The sun's position (Astronomical Almanac low-precision formula, good to about 0.02°). */
export function sunPosition(epochMs: number, lat: number, lng: number): SunPosition {
  const d = (epochMs - J2000) / 86_400_000;
  const g = (357.529 + 0.98560028 * d) * RAD;
  const L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const siderealDeg = (18.697374558 + 24.06570982441908 * d) * 15;
  const H = (siderealDeg + lng) * RAD - ra;
  const phi = lat * RAD;

  const east = -Math.cos(dec) * Math.sin(H);
  const north = Math.cos(phi) * Math.sin(dec) - Math.sin(phi) * Math.cos(dec) * Math.cos(H);
  const up = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H);
  return {
    altitude: Math.asin(Math.max(-1, Math.min(1, up))) / RAD,
    azimuth: (Math.atan2(east, north) / RAD + 360) % 360
  };
}

/** Unit vector towards the sun. */
export function sunVector({ altitude, azimuth }: SunPosition): Vec3 {
  const flat = Math.cos(altitude * RAD);
  return [flat * Math.sin(azimuth * RAD), flat * Math.cos(azimuth * RAD), Math.sin(altitude * RAD)];
}

/**
 * How to say where the sun is. It is seen on the horizon at sunrise while still nearly a degree
 * below it, as the air bends its light; in the evening, at that same height, it has just set.
 */
export function sunHeight({ altitude, azimuth }: SunPosition): 'above' | 'on' | 'justBelow' | 'below' {
  const degrees = Math.round(altitude);
  const rising = azimuth < 180;
  if (degrees > 0) return 'above';
  if (degrees < -1) return 'below';
  return degrees === -1 && !rising ? 'justBelow' : 'on';
}

/** Length of a shadow as a multiple of the object's height, or null with the sun on or below the horizon. */
export function shadowRatio(altitude: number): number | null {
  return altitude > 0.5 ? 1 / Math.tan(altitude * RAD) : null;
}

/** "05:52 AM" -> minutes after midnight */
export function clockToMinutes(time: string): number {
  const [, h, m, period] = time.match(/(\d+):(\d+)\s?(AM|PM)/i) ?? [];
  return (Number(h) % 12) * 60 + Number(m) + (period?.toUpperCase() === 'PM' ? 720 : 0);
}

export interface SunMark extends SunPosition {
  name: SunMarkName;
  epoch: number;
}

export interface SunDay {
  /** Local midnight at the mosque (epoch ms) */
  start: number;
  /** The sun every 10 minutes from `start`, for 24 hours */
  path: (SunPosition & { epoch: number })[];
  marks: SunMark[];
  /** The highest the sun gets, in degrees */
  noonAltitude: number;
  /** 1 or 2: how many times its height a shadow has grown by (beyond the noon shadow) at this Asr */
  asrShadow: 1 | 2;
}

export const PATH_STEP_MINUTES = 10;

/** The sun's whole day at the mosque, on the mosque's day that `now` falls on. */
export function buildSunDay(mosque: Mosque, times: PrayerTimesResult, now: Date): SunDay {
  const at = (epoch: number) => ({ epoch, ...sunPosition(epoch, mosque.lat, mosque.lng) });
  const start = mosqueTimeToEpoch(mosque, now, 0);
  const path = Array.from({ length: (24 * 60) / PATH_STEP_MINUTES + 1 }, (_, i) => at(start + i * PATH_STEP_MINUTES * MINUTE));

  const minutes: Record<SunMarkName, number> = { ...times.adhanMinutes, Sunrise: clockToMinutes(times.sunrise) };
  const marks = SUN_MARKS.map((name) => ({ name, ...at(mosqueTimeToEpoch(mosque, now, minutes[name])) }));

  const noonAltitude = Math.max(...path.map((p) => p.altitude));
  const asr = shadowRatio(marks.find((m) => m.name === 'Asr')!.altitude) ?? 0;
  const grown = asr - (shadowRatio(noonAltitude) ?? 0);
  return { start, path, marks, noonAltitude, asrShadow: grown > 1.5 ? 2 : 1 };
}
