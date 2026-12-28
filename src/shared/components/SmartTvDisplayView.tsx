import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Hadith } from '../types/hadith';
import dailyPoolData from '../data/daily_pool.json';
import { loadArabicText, loadDailyHadithOrBundled, loadRandomHadith, loadRandomTopicHadith, loadTopics, HadithTopic, describeHadith } from '../utils/hadithLibrary';
import { GradeBadge } from './GradeBadge';
import { PrayerPhaseOverlay, getPrayerPhase, quranMayContinue, shouldPlayIqamah } from './PrayerPhaseOverlay';
import { PostPrayerAdhkarOverlay, getPostPrayerAdhkarPhase } from './PostPrayerAdhkarOverlay';
import { QuranDialog, QuranNowPlaying, useQuranPlayer } from './QuranPlayer';
import { AzanVoicesDialog } from './tv/AzanVoicesDialog';
import { MosquePickerDialog } from './tv/MosquePickerDialog';
import { MonthlyTimetableDialog } from './tv/MonthlyTimetableDialog';
import { RemoteHelpDialog } from './tv/RemoteHelpDialog';
import { QiblaCompassDialog } from './tv/QiblaCompassDialog';
import { SunPathDialog } from './tv/SunPathDialog';
import { SunPathSlide } from './tv/SunPathView';
import { AnnouncementsDialog } from './tv/AnnouncementsDialog';
import { AnnouncementStrip } from './tv/AnnouncementStrip';
import { AdhkarDialog } from './tv/AdhkarDialog';
import { TopicDialog } from './tv/TopicDialog';
import { LanguageDialog } from './tv/LanguageDialog';
import { PhoneDisplayView, PrayerCardItem } from './tv/PhoneDisplayView';
import { getHadithLanguage, useDisplayedHadith, useHadithLanguage, useUiLanguage, setUiLanguage } from '../hooks/useHadithLanguage';
import { useMosquePrayerClock } from '../hooks/useMosquePrayerClock';
import { useAnnouncements } from '../hooks/useAnnouncements';
import { useSyncNote } from '../hooks/useSyncNote';
import { useI18n } from '../i18n';
import { getHijriDate } from '../utils/hijri';
import { getIslamicOccasion } from '../utils/islamicOccasions';
import { currentAdhkarWindow } from '../utils/adhkar';
import { Mosque, mosqueDisplayName, mosqueLocationLabel, prayerIntervalProgress, saveSelectedMosque, stripLeadingHourZero } from '../utils/prayerTimes';
import { PrayerIcon } from './PrayerIcon';
import {
  getAzanSettings,
  saveAzanSettings,
  AzanSettings,
  MUEZZIN_SOURCES,
  getAzanPlayCount,
  isAzanPlaying,
  isPostPrayerAdhkarOn,
  playIqamah,
  claimIqamahTrigger
} from '../utils/azanAudio';
import {
  SlideSeconds,
  getSlideSeconds,
  saveSlideSeconds,
  nextSlideSeconds,
  hadithSlideDurationMs,
  BrightnessLevel,
  getTvBrightness,
  saveTvBrightness,
  nextTvBrightness,
  getTvTopic,
  saveTvTopic,
  getWallMode,
  saveWallMode,
  getSunSlide,
  saveSunSlide,
  isSunSlideTurn,
  SAVED_TOPIC_ID,
  getSavedHadiths,
  toggleSavedHadith,
  shareOrCopyText
} from '../utils/tvSettings';
import { IslamicPattern, IslamicCornerOrnament } from './IslamicPattern';
import { RamadanAccent } from './RamadanAccent';
import { useReloadOnUpdate } from '../hooks/useReloadOnUpdate';
import { IN_ANDROID_APP } from '../utils/androidApp';
import { azanBridge, azanWakeStep, upcomingAzanAlarms } from '../utils/azanWake';
import { handleBack, isBackKey } from '../hooks/useBackHandler';
import { THEMES, nextTheme, useAppTheme } from '../theme';
import { AppLogo } from './AppLogo';
import {
  Maximize,
  Minimize,
  Volume2,
  VolumeX,
  Calendar,
  Compass,
  Building2,
  ChevronLeft,
  ChevronRight,
  BookOpenText,
  Utensils,
  Sun,
  BookOpen,
  MapPin,
  Music,
  Pause,
  Timer,
  SunDim,
  Languages,
  Palette,
  CircleHelp,
  Bookmark,
  Share2,
  Check,
  Clock,
  Sparkles,
  Orbit,
  Megaphone,
  CloudAlert
} from 'lucide-react';

interface SmartTvDisplayViewProps {
  onClose?: () => void;
  /** On a phone: renders the native responsive phone layout instead of the 1920×1080 TV canvas. */
  phoneMenuZoom?: number;
}

// Offline fallback when the sunnah.com library can't be downloaded
const pool = dailyPoolData as Hadith[];

