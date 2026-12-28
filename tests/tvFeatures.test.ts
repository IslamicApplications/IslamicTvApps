import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { calculateMosquePrayerTimes, formatLocationLocalTime, getPinnedLocationIds, getRecentLocationIds, INITIAL_MOSQUES, mosqueDisplayName, mosqueLocationLabel, prayerIntervalProgress, recordRecentLocation, saveCalcSettings, stripLeadingHourZero, togglePinnedLocation, WORLD_CITIES } from '../src/shared/utils/prayerTimes';
import { getPrayerPhase, quranMayContinue, shouldPlayIqamah } from '../src/shared/components/PrayerPhaseOverlay';
import { getPostPrayerAdhkarPhase, POST_PRAYER_ADHKAR, POST_PRAYER_ADHKAR_MINUTES } from '../src/shared/components/PostPrayerAdhkarOverlay';
import { getIslamicOccasion } from '../src/shared/utils/islamicOccasions';
import { currentAdhkarWindow, EVENING_ADHKAR, MORNING_ADHKAR } from '../src/shared/utils/adhkar';
import { compassAngleDelta } from '../src/shared/components/tv/QiblaCompassDialog';
import { claimIqamahTrigger, DEFAULT_AZAN_SETTINGS, DUA_IDS, DUA_SOURCES, getDuaForSettings, isDuaAfterAzanOn } from '../src/shared/utils/azanAudio';
import { getQuranPosition, resumeStartSeconds, saveQuranPosition, SURAHS } from '../src/shared/utils/quran';
import { importSettingsFromHash } from '../src/tv/importSettings';
import { confirmLeave, isBackKey } from '../src/shared/hooks/useBackHandler';
import { directionScore, keyDirection, mostlyHidden, type Rect } from '../src/tv/useSpatialNavigation';
import { isPhoneScreen, phoneMenuZoom } from '../src/tv/phone';
import { getSavedHadiths, getWallMode, hadithSlideDurationMs, isHadithSaved, saveWallMode, toggleSavedHadith } from '../src/shared/utils/tvSettings';
import { nextVolumeStep } from '../src/shared/components/tv/AzanVoicesDialog';
import { filterMosques } from '../src/shared/components/tv/MosquePickerDialog';
import { filterSurahs, FREQUENT_SURAHS, nextSleepTimer, SURAH_RANGES, surahsInRange } from '../src/shared/components/QuranPlayer';

const amssa = INITIAL_MOSQUES.find((m) => m.id === 'amssa')!;
// Saturday 3 October 2026 at AMSSA: Maghrib Adhan 6:29 pm, Iqamah 6:34 pm
const day = calculateMosquePrayerTimes(amssa, new Date('2026-10-03T12:00:00+10:00'));
const adhan = day.adhanMinutes.Maghrib;
const iqama = day.iqamaMinutes.Maghrib!;

describe('Iqamah countdown and prayer (TV overlay)', () => {
  it('counts down from the Adhan to the Iqamah, then shows the prayer for its length', () => {
    expect(adhan).toBe(18 * 60 + 29);
    expect(iqama).toBe(18 * 60 + 34);
    expect(getPrayerPhase(day, adhan - 0.5)).toBeNull();
    expect(getPrayerPhase(day, adhan + 1)).toMatchObject({ kind: 'countdown', prayer: 'Maghrib', secondsLeft: 240 });
    expect(getPrayerPhase(day, iqama)).toMatchObject({ kind: 'praying', prayer: 'Maghrib' });
    // Maghrib takes 10 minutes after the Iqamah
    expect(getPrayerPhase(day, iqama + 9.9)?.kind).toBe('praying');
    expect(getPrayerPhase(day, iqama + 10)).toBeNull();
  });

  it('skips a prayer it is told to (Dhuhr on Friday is Jumuah)', () => {
    const dhuhr = day.adhanMinutes.Dhuhr;
    expect(getPrayerPhase(day, dhuhr + 1)?.prayer).toBe('Dhuhr');
    expect(getPrayerPhase(day, dhuhr + 1, (p) => p === 'Dhuhr')).toBeNull();
  });
});

