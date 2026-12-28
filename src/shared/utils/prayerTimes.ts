import mosquesData from '../data/mosques.json';
import worldCitiesData from '../data/worldCities.json';
import { getHijriDate } from './hijri';
import { getAwqatDay, getAwqatJumuah, IqamaPrayer } from './awqat';
import { getTimetableDay, getTimetableJumuah, getTimetableSite } from './mosqueTimetable';

export type WorldRegion = 'Middle East' | 'Africa' | 'Asia' | 'Europe' | 'Americas' | 'Oceania';
export const WORLD_REGIONS: WorldRegion[] = ['Middle East', 'Africa', 'Asia', 'Europe', 'Americas', 'Oceania'];

export type CalcMethodId = 'MWL' | 'Makkah' | 'ISNA' | 'Egypt' | 'Karachi' | 'Singapore' | 'Turkey';
export type AsrSchool = 'standard' | 'hanafi';

export interface CalcMethodSpec {
  id: CalcMethodId;
  label: string;
  fajrAngle: number;
  ishaAngle?: number;
  /** Fixed minutes after Maghrib (Umm al-Qura: 90 min, 120 min in Ramadan) */
  ishaMinutesAfterMaghrib?: number;
  ishaMinutesRamadan?: number;
}

export const CALC_METHODS: Record<CalcMethodId, CalcMethodSpec> = {
  MWL: { id: 'MWL', label: 'Muslim World League', fajrAngle: 18, ishaAngle: 17 },
  Makkah: { id: 'Makkah', label: 'Umm al-Qura (Makkah)', fajrAngle: 18.5, ishaMinutesAfterMaghrib: 90, ishaMinutesRamadan: 120 },
  ISNA: { id: 'ISNA', label: 'ISNA (North America)', fajrAngle: 15, ishaAngle: 15 },
  Egypt: { id: 'Egypt', label: 'Egyptian General Authority', fajrAngle: 19.5, ishaAngle: 17.5 },
  Karachi: { id: 'Karachi', label: 'Karachi (South Asia)', fajrAngle: 18, ishaAngle: 18 },
  Singapore: { id: 'Singapore', label: 'MUIS / JAKIM (SE Asia)', fajrAngle: 20, ishaAngle: 18 },
  Turkey: { id: 'Turkey', label: 'Diyanet (Turkey)', fajrAngle: 18, ishaAngle: 17 }
};

export const CALC_METHOD_IDS = Object.keys(CALC_METHODS) as CalcMethodId[];

export interface CalcSettings {
  /** 'auto' uses the city's regional calculation method */
  method: 'auto' | CalcMethodId;
  asrSchool: AsrSchool;
  /** Whether calculated world cities display Iqamah times and countdowns (default true) */
  showWorldIqamah: boolean;
  /** Fine-tuning adjustment in minutes (-5..+5) for calculated prayer times */
  minuteOffset: number;
}

const CALC_SETTINGS_KEY = 'daily_hadith_calc_settings_v1';
export const CALC_SETTINGS_EVENT = 'daily-hadith:calc-settings-change';

export function getCalcSettings(): CalcSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(CALC_SETTINGS_KEY) || 'null');
    if (saved) {
      const method = saved.method === 'auto' || saved.method in CALC_METHODS ? saved.method : 'auto';
      const asrSchool: AsrSchool = saved.asrSchool === 'hanafi' ? 'hanafi' : 'standard';
      const showWorldIqamah = saved.showWorldIqamah !== false;
      const rawOffset = Number(saved.minuteOffset);
      const minuteOffset = Number.isFinite(rawOffset) ? Math.max(-5, Math.min(5, Math.round(rawOffset))) : 0;
      return { method, asrSchool, showWorldIqamah, minuteOffset };
    }
  } catch {}
  return { method: 'auto', asrSchool: 'standard', showWorldIqamah: true, minuteOffset: 0 };
}

export function saveCalcSettings(settings: CalcSettings): void {
  try {
    localStorage.setItem(CALC_SETTINGS_KEY, JSON.stringify(settings));
  } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CALC_SETTINGS_EVENT));
}

