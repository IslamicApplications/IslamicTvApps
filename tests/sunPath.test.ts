import { afterEach, describe, expect, it } from 'vitest';
import { SUN_MEANINGS, sunMeaning } from '../src/shared/components/tv/SunPathDialog';
import { AR } from '../src/shared/i18n.ar';
import { calculateMosquePrayerTimes, INITIAL_MOSQUES, WORLD_CITIES } from '../src/shared/utils/prayerTimes';
import { buildSunDay, clockToMinutes, shadowRatio, SUN_MARKS, sunHeight, sunPosition, sunVector } from '../src/shared/utils/sunPath';

const amssa = INITIAL_MOSQUES.find((m) => m.id === 'amssa')!;
const makkah = WORLD_CITIES.find((m) => /makkah|mecca/i.test(m.name))!;
const dayFor = (mosque: typeof amssa, date: Date) => buildSunDay(mosque, calculateMosquePrayerTimes(mosque, date), date);
const mark = (day: ReturnType<typeof dayFor>, name: string) => day.marks.find((m) => m.name === name)!;

describe('sun path', () => {
  afterEach(() => localStorage.clear());

  it('puts the sun straight above the Kaaba at the two moments a year it is there', () => {
    // 28 May 12:18 and 16 July 12:27, Makkah time: the dates used to check the Qibla by shadow
    expect(sunPosition(Date.UTC(2026, 4, 28, 9, 18), 21.422487, 39.826206).altitude).toBeGreaterThan(89.5);
    expect(sunPosition(Date.UTC(2026, 6, 16, 9, 27), 21.422487, 39.826206).altitude).toBeGreaterThan(89.5);
  });

  it('has the sun rise in the east, pass north at midday in Melbourne, and set in the west', () => {
    const day = dayFor(amssa, new Date('2026-12-28T14:00:00+11:00'));
    expect(mark(day, 'Sunrise').azimuth).toBeGreaterThan(90);
    expect(mark(day, 'Sunrise').azimuth).toBeLessThan(130);
    expect(mark(day, 'Maghrib').azimuth).toBeGreaterThan(230);
    expect(mark(day, 'Maghrib').azimuth).toBeLessThan(270);
    const highest = day.path.reduce((a, b) => (b.altitude > a.altitude ? b : a));
    expect(Math.min(highest.azimuth, 360 - highest.azimuth)).toBeLessThan(10);
    expect(day.noonAltitude).toBeCloseTo(75.5, 0);
  });

  it('agrees with the calculated prayer times: the horizon at sunrise and Maghrib, 18.5° below at Fajr', () => {
    const day = dayFor(makkah, new Date('2026-10-03T12:00:00+03:00'));
    expect(Math.abs(mark(day, 'Sunrise').altitude + 0.83)).toBeLessThan(0.4);
    expect(Math.abs(mark(day, 'Maghrib').altitude + 0.83)).toBeLessThan(0.4);
    expect(Math.abs(mark(day, 'Fajr').altitude + 18.5)).toBeLessThan(0.4);
    // Dhuhr is the highest point of the day
    expect(day.noonAltitude - mark(day, 'Dhuhr').altitude).toBeLessThan(0.3);
  });

  it('places every mosque\'s own prayer times sensibly, all year', () => {
    for (const mosque of INITIAL_MOSQUES) {
      for (let month = 0; month < 12; month++) {
        const day = dayFor(mosque, new Date(Date.UTC(2026, month, 15, 2)));
        const where = `${mosque.id} month ${month + 1}`;
        expect(day.marks.map((m) => m.name)).toEqual(SUN_MARKS);
        for (let i = 1; i < 6; i++) expect(day.marks[i].epoch, where).toBeGreaterThan(day.marks[i - 1].epoch);
        expect(mark(day, 'Fajr').altitude, where).toBeLessThan(-10);
        expect(Math.abs(mark(day, 'Sunrise').altitude), where).toBeLessThan(3);
        expect(Math.abs(mark(day, 'Maghrib').altitude), where).toBeLessThan(3);
        expect(mark(day, 'Isha').altitude, where).toBeLessThan(-10);
        // Leo St Musallah and Hobart Mosque publish the Hanafi Asr
        expect(day.asrShadow, where).toBe(['lsmf', 'hmt'].includes(mosque.id) ? 2 : 1);
      }
    }
  });

  it('measures the Asr shadow: one height, or two for the Hanafi Asr', () => {
    const date = new Date('2026-10-03T12:00:00+03:00');
    expect(dayFor(makkah, date).asrShadow).toBe(1);
    const hanafi = calculateMosquePrayerTimes(makkah, date, undefined, undefined, 'hanafi');
    expect(buildSunDay(makkah, hanafi, date).asrShadow).toBe(2);
    expect(shadowRatio(45)).toBeCloseTo(1);
    expect(shadowRatio(-4)).toBeNull();
  });

  it('starts the day at the mosque\'s midnight, also when the clocks change', () => {
    // Daylight saving starts in Melbourne on 4 October 2026 at 2 am
    const day = dayFor(amssa, new Date('2026-10-04T12:00:00+11:00'));
    expect(new Date(day.start).toISOString()).toBe('2026-10-03T14:00:00.000Z');
    expect(Math.abs(mark(day, 'Maghrib').altitude)).toBeLessThan(3);
  });

  it('reads clock times and points a vector at the sun', () => {
    expect([clockToMinutes('12:05 AM'), clockToMinutes('05:52 AM'), clockToMinutes('12:30 PM'), clockToMinutes('08:49 PM')]).toEqual([5, 352, 750, 1249]);
    const [east, north, up] = sunVector({ altitude: 0, azimuth: 90 });
    expect([east, north, up].map((n) => Math.round(n * 1000) / 1000 + 0)).toEqual([1, 0, 0]);
  });

  it('says the sun is on the horizon at sunrise, and has set at Maghrib', () => {
    const [east, west] = [90, 270];
    expect(sunHeight({ altitude: -0.83, azimuth: east })).toBe('on');
    expect(sunHeight({ altitude: 0.3, azimuth: west })).toBe('on');
    expect(sunHeight({ altitude: -0.83, azimuth: west })).toBe('justBelow');
    expect([sunHeight({ altitude: 38, azimuth: west }), sunHeight({ altitude: -18, azimuth: east })]).toEqual(['above', 'below']);
    const day = dayFor(amssa, new Date('2026-12-28T14:00:00+11:00'));
    expect(sunHeight(mark(day, 'Sunrise'))).toBe('on');
    for (const mosque of [...INITIAL_MOSQUES, makkah]) {
      const { marks } = dayFor(mosque, new Date('2026-12-28T14:00:00+11:00'));
      expect(['justBelow', 'below'], mosque.id).toContain(sunHeight(marks.find((m) => m.name === 'Maghrib')!));
    }
  });

  it('explains the prayer being called by the mosque\'s own times', () => {
    const at = (id: string) => dayFor(INITIAL_MOSQUES.find((m) => m.id === id)!, new Date('2026-12-28T14:00:00+11:00'));
    expect(sunMeaning(at('amssa'), 'Asr')).toBe(SUN_MEANINGS.Asr);
    // Hobart Mosque publishes the Hanafi Asr
    expect(sunMeaning(at('hmt'), 'Asr')).toBe(SUN_MEANINGS.AsrHanafi);
    expect(sunMeaning(at('hmt'), 'Maghrib')).toBe(SUN_MEANINGS.Maghrib);
  });

  it('explains every prayer time in Arabic too', () => {
    expect(Object.values(SUN_MEANINGS).filter((text) => !(text in AR))).toEqual([]);
  });
});