describe('Iqamah sound', () => {
  const settings = { ...DEFAULT_AZAN_SETTINGS };
  const at = (minutes: number) => shouldPlayIqamah(getPrayerPhase(day, minutes), day, minutes, settings);

  it('plays in the first minute after the Iqamah time only', () => {
    expect(at(iqama - 0.1)).toBe(false); // still the countdown
    expect(at(iqama)).toBe(true);
    expect(at(iqama + 0.9)).toBe(true);
    // Switched on later in the prayer: stays quiet
    expect(at(iqama + 1.5)).toBe(false);
    expect(at(iqama + 5)).toBe(false);
  });

  it('is silent with Auto-Azan muted or the Iqamah turned off, and on by default', () => {
    const phase = getPrayerPhase(day, iqama);
    expect(shouldPlayIqamah(phase, day, iqama, { ...settings, autoAzanEnabled: false })).toBe(false);
    expect(shouldPlayIqamah(phase, day, iqama, { ...settings, iqamahSound: false })).toBe(false);
    expect(shouldPlayIqamah(phase, day, iqama, { autoAzanEnabled: true })).toBe(true);
    expect(shouldPlayIqamah(null, day, iqama, settings)).toBe(false);
  });

  it('can be turned off for one prayer', () => {
    const phase = getPrayerPhase(day, iqama);
    expect(shouldPlayIqamah(phase, day, iqama, { ...settings, iqamahPrayers: { Maghrib: false } })).toBe(false);
    expect(shouldPlayIqamah(phase, day, iqama, { ...settings, iqamahPrayers: { Isha: false } })).toBe(true);
  });

  it('plays once per prayer', () => {
    expect(claimIqamahTrigger('2026-10-03_Maghrib')).toBe(true);
    expect(claimIqamahTrigger('2026-10-03_Maghrib')).toBe(false);
    expect(claimIqamahTrigger('2026-10-03_Isha')).toBe(true);
  });
});

describe('Quran after the prayer', () => {
  const key = (minutes: number) => {
    const phase = getPrayerPhase(day, minutes);
    return phase ? `${day.localDateKey}-${phase.prayer}` : null;
  };
  const maghrib = `${day.localDateKey}-Maghrib`;

  it('waits through the countdown, the Iqamah and the prayer, then carries on', () => {
    expect(quranMayContinue(maghrib, key(adhan + 1), false)).toBe(false); // countdown
    expect(quranMayContinue(maghrib, key(iqama), true)).toBe(false); // Iqamah playing
    expect(quranMayContinue(maghrib, key(iqama + 5), false)).toBe(false); // praying
    expect(quranMayContinue(maghrib, key(iqama + 10), false)).toBe(true); // prayer over
    expect(quranMayContinue(maghrib, key(iqama + 10), true)).toBe(false); // an Azan is playing
  });

  it('stays paused after an Azan with no Iqamah countdown (Jumuah)', () => {
    expect(quranMayContinue(null, null, false)).toBe(false);
  });
});

describe('Quran: carrying on from where it stopped', () => {
  const timings = [
    { verse: 1, from: 0, to: 6000 },
    { verse: 2, from: 6000, to: 11000 },
    { verse: 3, from: 11000, to: 16000 }
  ];

  beforeEach(() => localStorage.clear());

  it('remembers the position, and forgets it when told', () => {
    expect(getQuranPosition()).toBeNull();
    saveQuranPosition({ surah: 2, reciter: 7, time: 305.8, verse: 21 });
    expect(getQuranPosition()).toEqual({ surah: 2, reciter: 7, time: 305.8, verse: 21 });
    saveQuranPosition(null);
    expect(getQuranPosition()).toBeNull();
  });

  it('ignores a damaged saved position', () => {
    localStorage.setItem('daily_hadith_tv_quran_position', '{"surah":200,"reciter":7,"time":5,"verse":1}');
    expect(getQuranPosition()).toBeNull();
    localStorage.setItem('daily_hadith_tv_quran_position', 'not json');
    expect(getQuranPosition()).toBeNull();
  });

  it('starts at the saved second, at the same verse with another reciter, or at the beginning', () => {
    const saved = { surah: 2, reciter: 7, time: 8.4, verse: 2 };
    expect(resumeStartSeconds(saved, 2, 7, timings)).toBe(8.4);
    expect(resumeStartSeconds(saved, 2, 3, timings)).toBe(6);
    // Another surah, or nothing saved: from the beginning
    expect(resumeStartSeconds(saved, 3, 7, timings)).toBe(0);
    expect(resumeStartSeconds(null, 2, 7, timings)).toBe(0);
    // Verse not in the timings: the beginning
    expect(resumeStartSeconds({ ...saved, verse: 9 }, 2, 3, timings)).toBe(0);
  });
});