export interface Mosque {
  id: string;
  name: string;
  nameAr?: string;
  loc: string;
  suburb: string;
  state: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
  link: string;
  iqamaOffsets: Record<string, number>;
  jumuah: string;
  distanceKm?: number;
  isCustom?: boolean;
  /** World city fields (absent on Australian Awqat mosques) */
  country?: string;
  countryAr?: string;
  region?: WorldRegion;
  timeZone?: string;
  calcMethod?: CalcMethodId;
  isWorldCity?: boolean;
}

/** Localized city or mosque display name. */
export function mosqueDisplayName(mosque: Pick<Mosque, 'name' | 'nameAr'>, isArabic = false): string {
  return isArabic && mosque.nameAr ? mosque.nameAr : mosque.name;
}

/** Clean secondary location label: country for world cities, "Suburb, STATE" for Australian mosques. */
export function mosqueLocationLabel(mosque: Pick<Mosque, 'country' | 'countryAr' | 'suburb' | 'state'>, isArabic = false): string {
  if (mosque.country) return isArabic && mosque.countryAr ? mosque.countryAr : mosque.country;
  return `${mosque.suburb}, ${mosque.state}`;
}

export interface PrayerTimesResult {
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
  fajr24: string;
  dhuhr24: string;
  asr24: string;
  maghrib24: string;
  isha24: string;
  suhoorEndTime: string;
  iftarTime: string;
  /** Iqamah time per prayer ("05:00 AM"), when the mosque has one */
  iqama: Partial<Record<IqamaPrayer, string>>;
  /** Iqamah per prayer as minutes after local midnight */
  iqamaMinutes: Partial<Record<IqamaPrayer, number>>;
  /** Adhan per prayer as minutes after local midnight */
  adhanMinutes: Record<IqamaPrayer, number>;
  /** Prayers whose published Iqamah looks out of date: "check with the mosque" */
  iqamaCheck: Partial<Record<IqamaPrayer, true>>;
  /** Jumu'ah times: the mosque's Awqat notice or own timetable, else the app's list */
  jumuah: string;
  /** Friday at the mosque: Dhuhr is Jumu'ah */
  isFriday: boolean;
  /** 'awqat' when the times come from awqat.com.au, 'mosque' from the mosque's own website, 'calculated' otherwise */
  timesSource: 'awqat' | 'mosque' | 'calculated';
  /** Website the times come from, e.g. "Awqat.com.au" or "isv.org.au" (none when calculated) */
  timesSite?: string;
  /** True while the next Suhoor/Iftar belongs to a Ramadan fast (from Maghrib before 1 Ramadan until Iftar on its last day) */
  isRamadan: boolean;
  /** Day of Ramadan (1-30) of the fast the next Suhoor/Iftar belongs to */
  ramadanDay?: number;
  nextFastingEvent: {
    type: 'Suhoor' | 'Iftar';
    time: string;
    remainingFormatted: string;
    remainingSeconds: number;
  };
  nextPrayer: {
    name: 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
    time: string;
    remainingFormatted: string;
    remainingSeconds: number;
    iqamaTime?: string;
  };
  currentPrayer: string;
  /** Current wall-clock time at the mosque, "HH:MM" (24h) */
  localTime24: string;
  /** Current date at the mosque, "YYYY-MM-DD" */
  localDateKey: string;
  qiblaBearing: number;
  mosque: Mosque;
}

export const INITIAL_MOSQUES: Mosque[] = mosquesData as Mosque[];
export const WORLD_CITIES: Mosque[] = worldCitiesData as Mosque[];

const CUSTOM_MOSQUES_KEY = 'daily_hadith_custom_mosques_v1';
const SELECTED_MOSQUE_KEY = 'daily_hadith_selected_mosque_id_v2';

export function getAllMosques(): Mosque[] {
  try {
    const raw = localStorage.getItem(CUSTOM_MOSQUES_KEY);
    const custom: Mosque[] = raw ? JSON.parse(raw) : [];
    return [...custom, ...INITIAL_MOSQUES, ...WORLD_CITIES];
  } catch {
    return [...INITIAL_MOSQUES, ...WORLD_CITIES];
  }
}

export function saveCustomMosque(mosque: Omit<Mosque, 'id'>): Mosque {
  const id = `custom-${Date.now()}`;
  const newMosque: Mosque = {
    ...mosque,
    id,
    isCustom: true,
    link: mosque.link || 'https://www.awqat.com.au/'
  };

  try {
    const raw = localStorage.getItem(CUSTOM_MOSQUES_KEY);
    const custom: Mosque[] = raw ? JSON.parse(raw) : [];
    custom.unshift(newMosque);
    localStorage.setItem(CUSTOM_MOSQUES_KEY, JSON.stringify(custom));
  } catch {}

  saveSelectedMosque(id);
  return newMosque;
}

