import { describe, expect, it, vi } from 'vitest';
import awqat from '../src/shared/data/awqat.json';
import timetables from '../src/shared/data/mosqueTimetables.json';
import { calculateMosquePrayerTimes, INITIAL_MOSQUES } from '../src/shared/utils/prayerTimes';

// The real, freshly synced data (every other test uses a frozen copy: see setup.ts).
// The nightly sync runs only this file before it publishes, so it must pass for any times a
// mosque might reasonably choose: never expect an exact time here.
vi.unmock('../src/shared/data/awqat.json');
vi.unmock('../src/shared/data/mosqueTimetables.json');

const RAD = Math.PI / 180;
const DAY = 86_400_000;

/** Sunrise and midday from astronomy alone, in minutes of UTC */
function sun(date: number, lat: number, lng: number): { sunrise: number; noon: number } {
  const d = date / DAY - 10957.5;
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const dec = Math.asin(Math.sin(23.439 * RAD) * Math.sin(L));
  const ra = Math.atan2(Math.cos(23.439 * RAD) * Math.sin(L), Math.cos(L)) / RAD;
  const equation = ((((q - ra + 180) % 360) + 360) % 360) - 180;
  const noon = 720 - 4 * (lng + equation);
  const half = Math.acos((Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(dec)) / (Math.cos(lat * RAD) * Math.cos(dec))) / RAD;
  return { sunrise: noon - 4 * half, noon };
}

const clock = (t: string) => {
  const [, h, m, ap] = t.match(/^(\d\d):(\d\d) (AM|PM)$/)!;
  return ((Number(h) % 12) + (ap === 'PM' ? 12 : 0)) * 60 + Number(m);
};
const zone = (state: string) =>
  ({ VIC: 'Melbourne', NSW: 'Sydney', ACT: 'Sydney', QLD: 'Brisbane', SA: 'Adelaide', WA: 'Perth', TAS: 'Hobart', NT: 'Darwin' })[state]!;
const offsetMinutes = (at: number, state: string) => {
  const local = new Date(at).toLocaleString('sv-SE', { timeZone: `Australia/${zone(state)}` });
  return Math.round((Date.parse(`${local.replace(' ', 'T')}Z`) - at) / 60_000);
};

describe('synced prayer times', () => {
  it('are the real files, not the frozen test copy', async () => {
    const real = await vi.importActual<{ default: { fetched: string } }>('../src/shared/data/awqat.json');
    expect(awqat.fetched).toBe(real.default.fetched);
  });

  it('still cover the mosques', () => {
    expect(Object.keys(awqat.mosques).length).toBeGreaterThanOrEqual(24);
    expect(Object.keys(timetables)).toContain('isv');
    // Not each mosque's Iqamah: fixed times go out of season until the mosque changes them, and
    // the app then says to check with the mosque. Most of them missing means the download broke.
    const withIqamah = Object.values(awqat.mosques).filter((m) => m.iqama?.length === 5);
    expect(withIqamah.length).toBeGreaterThanOrEqual(18);
  });

  it('are plausible for every mosque over the coming year', () => {
    const problems: string[] = [];
    const start = Math.floor(Date.now() / DAY) * DAY + 2 * 3_600_000; // midday in Australia
    for (const m of INITIAL_MOSQUES) {
      for (let d = 0; d < 366; d += 3) {
        const at = start + d * DAY;
        const r = calculateMosquePrayerTimes(m, new Date(at));
        const where = `${m.id} ${r.localDateKey}`;
        const times = [r.fajr, r.sunrise, r.dhuhr, r.asr, r.maghrib, r.isha];
        if (!times.every((t) => /^\d\d:\d\d (AM|PM)$/.test(t))) {
          problems.push(`${where}: unreadable time in ${times.join(', ')}`);
          continue;
        }
        const mins = times.map(clock);
        if (mins.some((t, i) => i > 0 && t <= mins[i - 1])) problems.push(`${where}: out of order: ${times.join(', ')}`);
        // Catches another city's timetable, or an hour gained or lost with daylight saving
        const { sunrise, noon } = sun(at, m.lat, m.lng);
        const shift = offsetMinutes(at, m.state);
        if (Math.abs(mins[1] - (sunrise + shift)) > 15) problems.push(`${where}: sunrise ${r.sunrise} is not when the sun rises`);
        if (Math.abs(mins[2] - (noon + shift)) > 25) problems.push(`${where}: Dhuhr ${r.dhuhr} is not at midday`);
      }
    }
    expect(problems.slice(0, 20)).toEqual([]);
  });
});