describe('Settings moved over from the old address (#import=…)', () => {
  const hashOf = (settings: unknown) => '#import=' + Buffer.from(JSON.stringify(settings)).toString('base64url');

  it("imports the app's own settings, including Arabic text", () => {
    const stored = new Map<string, string>();
    const storage = { setItem: (k: string, v: string) => void stored.set(k, v) };
    const count = importSettingsFromHash(
      hashOf({
        daily_hadith_selected_mosque_id_v2: 'isv',
        daily_hadith_theme: 'emerald',
        daily_hadith_custom_mosques_v1: '[{"name":"مسجد"}]',
        other_site_key: 'x',
        daily_hadith_bad: 5
      }),
      storage
    );
    expect(count).toBe(3);
    expect(stored.get('daily_hadith_selected_mosque_id_v2')).toBe('isv');
    expect(stored.get('daily_hadith_custom_mosques_v1')).toBe('[{"name":"مسجد"}]');
    expect(stored.has('other_site_key')).toBe(false);
    expect(stored.has('daily_hadith_bad')).toBe(false);
  });

  it('does nothing without settings or with a damaged link', () => {
    const storage = { setItem: () => { throw new Error('should not write'); } };
    expect(importSettingsFromHash('', storage)).toBe(0);
    expect(importSettingsFromHash('#other', storage)).toBe(0);
    expect(importSettingsFromHash('#import=%%%', storage)).toBe(0);
  });
});

describe("Du'a after the Azan recitation", () => {
  it('is Masjid al-Haram unless another is chosen, and falls back from an unknown one', () => {
    expect(DUA_IDS[0]).toBe('makkah');
    expect(getDuaForSettings(DEFAULT_AZAN_SETTINGS)).toBe('makkah');
    expect(getDuaForSettings({ ...DEFAULT_AZAN_SETTINGS, selectedDua: 'removed' as any })).toBe('makkah');
    expect(getDuaForSettings({ ...DEFAULT_AZAN_SETTINGS, selectedDua: 'alafasy' })).toBe('alafasy');
  });

  it('plays after the Azan unless turned off', () => {
    expect(isDuaAfterAzanOn(DEFAULT_AZAN_SETTINGS)).toBe(true);
    expect(isDuaAfterAzanOn({ duaAfterAzan: true })).toBe(true);
    expect(isDuaAfterAzanOn({ duaAfterAzan: false })).toBe(false);
  });

  it('has a recording in public/audio for every recitation', () => {
    for (const id of DUA_IDS) {
      const file = DUA_SOURCES[id].url.split('/').pop()!;
      expect(existsSync(`public/audio/${file}`), file).toBe(true);
    }
  });
});

describe('Back on the prayer times (Android app)', () => {
  it('leaves only on a second press within 3 seconds', () => {
    const t = 1_000_000;
    expect(confirmLeave(t)).toBe(false); // shows "Press Back again to leave"
    expect(confirmLeave(t + 2000)).toBe(true);
    expect(confirmLeave(t + 10_000)).toBe(false); // a new first press
    expect(confirmLeave(t + 14_000)).toBe(false); // too late: the note shows again
    expect(confirmLeave(t + 15_000)).toBe(true);
  });
});