export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function getMosquesSortedByDistance(userLat: number, userLng: number): Mosque[] {
  const all = getAllMosques();
  return all.map(m => ({
    ...m,
    distanceKm: calculateDistanceKm(userLat, userLng, m.lat, m.lng)
  })).sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
}

const STATE_TIMEZONES: Record<string, string> = {
  NSW: 'Australia/Sydney',
  ACT: 'Australia/Sydney',
  VIC: 'Australia/Melbourne',
  QLD: 'Australia/Brisbane',
  SA: 'Australia/Adelaide',
  WA: 'Australia/Perth',
  TAS: 'Australia/Hobart',
  NT: 'Australia/Darwin'
};

interface ZonedClock {
  year: number;
  month: number;
  day: number;
  hours: number;
  minutes: number;
  seconds: number;
  offsetHours: number;
}

/**
 * Wall-clock time in the mosque's own time zone (falls back to the device
 * time zone for custom mosques outside the known Australian states).
 */
const clockFormatters = new Map<string, Intl.DateTimeFormat>();

function getZonedClock(date: Date, timeZone?: string): ZonedClock {
  if (timeZone) {
    try {
      let formatter = clockFormatters.get(timeZone);
      if (!formatter) {
        formatter = new Intl.DateTimeFormat('en-US', {
          timeZone,
          hourCycle: 'h23',
          year: 'numeric',
          month: 'numeric',
          day: 'numeric',
          hour: 'numeric',
          minute: 'numeric',
          second: 'numeric'
        });
        clockFormatters.set(timeZone, formatter);
      }
      const parts = formatter.formatToParts(date);
      const get = (type: string) => Number(parts.find(p => p.type === type)?.value);
      const clock = {
        year: get('year'),
        month: get('month'),
        day: get('day'),
        hours: get('hour') % 24,
        minutes: get('minute'),
        seconds: get('second')
      };
      const asUtc = Date.UTC(clock.year, clock.month - 1, clock.day, clock.hours, clock.minutes, clock.seconds);
      const offsetMinutes = Math.round((asUtc - date.getTime()) / 60000);
      if (Object.values(clock).every(Number.isFinite)) {
        return { ...clock, offsetHours: offsetMinutes / 60 };
      }
    } catch {}
  }
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hours: date.getHours(),
    minutes: date.getMinutes(),
    seconds: date.getSeconds(),
    offsetHours: -date.getTimezoneOffset() / 60
  };
}

export function calculateQiblaBearing(lat: number, lng: number): number {
  const mLat = 21.422487 * (Math.PI / 180);
  const mLon = 39.826206 * (Math.PI / 180);
  const uLat = lat * (Math.PI / 180);
  const uLon = lng * (Math.PI / 180);

  const y = Math.sin(mLon - uLon);
  const x = Math.cos(uLat) * Math.tan(mLat) - Math.sin(uLat) * Math.cos(mLon - uLon);
  let qibla = Math.atan2(y, x) * (180 / Math.PI);
  return (qibla + 360) % 360;
}