const CROSS_REFERENCE = /^[\s(\["]*(as above|see (the )?(previous|above|next) hadith|see hadith)/i;

/**
 * With Arabic Hadiths, downloads the Arabic before the slide changes, so the new
 * Hadith appears straight in Arabic instead of English first. False if it has none.
 */
async function prepareHadith(h: Hadith): Promise<boolean> {
  if (getHadithLanguage() !== 'ar') return true;
  return !!(await loadArabicText(h).catch(() => null));
}

/** A random Hadith from the whole sunnah.com library (or from Saved Hadiths when SAVED_TOPIC_ID is chosen). */
async function pickRandomHadith(topic: string | null, currentId?: string): Promise<Hadith> {
  if (topic === SAVED_TOPIC_ID) {
    const saved = getSavedHadiths();
    if (saved.length > 0) {
      const others = saved.length > 1 && currentId ? saved.filter((h) => h.id !== currentId) : saved;
      const chosen = others[Math.floor(Math.random() * others.length)] ?? saved[0];
      await prepareHadith(chosen);
      return chosen;
    }
  }
  let fallback: Hadith | null = null;
  try {
    for (let i = 0; i < 6; i++) {
      const h = topic && topic !== SAVED_TOPIC_ID ? await loadRandomTopicHadith(topic) : await loadRandomHadith();
      if (h.text.length < 80 && CROSS_REFERENCE.test(h.text)) continue;
      if (await prepareHadith(h)) return h;
      fallback ??= h;
    }
  } catch {}
  if (fallback) return fallback;
  return pool[Math.floor(Math.random() * pool.length)];
}

export const SmartTvDisplayView: React.FC<SmartTvDisplayViewProps> = ({ onClose, phoneMenuZoom }) => {
  const phone = phoneMenuZoom !== undefined;
  const i18n = useI18n();
  const { t } = i18n;

  // Shared 1-second prayer clock (shared with AutoAzanHost and theme resolver)
  const {
    now: clockDate,
    mosque: selectedMosque,
    prayerData,
    timeStr: currentTimeStr,
    period: currentPeriod,
    secondsStr: currentSecondsStr,
    hijriStr: currentHijriStr,
    mosqueDay
  } = useMosquePrayerClock();

  const [azanSettings, setAzanSettings] = useState<AzanSettings>(getAzanSettings);
  const [dismissedPhase, setDismissedPhase] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // Starts on the Hadith of the Day, then shows random Hadiths from all of sunnah.com
  const [activeHadith, setActiveHadith] = useState<Hadith | null>(null);
  const [isDailyHadith, setIsDailyHadith] = useState(true);
  const [showExcerpt, setShowExcerpt] = useState(false);
  const shownHadithsRef = useRef<{ hadith: Hadith; isDaily: boolean }[]>([]);
  const [slideSeconds, setSlideSeconds] = useState<SlideSeconds>(getSlideSeconds);
  const [brightness, setBrightness] = useState<BrightnessLevel>(getTvBrightness);
  // Shows the label of whichever footer button currently has D-pad/keyboard focus
  const [focusedFooterLabel, setFocusedFooterLabel] = useState<string | null>(null);

  // 'Auto': dim from an hour after Isha until 30 minutes before Fajr
  const effectiveBrightness = (() => {
    if (brightness !== 'auto') return brightness;
    const [h, m] = prayerData.localTime24.split(':').map(Number);
    const now = h * 60 + m;
    const night = now >= prayerData.adhanMinutes.Isha + 60 || now < prayerData.adhanMinutes.Fajr - 30;
    return night ? 25 : 100;
  })();

  // Shared app theme; time-based ones follow the shared prayerData without a duplicate timer
  const appTheme = useAppTheme(prayerData);
  const themeLabel = t(THEMES.find((x) => x.id === appTheme.theme)!.label);
  const [driftOffset, setDriftOffset] = useState({ x: 0, y: 0 });
  const [openDialog, setOpenDialog] = useState<'mosque' | 'azan' | 'topic' | 'language' | 'quran' | 'timetable' | 'help' | 'qibla' | 'adhkar' | 'sunpath' | 'announcements' | null>(null);
  const [dismissedAdhkar, setDismissedAdhkar] = useState<string | null>(null);
  const [wallMode, setWallMode] = useState<boolean>(getWallMode);
  const [savedHadiths, setSavedHadiths] = useState<Hadith[]>(getSavedHadiths);
  // The 3D sun path takes a turn between the Hadiths
  const [sunSlide, setSunSlide] = useState(false);
  const [sunSlideOn, setSunSlideOn] = useState(getSunSlide);
  const [sharedKind, setSharedKind] = useState<'hadith' | 'schedule' | null>(null);

  // Screen and Hadith languages, chosen separately on the TV
  const uiLanguage = useUiLanguage();
  const [hadithLanguage, setHadithLanguage] = useHadithLanguage();

  // Slides from one topic (or the whole library)
  const [topic, setTopic] = useState<string | null>(getTvTopic);
  const topicRef = useRef(topic);
  topicRef.current = topic;
  const [topics, setTopics] = useState<HadithTopic[]>([]);
  useEffect(() => {
    loadTopics().then(setTopics).catch(() => {});
  }, []);

  // Quran recitation: replaces the Hadith slides while it plays
  const quran = useQuranPlayer();
  const quranRef = useRef(quran);
  quranRef.current = quran;

  // Iqamah countdown / prayer in progress at this moment (Friday Dhuhr is Jumu'ah)
  const minutesNowWithSec = (() => {
    const [h, m] = prayerData.localTime24.split(':').map(Number);
    return h * 60 + m + clockDate.getSeconds() / 60;
  })();
  const isFridayAtMosque = mosqueDay.getDay() === 5;
  const skipJumuah = (p: string) => isFridayAtMosque && p === 'Dhuhr';
  const prayerPhase = getPrayerPhase(prayerData, minutesNowWithSec, skipJumuah);
  const adhkarPhase = prayerPhase
    ? null
    : getPostPrayerAdhkarPhase(prayerData, minutesNowWithSec, isPostPrayerAdhkarOn(azanSettings), skipJumuah);
  const adhkarWindow = currentAdhkarWindow(prayerData, minutesNowWithSec);
  const occasion = useMemo(
    () => getIslamicOccasion(getHijriDate(mosqueDay), mosqueDay.getDay()),
    [prayerData.localDateKey, currentHijriStr]
  );

  const announcements = useAnnouncements(prayerData.localDateKey);
  // With an announcement up, the rest of the TV screen closes ranks to make room for it
  const compact = announcements.length > 0;
  const syncNote = useSyncNote(prayerData.localDateKey);
  const timesNote =
    !syncNote || prayerData.timesSource === 'calculated'
      ? null
      : syncNote.kind === 'reload'
        ? t('New times: reload the page')
        : t('Times last updated {date}', {
            date: i18n.date(new Date(`${syncNote.checked}T12:00:00`), { day: 'numeric', month: 'short' })
          });

  // The Quran pauses once for each Adhan and prayer; pressing Play again carries on
  const quranPausedForRef = useRef<string | null>(null);
  // The prayer ("date-prayer") the paused Quran waits for, to carry on once it's over
  const quranWaitingForRef = useRef<string | null>(null);
  const prayerPhaseKey = prayerPhase ? `${prayerData.localDateKey}-${prayerPhase.prayer}` : null;

  useEffect(() => {
    if (!quran.playing) return;
    const reason = prayerPhaseKey ?? (isAzanPlaying() ? `azan-${getAzanPlayCount()}` : null);
    if (reason && reason !== quranPausedForRef.current) {
      quranPausedForRef.current = reason;
      quranWaitingForRef.current = prayerPhaseKey;
      quran.pauseForPrayer();
    }
  }, [clockDate, quran.playing]);

  // After the Iqamah and the prayer: the Quran carries on from where it stopped
  useEffect(() => {
    if (!quran.pausedForPrayer || !quranMayContinue(quranWaitingForRef.current, prayerPhaseKey, isAzanPlaying())) return;
    quranWaitingForRef.current = null;
    quran.continueAfterPrayer();
  }, [clockDate, quran.pausedForPrayer]);

  // In the Android app, a newer deployed version loads by itself at a quiet moment
  useReloadOnUpdate(IN_ANDROID_APP, !prayerPhase && !isAzanPlaying() && !quran.active && !openDialog);

  // Android TV app, "Open for the Azan": the app keeps an alarm for the next Azan
  const bridge = phone ? null : azanBridge();
  const azanAlarmsJson = useMemo(
    () => (bridge ? JSON.stringify(upcomingAzanAlarms(prayerData.mosque, azanSettings)) : ''),
    [!!bridge, prayerData.mosque, azanSettings, prayerData.localDateKey, prayerData.nextPrayer.name, prayerData.nextPrayer.time]
  );
  useEffect(() => {
    try {
      bridge?.setAlarms(azanAlarmsJson);
    } catch {}
  }, [azanAlarmsJson]);

  // Opened by that alarm: once the Azan, Iqamah and prayer are over, back to what was on
  const azanWakeSeenRef = useRef(false);
  useEffect(() => {
    if (!bridge) return;
    try {
      azanWakeStep(bridge, prayerPhase !== null || isAzanPlaying(), clockDate.getTime(), azanWakeSeenRef);
    } catch {}
  }, [clockDate]);

  // When the Iqamah countdown ends, the Iqamah plays once (live only)
  useEffect(() => {
    const [h, m] = prayerData.localTime24.split(':').map(Number);
    if (!prayerPhase || !shouldPlayIqamah(prayerPhase, prayerData, h * 60 + m + clockDate.getSeconds() / 60, azanSettings)) return;
    if (!claimIqamahTrigger(`${prayerData.localDateKey}_${prayerPhase.prayer}`)) return;
    if (quranRef.current.playing) quranWaitingForRef.current = prayerPhaseKey;
    quranRef.current.pauseForPrayer();
    playIqamah();
  }, [clockDate]);

  const hadithBoxRef = useRef<HTMLDivElement>(null);
  const hadithContentRef = useRef<HTMLDivElement>(null);
  const hadithTextRef = useRef<HTMLQuoteElement>(null);
  const hadithNarratorRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const wakeLockRef = useRef<any>(null);

  // Request Wake Lock so TV screen never dims or turns off
  useEffect(() => {
    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator) {
          wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
        }
      } catch (err) {
        console.warn('Wake Lock request failed:', err);
      }
    };
    requestWakeLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') requestWakeLock();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
      }
    };
  }, []);

  // OLED Burn-in micro-drift (shifts content 1-3 pixels every 90 seconds)
  useEffect(() => {
    const driftInterval = setInterval(() => {
      const randomX = (Math.random() - 0.5) * 6;
      const randomY = (Math.random() - 0.5) * 6;
      setDriftOffset({ x: randomX, y: randomY });
    }, 90000);

    return () => clearInterval(driftInterval);
  }, []);

  useEffect(() => {
    loadDailyHadithOrBundled(new Date()).then(async (daily) => {
      await prepareHadith(daily.hadith);
      setActiveHadith((current) => current ?? daily.hadith);
    });
  }, []);

  const showHadith = (hadith: Hadith, isDaily: boolean) => {
    setSunSlide(false);
    setShowExcerpt(false);
    setActiveHadith(hadith);
    setIsDailyHadith(isDaily);
  };

  const activeHadithRef = useRef<{ hadith: Hadith | null; isDaily: boolean }>({ hadith: null, isDaily: true });
  activeHadithRef.current = { hadith: activeHadith, isDaily: isDailyHadith };

  const showNextHadith = async () => {
    const { hadith, isDaily } = activeHadithRef.current;
    const next = await pickRandomHadith(topicRef.current, hadith?.id);
    if (hadith) shownHadithsRef.current = [...shownHadithsRef.current.slice(-49), { hadith, isDaily }];
    showHadith(next, false);
  };

  const toggleWallMode = () => {
    setWallMode((current) => {
      const next = !current;
      saveWallMode(next);
      return next;
    });
  };

  const toggleBookmarkCurrentHadith = () => {
    if (!activeHadith) return;
    setSavedHadiths(toggleSavedHadith(activeHadith));
  };

  const handleShareHadith = async () => {
    if (!shownHadith || !activeHadith) return;
    const meta = describeHadith(activeHadith, i18n.language);
    const body = `${shownHadith.narrator ? `${shownHadith.narrator}\n` : ''}${shownHadith.text}\n— ${meta.reference} (${meta.detail})`;
    const res = await shareOrCopyText(t('Daily Hadith & Azan'), body);
    if (res !== 'failed') {
      setSharedKind('hadith');
      setTimeout(() => setSharedKind((k) => (k === 'hadith' ? null : k)), 2000);
    }
  };

  const handleShareSchedule = async () => {
    const lines = [
      `${mosqueDisplayName(selectedMosque, i18n.isArabic)} — ${i18n.hijri(currentHijriStr)}`,
      `${i18n.prayer('Fajr')}: ${i18n.time(stripLeadingHourZero(prayerData.fajr))}`,
      `${i18n.prayer('Sunrise')}: ${i18n.time(stripLeadingHourZero(prayerData.sunrise))}`,
      `${i18n.prayer(prayerData.isFriday ? "Jumu'ah" : 'Dhuhr')}: ${i18n.time(stripLeadingHourZero(prayerData.dhuhr))}`,
      `${i18n.prayer('Asr')}: ${i18n.time(stripLeadingHourZero(prayerData.asr))}`,
      `${i18n.prayer('Maghrib')}: ${i18n.time(stripLeadingHourZero(prayerData.maghrib))}`,
      `${i18n.prayer('Isha')}: ${i18n.time(stripLeadingHourZero(prayerData.isha))}`
    ];
    const res = await shareOrCopyText(t('Daily Prayer Schedule'), lines.join('\n'));
    if (res !== 'failed') {
      setSharedKind('schedule');
      setTimeout(() => setSharedKind((k) => (k === 'schedule' ? null : k)), 2000);
    }
  };

  const showPreviousHadith = () => {
    const previous = shownHadithsRef.current.pop();
    if (previous) showHadith(previous.hadith, previous.isDaily);
  };

  const slideLabel = slideSeconds === 0
    ? t('Paused')
    : slideSeconds < 60
      ? t('{n} sec', { n: slideSeconds })
      : t('{n} min', { n: slideSeconds / 60 });

  const cycleSlideSpeed = () => {
    setSlideSeconds((current) => {
      const next = nextSlideSeconds(current);
      saveSlideSeconds(next);
      return next;
    });
  };

  const cycleTheme = () => appTheme.setTheme(nextTheme(appTheme.theme));

  const cycleBrightness = () => {
    setBrightness((current) => {
      const next = nextTvBrightness(current);
      saveTvBrightness(next);
      return next;
    });
  };

  // The Hadith in the chosen language; a language switch starts again from the full text
  const { hadith: shownHadith } = useDisplayedHadith(activeHadith);
  const currentSlideDurationMs = hadithSlideDurationMs(slideSeconds, shownHadith?.wordCount ?? activeHadith?.wordCount ?? 0);

  // Next Hadith after the chosen time (longer Hadiths get +50% reading time);
  // restarts whenever the Hadith changes, so one picked with Ch +/− stays up for the full time.
  // After every few of them the sun path plays through the day first (SunPathSlide).
  const hadithsShownRef = useRef(0);
  const sunSlideFits = !wallMode && !quran.active && !openDialog && !prayerPhaseKey && !adhkarPhase && !phone;
  const sunSlideAllowedRef = useRef(false);
  sunSlideAllowedRef.current = sunSlideOn && sunSlideFits;
  useEffect(() => {
    if (!currentSlideDurationMs || !activeHadith || quran.active || phone || sunSlide) return;
    const hadithTimer = setTimeout(() => {
      hadithsShownRef.current++;
      if (isSunSlideTurn(hadithsShownRef.current, sunSlideAllowedRef.current)) setSunSlide(true);
      else showNextHadith();
    }, currentSlideDurationMs);
    return () => clearTimeout(hadithTimer);
  }, [currentSlideDurationMs, activeHadith, quran.active, phone, sunSlide]);

  // It makes way for anything else, and the Hadith is back
  useEffect(() => {
    if (sunSlide && !sunSlideFits) setSunSlide(false);
  }, [sunSlide, sunSlideFits]);

  const toggleSunSlide = () => {
    setSunSlideOn((on) => {
      saveSunSlide(!on);
      return !on;
    });
  };

  // Keyboard navigation for TV Remotes (D-Pad / Keys)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') && e.key !== 'Escape') return;
      const player = quranRef.current;
      if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if (e.key === 'q' || e.key === 'Q') {
        openDialogOf('quran');
      } else if (e.key === 'MediaPlayPause' || e.key === 'MediaPlay' || e.key === 'MediaPause') {
        if (player.active) player.toggle();
      } else if (player.active && !openDialog && (e.key === 'MediaTrackNext' || e.key === 'ChannelUp' || e.key === 'MediaFastForward')) {
        player.next();
      } else if (player.active && !openDialog && (e.key === 'MediaTrackPrevious' || e.key === 'ChannelDown' || e.key === 'MediaRewind')) {
        player.previous();
      } else if (e.key === 'MediaTrackNext' || e.key === 'ChannelUp' || e.key === 'MediaFastForward') {
        showNextHadith();
      } else if (e.key === 'MediaTrackPrevious' || e.key === 'ChannelDown' || e.key === 'MediaRewind') {
        showPreviousHadith();
      } else if (e.key === 'm' || e.key === 'M') {
        const next = !azanSettings.autoAzanEnabled;
        const updated = { ...azanSettings, autoAzanEnabled: next };
        setAzanSettings(updated);
        saveAzanSettings(updated);
      } else if (e.key === 'l' || e.key === 'L') {
        openDialogOf('language');
      } else if (e.key === 's' || e.key === 'S') {
        cycleSlideSpeed();
      } else if (e.key === 'b' || e.key === 'B') {
        cycleBrightness();
      } else if (e.key === 't' || e.key === 'T') {
        cycleTheme();
      } else if (e.key === 'w' || e.key === 'W') {
        toggleWallMode();
      } else if (e.key === 'a' || e.key === 'A') {
        openDialogOf('adhkar');
      } else if (e.key === 'k' || e.key === 'K') {
        openDialogOf('qibla');
      } else if (e.key === 'p' || e.key === 'P') {
        openDialogOf('sunpath');
      } else if ((e.key === 'n' || e.key === 'N') && !phone) {
        openDialogOf('announcements');
      } else if (e.key === '?' || e.key === 'h' || e.key === 'H') {
        openDialogOf('help');
      } else if (isBackKey(e)) {
        if (handleBack()) {
          e.preventDefault();
        } else if (openDialog) {
          e.preventDefault();
          closeDialog();
        } else if (player.active) {
          e.preventDefault();
          player.stop();
        } else if (onClose) {
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [azanSettings, appTheme.theme, onClose, openDialog]);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(!!document.fullscreenElement);
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  // History entries let the remote's Back button close dialogs and stop Quran playback:
  // start page -> { tvQuran } -> { tvDialog }
  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      // AzanVoicesDialog handles its own nested Du'a dropdown when e.state?.tvDialog is still active
      if (e.state?.tvDialog) return;
      setOpenDialog(null);
      if (!e.state?.tvQuran) quranRef.current.stop();
      else if (!quranRef.current.active) window.history.back();
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!quran.active && window.history.state?.tvQuran) window.history.back();
  }, [quran.active]);

  const closeQuranDialogAndPlay = () => {
    if (!quran.active && window.history.state?.tvDialog) {
      window.history.replaceState({ tvQuran: true }, '');
      setOpenDialog(null);
    } else {
      closeDialog();
    }
  };

  const stopQuranFromDialog = () => {
    const wasActive = quran.active;
    quran.stop();
    setOpenDialog(null);
    if (window.history.state?.tvDialog) window.history.go(wasActive ? -2 : -1);
  };

  const openDialogOf = (kind: 'mosque' | 'azan' | 'topic' | 'language' | 'quran' | 'timetable' | 'help' | 'qibla' | 'adhkar' | 'sunpath' | 'announcements') => {
    window.history.pushState({ tvDialog: true }, '');
    setOpenDialog(kind);
  };

  const playSurahAlKahf = () => {
    if (!quran.active) window.history.pushState({ tvQuran: true }, '');
    quran.play(18);
  };

  const closeDialog = () => {
    if (window.history.state?.tvDialog) {
      window.history.back();
    } else {
      setOpenDialog(null);
    }
  };

  // The sun path may be left up to watch: it makes way for the Iqamah countdown by itself
  useEffect(() => {
    if (prayerPhaseKey && openDialog === 'sunpath') closeDialog();
  }, [prayerPhaseKey]);

  const handleSelectMosque = (m: Mosque) => {
    saveSelectedMosque(m.id);
    closeDialog();
  };

  const updateAzanSettings = (updated: AzanSettings) => {
    setAzanSettings(updated);
    saveAzanSettings(updated);
  };

  const toggleAutoAzan = () => {
    updateAzanSettings({ ...azanSettings, autoAzanEnabled: !azanSettings.autoAzanEnabled });
  };

  const fittedTextRef = useRef<string | undefined>(undefined);

  // Largest font (52px down to 24px) at which the whole Hadith fits its panel
  useLayoutEffect(() => {
    if (fittedTextRef.current !== shownHadith?.text) {
      fittedTextRef.current = shownHadith?.text;
      if (showExcerpt) {
        setShowExcerpt(false);
        return;
      }
    }
    const fit = () => {
      const box = hadithBoxRef.current;
      const content = hadithContentRef.current;
      const text = hadithTextRef.current;
      if (!box || !content || !text) return;
      const narrator = hadithNarratorRef.current;
      const setSize = (px: number) => {
        text.style.fontSize = `${px}px`;
        if (narrator) narrator.style.fontSize = `${Math.round(px * 0.65)}px`;
      };
      let size = 52;
      setSize(size);
      while (size > 24 && content.offsetHeight > box.clientHeight) {
        size -= 2;
        setSize(size);
      }
      if (content.offsetHeight > box.clientHeight && shownHadith?.isLong && !showExcerpt) setShowExcerpt(true);
    };
    fit();
    document.fonts?.ready.then(fit).catch(() => {});
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
    // The panel is new after Wall-Clock Mode, and shorter with an announcement up
  }, [shownHadith?.text, shownHadith?.narrator, showExcerpt, wallMode, compact]);

  const prayerCards: PrayerCardItem[] = [
    { name: 'Fajr', arabic: 'الفجر', time: prayerData.fajr, iqama: prayerData.iqama.Fajr },
    { name: 'Sunrise', arabic: 'الشروق', time: prayerData.sunrise, iqama: undefined },
    { name: 'Dhuhr', arabic: 'الظهر', time: prayerData.dhuhr, iqama: prayerData.iqama.Dhuhr },
    { name: 'Asr', arabic: 'العصر', time: prayerData.asr, iqama: prayerData.iqama.Asr },
    { name: 'Maghrib', arabic: 'المغرب', time: prayerData.maghrib, iqama: prayerData.iqama.Maghrib },
    { name: 'Isha', arabic: 'العشاء', time: prayerData.isha, iqama: prayerData.iqama.Isha }
  ];

  const [hNow, mNow] = prayerData.localTime24.split(':').map(Number);
  const intervalProgress = prayerIntervalProgress(prayerData, hNow * 60 + mNow + clockDate.getSeconds() / 60);
  const showTime = (raw: string) => i18n.time(stripLeadingHourZero(raw));

  const compassPoints = i18n.isArabic
    ? ['شمال', 'شمال شرق', 'شرق', 'جنوب شرق', 'جنوب', 'جنوب غرب', 'غرب', 'شمال غرب']
    : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const qiblaDirection = compassPoints[Math.round(prayerData.qiblaBearing / 45) % 8];

  const overlays = (
    <>
      {openDialog === 'azan' && (
        <AzanVoicesDialog
          i18n={i18n}
          azanSettings={azanSettings}
          updateAzanSettings={updateAzanSettings}
          bridge={bridge}
          phone={phone}
          onClose={closeDialog}
        />
      )}

      {openDialog === 'language' && (
        <LanguageDialog
          i18n={i18n}
          uiLanguage={uiLanguage}
          hadithLanguage={hadithLanguage}
          setUiLanguage={setUiLanguage}
          setHadithLanguage={setHadithLanguage}
          phone={phone}
          onClose={closeDialog}
        />
      )}

      {openDialog === 'topic' && (
        <TopicDialog
          i18n={i18n}
          topics={topics}
          currentTopic={topic}
          savedCount={savedHadiths.length}
          phone={phone}
          onSelect={(id) => {
            setTopic(id);
            saveTvTopic(id);
            closeDialog();
            if (id) pickRandomHadith(id, activeHadith?.id).then((h) => showHadith(h, false));
          }}
          onClose={closeDialog}
        />
      )}

      {openDialog === 'mosque' && (
        <MosquePickerDialog
          i18n={i18n}
          selectedMosque={selectedMosque}
          phone={phone}
          onSelect={handleSelectMosque}
          onOpenTimetable={() => setOpenDialog('timetable')}
          onClose={closeDialog}
        />
      )}

      {openDialog === 'timetable' && (
        <MonthlyTimetableDialog
          i18n={i18n}
          mosque={selectedMosque}
          todayKey={prayerData.localDateKey}
          phone={phone}
          onClose={closeDialog}
        />
      )}

      {openDialog === 'help' && (
        <RemoteHelpDialog i18n={i18n} phone={phone} onClose={closeDialog} />
      )}

      {openDialog === 'qibla' && (
        <QiblaCompassDialog
          i18n={i18n}
          mosque={selectedMosque}
          qiblaBearing={prayerData.qiblaBearing}
          qiblaDirection={qiblaDirection}
          phone={phone}
          onClose={closeDialog}
        />
      )}

      {openDialog === 'sunpath' && (
        <SunPathDialog
          i18n={i18n}
          mosque={selectedMosque}
          prayerData={prayerData}
          phone={phone}
          slideOn={sunSlideOn}
          onToggleSlide={toggleSunSlide}
          onClose={closeDialog}
        />
      )}

      {openDialog === 'announcements' && (
        <AnnouncementsDialog
          i18n={i18n}
          announcements={announcements}
          today={prayerData.localDateKey}
          isFriday={prayerData.isFriday}
          onClose={closeDialog}
        />
      )}

      {openDialog === 'adhkar' && (
        <AdhkarDialog
          i18n={i18n}
          initialPeriod={adhkarWindow ?? 'morning'}
          phone={phone}
          onClose={closeDialog}
        />
      )}

      {openDialog === 'quran' && (
        <QuranDialog
          player={quran}
          i18n={i18n}
          onClose={closeDialog}
          onPlay={closeQuranDialogAndPlay}
          onStop={stopQuranFromDialog}
          phone={phone}
        />
      )}

      {prayerPhase && prayerPhase.key !== dismissedPhase && !openDialog && (
        <PrayerPhaseOverlay phase={prayerPhase} i18n={i18n} onDismiss={() => setDismissedPhase(prayerPhase.key)} phone={phone} />
      )}

      {adhkarPhase && adhkarPhase.key !== dismissedAdhkar && !openDialog && !quran.active && (
        <PostPrayerAdhkarOverlay phase={adhkarPhase} i18n={i18n} onDismiss={() => setDismissedAdhkar(adhkarPhase.key)} phone={phone} />
      )}

      {/* Brightness: dims everything, dialogs included, without blocking the remote */}
      {effectiveBrightness < 100 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[9999] bg-black pointer-events-none transition-opacity duration-300"
          style={{ opacity: (100 - effectiveBrightness) / 100 }}
        />
      )}
    </>
  );

  const isCurrentHadithSaved = activeHadith ? savedHadiths.some((h) => h.id === activeHadith.id) : false;

  if (phone) {
    return (
      <PhoneDisplayView
        i18n={i18n}
        selectedMosque={selectedMosque}
        prayerData={prayerData}
        prayerCards={prayerCards}
        mosqueDay={mosqueDay}
        currentTimeStr={currentTimeStr}
        currentPeriod={currentPeriod}
        currentSecondsStr={currentSecondsStr}
        currentHijriStr={currentHijriStr}
        occasion={occasion}
        timesNote={timesNote}
        adhkarWindow={adhkarWindow}
        qiblaDirection={qiblaDirection}
        quran={quran}
        activeHadith={activeHadith}
        shownHadith={shownHadith}
        isDailyHadith={isDailyHadith}
        isHadithSaved={isCurrentHadithSaved}
        sharedKind={sharedKind}
        topics={topics}
        topic={topic}
        uiLanguage={uiLanguage}
        hadithLanguage={hadithLanguage}
        themeLabel={themeLabel}
        azanSettings={azanSettings}
        onOpenDialog={openDialogOf}
        onPlayAlKahf={playSurahAlKahf}
        onPreviousHadith={showPreviousHadith}
        onNextHadith={showNextHadith}
        onToggleSaveHadith={toggleBookmarkCurrentHadith}
        onShareHadith={handleShareHadith}
        onShareSchedule={handleShareSchedule}
        onCycleTheme={cycleTheme}
        onToggleAutoAzan={toggleAutoAzan}
        overlays={overlays}
      />
    );
  }

  const footerHintProps = (label: string) => ({
    onFocus: () => setFocusedFooterLabel(label),
    onBlur: () => setFocusedFooterLabel((curr) => (curr === label ? null : curr)),
    onMouseEnter: () => setFocusedFooterLabel(label),
    onMouseLeave: () => setFocusedFooterLabel((curr) => (curr === label ? null : curr))
  });

  return (
    <div
      ref={containerRef}
      style={{ transform: `translate3d(${driftOffset.x}px, ${driftOffset.y}px, 0)` }}
      className="fixed inset-0 z-50 w-full h-full app-bg text-white flex flex-col px-16 py-10 select-none overflow-hidden transition-colors duration-700"
    >
      <IslamicPattern opacity={10} />
      <IslamicCornerOrnament className="absolute top-4 left-4 rotate-0 opacity-35 scale-125" />
      <IslamicCornerOrnament className="absolute top-4 right-4 rotate-90 opacity-35 scale-125" />
      <IslamicCornerOrnament className="absolute bottom-4 left-4 -rotate-90 opacity-35 scale-125" />
      <IslamicCornerOrnament className="absolute bottom-4 right-4 rotate-180 opacity-35 scale-125" />

      {/* 1. HEADER: brand & mosque | dates | clock */}
      <header className="tv-hairline relative z-20 shrink-0 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-12 pb-6 border-b border-white/10">
        <div className="flex items-center gap-5 min-w-0">
          <AppLogo size={72} glow={false} />
          {prayerData.isRamadan && <RamadanAccent size="tv" className="-ms-2" />}
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="font-serif text-[40px] leading-tight font-medium text-white whitespace-nowrap">
                {t('Daily Hadith & Azan')}
              </span>
            </div>
            <div className="text-[22px] text-neutral-300 flex items-center gap-2 mt-1 min-w-0">
              <Building2 className="w-5 h-5 shrink-0 text-neutral-400" strokeWidth={1.5} />
              <span className="truncate">
                <bdi className="font-medium text-amber-200">{mosqueDisplayName(selectedMosque, i18n.isArabic)}</bdi>
                <span className="text-neutral-500"> · </span>
                <bdi className="text-neutral-400 whitespace-nowrap">{mosqueLocationLabel(selectedMosque, i18n.isArabic)}</bdi>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center text-center">
          <div className="font-arabic text-[34px] leading-tight text-amber-300 font-medium whitespace-nowrap">
            {i18n.hijri(currentHijriStr)}
          </div>
          <div className="text-[20px] text-neutral-400 font-normal whitespace-nowrap mt-1">
            {i18n.date(mosqueDay, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </div>
          {timesNote ? (
            <div data-sync-note className="mt-1 inline-flex items-center gap-2 text-[19px] font-medium text-amber-200 whitespace-nowrap">
              <CloudAlert className="w-5 h-5 shrink-0" strokeWidth={1.5} />
              <span>{timesNote}</span>
            </div>
          ) : occasion && (
            <div className="mt-1 inline-flex items-center gap-2 text-[17px] font-medium text-amber-300/90 whitespace-nowrap">
              <span aria-hidden="true">✦</span>
              <span>{t(occasion.label, occasion.vars)}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end">
          {/* Digits always left to right; ص/م sits before them in Arabic, AM/PM after them in English */}
          <div dir="ltr" className="font-sans tabular-nums text-[76px] leading-none font-medium tracking-tight text-white flex items-baseline gap-2 whitespace-nowrap">
            {i18n.isArabic && <span className="text-[36px] text-neutral-400 font-normal">{i18n.time(currentPeriod).trim()}</span>}
            <span>
              {currentTimeStr}
              <span className="text-[30px] text-amber-400/80 font-normal">:{currentSecondsStr}</span>
            </span>
            {!i18n.isArabic && <span className="text-[36px] text-neutral-400 font-normal">{currentPeriod}</span>}
          </div>
        </div>
      </header>

      <AnnouncementStrip i18n={i18n} announcements={announcements} isFriday={prayerData.isFriday} now={clockDate} />

      {/* 2. BODY: Masjid Wall-Clock Mode OR Hadith (7/12) + Prayer timetable (5/12) */}
      {wallMode && !quran.active ? (
        <main className={`relative z-20 flex-1 min-h-0 flex flex-col ${compact ? 'gap-4 my-4' : 'gap-6 my-6'}`}>
          {/* Full-width Next Prayer Hero for across-the-room legibility */}
          <div className={`tv-surface-card shrink-0 px-12 ${compact ? 'py-4' : 'py-8'} rounded-[24px] bg-[var(--tv-hero-mid)] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] relative overflow-hidden flex items-center justify-between gap-10`}>
            <IslamicPattern opacity={8} />
            <div className="relative z-10 min-w-0">
              <div className="text-[24px] text-amber-300 font-medium">{t('Next Prayer')}</div>
              <h3 className={`font-serif leading-[1.08] font-medium text-white ${compact ? 'text-[64px]' : 'text-[88px] mt-1'}`}>
                {i18n.prayer(prayerData.isFriday && prayerData.nextPrayer.name === 'Dhuhr' ? "Jumu'ah" : prayerData.nextPrayer.name)}
              </h3>
              <div className={`text-[28px] text-neutral-300 flex flex-wrap gap-x-6 ${compact ? 'mt-1' : 'mt-2'}`}>
                <span className="whitespace-nowrap">
                  {t('Adhan')} <span className="font-sans tabular-nums text-amber-300 font-medium">{showTime(prayerData.nextPrayer.time)}</span>
                </span>
                {prayerData.isFriday && prayerData.nextPrayer.name === 'Dhuhr' ? (
                  <span className="whitespace-nowrap text-emerald-300">
                    {t("Jumu'ah")} <span className="font-sans tabular-nums">{showTime(prayerData.jumuah)}</span>
                  </span>
                ) : (
                  prayerData.nextPrayer.iqamaTime && (
                    <span className="whitespace-nowrap text-emerald-300">
                      {t('Iqamah')} <span className="font-sans tabular-nums">{showTime(prayerData.nextPrayer.iqamaTime)}</span>
                    </span>
                  )
                )}
              </div>
            </div>

            <div className="relative z-10 text-end shrink-0">
              <div className="text-[22px] text-neutral-400 font-normal">{t('Remaining')}</div>
              <div className="text-[96px] leading-none font-sans tabular-nums font-medium tracking-tight text-amber-300 whitespace-nowrap mt-2">
                {i18n.duration(prayerData.nextPrayer.remainingFormatted)}
              </div>
            </div>

            <div aria-hidden="true" className="absolute bottom-0 inset-x-0 h-[4px] bg-white/10 overflow-hidden">
              <div
                className="h-full w-full bg-amber-400/80 origin-left rtl:origin-right transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ transform: `scaleX(${intervalProgress})` }}
              />
            </div>
          </div>

          {/* Spacious 3×2 large-print prayer grid */}
          <div className={`flex-1 min-h-0 grid grid-cols-3 grid-rows-2 ${compact ? 'gap-4' : 'gap-5'}`}>
            {prayerCards.map((p) => {
              const isNext = prayerData.nextPrayer.name === p.name;
              const isCurrent = prayerData.currentPrayer === p.name && !isNext;
              return (
                <div
                  key={p.name}
                  data-prayer-card
                  className={`tv-surface-card min-h-0 px-8 ${compact ? 'py-3' : 'py-6'} rounded-2xl border transition-colors duration-200 flex flex-col justify-between ${
                    isNext
                      ? 'bg-[var(--tv-next-mid)] border-amber-400/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : isCurrent
                      ? 'bg-[var(--tv-card)] border-emerald-500/35'
                      : 'bg-[var(--tv-card)] border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <PrayerIcon
                        prayer={p.name}
                        className={`w-8 h-8 shrink-0 ${isNext ? 'text-amber-300' : isCurrent ? 'text-emerald-300' : 'text-neutral-400'}`}
                      />
                      <span className={`font-medium text-[34px] leading-tight ${isNext ? 'text-white' : 'text-neutral-200'}`}>
                        {i18n.prayer(prayerData.isFriday && p.name === 'Dhuhr' ? "Jumu'ah" : p.name)}
                      </span>
                    </div>
                    {isNext && (
                      <span className="shrink-0 text-[18px] px-3 py-1 rounded-md bg-amber-400 text-neutral-950 font-semibold">
                        {t('Next')}
                      </span>
                    )}
                    {isCurrent && (
                      <span className="shrink-0 inline-flex items-center gap-2 text-[18px] text-emerald-300 font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                        {t('Now')}
                      </span>
                    )}
                  </div>
                  <div className={`font-sans tabular-nums ${compact ? 'text-[50px]' : 'text-[60px]'} leading-none font-medium whitespace-nowrap ${isNext ? 'text-amber-300' : 'text-white'}`}>
                    {showTime(p.time)}
                  </div>
                  <div className="text-[24px] text-neutral-400 flex items-center justify-between gap-2 whitespace-nowrap">
                    <span className={i18n.isArabic ? '' : 'font-arabic'}>{i18n.isArabic ? p.name : p.arabic}</span>
                    <span>
                      {prayerData.isFriday && p.name === 'Dhuhr' ? (
                        <span className="font-sans tabular-nums text-emerald-300">{showTime(prayerData.jumuah)}</span>
                      ) : p.iqama ? (
                        <>
                          {t('Iqamah')} <span className="font-sans tabular-nums text-emerald-300 font-medium">{showTime(p.iqama)}</span>
                        </>
                      ) : p.name === 'Sunrise' ? (
                        t('Sunrise')
                      ) : (
                        `${t('Iqamah')} —`
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="tv-surface-card shrink-0 px-8 py-4 rounded-2xl bg-[var(--tv-strip)] border border-white/10 flex items-center justify-between gap-6 text-[22px] text-neutral-300">
            <div className="flex items-center gap-3 min-w-0">
              <Calendar className="w-6 h-6 shrink-0 text-neutral-400" strokeWidth={1.5} />
              <span className="truncate">
                {t("Jumu'ah")} <span className="text-white font-medium font-sans tabular-nums">{showTime(prayerData.jumuah)}</span>
              </span>
            </div>
            <div className="flex items-center gap-3">
              {prayerData.isFriday && (
                <button
                  onClick={playSurahAlKahf}
                  className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 text-[20px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-150"
                >
                  <BookOpen className="w-5 h-5" strokeWidth={1.5} />
                  <span>{t('Surah Al-Kahf')}</span>
                </button>
              )}
              <button
                onClick={() => openDialogOf('adhkar')}
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-white/8 hover:bg-white/16 border border-white/10 text-amber-200 text-[20px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-150"
              >
                <Sparkles className="w-5 h-5" strokeWidth={1.5} />
                <span>{t(adhkarWindow === 'evening' ? 'Evening Adhkar' : 'Morning Adhkar')}</span>
              </button>
              <button
                onClick={() => openDialogOf('sunpath')}
                className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-xl bg-white/8 hover:bg-white/16 border border-white/10 text-neutral-200 text-[20px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-150"
                title={t('Sun Path [P]')}
              >
                <Orbit className="w-5 h-5 text-amber-300" strokeWidth={1.5} />
                <span>{t('Sun Path')}</span>
              </button>
              <button
                onClick={() => openDialogOf('qibla')}
                className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-xl bg-white/8 hover:bg-white/16 border border-white/10 text-neutral-200 text-[20px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-150"
                title={t('Qibla Direction')}
              >
                <Compass className="w-5 h-5 text-amber-300" strokeWidth={1.5} />
                <span>
                  {t('Qibla')}{' '}
                  <span className="text-white">
                    <bdi dir="ltr" className="font-sans tabular-nums">{prayerData.qiblaBearing}°</bdi> {qiblaDirection}
                  </span>
                </span>
              </button>
            </div>
          </div>
        </main>
      ) : (
      <main className={`relative z-20 flex-1 min-h-0 grid grid-cols-12 gap-8 ${compact ? 'my-4' : 'my-6'}`}>
        {/* Featured Hadith (Moment 1: quiet space around sacred text) */}
        <div className="tv-surface-card col-span-7 min-h-0 flex flex-col rounded-[24px] bg-[var(--tv-panel)] border border-white/10 px-12 py-10 relative overflow-hidden">
          <IslamicPattern opacity={10} />

          {quran.active && (
            <QuranNowPlaying player={quran} i18n={i18n} showTranslation={hadithLanguage === 'en'} onChoose={() => openDialogOf('quran')} />
          )}

          <div className={`relative z-10 shrink-0 flex items-center justify-between gap-6 ${quran.active ? 'invisible' : ''}`}>
            <div className="flex items-center gap-3 min-w-0">
              {sunSlide ? (
                <Orbit className="w-6 h-6 shrink-0 text-amber-300" strokeWidth={1.5} />
              ) : (
                <BookOpenText className="w-6 h-6 shrink-0 text-amber-300" strokeWidth={1.5} />
              )}
              <span className="text-[22px] font-medium text-amber-300 truncate">
                {sunSlide ? t('Sun Path') : activeHadith ? i18n.collection(activeHadith.collection) : 'sunnah.com'}
              </span>
              {isDailyHadith && !sunSlide && (
                <>
                  <span className="text-neutral-500">·</span>
                  <span className="text-[20px] text-neutral-400 whitespace-nowrap">{t('Hadith of the Day')}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 text-[20px] text-neutral-400">
              <button
                onClick={() => openDialogOf('topic')}
                className="tv-footer-pill px-4 py-2 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white text-[20px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer"
                title={t('Hadith topic for the slides')}
              >
                {(() => {
                  if (topic === SAVED_TOPIC_ID) return t('Saved Hadiths');
                  const current = topics.find((x) => x.id === topic);
                  return current ? (i18n.isArabic ? current.nameAr : current.name) : t('All topics');
                })()}
              </button>
              {activeHadith && !sunSlide && (
                <button
                  onClick={toggleBookmarkCurrentHadith}
                  aria-pressed={isCurrentHadithSaved}
                  title={t(isCurrentHadithSaved ? 'Remove from saved Hadiths' : 'Save Hadith')}
                  aria-label={t(isCurrentHadithSaved ? 'Remove from saved Hadiths' : 'Save Hadith')}
                  className={`tv-footer-pill p-3 rounded-xl transition-colors duration-150 cursor-pointer ${
                    isCurrentHadithSaved
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                      : 'bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white'
                  }`}
                >
                  <Bookmark className={`w-6 h-6 ${isCurrentHadithSaved ? 'fill-amber-300' : ''}`} strokeWidth={1.5} />
                </button>
              )}
              {!IN_ANDROID_APP && activeHadith && !sunSlide && (
                <button
                  onClick={handleShareHadith}
                  title={t(sharedKind === 'hadith' ? 'Copied' : 'Share Hadith')}
                  aria-label={t('Share Hadith')}
                  className="tv-footer-pill p-3 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white transition-colors duration-150 cursor-pointer"
                >
                  {sharedKind === 'hadith' ? <Check className="w-6 h-6 text-emerald-300" strokeWidth={1.5} /> : <Share2 className="w-6 h-6" strokeWidth={1.5} />}
                </button>
              )}
              <button
                onClick={showPreviousHadith}
                title={t('Previous Hadith')}
                aria-label={t('Previous Hadith')}
                className="tv-footer-pill p-3 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white transition-colors duration-150 cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6 rtl:rotate-180" strokeWidth={1.5} />
              </button>
              <button
                onClick={showNextHadith}
                title={t('Next Hadith')}
                aria-label={t('Next Hadith')}
                className="tv-footer-pill p-3 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white transition-colors duration-150 cursor-pointer"
              >
                <ChevronRight className="w-6 h-6 rtl:rotate-180" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          <div ref={hadithBoxRef} className={`relative z-10 flex-1 min-h-0 flex flex-col justify-center overflow-hidden my-6 ${quran.active || sunSlide ? 'invisible' : ''}`}>
            {/* Scripture rests still on the surface — no entrance motion */}
            <div
              ref={hadithContentRef}
              dir={shownHadith ? (shownHadith.isArabic ? 'rtl' : 'ltr') : undefined}
              lang={shownHadith ? (shownHadith.isArabic ? 'ar' : 'en') : undefined}
            >
              {shownHadith?.narrator && (
                <>
                  <div ref={hadithNarratorRef} className="font-serif text-[34px] font-medium text-amber-300">
                    {shownHadith.narrator}
                  </div>
                  <div aria-hidden="true" className="flex items-center gap-4 my-4 opacity-45">
                    <span className="h-px w-16 bg-amber-400/70" />
                    <span className="text-amber-400 text-[14px] leading-none">✦</span>
                    <span className="h-px flex-1 bg-white/15" />
                  </div>
                </>
              )}
              <blockquote
                ref={hadithTextRef}
                data-hadith-text
                dir={shownHadith?.isArabic ? 'rtl' : undefined}
                className={`${shownHadith?.isArabic ? 'font-arabic leading-[1.7]' : 'font-serif leading-[1.45]'} text-[52px] text-neutral-100`}
              >
                {!shownHadith
                  ? t('Loading the Hadith of the Day…')
                  : shownHadith.isArabic
                    ? (showExcerpt ? shownHadith.excerpt : shownHadith.text)
                    : /^\s*["“‘']/.test(shownHadith.text)
                      ? (showExcerpt ? shownHadith.excerpt : shownHadith.text)
                      : <>&ldquo;{showExcerpt ? shownHadith.excerpt : shownHadith.text}&rdquo;</>}
              </blockquote>
            </div>
          </div>

          <div className={`tv-hairline relative z-10 shrink-0 pt-6 border-t border-white/10 flex items-center justify-between gap-6 ${quran.active || sunSlide ? 'invisible' : ''}`}>
            <div className="text-[20px] text-neutral-400 flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
              {activeHadith && (
                <>
                  <GradeBadge hadith={activeHadith} size="tv" showGrader />
                  <span className="text-neutral-200 font-medium">{describeHadith(activeHadith, i18n.language).reference}</span>
                  <span className="text-neutral-500">·</span>
                  <span>{describeHadith(activeHadith, i18n.language).detail}</span>
                  {showExcerpt && <span className="text-neutral-500">({t('excerpt')})</span>}
                </>
              )}
            </div>

            {prayerData.isRamadan && (
              <div className="shrink-0 flex items-center gap-3 px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[20px] whitespace-nowrap">
                <Utensils className="w-5 h-5 text-emerald-300" strokeWidth={1.5} />
                {prayerData.ramadanDay && <span className="text-emerald-300 font-medium">{t('Ramadan {n}', { n: prayerData.ramadanDay })} ·</span>}
                <span className="text-neutral-300">
                  {prayerData.nextFastingEvent.type === 'Iftar'
                    ? t('Iftar {time}', { time: showTime(prayerData.maghrib) })
                    : t('Suhoor ends {time}', { time: showTime(prayerData.nextFastingEvent.time) })}
                </span>
                <span className="text-emerald-300 font-medium font-sans tabular-nums">
                  ({i18n.duration(prayerData.nextFastingEvent.remainingFormatted)})
                </span>
              </div>
            )}
          </div>

          {/* Below the panel's own header, whose buttons stay in reach of the remote */}
          {sunSlide && (
            <SunPathSlide
              i18n={i18n}
              mosque={selectedMosque}
              prayerData={prayerData}
              onDone={showNextHadith}
              className="!absolute inset-x-0 bottom-0 top-[112px]"
            />
          )}

          {/* Calm reading-progress hairline along the bottom edge */}
          {!quran.active && !sunSlide && activeHadith && currentSlideDurationMs > 0 && (
            <div aria-hidden="true" className="absolute bottom-0 inset-x-0 h-[3px] bg-white/5 overflow-hidden">
              <div
                key={`${activeHadith.id}-${currentSlideDurationMs}`}
                className="hadith-progress-bar h-full w-full bg-amber-400/45"
                style={{ animationDuration: `${currentSlideDurationMs}ms` }}
              />
            </div>
          )}
        </div>

        {/* Next prayer & timetable (Moment 2: Next Prayer hero + quiet grid) */}
        <div className={`col-span-5 min-h-0 flex flex-col ${compact ? 'gap-3' : 'gap-4'}`}>
          <div className={`tv-surface-card shrink-0 px-8 ${compact ? 'py-3.5' : 'py-6'} rounded-[24px] bg-[var(--tv-hero-mid)] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] relative overflow-hidden flex items-center justify-between gap-6`}>
            <IslamicPattern opacity={8} />
            <div className="relative z-10 min-w-0">
              <div className="text-[20px] text-amber-300 font-medium">
                {t('Next Prayer')}
              </div>
              <h3 className={`font-serif font-medium text-white ${compact ? 'text-[52px] leading-[1.1]' : 'text-[64px] leading-[1.15] mt-1'}`}>
                {i18n.prayer(prayerData.isFriday && prayerData.nextPrayer.name === 'Dhuhr' ? "Jumu'ah" : prayerData.nextPrayer.name)}
              </h3>
              <div className="text-[22px] text-neutral-300 flex flex-wrap gap-x-4 mt-1">
                <span className="whitespace-nowrap">
                  {t('Adhan')} <span className="font-sans tabular-nums text-amber-300 font-medium">{showTime(prayerData.nextPrayer.time)}</span>
                </span>
                {prayerData.isFriday && prayerData.nextPrayer.name === 'Dhuhr' ? (
                  <span className="whitespace-nowrap text-emerald-300">
                    {t("Jumu'ah")} <span className="font-sans tabular-nums">{showTime(prayerData.jumuah)}</span>
                  </span>
                ) : (
                  prayerData.nextPrayer.iqamaTime && (
                    <span className="whitespace-nowrap text-emerald-300">
                      {t('Iqamah')} <span className="font-sans tabular-nums">{showTime(prayerData.nextPrayer.iqamaTime)}</span>
                    </span>
                  )
                )}
              </div>
            </div>

            <div className="relative z-10 text-end shrink-0">
              <div className="text-[18px] text-neutral-400 font-normal">
                {t('Remaining')}
              </div>
              <div className="text-[60px] leading-tight font-sans tabular-nums font-medium tracking-tight text-amber-300 whitespace-nowrap mt-1">
                {i18n.duration(prayerData.nextPrayer.remainingFormatted)}
              </div>
            </div>

            {/* Elapsed-time hairline using GPU scaleX (fills right-to-left in Arabic RTL) */}
            <div aria-hidden="true" className="absolute bottom-0 inset-x-0 h-[3px] bg-white/10 overflow-hidden">
              <div
                className="h-full w-full bg-amber-400/80 origin-left rtl:origin-right transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ transform: `scaleX(${intervalProgress})` }}
              />
            </div>
          </div>

          <div className={`flex-1 min-h-0 grid grid-cols-2 grid-rows-3 ${compact ? 'gap-3' : 'gap-4'}`}>
            {prayerCards.map((p) => {
              const isNext = prayerData.nextPrayer.name === p.name;
              const isCurrent = prayerData.currentPrayer === p.name && !isNext;

              return (
                <div
                  key={p.name}
                  data-prayer-card
                  className={`tv-surface-card min-h-0 px-6 ${compact ? 'py-1.5' : 'py-4'} rounded-2xl border transition-colors duration-200 flex flex-col justify-center ${
                    isNext
                      ? 'bg-[var(--tv-next-mid)] border-amber-400/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : isCurrent
                      ? 'bg-[var(--tv-card)] border-emerald-500/35'
                      : 'bg-[var(--tv-card)] border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <PrayerIcon
                        prayer={p.name}
                        className={`w-6 h-6 shrink-0 ${isNext ? 'text-amber-300' : isCurrent ? 'text-emerald-300' : 'text-neutral-400'}`}
                      />
                      <span className={`font-medium text-[26px] leading-tight ${isNext ? 'text-white' : 'text-neutral-200'}`}>
                        {i18n.prayer(prayerData.isFriday && p.name === 'Dhuhr' ? "Jumu'ah" : p.name)}
                      </span>
                    </div>
                    {isNext && (
                      <span className="shrink-0 text-[15px] px-2.5 py-0.5 rounded-md bg-amber-400 text-neutral-950 font-semibold">
                        {t('Next')}
                      </span>
                    )}
                    {isCurrent && (
                      <span className="shrink-0 inline-flex items-center gap-1.5 text-[15px] text-emerald-300 font-medium">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        {t('Now')}
                      </span>
                    )}
                  </div>
                  <div className={`font-sans tabular-nums ${compact ? 'text-[36px] leading-[1.15]' : 'text-[38px] leading-tight mt-1'} font-medium whitespace-nowrap ${isNext ? 'text-amber-300' : 'text-white'}`}>
                    {showTime(p.time)}
                  </div>
                  <div className="text-[18px] text-neutral-400 flex items-center gap-2 whitespace-nowrap mt-0.5">
                    <span className={i18n.isArabic ? '' : 'font-arabic'}>{i18n.isArabic ? p.name : p.arabic}</span>
                    <span>·</span>
                    <span>
                      {prayerData.isFriday && p.name === 'Dhuhr' ? (
                        <span className="font-sans tabular-nums text-emerald-300">{showTime(prayerData.jumuah)}</span>
                      ) : p.iqama ? (
                        <>
                          {t('Iqamah')} <span className="font-sans tabular-nums text-emerald-300">{showTime(p.iqama)}</span>
                        </>
                      ) : p.name === 'Sunrise' ? (
                        t('Sunrise')
                      ) : prayerData.iqamaCheck[p.name as keyof typeof prayerData.iqamaCheck] ? (
                        t('Iqamah: check with the mosque')
                      ) : (
                        `${t('Iqamah')} —`
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="tv-surface-card shrink-0 px-6 py-4 rounded-2xl bg-[var(--tv-strip)] border border-white/10 flex items-center justify-between gap-4 text-[20px] text-neutral-300">
            <div className="flex items-center gap-3 min-w-0">
              <Calendar className="w-5 h-5 shrink-0 text-neutral-400" strokeWidth={1.5} />
              <span className="truncate">
                {t("Jumu'ah")} <span className="text-white font-medium font-sans tabular-nums">{showTime(prayerData.jumuah)}</span>
              </span>
            </div>
            {prayerData.isFriday && !quran.active ? (
              <button
                onClick={playSurahAlKahf}
                className="shrink-0 inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 text-[18px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-150"
                title={t('Listen to Surah Al-Kahf')}
              >
                <BookOpen className="w-5 h-5" strokeWidth={1.5} />
                <span>{t('Surah Al-Kahf')}</span>
              </button>
            ) : adhkarWindow ? (
              <button
                onClick={() => openDialogOf('adhkar')}
                className="shrink-0 inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-amber-500/12 hover:bg-amber-500/22 border border-amber-400/30 text-amber-200 text-[18px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-150"
                title={t('Morning & Evening Adhkar [A]')}
              >
                <Sparkles className="w-4 h-4" strokeWidth={1.5} />
                <span>{t(adhkarWindow === 'morning' ? 'Morning Adhkar' : 'Evening Adhkar')}</span>
              </button>
            ) : null}
            <button
              onClick={() => openDialogOf('qibla')}
              className="flex items-center gap-2.5 shrink-0 px-2.5 py-1 -me-2 rounded-lg hover:bg-white/10 transition-colors duration-150 cursor-pointer"
              title={t('Qibla Direction [K]')}
            >
              <Compass className="w-5 h-5 text-amber-300/90" strokeWidth={1.5} />
              <span>
                {t('Qibla')}{' '}
                <span className="text-white font-medium">
                  <bdi dir="ltr" className="font-sans tabular-nums">{prayerData.qiblaBearing}°</bdi> {qiblaDirection}
                </span>
              </span>
            </button>
          </div>
        </div>
      </main>
      )}

      {/* 3. FOOTER: focused-action hint or Azan status | quiet chrome controls */}
      <footer
        className={`tv-hairline relative z-20 shrink-0 pt-4 border-t border-white/10 flex items-center justify-between gap-6 text-[18px] text-neutral-400 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          focusedFooterLabel ? 'opacity-100' : 'opacity-65 hover:opacity-100 focus-within:opacity-100'
        }`}
      >
        <div className="flex items-center gap-4 min-w-0">
          {focusedFooterLabel ? (
            <span className="text-amber-200 font-medium whitespace-nowrap">
              {focusedFooterLabel}
            </span>
          ) : (
            <span className="truncate">
              {t('Azan')}: <span className="text-neutral-200 font-medium">{t(MUEZZIN_SOURCES[azanSettings.selectedMuezzin]?.name)}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => openDialogOf('language')}
            {...footerHintProps(t('Language [L]'))}
            className="tv-footer-pill flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white text-[19px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer"
            title={t('Language [L]')}
          >
            <Languages className="w-5 h-5 text-neutral-400" strokeWidth={1.5} />
            <span>{uiLanguage === 'ar' ? 'العربية' : 'English'}</span>
            <span className="text-neutral-500">·</span>
            <span className="text-amber-300">{t('Hadith')}: {hadithLanguage === 'ar' ? 'العربية' : 'English'}</span>
          </button>

          <button
            onClick={cycleSlideSpeed}
            {...footerHintProps(t('Hadith slide speed: {value}. Press to change.', { value: slideLabel }))}
            className={`tv-footer-pill flex items-center gap-2 px-4 py-2.5 rounded-xl transition-colors duration-150 cursor-pointer text-[19px] font-medium whitespace-nowrap ${
              slideSeconds
                ? 'bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white'
                : 'bg-amber-500/15 text-amber-200 border border-amber-400/35'
            }`}
            title={t('Hadith slide speed: how long each Hadith stays on screen [S]')}
            aria-label={t('Hadith slide speed: {value}. Press to change.', { value: slideLabel })}
          >
            {slideSeconds ? <Timer className="w-5 h-5 text-neutral-400" strokeWidth={1.5} /> : <Pause className="w-5 h-5" strokeWidth={1.5} />}
            <span>{slideLabel}</span>
          </button>

          <button
            onClick={cycleBrightness}
            {...footerHintProps(t('Screen brightness [B]'))}
            className={`tv-footer-pill flex items-center gap-2 px-4 py-2.5 rounded-xl transition-colors duration-150 cursor-pointer text-[19px] font-medium whitespace-nowrap ${
              brightness === 100 || (brightness === 'auto' && effectiveBrightness === 100)
                ? 'bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white'
                : 'bg-amber-500/15 text-amber-200 border border-amber-400/35'
            }`}
            title={t('Screen brightness [B]')}
            aria-label={t('Screen brightness: {value}%. Press to change.', { value: effectiveBrightness })}
          >
            {effectiveBrightness === 100 ? <Sun className="w-5 h-5 text-neutral-400" strokeWidth={1.5} /> : <SunDim className="w-5 h-5" strokeWidth={1.5} />}
            <span>{brightness === 'auto' ? `${t('Auto')} ${effectiveBrightness}%` : `${brightness}%`}</span>
          </button>

          <button
            onClick={() => openDialogOf('quran')}
            {...footerHintProps(t('Quran Recitation [Q]'))}
            className={`tv-footer-pill flex items-center gap-2 px-4 py-2.5 rounded-xl transition-colors duration-150 cursor-pointer text-[19px] font-medium whitespace-nowrap ${
              quran.active
                ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/35'
                : 'bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white'
            }`}
            title={t('Quran Recitation [Q]')}
          >
            <BookOpen className="w-5 h-5 text-neutral-400" strokeWidth={1.5} />
            <span>{quran.active ? <span className="font-arabic">{quran.surah.ar}</span> : t('Quran')}</span>
          </button>

          <button
            onClick={() => openDialogOf('adhkar')}
            {...footerHintProps(t('Morning & Evening Adhkar [A]'))}
            className="tv-footer-pill p-3 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white transition-colors duration-150 cursor-pointer"
            title={t('Morning & Evening Adhkar [A]')}
            aria-label={t('Morning & Evening Adhkar')}
          >
            <Sparkles className="w-5 h-5" strokeWidth={1.5} />
          </button>

          <button
            onClick={() => openDialogOf('sunpath')}
            {...footerHintProps(t('Sun Path [P]'))}
            className="tv-footer-pill p-3 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white transition-colors duration-150 cursor-pointer"
            title={t('Sun Path [P]')}
            aria-label={t('Sun Path')}
          >
            <Orbit className="w-5 h-5" strokeWidth={1.5} />
          </button>

          <button
            onClick={() => openDialogOf('announcements')}
            {...footerHintProps(t('Announcements [N]'))}
            className="tv-footer-pill p-3 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white transition-colors duration-150 cursor-pointer"
            title={t('Announcements [N]')}
            aria-label={t('Announcements')}
          >
            <Megaphone className="w-5 h-5 rtl:-scale-x-100" strokeWidth={1.5} />
          </button>

          <button
            onClick={toggleWallMode}
            {...footerHintProps(t(wallMode ? 'Exit Wall-Clock Mode [W]' : 'Wall-Clock Mode [W]'))}
            aria-pressed={wallMode}
            className={`tv-footer-pill p-3 rounded-xl transition-colors duration-150 cursor-pointer ${
              wallMode
                ? 'bg-amber-500/15 text-amber-200 border border-amber-400/35'
                : 'bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white'
            }`}
            title={t('Wall-Clock Mode [W]')}
            aria-label={t('Wall-Clock Mode')}
          >
            <Clock className="w-5 h-5" strokeWidth={1.5} />
          </button>

          <button
            onClick={() => openDialogOf('mosque')}
            {...footerHintProps(t('Choose Mosque'))}
            className="tv-footer-pill p-3 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white transition-colors duration-150 cursor-pointer"
            title={t('Choose Mosque')}
            aria-label={t('Choose Mosque')}
          >
            <MapPin className="w-5 h-5" strokeWidth={1.5} />
          </button>

          <button
            onClick={() => openDialogOf('azan')}
            {...footerHintProps(t('Azan Voices'))}
            className="tv-footer-pill p-3 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white transition-colors duration-150 cursor-pointer"
            title={t('Azan Voices')}
            aria-label={t('Azan Voices')}
          >
            <Music className="w-5 h-5" strokeWidth={1.5} />
          </button>

          <button
            onClick={cycleTheme}
            {...footerHintProps(t('Switch Theme [T]'))}
            className="tv-footer-pill flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white transition-colors duration-150 cursor-pointer text-[19px] font-medium whitespace-nowrap"
            title={t('Switch Theme [T]')}
          >
            <Palette className="w-5 h-5 text-neutral-400" strokeWidth={1.5} />
            <span>{themeLabel}</span>
          </button>

          <button
            onClick={toggleAutoAzan}
            {...footerHintProps(t(azanSettings.autoAzanEnabled ? 'Auto-Azan On [M]' : 'Auto-Azan Muted [M]'))}
            className={`tv-footer-pill p-3 rounded-xl transition-colors duration-150 cursor-pointer ${
              azanSettings.autoAzanEnabled
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                : 'bg-white/8 text-neutral-400'
            }`}
            title={t(azanSettings.autoAzanEnabled ? 'Auto-Azan On [M]' : 'Auto-Azan Muted [M]')}
            aria-label={t(azanSettings.autoAzanEnabled ? 'Auto-Azan On [M]' : 'Auto-Azan Muted [M]')}
            aria-pressed={azanSettings.autoAzanEnabled}
          >
            {azanSettings.autoAzanEnabled ? <Volume2 className="w-5 h-5" strokeWidth={1.5} /> : <VolumeX className="w-5 h-5" strokeWidth={1.5} />}
          </button>

          {!IN_ANDROID_APP && (
            <button
              onClick={toggleFullscreen}
              {...footerHintProps(t('Toggle Fullscreen [F]'))}
              className="tv-footer-pill p-3 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white transition-colors duration-150 cursor-pointer"
              title={t('Toggle Fullscreen [F]')}
              aria-label={t('Toggle Fullscreen [F]')}
            >
              {isFullscreen ? <Minimize className="w-5 h-5" strokeWidth={1.5} /> : <Maximize className="w-5 h-5" strokeWidth={1.5} />}
            </button>
          )}

          <button
            onClick={() => openDialogOf('help')}
            {...footerHintProps(t('Remote & Keyboard Shortcuts [?]'))}
            className="tv-footer-pill p-3 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-200 hover:text-white transition-colors duration-150 cursor-pointer"
            title={t('Remote & Keyboard Shortcuts [?]')}
            aria-label={t('Remote & Keyboard Shortcuts')}
          >
            <CircleHelp className="w-5 h-5" strokeWidth={1.5} />
          </button>

          {onClose && (
            <button
              onClick={onClose}
              {...footerHintProps(t('Exit TV View'))}
              className="tv-footer-pill px-4 py-2.5 rounded-xl bg-white/8 hover:bg-rose-500/25 text-neutral-200 hover:text-white text-[18px] font-medium transition-colors duration-150 cursor-pointer"
            >
              {t('Exit TV View')}
            </button>
          )}
        </div>
      </footer>

      {overlays}
    </div>
  );
};