describe('Remote control navigation', () => {
  const rect = (left: number, top: number, width: number, height: number): Rect =>
    ({ left, top, width, height, right: left + width, bottom: top + height });

  it('goes up to a wide button right above, not to a small one further up (Quran dialog)', () => {
    // Positions measured in the Quran dialog: Al-Fatihah, the "next surah" toggle above it
    // (centre well to the right) and the small "Previous reciter" arrow above that
    const fatihah = rect(281, 335, 161, 60);
    const toggle = rect(276, 255, 279, 57);
    const previousReciter = rect(337, 185, 46, 46);
    expect(directionScore(fatihah, toggle, 'up')!).toBeLessThan(directionScore(fatihah, previousReciter, 'up')!);
  });

  it('prefers the same column in a grid, then the same row', () => {
    const from = rect(100, 100, 160, 60);
    const below = rect(100, 170, 160, 60);
    const belowRight = rect(270, 170, 160, 60);
    expect(directionScore(from, below, 'down')!).toBeLessThan(directionScore(from, belowRight, 'down')!);
    expect(directionScore(from, belowRight, 'right')).not.toBeNull();
    expect(directionScore(from, below, 'right')).toBeNull();
    expect(directionScore(from, below, 'up')).toBeNull();
  });

  it('goes along the row past a greyed-out button rather than down into the list', () => {
    // Quran dialog: "Stop after this surah", the greyed English button (skipped), "Continue…",
    // and Al-Baqarah in the surah grid just below
    const stop = rect(230, 262, 225, 57);
    const continueButton = rect(933, 262, 312, 57);
    const baqarah = rect(405, 342, 161, 60);
    expect(directionScore(stop, continueButton, 'right')!).toBeLessThan(directionScore(stop, baqarah, 'right')!);
  });

  it('reaches reciters cut by a few pixels at the end of the row, not ones mostly scrolled away', () => {
    // Measured on the Android TV emulator with the row scrolled to its end: the reciter row
    // shows 206–796, the two Somali buttons are cut by 16 and 5 px, Oromo mostly hidden
    const row = rect(206, 140, 590, 70);
    expect(mostlyHidden(rect(190, 148, 264, 54), row)).toBe(false);
    expect(mostlyHidden(rect(460, 148, 341, 54), row)).toBe(false);
    expect(mostlyHidden(rect(-27, 148, 211, 54), row)).toBe(true);
    // A grid row half under the buttons above the surah list
    expect(mostlyHidden(rect(100, 300, 160, 60), rect(80, 340, 700, 400))).toBe(true);
  });

  it('understands the arrows and Back of different TV remotes', () => {
    expect(keyDirection({ key: 'ArrowUp', keyCode: 38 })).toBe('up');
    expect(keyDirection({ key: 'Left', keyCode: 0 })).toBe('left');
    expect(keyDirection({ key: 'Unidentified', keyCode: 40 })).toBe('down');
    expect(keyDirection({ key: 'Enter', keyCode: 13 })).toBeUndefined();
    expect(isBackKey({ key: 'GoBack', keyCode: 4 })).toBe(true);
    expect(isBackKey({ key: 'Unidentified', keyCode: 461 })).toBe(true); // LG webOS
    expect(isBackKey({ key: 'XF86Back', keyCode: 10009 })).toBe(true); // Samsung Tizen
    expect(isBackKey({ key: 'Enter', keyCode: 13 })).toBe(false);
  });
});

describe('Phone layout', () => {
  it('is used on a phone, not on a TV, tablet or computer', () => {
    expect(isPhoneScreen(393, 852, true)).toBe(true); // iPhone, portrait
    expect(isPhoneScreen(852, 393, true)).toBe(true); // and landscape
    expect(isPhoneScreen(960, 540, false)).toBe(false); // TV (no touch screen)
    expect(isPhoneScreen(1920, 1080, false)).toBe(false);
    expect(isPhoneScreen(820, 1180, true)).toBe(false); // iPad
    expect(isPhoneScreen(400, 800, false)).toBe(false); // a narrow desktop window
  });

  it('zooms the TV-sized menus to the phone, never beyond their own size', () => {
    expect(phoneMenuZoom(393)).toBeCloseTo(0.546);
    expect(phoneMenuZoom(852)).toBe(1); // a phone held sideways: no need to shrink
  });
});