export function calculateMosquePrayerTimes(
  mosque?: Mosque,
  date: Date = new Date(),
  fajrAngle?: number,
  ishaAngle?: number,
  asrSchoolOverride?: AsrSchool
): PrayerTimesResult {
  const currentMosque = mosque || getSelectedMosque();
  const lat = currentMosque.lat;
  const lng = currentMosque.lng;

  const timeZone = currentMosque.timeZone || STATE_TIMEZONES[currentMosque.state?.toUpperCase()];
  const clock = getZonedClock(date, timeZone);
  const tzOffset = clock.offsetHours;

  const calcSettings = getCalcSettings();
  const resolvedMethodId: CalcMethodId =
    calcSettings.method === 'auto' ? (currentMosque.calcMethod ?? 'MWL') : calcSettings.method;
  const methodSpec = CALC_METHODS[resolvedMethodId];
  const effectiveFajrAngle = fajrAngle ?? methodSpec.fajrAngle;
  const effectiveIshaAngle = ishaAngle ?? methodSpec.ishaAngle ?? 18.0;
  const asrShadowFactor = (asrSchoolOverride ?? calcSettings.asrSchool) === 'hanafi' ? 2.0 : 1.0;

  const oneDay = 1000 * 60 * 60 * 24;
  const N = Math.round((Date.UTC(clock.year, clock.month - 1, clock.day) - Date.UTC(clock.year, 0, 0)) / oneDay);

  const M = (357.5291 + 0.98560028 * N) % 360;
  const M_rad = (M * Math.PI) / 180;
  const C = 1.9148 * Math.sin(M_rad) + 0.02 * Math.sin(2 * M_rad) + 0.0003 * Math.sin(3 * M_rad);
  const L = (280.4665 + 0.98564736 * N + C) % 360;
  const L_rad = (L * Math.PI) / 180;

  const sin_dec = Math.sin((23.44 * Math.PI) / 180) * Math.sin(L_rad);
  const dec_rad = Math.asin(sin_dec);

  const y = Math.tan((23.44 * Math.PI) / 360) ** 2;
  const EqT = 4 * ((y * Math.sin(2 * L_rad) - 2 * 0.0167 * Math.sin(M_rad) + 4 * 0.0167 * y * Math.sin(M_rad) * Math.cos(2 * L_rad) - 0.5 * (y ** 2) * Math.sin(4 * L_rad) - 1.25 * (0.0167 ** 2) * Math.sin(2 * M_rad)) * 180) / Math.PI;

  const dhuhr_utc = 12 + (-lng / 15.0) - (EqT / 60.0);
  const dhuhr_val = dhuhr_utc + tzOffset;

  const lat_rad = (lat * Math.PI) / 180;

  const hour_angle = (angle: number, is_sun = false): number | null => {
    const h0 = is_sun ? -0.8333 : -angle;
    const h0_rad = (h0 * Math.PI) / 180;
    const cos_ha = (Math.sin(h0_rad) - Math.sin(lat_rad) * Math.sin(dec_rad)) / (Math.cos(lat_rad) * Math.cos(dec_rad));
    if (cos_ha > 1 || cos_ha < -1) return null;
    return (Math.acos(cos_ha) * 180) / Math.PI / 15.0;
  };

  const ha_sun = hour_angle(0, true) || 6;
  const sunrise_val = Math.max(0.5, dhuhr_val - ha_sun);
  const sunset_val = Math.min(23.5, dhuhr_val + ha_sun);
  // High-latitude fallback (standard 1/7th-of-night rule) keeps northern summer times valid within the day
  const nightSeventh = Math.max(0.5, ((24 - sunset_val) + sunrise_val) / 7);

  const ha_fajr = hour_angle(effectiveFajrAngle);
  const raw_fajr = ha_fajr ? dhuhr_val - ha_fajr : sunrise_val - nightSeventh;
  const fajr_val = raw_fajr < 0.08 ? Math.max(0.08, sunrise_val - nightSeventh) : Math.min(sunrise_val - 0.25, raw_fajr);

  const dayHijri = getHijriDate(new Date(clock.year, clock.month - 1, clock.day));
  let raw_isha: number;
  if (ishaAngle === undefined && methodSpec.ishaMinutesAfterMaghrib !== undefined) {
    const mins = dayHijri.month === 'Ramadan' && methodSpec.ishaMinutesRamadan ? methodSpec.ishaMinutesRamadan : methodSpec.ishaMinutesAfterMaghrib;
    raw_isha = sunset_val + mins / 60;
  } else {
    const ha_isha = hour_angle(effectiveIshaAngle);
    raw_isha = ha_isha ? dhuhr_val + ha_isha : sunset_val + nightSeventh;
  }
  const isha_val = raw_isha > 23.92 ? Math.min(23.92, sunset_val + nightSeventh) : Math.max(sunset_val + 0.25, raw_isha);

  const asr_alt = (Math.atan(1.0 / (asrShadowFactor + Math.tan(Math.abs(lat_rad - dec_rad)))) * 180) / Math.PI;
  const asr_alt_rad = (asr_alt * Math.PI) / 180;
  const cos_ha_asr = (Math.sin(asr_alt_rad) - Math.sin(lat_rad) * Math.sin(dec_rad)) / (Math.cos(lat_rad) * Math.cos(dec_rad));
  const ha_asr = (Math.acos(Math.max(-1, Math.min(1, cos_ha_asr))) * 180) / Math.PI / 15.0;
  const asr_val = dhuhr_val + ha_asr;
  const maghrib_val = sunset_val;

  const formatDecTime = (t: number): { formatted: string; formatted24: string; totalMinutes: number } => {
    let normalized = (t % 24 + 24) % 24;
    const hours = Math.floor(normalized);
    let mins = Math.round((normalized - hours) * 60);
    let finalH = hours;
    if (mins === 60) {
      finalH = (finalH + 1) % 24;
      mins = 0;
    }
    const period = finalH < 12 ? 'AM' : 'PM';
    let h12 = finalH % 12;
    if (h12 === 0) h12 = 12;
    
    const formatted = `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
    const formatted24 = `${String(finalH).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
    
    return { formatted, formatted24, totalMinutes: finalH * 60 + mins };
  };

  // Mosques listed on awqat.com.au use Awqat's own timetable, adjustments and Iqamah;
  // mosques that publish a yearly timetable on their website use that
  const timesSource: PrayerTimesResult['timesSource'] = !timeZone
    ? 'calculated'
    : getAwqatDay(currentMosque.id, clock.year, clock.month, clock.day, timeZone)
      ? 'awqat'
      : getTimetableDay(currentMosque.id, clock.year, clock.month, clock.day, timeZone)
        ? 'mosque'
        : 'calculated';
  const awqatDayFor = (offsetDays: number) => {
    if (!timeZone || timesSource === 'calculated') return null;
    const d = new Date(Date.UTC(clock.year, clock.month - 1, clock.day + offsetDays));
    const get = timesSource === 'awqat' ? getAwqatDay : getTimetableDay;
    return get(currentMosque.id, d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), timeZone);
  };
  const awqat = awqatDayFor(0);
  const offsetHours = calcSettings.minuteOffset / 60;
  const dayTimes = awqat
    ? awqat.times.map((m) => m / 60)
    : [fajr_val, sunrise_val, dhuhr_val, asr_val, maghrib_val, isha_val].map((t) =>
        Math.max(0.05, Math.min(23.95, t + offsetHours))
      );

  const fObj = formatDecTime(dayTimes[0]);
  const sObj = formatDecTime(dayTimes[1]);
  const dObj = formatDecTime(dayTimes[2]);
  const aObj = formatDecTime(dayTimes[3]);
  const mObj = formatDecTime(dayTimes[4]);
  const iObj = formatDecTime(dayTimes[5]);

  // Iqamah: Awqat's times (fixed or minutes after the Adhan), else the app's offsets (can be hidden for world cities)
  const iqamaMinutes = (name: IqamaPrayer, adhan: number): number | undefined => {
    if (awqat) return awqat.iqama[name];
    if (currentMosque.isWorldCity && !calcSettings.showWorldIqamah) return undefined;
    const offset = currentMosque.iqamaOffsets?.[name] ?? ({ Fajr: 20, Dhuhr: 15, Asr: 15, Maghrib: 5, Isha: 10 } as const)[name];
    return adhan + offset;
  };
  const iqamaFor = {
    Fajr: iqamaMinutes('Fajr', fObj.totalMinutes),
    Dhuhr: iqamaMinutes('Dhuhr', dObj.totalMinutes),
    Asr: iqamaMinutes('Asr', aObj.totalMinutes),
    Maghrib: iqamaMinutes('Maghrib', mObj.totalMinutes),
    Isha: iqamaMinutes('Isha', iObj.totalMinutes)
  };
  const iqama: Partial<Record<IqamaPrayer, string>> = {};
  for (const [name, mins] of Object.entries(iqamaFor)) {
    if (mins !== undefined) iqama[name as IqamaPrayer] = formatDecTime(mins / 60).formatted;
  }

  // After Isha the next Fajr is tomorrow's
  const tomorrow = awqatDayFor(1);
  const tomorrowFajr = tomorrow ? formatDecTime(tomorrow.times[0] / 60) : fObj;
  const tomorrowFajrIqama = tomorrow ? tomorrow.iqama.Fajr : iqamaFor.Fajr;

  const currentMinutes = clock.hours * 60 + clock.minutes + clock.seconds / 60;
  type ScheduleEntry = { name: PrayerTimesResult['nextPrayer']['name']; mins: number; time: string; iqama: number | undefined };
  const schedule: ScheduleEntry[] = [
    { name: 'Fajr' as const, mins: fObj.totalMinutes, time: fObj.formatted, iqama: iqamaFor.Fajr },
    { name: 'Sunrise' as const, mins: sObj.totalMinutes, time: sObj.formatted, iqama: undefined },
    { name: 'Dhuhr' as const, mins: dObj.totalMinutes, time: dObj.formatted, iqama: iqamaFor.Dhuhr },
    { name: 'Asr' as const, mins: aObj.totalMinutes, time: aObj.formatted, iqama: iqamaFor.Asr },
    { name: 'Maghrib' as const, mins: mObj.totalMinutes, time: mObj.formatted, iqama: iqamaFor.Maghrib },
    { name: 'Isha' as const, mins: iObj.totalMinutes, time: iObj.formatted, iqama: iqamaFor.Isha }
  ];

  // Wall-clock gaps are off by an hour when the clocks change in between (the
  // night daylight saving starts or ends); measure the real time instead
  const realSeconds = (wallSeconds: number): number => {
    if (!timeZone) return wallSeconds;
    const later = getZonedClock(new Date(date.getTime() + wallSeconds * 1000), timeZone);
    return Math.max(0, wallSeconds - Math.round((later.offsetHours - clock.offsetHours) * 3600));
  };

  let next = schedule.find(p => p.mins > currentMinutes);
  let currentPrayerName = 'Isha';
  let diffSec = 0;

  if (next) {
    diffSec = Math.round((next.mins - currentMinutes) * 60);
    const idx = schedule.indexOf(next);
    currentPrayerName = idx === 0 ? 'Isha' : schedule[idx - 1].name;
  } else {
    next = { ...schedule[0], mins: tomorrowFajr.totalMinutes, time: tomorrowFajr.formatted, iqama: tomorrowFajrIqama };
    diffSec = Math.round((1440 - currentMinutes + next.mins) * 60);
    currentPrayerName = 'Isha';
  }
  diffSec = realSeconds(diffSec);

  const remHours = Math.floor(diffSec / 3600);
  const remMins = Math.floor((diffSec % 3600) / 60);
  const remSecs = diffSec % 60;
  const remainingFormatted = remHours > 0
    ? `${remHours}h ${remMins}m`
    : `${remMins}m ${remSecs}s`;

  // Fasting Iftar & Suhoor logic
  let fastType: 'Suhoor' | 'Iftar' = 'Iftar';
  let fastTime = mObj.formatted;
  let fastDiffSec = 0;

  if (currentMinutes < fObj.totalMinutes) {
    // Before Fajr -> Suhoor ends at Fajr
    fastType = 'Suhoor';
    fastTime = fObj.formatted;
    fastDiffSec = Math.round((fObj.totalMinutes - currentMinutes) * 60);
  } else if (currentMinutes < mObj.totalMinutes) {
    // Fasting during day -> Iftar at Maghrib
    fastType = 'Iftar';
    fastTime = mObj.formatted;
    fastDiffSec = Math.round((mObj.totalMinutes - currentMinutes) * 60);
  } else {
    // Past Maghrib -> Next Suhoor ends at tomorrow's Fajr
    fastType = 'Suhoor';
    fastTime = tomorrowFajr.formatted;
    fastDiffSec = Math.round((1440 - currentMinutes + tomorrowFajr.totalMinutes) * 60);
  }

  // The fast the next Suhoor/Iftar belongs to: tomorrow's once Maghrib has passed, otherwise today's
  const fastDay = new Date(clock.year, clock.month - 1, clock.day + (currentMinutes >= mObj.totalMinutes ? 1 : 0));
  const fastHijri = getHijriDate(fastDay);
  const isRamadan = fastHijri.month === 'Ramadan';

  fastDiffSec = realSeconds(fastDiffSec);
  const fHours = Math.floor(fastDiffSec / 3600);
  const fMins = Math.floor((fastDiffSec % 3600) / 60);
  const fSecs = fastDiffSec % 60;
  const fastRemFormatted = fHours > 0 ? `${fHours}h ${fMins}m` : `${fMins}m ${fSecs}s`;


  const qibla = calculateQiblaBearing(lat, lng);

  return {
    fajr: fObj.formatted,
    sunrise: sObj.formatted,
    dhuhr: dObj.formatted,
    asr: aObj.formatted,
    maghrib: mObj.formatted,
    isha: iObj.formatted,
    fajr24: fObj.formatted24,
    dhuhr24: dObj.formatted24,
    asr24: aObj.formatted24,
    maghrib24: mObj.formatted24,
    isha24: iObj.formatted24,
    suhoorEndTime: fObj.formatted,
    iftarTime: mObj.formatted,
    iqama,
    iqamaMinutes: Object.fromEntries(Object.entries(iqamaFor).filter(([, m]) => m !== undefined)) as Partial<Record<IqamaPrayer, number>>,
    adhanMinutes: { Fajr: fObj.totalMinutes, Dhuhr: dObj.totalMinutes, Asr: aObj.totalMinutes, Maghrib: mObj.totalMinutes, Isha: iObj.totalMinutes },
    iqamaCheck: awqat?.iqamaCheck ?? {},
    jumuah: getMosqueJumuah(currentMosque),
    timesSource: awqat ? timesSource : 'calculated',
    timesSite: !awqat ? undefined : timesSource === 'awqat' ? 'Awqat.com.au' : getTimetableSite(currentMosque.id) ?? undefined,
    isFriday: new Date(Date.UTC(clock.year, clock.month - 1, clock.day)).getUTCDay() === 5,
    isRamadan,
    ramadanDay: isRamadan ? fastHijri.day : undefined,
    nextFastingEvent: {
      type: fastType,
      time: fastTime,
      remainingFormatted: fastRemFormatted,
      remainingSeconds: fastDiffSec
    },
    nextPrayer: {
      name: next.name,
      time: next.time,
      remainingFormatted,
      remainingSeconds: diffSec,
      iqamaTime: next.iqama !== undefined && next.iqama !== next.mins ? formatDecTime(next.iqama / 60).formatted : undefined
    },
    currentPrayer: currentPrayerName,
    localTime24: `${String(clock.hours).padStart(2, '0')}:${String(clock.minutes).padStart(2, '0')}`,
    localDateKey: `${clock.year}-${String(clock.month).padStart(2, '0')}-${String(clock.day).padStart(2, '0')}`,
    qiblaBearing: Math.round(qibla),
    mosque: currentMosque
  };
}

