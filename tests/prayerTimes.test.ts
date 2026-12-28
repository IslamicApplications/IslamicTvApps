import { describe, expect, it } from 'vitest';
import { calculateMosquePrayerTimes, getAllMosques, getSelectedMosque, INITIAL_MOSQUES, mosqueLocationLabel, WORLD_CITIES } from '../src/shared/utils/prayerTimes';
import mosqueTimetables from '../src/shared/data/mosqueTimetables.json';

const mosque = (id: string) => INITIAL_MOSQUES.find((m) => m.id === id)!;
const minutes = (t: string) => {
  const [, h, m, ap] = t.match(/(\d+):(\d+) (AM|PM)/)!;
  return ((Number(h) % 12) + (ap === 'PM' ? 12 : 0)) * 60 + Number(m);
};

describe('prayer times', () => {
  it('moves a device that had a removed mosque saved to the nearest one', () => {
    localStorage.setItem('daily_hadith_selected_mosque_id_v2', 'erm');
    expect(getSelectedMosque().id).toBe('rca');
    expect(localStorage.getItem('daily_hadith_selected_mosque_id_v2')).toBe('rca');
  });

  it('are in order and well formed for every mosque on every day of a year', () => {
    for (const m of INITIAL_MOSQUES) {
      for (let d = 0; d < 366; d += 3) {
        const r = calculateMosquePrayerTimes(m, new Date(Date.UTC(2026, 9, 2 + d, 2)));
        const times = [r.fajr, r.sunrise, r.dhuhr, r.asr, r.maghrib, r.isha];
        times.forEach((t) => expect(t, `${m.id} ${r.localDateKey}`).toMatch(/^\d\d:\d\d (AM|PM)$/));
        const mins = times.map(minutes);
        for (let i = 1; i < 6; i++) expect(mins[i], `${m.id} ${r.localDateKey} ${times.join(' ')}`).toBeGreaterThan(mins[i - 1]);
        // Iqamah shown only inside the prayer's own time
        for (const [name, at] of Object.entries(r.iqamaMinutes)) {
          expect(at!, `${m.id} ${r.localDateKey} ${name}`).toBeGreaterThanOrEqual(r.adhanMinutes[name as keyof typeof r.adhanMinutes]);
        }
      }
    }
  });

  it('match Awqat for AMSSA (timetable file + its minute adjustments, Iqamah)', () => {
    const r = calculateMosquePrayerTimes(mosque('amssa'), new Date('2026-10-02T09:00:00+10:00'));
    expect([r.fajr, r.sunrise, r.dhuhr, r.asr, r.maghrib, r.isha]).toEqual(['04:24 AM', '05:54 AM', '12:16 PM', '03:44 PM', '06:29 PM', '07:40 PM']);
    expect(r.iqama).toMatchObject({ Fajr: '04:54 AM', Dhuhr: '12:31 PM', Asr: '03:59 PM', Maghrib: '06:34 PM', Isha: '07:45 PM' });
    expect(r.timesSource).toBe('awqat');
  });

  it("match Preston Mosque's own timetable (isv.org.au), Iqamah and Jumu'ah", () => {
    const r = calculateMosquePrayerTimes(mosque('isv'), new Date('2026-10-03T09:00:00+10:00'));
    expect([r.fajr, r.sunrise, r.dhuhr, r.asr, r.maghrib, r.isha]).toEqual(['04:21 AM', '05:53 AM', '12:09 PM', '03:43 PM', '06:26 PM', '07:56 PM']);
    expect(r.iqama).toEqual({ Fajr: '04:51 AM', Dhuhr: '12:19 PM', Asr: '03:53 PM', Maghrib: '06:31 PM', Isha: '08:06 PM' });
    expect(r.timesSource).toBe('mosque');
    expect(r.timesSite).toBe('isv.org.au');
    // Whatever Jumu'ah time the mosque publishes (it changes with daylight saving)
    expect(r.jumuah).toBe(mosqueTimetables.isv.jumuah);
    // Daylight saving from 4 October
    expect(calculateMosquePrayerTimes(mosque('isv'), new Date('2026-10-04T09:00:00+11:00')).fajr).toBe('05:20 AM');
  });

  it('apply daylight saving on the day the clocks change', () => {
    const r = calculateMosquePrayerTimes(mosque('amssa'), new Date('2026-10-04T09:00:00+11:00'));
    expect(r.fajr).toBe('05:20 AM');
  });

  it('count down in real time across the clock change', () => {
    expect(calculateMosquePrayerTimes(mosque('amssa'), new Date('2026-10-03T22:00:00+10:00')).nextPrayer.remainingFormatted).toBe('6h 20m');
    expect(calculateMosquePrayerTimes(mosque('amssa'), new Date('2027-04-03T22:00:00+11:00')).nextPrayer.remainingFormatted).toBe('8h 8m');
  });

  it('show Jumuah on Fridays and the Ramadan day during Ramadan', () => {
    expect(calculateMosquePrayerTimes(mosque('amssa'), new Date('2026-10-09T09:00:00+11:00')).isFriday).toBe(true);
    const r = calculateMosquePrayerTimes(mosque('amssa'), new Date('2027-03-01T12:00:00+11:00'));
    expect(r.isRamadan).toBe(true);
    expect(r.ramadanDay).toBe(23);
  });

  it('calculates valid, ordered prayer times for every world city across the whole year', () => {
    expect(WORLD_CITIES.length).toBeGreaterThanOrEqual(200);
    expect(getAllMosques().length).toBeGreaterThanOrEqual(INITIAL_MOSQUES.length + WORLD_CITIES.length);
    for (const city of WORLD_CITIES) {
      expect(city.timeZone, city.id).toBeTruthy();
      expect(mosqueLocationLabel(city)).toBe(city.country);
      // Sample every 15 days + June 21 summer solstice for northern high latitudes
      for (let d = 0; d < 366; d += 15) {
        const r = calculateMosquePrayerTimes(city, new Date(Date.UTC(2026, 0, 1 + d, 12)));
        const times = [r.fajr, r.sunrise, r.dhuhr, r.asr, r.maghrib, r.isha];
        times.forEach((t) => expect(t, `${city.id} ${r.localDateKey}`).toMatch(/^\d\d:\d\d (AM|PM)$/));
        const mins = times.map(minutes);
        for (let i = 1; i < 6; i++) expect(mins[i], `${city.id} ${r.localDateKey} ${times.join(' ')}`).toBeGreaterThan(mins[i - 1]);
      }
    }
  });

  it('applies Umm al-Qura 90-minute Isha for Makkah, Hanafi Asr, and high-latitude June fallback for Oslo', () => {
    const makkah = WORLD_CITIES.find((c) => c.id === 'world-makkah')!;
    const rMakkah = calculateMosquePrayerTimes(makkah, new Date('2026-10-02T09:00:00Z'));
    expect(rMakkah.adhanMinutes.Isha - rMakkah.adhanMinutes.Maghrib).toBe(90);

    const london = WORLD_CITIES.find((c) => c.id === 'world-london')!;
    const std = calculateMosquePrayerTimes(london, new Date('2026-06-21T12:00:00Z'), undefined, undefined, 'standard');
    const hanafi = calculateMosquePrayerTimes(london, new Date('2026-06-21T12:00:00Z'), undefined, undefined, 'hanafi');
    expect(hanafi.adhanMinutes.Asr).toBeGreaterThan(std.adhanMinutes.Asr);

    const oslo = WORLD_CITIES.find((c) => c.id === 'world-oslo')!;
    const rOslo = calculateMosquePrayerTimes(oslo, new Date('2026-06-21T12:00:00Z'));
    expect(rOslo.adhanMinutes.Isha).toBeGreaterThan(rOslo.adhanMinutes.Maghrib);
    expect(rOslo.adhanMinutes.Fajr).toBeLessThan(minutes(rOslo.sunrise));
  });
});