describe('TV UX helpers', () => {
  it('gives longer Hadiths 50% more reading time and returns 0 when paused', () => {
    expect(hadithSlideDurationMs(0, 80)).toBe(0);
    expect(hadithSlideDurationMs(25, 30)).toBe(25_000);
    expect(hadithSlideDurationMs(25, 45)).toBe(25_000);
    expect(hadithSlideDurationMs(25, 60)).toBe(37_500);
  });

  it('cycles Azan volume steps cleanly', () => {
    expect(nextVolumeStep(0.5)).toBe(0.75);
    expect(nextVolumeStep(0.75)).toBe(0.95);
    expect(nextVolumeStep(0.95)).toBe(1.0);
    expect(nextVolumeStep(1.0)).toBe(0.5);
  });

  it('filters mosques by name, suburb, area or state', () => {
    expect(filterMosques(INITIAL_MOSQUES, '').length).toBe(INITIAL_MOSQUES.length);
    const preston = filterMosques(INITIAL_MOSQUES, 'preston');
    expect(preston.some((m) => m.id === 'isv')).toBe(true);
    expect(filterMosques(INITIAL_MOSQUES, 'zzzz-no-match')).toEqual([]);
  });

  it('provides valid frequent surahs and complete surah range slices', () => {
    expect(FREQUENT_SURAHS.every((n) => n >= 1 && n <= 114)).toBe(true);
    expect(surahsInRange('all')).toHaveLength(114);
    const totalSubRanges = SURAH_RANGES.filter((r) => r.id !== 'all').reduce((sum, r) => sum + surahsInRange(r.id).length, 0);
    expect(totalSubRanges).toBe(114);
  });

  it('strips leading zeros from 12-hour display times and computes prayer interval progress', () => {
    expect(stripLeadingHourZero('04:24 AM')).toBe('4:24 AM');
    expect(stripLeadingHourZero('12:05 PM')).toBe('12:05 PM');
    expect(stripLeadingHourZero('01:30 PM & 02:15 PM')).toBe('1:30 PM & 2:15 PM');

    const midpoint = (day.adhanMinutes.Dhuhr + day.adhanMinutes.Asr) / 2;
    expect(prayerIntervalProgress(day, midpoint)).toBeCloseTo(0.5, 2);
    expect(prayerIntervalProgress(day, day.adhanMinutes.Asr)).toBeCloseTo(0, 2);
    // Late night after Isha stays within [0, 1]
    const lateNight = prayerIntervalProgress(day, day.adhanMinutes.Isha + 60);
    expect(lateNight).toBeGreaterThan(0);
    expect(lateNight).toBeLessThan(1);
    // Iqamah countdown phase exposes totalSeconds for the circular progress ring
    expect(getPrayerPhase(day, adhan + 1)).toMatchObject({ kind: 'countdown', totalSeconds: (iqama - adhan) * 60 });
  });

  it('shows Post-Prayer Adhkar for 4 minutes right after the prayer phase ends', () => {
    expect(POST_PRAYER_ADHKAR.length).toBeGreaterThanOrEqual(5);
    // Maghrib takes 10 min after Iqamah -> Adhkar window is [iqama + 10, iqama + 14)
    expect(getPostPrayerAdhkarPhase(day, iqama + 9.5, true)).toBeNull();
    expect(getPostPrayerAdhkarPhase(day, iqama + 10, true)).toMatchObject({ prayer: 'Maghrib' });
    expect(getPostPrayerAdhkarPhase(day, iqama + 10 + POST_PRAYER_ADHKAR_MINUTES - 0.1, true)).toMatchObject({ prayer: 'Maghrib' });
    expect(getPostPrayerAdhkarPhase(day, iqama + 10 + POST_PRAYER_ADHKAR_MINUTES, true)).toBeNull();
    expect(getPostPrayerAdhkarPhase(day, iqama + 10.5, false)).toBeNull();
  });

  it('detects Islamic occasions and Sunnah fasting days cleanly', () => {
    expect(getIslamicOccasion({ day: 1, month: 'Shawwal' }, 2)?.id).toBe('eid-fitr');
    expect(getIslamicOccasion({ day: 9, month: 'Dhuʻl-Hijjah' }, 5)?.id).toBe('arafah');
    expect(getIslamicOccasion({ day: 10, month: 'Dhuʻl-Hijjah' }, 6)?.id).toBe('eid-adha');
    expect(getIslamicOccasion({ day: 10, month: 'Muharram' }, 3)?.id).toBe('ashura');
    expect(getIslamicOccasion({ day: 27, month: 'Ramadan' }, 5)?.label).toBe('The last ten nights: seek Laylat al-Qadr');
    expect(getIslamicOccasion({ day: 14, month: 'Rajab' }, 2)?.id).toBe('white-days');
    expect(getIslamicOccasion({ day: 12, month: 'Dhuʻl-Hijjah' }, 1)).toBeNull(); // Days of Tashreeq
    expect(getIslamicOccasion({ day: 5, month: 'Safar' }, 1)?.id).toBe('sunnah-fast');
  });

  it('supports Arabic world-city labels, Arabic search, world Iqamah toggle, and minute offset', () => {
    const cairo = WORLD_CITIES.find((c) => c.id === 'world-cairo')!;
    expect(mosqueDisplayName(cairo, true)).toBe('القاهرة');
    expect(mosqueLocationLabel(cairo, true)).toBe('مصر');
    expect(filterMosques(WORLD_CITIES, 'القاهرة').some((c) => c.id === 'world-cairo')).toBe(true);

    saveCalcSettings({ method: 'auto', asrSchool: 'standard', showWorldIqamah: false, minuteOffset: 0 });
    const noIqama = calculateMosquePrayerTimes(cairo, new Date('2026-10-02T12:00:00Z'));
    expect(noIqama.iqama.Fajr).toBeUndefined();

    saveCalcSettings({ method: 'auto', asrSchool: 'standard', showWorldIqamah: true, minuteOffset: 2 });
    const shifted = calculateMosquePrayerTimes(cairo, new Date('2026-10-02T12:00:00Z'));
    expect(shifted.adhanMinutes.Dhuhr - noIqama.adhanMinutes.Dhuhr).toBe(2);
    saveCalcSettings({ method: 'auto', asrSchool: 'standard', showWorldIqamah: true, minuteOffset: 0 });
  });

  it('computes shortest Qibla compass angle delta and Morning/Evening Adhkar windows', () => {
    expect(compassAngleDelta(278, 278)).toBe(0);
    expect(compassAngleDelta(10, 350)).toBe(20);
    expect(compassAngleDelta(350, 10)).toBe(-20);

    expect(MORNING_ADHKAR.length).toBeGreaterThanOrEqual(8);
    expect(EVENING_ADHKAR.length).toBeGreaterThanOrEqual(8);
    expect(currentAdhkarWindow(day, day.adhanMinutes.Fajr + 30)).toBe('morning');
    expect(currentAdhkarWindow(day, day.adhanMinutes.Dhuhr + 30)).toBeNull();
    expect(currentAdhkarWindow(day, day.adhanMinutes.Asr + 30)).toBe('evening');
    expect(currentAdhkarWindow(day, day.adhanMinutes.Isha + 30)).toBeNull();
  });

  it('persists pinned/recent locations and formats world city local times', () => {
    localStorage.clear();
    expect(getPinnedLocationIds()).toEqual([]);
    togglePinnedLocation('world-makkah');
    togglePinnedLocation('world-london');
    expect(getPinnedLocationIds()).toEqual(['world-london', 'world-makkah']);
    togglePinnedLocation('world-makkah');
    expect(getPinnedLocationIds()).toEqual(['world-london']);

    recordRecentLocation('world-cairo');
    recordRecentLocation('world-tokyo');
    expect(getRecentLocationIds()).toEqual(['world-tokyo', 'world-cairo']);

    const tokyo = WORLD_CITIES.find((c) => c.id === 'world-tokyo')!;
    expect(formatLocationLocalTime(tokyo, new Date('2026-10-02T03:05:00Z'))).toBe('12:05 PM');
  });

  it('cycles Quran sleep timer, filters surahs in English/Arabic, and persists wall mode & saved Hadiths', () => {
    expect(nextSleepTimer(0)).toBe(15);
    expect(nextSleepTimer(15)).toBe(30);
    expect(nextSleepTimer(30)).toBe(60);
    expect(nextSleepTimer(60)).toBe('surah');
    expect(nextSleepTimer('surah')).toBe(0);

    expect(filterSurahs(SURAHS, '18')[0]?.n).toBe(18);
    expect(filterSurahs(SURAHS, 'kahf').some((s) => s.n === 18)).toBe(true);
    expect(filterSurahs(SURAHS, 'الكهف').some((s) => s.n === 18)).toBe(true);
    expect(filterSurahs(SURAHS, 'zzzz-none')).toEqual([]);

    localStorage.clear();
    expect(getWallMode()).toBe(false);
    saveWallMode(true);
    expect(getWallMode()).toBe(true);
    saveWallMode(false);
    expect(getWallMode()).toBe(false);

    const sampleHadith = {
      id: 'bukhari-1',
      collection: 'Sahih al-Bukhari',
      volume: 1,
      bookNumber: 1,
      bookName: 'Revelation',
      hadithNumber: '1',
      narrator: 'Narrated Umar bin Al-Khattab:',
      reference: 'Bukhari 1',
      text: 'Actions are judged by intentions.',
      excerpt: 'Actions are judged by intentions.',
      wordCount: 5,
      isLong: false,
      startPage: 1,
      endPage: 1,
      sourceUrl: 'https://sunnah.com/bukhari:1',
      pdfPage: 1
    };
    expect(isHadithSaved('bukhari-1')).toBe(false);
    toggleSavedHadith(sampleHadith);
    expect(isHadithSaved('bukhari-1')).toBe(true);
    expect(getSavedHadiths()).toHaveLength(1);
    toggleSavedHadith(sampleHadith);
    expect(isHadithSaved('bukhari-1')).toBe(false);
  });
});