/**
 * The moment (epoch ms) of a wall-clock time at the mosque, `minutes` after midnight on
 * the mosque's day that `date` falls on (also across the night the clocks change).
 */
export function mosqueTimeToEpoch(mosque: Mosque, date: Date, minutes: number): number {
  const timeZone = mosque.timeZone || STATE_TIMEZONES[mosque.state?.toUpperCase()];
  const clock = getZonedClock(date, timeZone);
  const wall = Date.UTC(clock.year, clock.month - 1, clock.day) + Math.round(minutes * 60_000);
  const guess = wall - clock.offsetHours * 3_600_000;
  return wall - getZonedClock(new Date(guess), timeZone).offsetHours * 3_600_000;
}

/** Jumu'ah times: the mosque's Awqat notice or own timetable when they give them, else the app's list. */
export function getMosqueJumuah(mosque: Mosque): string {
  return getAwqatJumuah(mosque.id) ?? getTimetableJumuah(mosque.id) ?? mosque.jumuah;
}

/** Mosques taken out of the app -> the nearest one, for devices that still have them saved */
const REMOVED_MOSQUES: Record<string, string> = {
  erm: 'rca' // Exford Road Musallah, no longer on awqat.com.au -> Rabita Centre, Rockbank
};

export function getSelectedMosque(): Mosque {
  const all = getAllMosques();
  try {
    let savedId = localStorage.getItem(SELECTED_MOSQUE_KEY);
    if (savedId && REMOVED_MOSQUES[savedId]) {
      savedId = REMOVED_MOSQUES[savedId];
      localStorage.setItem(SELECTED_MOSQUE_KEY, savedId);
    }
    if (savedId) {
      const found = all.find(m => m.id === savedId);
      if (found) return found;
    }
  } catch {}
  return all[0] || INITIAL_MOSQUES[0];
}

export const MOSQUE_CHANGE_EVENT = 'daily-hadith:mosque-change';
const PINNED_LOCATIONS_KEY = 'daily_hadith_pinned_locations_v1';
const RECENT_LOCATIONS_KEY = 'daily_hadith_recent_locations_v1';

export function getPinnedLocationIds(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PINNED_LOCATIONS_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function togglePinnedLocation(mosqueId: string): string[] {
  const current = getPinnedLocationIds();
  const next = current.includes(mosqueId)
    ? current.filter((id) => id !== mosqueId)
    : [mosqueId, ...current].slice(0, 12);
  try {
    localStorage.setItem(PINNED_LOCATIONS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function getRecentLocationIds(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_LOCATIONS_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function recordRecentLocation(mosqueId: string): string[] {
  const next = [mosqueId, ...getRecentLocationIds().filter((id) => id !== mosqueId)].slice(0, 6);
  try {
    localStorage.setItem(RECENT_LOCATIONS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

/** Returns a city's current wall-clock time ("2:45 PM") in its own IANA time zone. */
export function formatLocationLocalTime(mosque: Mosque, date: Date = new Date()): string | null {
  const timeZone = mosque.timeZone || STATE_TIMEZONES[mosque.state?.toUpperCase()];
  if (!timeZone) return null;
  const clock = getZonedClock(date, timeZone);
  const period = clock.hours < 12 ? 'AM' : 'PM';
  const h12 = clock.hours % 12 || 12;
  return `${h12}:${String(clock.minutes).padStart(2, '0')} ${period}`;
}

export function saveSelectedMosque(mosqueId: string): void {
  try {
    localStorage.setItem(SELECTED_MOSQUE_KEY, mosqueId);
  } catch {}
  recordRecentLocation(mosqueId);
  window.dispatchEvent(new Event(MOSQUE_CHANGE_EVENT));
}

/**
 * Returns the prayer whose start time matches the mosque's current minute, if any.
 */
export function getDuePrayer(result: PrayerTimesResult): { name: string; time: string } | null {
  const schedule = [
    { name: 'Fajr', time: result.fajr, time24: result.fajr24 },
    { name: 'Dhuhr', time: result.dhuhr, time24: result.dhuhr24 },
    { name: 'Asr', time: result.asr, time24: result.asr24 },
    { name: 'Maghrib', time: result.maghrib, time24: result.maghrib24 },
    { name: 'Isha', time: result.isha, time24: result.isha24 }
  ];
  const due = schedule.find(p => p.time24 === result.localTime24);
  return due ? { name: due.name, time: due.time } : null;
}

/** Strips a leading zero on 12-hour display times ("04:24 AM" -> "4:24 AM") for cleaner visual rhythm. */
export function stripLeadingHourZero(time: string): string {
  return time.replace(/(^|\s)0(\d:\d\d)/g, '$1$2');
}

/**
 * Fraction [0..1] of the interval elapsed from the current prayer's start to the next prayer's
 * start, used for the subtle timeline progress bar on the Next Prayer card.
 */
export function prayerIntervalProgress(result: PrayerTimesResult, minutesNow: number): number {
  const sunriseMatch = result.sunrise.match(/(\d+):(\d+) (AM|PM)/);
  const sunriseMins = sunriseMatch
    ? ((Number(sunriseMatch[1]) % 12) + (sunriseMatch[3] === 'PM' ? 12 : 0)) * 60 + Number(sunriseMatch[2])
    : result.adhanMinutes.Fajr + 90;

  const stops = [
    result.adhanMinutes.Fajr,
    sunriseMins,
    result.adhanMinutes.Dhuhr,
    result.adhanMinutes.Asr,
    result.adhanMinutes.Maghrib,
    result.adhanMinutes.Isha
  ];

  let start = stops[stops.length - 1];
  let end = stops[0] + 1440;
  let cur = minutesNow < stops[0] ? minutesNow + 1440 : minutesNow;

  for (let i = 0; i < stops.length; i++) {
    if (minutesNow < stops[i]) {
      end = stops[i];
      start = i === 0 ? stops[stops.length - 1] - 1440 : stops[i - 1];
      cur = minutesNow;
      break;
    }
  }

  const span = Math.max(1, end - start);
  return Math.max(0, Math.min(1, (cur - start) / span));
}
