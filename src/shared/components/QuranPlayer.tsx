import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Languages, Moon, Pause, Play, Repeat, Search, Square, X } from 'lucide-react';
import { ScrollArrows } from './ScrollArrows';
import { IN_ANDROID_APP } from '../utils/androidApp';
import {
  BISMILLAH,
  arabicVolume,
  QuranPosition,
  QuranSettings,
  RECITERS,
  SURAHS,
  Surah,
  SurahText,
  VerseTiming,
  canAddEnglish,
  englishVerseUrl,
  getQuranPosition,
  getQuranSettings,
  hasSurah,
  hasVerseTimings,
  isEnglishReciter,
  loadRecitation,
  loadSurahText,
  resumeAfterEnglish,
  resumeStartSeconds,
  resumeTrack,
  saveQuranPosition,
  saveQuranSettings,
  stepSurah,
  verseAt,
  verseToTranslate
} from '../utils/quran';
import { I18n } from '../i18n';

export const SLEEP_TIMER_OPTIONS = [0, 15, 30, 60, 'surah'] as const;
export type SleepTimerMode = (typeof SLEEP_TIMER_OPTIONS)[number];

export function nextSleepTimer(current: SleepTimerMode): SleepTimerMode {
  return SLEEP_TIMER_OPTIONS[(SLEEP_TIMER_OPTIONS.indexOf(current) + 1) % SLEEP_TIMER_OPTIONS.length];
}

/** Filters the 114 surahs by number, English name, meaning, or Arabic name. */
export function filterSurahs(surahs: Surah[], query: string): Surah[] {
  const q = query.trim().toLowerCase();
  if (!q) return surahs;
  return surahs.filter(
    (s) =>
      String(s.n) === q ||
      s.en.toLowerCase().includes(q) ||
      s.meaning.toLowerCase().includes(q) ||
      s.ar.includes(q)
  );
}

export interface QuranPlayer {
  settings: QuranSettings;
  updateSettings: (changes: Partial<QuranSettings>) => void;
  /** A surah is loaded (playing, paused or loading) */
  active: boolean;
  playing: boolean;
  loading: boolean;
  error: string | null;
  pausedForPrayer: boolean;
  surah: Surah;
  verseIndex: number;
  /** The recitation has verse timings, so the verse being recited can be shown */
  timed: boolean;
  verseCount: number;
  progress: number;
  text: SurahText | null;
  sleepTimer: SleepTimerMode;
  sleepRemainingMin: number | null;
  cycleSleepTimer: () => void;
  /** Starts a surah, from the beginning or from a saved position in it */
  play: (surah?: number, from?: QuranPosition | null) => void;
  /** Carries on from where the recitation was paused or stopped */
  resume: () => void;
  toggle: () => void;
  /** After the prayer: carries on from where it paused for it */
  continueAfterPrayer: () => void;
  stop: () => void;
  next: () => void;
  previous: () => void;
  pauseForPrayer: () => void;
}

/** One Quran audio player for the TV, separate from the Azan's. */
export function useQuranPlayer(): QuranPlayer {
  const [settings, setSettings] = useState<QuranSettings>(getQuranSettings);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [active, setActive] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pausedForPrayer, setPausedForPrayer] = useState(false);
  const [verseIndex, setVerseIndex] = useState(0);
  const [timed, setTimed] = useState(true);
  const [progress, setProgress] = useState(0);
  const [text, setText] = useState<SurahText | null>(null);
  const [sleepTimer, setSleepTimer] = useState<SleepTimerMode>(0);
  const [sleepEndsAt, setSleepEndsAt] = useState<number | null>(null);
  const [sleepRemainingMin, setSleepRemainingMin] = useState<number | null>(null);
  const sleepTimerRef = useRef<SleepTimerMode>(0);
  sleepTimerRef.current = sleepTimer;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timingsRef = useRef<VerseTiming[]>([]);
  // A reciter with one file per verse: the files and the one playing (its verse index)
  const tracksRef = useRef<string[] | null>(null);
  const trackRef = useRef(0);
  /** With the Arabic and its translation as separate files: files per verse, and the translation's volume */
  const filesPerVerseRef = useRef(1);
  const translationVolumeRef = useRef(1);
  const trackVerse = () => Math.floor(trackRef.current / filesPerVerseRef.current);
  // English after each verse: a second player, the verse (index) it is reading or null
  // while the Arabic plays, the last verse read in English, and whether the surah ends after it
  const englishAudioRef = useRef<HTMLAudioElement | null>(null);
  const englishVerseRef = useRef<number | null>(null);
  const englishDoneRef = useRef(-1);
  const finishAfterEnglishRef = useRef(false);
  // Increases with every play/stop, so a slow request for an older surah is ignored
  const tokenRef = useRef(0);
  // The surah and reciter in the audio element, once its recitation has loaded
  const loadedRef = useRef<{ surah: number; reciter: number } | null>(null);
  const lastSaveRef = useRef(0);
  const activeRef = useRef(active);
  activeRef.current = active;
  const pausedForPrayerRef = useRef(pausedForPrayer);
  pausedForPrayerRef.current = pausedForPrayer;
  // Pause pressed (not the browser pausing a hidden page), so showing the page again doesn't play
  const userPausedRef = useRef(false);

  /** Remembers the exact place in the surah (also across reloads) */
  const savePosition = () => {
    const audio = audioRef.current;
    const loaded = loadedRef.current;
    if (!audio || !loaded || !(audio.currentTime > 0)) return;
    if (tracksRef.current) {
      // The time is within the verse's own file; in its translation, the verse starts again
      const first = trackRef.current % filesPerVerseRef.current === 0;
      saveQuranPosition({ ...loaded, time: first ? audio.currentTime : 0, verse: trackVerse() + 1 });
      return;
    }
    // While a verse's English is read, the Arabic waits at the verse's end: save a moment
    // before it, so carrying on (after a reload or a dropped connection) reads that English again
    const english = englishVerseRef.current !== null ? timingsRef.current[englishVerseRef.current] : undefined;
    const time = english ? Math.min(audio.currentTime, Math.max(english.from, english.to - 100) / 1000) : audio.currentTime;
    const timing = timingsRef.current[verseAt(timingsRef.current, time * 1000)];
    saveQuranPosition({ ...loaded, time, verse: timing ? timing.verse : 1 });
  };

  const updateSettings = useCallback((changes: Partial<QuranSettings>) => {
    setSettings((current) => {
      const next = { ...current, ...changes };
      saveQuranSettings(next);
      return next;
    });
  }, []);

  const getAudio = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.preload = 'auto';
    }
    return audioRef.current;
  };

  const getEnglishAudio = () => {
    if (!englishAudioRef.current) {
      englishAudioRef.current = new Audio();
      englishAudioRef.current.preload = 'auto';
    }
    return englishAudioRef.current;
  };

  /** The player the remote controls: the English while a verse's translation is read */
  const currentAudio = () => (englishVerseRef.current !== null ? englishAudioRef.current : audioRef.current);

  const stopEnglish = () => {
    englishVerseRef.current = null;
    const english = englishAudioRef.current;
    if (english) {
      english.pause();
      english.removeAttribute('src');
      english.load();
    }
  };

  const stop = useCallback(() => {
    tokenRef.current++;
    savePosition();
    loadedRef.current = null;
    stopEnglish();
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    setActive(false);
    setPlaying(false);
    setLoading(false);
    setPausedForPrayer(false);
    setError(null);
    setSleepTimer(0);
    setSleepEndsAt(null);
    setSleepRemainingMin(null);
  }, []);

  const cycleSleepTimer = useCallback(() => {
    setSleepTimer((current) => {
      const next = nextSleepTimer(current);
      if (typeof next === 'number' && next > 0) {
        setSleepEndsAt(Date.now() + next * 60_000);
        setSleepRemainingMin(next);
      } else {
        setSleepEndsAt(null);
        setSleepRemainingMin(null);
      }
      return next;
    });
  }, []);

  const play = useCallback(
    async (surahNumber?: number, from?: QuranPosition | null) => {
      const reciter = settingsRef.current.reciter;
      // A surah the reciter hasn't got: the next one he has
      const n = stepSurah(reciter, surahNumber ?? settingsRef.current.surah, 0);
      if (from?.surah !== n) from = null;
      const token = ++tokenRef.current;
      const audio = getAudio();
      audio.pause();
      stopEnglish();
      // Without the old surah's src, Play pressed while this one loads can't resume the old one
      audio.removeAttribute('src');
      loadedRef.current = null;
      userPausedRef.current = false;
      updateSettings({ surah: n });
      setActive(true);
      setLoading(true);
      setError(null);
      setPausedForPrayer(false);
      setVerseIndex(from ? from.verse - 1 : 0);
      setProgress(0);
      setText(null);
      timingsRef.current = [];
      tracksRef.current = null;
      loadSurahText(n)
        .then((t) => token === tokenRef.current && setText(t))
        .catch(() => {});
      try {
        const recitation = await loadRecitation(reciter, n);
        if (token !== tokenRef.current) return;
        timingsRef.current = recitation.timings;
        tracksRef.current = recitation.tracks ?? null;
        filesPerVerseRef.current = recitation.filesPerVerse ?? 1;
        translationVolumeRef.current = recitation.translationVolume ?? 1;
        trackRef.current = recitation.tracks
          ? resumeTrack(from, n, recitation.tracks.length / filesPerVerseRef.current) * filesPerVerseRef.current
          : 0;
        setTimed(recitation.timings.length > 0 || !!recitation.tracks);
        loadedRef.current = { surah: n, reciter };
        audio.volume = arabicVolume(reciter, settingsRef.current.englishAfterVerse);
        audio.src = recitation.tracks ? recitation.tracks[trackRef.current] : recitation.url;
        const start = resumeStartSeconds(from, n, reciter, recitation.timings);
        // The English follows the verses from here on (not those before the place it carries on from)
        englishDoneRef.current = verseAt(recitation.timings, start * 1000) - 1;
        preloadEnglishRef.current();
        if (start > 0) {
          await new Promise<void>((resolve) => {
            const done = () => {
              audio.removeEventListener('loadedmetadata', done);
              audio.removeEventListener('error', done);
              resolve();
            };
            audio.addEventListener('loadedmetadata', done);
            audio.addEventListener('error', done);
          });
          if (token !== tokenRef.current) return;
          if (audio.duration && start < audio.duration - 1) audio.currentTime = start;
        }
        await audio.play();
      } catch (err: any) {
        if (token !== tokenRef.current || err?.name === 'AbortError') return;
        setLoading(false);
        setError('Could not load the recitation. Check the internet connection.');
      }
    },
    [updateSettings]
  );

  // A TV can deliver one remote press both as a key and as a media-session action
  const lastCommandRef = useRef({ name: '', at: 0 });
  const isRepeat = (name: string) => {
    const now = Date.now();
    const repeat = lastCommandRef.current.name === name && now - lastCommandRef.current.at < 400;
    lastCommandRef.current = { name, at: now };
    return repeat;
  };

  const resume = useCallback(() => {
    const surahNumber = settingsRef.current.surah;
    play(surahNumber, getQuranPosition());
  }, [play]);
  const resumeRef = useRef(resume);
  resumeRef.current = resume;

  const toggle = useCallback(() => {
    if (isRepeat('toggle')) return;
    const audio = currentAudio();
    // Nothing loaded, or the stream broke (e.g. the connection dropped during a long pause): reload at the saved place
    if (!active || !audio?.getAttribute('src') || error || audio.error) {
      resume();
      return;
    }
    setPausedForPrayer(false);
    if (audio.paused) {
      userPausedRef.current = false;
      audio.play().catch((err) => {
        if (err?.name !== 'AbortError') resume();
      });
    } else {
      userPausedRef.current = true;
      audio.pause();
    }
  }, [active, error, resume]);

  const continueAfterPrayer = useCallback(() => {
    const audio = currentAudio();
    setPausedForPrayer(false);
    // The stream may have timed out during the prayer: then reload at the saved place
    if (!audio?.getAttribute('src') || audio.error || error) {
      resume();
      return;
    }
    userPausedRef.current = false;
    audio.play().catch((err) => {
      if (err?.name !== 'AbortError') resume();
    });
  }, [error, resume]);

  const next = useCallback(() => {
    if (!isRepeat('next')) play(stepSurah(settingsRef.current.reciter, settingsRef.current.surah, 1));
  }, [play]);
  const previous = useCallback(() => {
    if (!isRepeat('previous')) play(stepSurah(settingsRef.current.reciter, settingsRef.current.surah, -1));
  }, [play]);

  const pauseForPrayer = useCallback(() => {
    const audio = currentAudio();
    if (audio && !audio.paused) {
      audio.pause();
      setPausedForPrayer(true);
    }
  }, []);

  // Audio events; the handlers read the latest settings through refs
  const nextRef = useRef(next);
  nextRef.current = next;
  const stopRef = useRef(stop);
  stopRef.current = stop;
  // Runs often while the Arabic plays with the English on (timeupdate alone comes only ~4 times a second)
  const checkEnglishRef = useRef(() => {});
  const preloadEnglishRef = useRef(() => {});
  const endEnglishRef = useRef((_resume: boolean) => {});
  useEffect(() => {
    const audio = getAudio();
    const english = getEnglishAudio();

    const finishSurah = () => {
      // Finished: nothing to carry on from
      loadedRef.current = null;
      saveQuranPosition(null);
      if (sleepTimerRef.current === 'surah') {
        stopRef.current();
        return;
      }
      if (settingsRef.current.continuous) {
        lastCommandRef.current = { name: '', at: 0 };
        nextRef.current();
      }
      else stopRef.current();
    };

    const englishOn = () =>
      settingsRef.current.englishAfterVerse && !!loadedRef.current && canAddEnglish(loadedRef.current.reciter);

    /** The Arabic of verse `index` has ended: pause it and read the verse in English */
    const startEnglish = (index: number, finishAfter: boolean) => {
      const timing = timingsRef.current[index];
      const loaded = loadedRef.current;
      if (!timing || !loaded) return;
      englishVerseRef.current = index;
      englishDoneRef.current = index;
      finishAfterEnglishRef.current = finishAfter;
      audio.pause();
      setVerseIndex(index);
      // Usually loaded already, while the Arabic was recited (preloadEnglish)
      const url = englishVerseUrl(loaded.surah, timing.verse);
      // (and fetched again if that load failed, e.g. the connection dropped for a moment)
      if (english.src !== url || english.error) english.src = url;
      english.play().catch((err) => {
        if (err?.name !== 'AbortError') endEnglish();
      });
    };

    /**
     * The English has been read (or couldn't be, or was turned off): on with the Arabic, or
     * the surah is over. Without `resume` (turned off while paused) the Arabic waits for Play.
     */
    const endEnglish = (resume = true) => {
      const index = englishVerseRef.current;
      if (index === null) return;
      englishVerseRef.current = null;
      english.pause();
      // Back to a moment before the verse's end (resumeAfterEnglish)
      const timing = timingsRef.current[index];
      if (timing) audio.currentTime = resumeAfterEnglish(timing, audio.currentTime);
      if (finishAfterEnglishRef.current) {
        if (resume) finishSurah();
        else {
          // Paused on the last verse: the Arabic has ended, so Play would start the surah again
          loadedRef.current = null;
          saveQuranPosition(null);
          stopRef.current();
        }
      } else if (resume) {
        audio.play().catch(() => {});
      }
      preloadEnglish();
    };
    endEnglishRef.current = endEnglish;

    /**
     * Loads the next verse's English into the (idle) English player while the Arabic is
     * recited, so it starts the moment the verse ends instead of after a download.
     */
    const preloadEnglish = () => {
      const loaded = loadedRef.current;
      const timing = timingsRef.current[englishDoneRef.current + 1];
      if (englishVerseRef.current !== null || !loaded || !timing || !englishOn()) return;
      const url = englishVerseUrl(loaded.surah, timing.verse);
      if (english.src !== url) {
        english.src = url;
        english.load();
      }
    };
    preloadEnglishRef.current = preloadEnglish;
    const onEnglishDone = () => endEnglish();

    checkEnglishRef.current = () => {
      if (englishVerseRef.current !== null || tracksRef.current || audio.paused || !englishOn()) return;
      const timings = timingsRef.current;
      const index = verseToTranslate(timings, audio.currentTime * 1000, englishDoneRef.current);
      if (index !== null) startEnglish(index, false);
    };
    const onPlaying = () => {
      setPlaying(true);
      setLoading(false);
    };
    const onPause = () => {
      setPlaying(false);
      savePosition();
    };
    const onWaiting = () => setLoading(true);
    const onTime = () => {
      const tracks = tracksRef.current;
      if (tracks) {
        setVerseIndex(trackVerse());
        const withinVerse = audio.duration ? audio.currentTime / audio.duration : 0;
        setProgress(Math.round(((trackRef.current + withinVerse) / tracks.length) * 1000) / 1000);
      } else if (englishVerseRef.current === null) {
        const ms = audio.currentTime * 1000;
        const timing = timingsRef.current[verseAt(timingsRef.current, ms)];
        setVerseIndex(timing ? timing.verse - 1 : 0);
        // Rounded so the screen re-renders only when the bar visibly moves
        if (audio.duration) setProgress(Math.round((audio.currentTime / audio.duration) * 1000) / 1000);
      }
      checkEnglishRef.current();
      if (!audio.paused && Date.now() - lastSaveRef.current > 3000) {
        lastSaveRef.current = Date.now();
        savePosition();
      }
    };
    const onEnded = () => {
      // The last verse's English is still to be read
      const last = timingsRef.current.length - 1;
      if (!tracksRef.current && englishOn() && englishDoneRef.current < last) {
        startEnglish(last, true);
        return;
      }
      // One file per verse: on to the next verse's
      const tracks = tracksRef.current;
      if (tracks && trackRef.current < tracks.length - 1) {
        trackRef.current++;
        setVerseIndex(trackVerse());
        if (filesPerVerseRef.current > 1) {
          audio.volume = trackRef.current % filesPerVerseRef.current === 0 ? 1 : translationVolumeRef.current;
        }
        audio.src = tracks[trackRef.current];
        audio.play().catch((err) => {
          if (err?.name !== 'AbortError') onError();
        });
        return;
      }
      finishSurah();
    };
    const onError = () => {
      if (!audio.getAttribute('src')) return;
      savePosition();
      setLoading(false);
      setPlaying(false);
      setError('Could not load the recitation. Check the internet connection.');
    };
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    // The English player's events
    const onEnglishPlaying = () => {
      setPlaying(true);
      setLoading(false);
    };
    const onEnglishPause = () => {
      if (englishVerseRef.current !== null) setPlaying(false);
    };
    english.addEventListener('playing', onEnglishPlaying);
    english.addEventListener('pause', onEnglishPause);
    english.addEventListener('waiting', onWaiting);
    english.addEventListener('ended', onEnglishDone);
    // A verse that won't load is skipped, not the recitation
    english.addEventListener('error', onEnglishDone);
    return () => {
      english.removeEventListener('playing', onEnglishPlaying);
      english.removeEventListener('pause', onEnglishPause);
      english.removeEventListener('waiting', onWaiting);
      english.removeEventListener('ended', onEnglishDone);
      english.removeEventListener('error', onEnglishDone);
      english.pause();
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.pause();
    };
  }, []);

  const englishCanPlay = settings.englishAfterVerse && active && !!loadedRef.current && canAddEnglish(loadedRef.current.reciter);
  useEffect(() => {
    if (!playing || !englishCanPlay) return;
    const timer = setInterval(() => checkEnglishRef.current(), 50);
    return () => clearInterval(timer);
  }, [playing, englishCanPlay]);

  // Turned on part way through a surah: the English starts with the verse being recited.
  // Turned off while a translation is read: back to the Arabic.
  useEffect(() => {
    const audio = audioRef.current;
    if (audio && loadedRef.current) audio.volume = arabicVolume(loadedRef.current.reciter, settings.englishAfterVerse);
    if (settings.englishAfterVerse) {
      if (audio && englishVerseRef.current === null) englishDoneRef.current = verseAt(timingsRef.current, audio.currentTime * 1000) - 1;
      preloadEnglishRef.current();
    } else {
      endEnglishRef.current(!englishAudioRef.current?.paused);
    }
  }, [settings.englishAfterVerse]);

  // The TV or browser pausing the audio while the app is hidden (another app, the TV's
  // screensaver, a minimised window): carry on from the same place when it's shown again
  useEffect(() => {
    let playingWhenHidden = false;
    const onVisibility = () => {
      const audio = currentAudio();
      if (!audio) return;
      if (document.visibilityState === 'hidden') {
        playingWhenHidden = !audio.paused;
        userPausedRef.current = false;
        savePosition();
        return;
      }
      if (!playingWhenHidden) return;
      playingWhenHidden = false;
      if (!audio.paused || userPausedRef.current || pausedForPrayerRef.current || !activeRef.current) return;
      if (audio.getAttribute('src') && !audio.error) audio.play().catch(() => resumeRef.current());
      else resumeRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', savePosition);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', savePosition);
    };
  }, []);

  const surah = SURAHS[settings.surah - 1];
  const reciter = RECITERS.find((r) => r.id === settings.reciter) ?? RECITERS[0];

  // The remote's media keys (play/pause, next/previous track) through the Media Session API
  useEffect(() => {
    const session = typeof navigator !== 'undefined' ? navigator.mediaSession : undefined;
    if (!session) return;
    const actions: MediaSessionAction[] = ['play', 'pause', 'nexttrack', 'previoustrack', 'stop'];
    if (!active) {
      // Stopped: the remote's media keys must not start it again
      try {
        session.metadata = null;
        for (const action of actions) session.setActionHandler(action, null);
      } catch {}
      return;
    }
    try {
      session.metadata = new MediaMetadata({ title: `${surah.ar} • ${surah.en}`, artist: reciter.name, album: 'Quran' });
      session.setActionHandler('play', toggle);
      session.setActionHandler('pause', toggle);
      session.setActionHandler('nexttrack', next);
      session.setActionHandler('previoustrack', previous);
      session.setActionHandler('stop', stop);
    } catch {}
  }, [active, surah, reciter, toggle, next, previous, stop]);

  // Sleep timer countdown & 5-second gentle fade-out before stopping
  useEffect(() => {
    if (!active || !sleepEndsAt) return;
    const baseVolume = loadedRef.current
      ? arabicVolume(loadedRef.current.reciter, settingsRef.current.englishAfterVerse)
      : 1;
    const tick = () => {
      const remainingMs = sleepEndsAt - Date.now();
      if (remainingMs <= 0) {
        stopRef.current();
        return;
      }
      setSleepRemainingMin(Math.max(1, Math.ceil(remainingMs / 60_000)));
      if (remainingMs <= 5000) {
        const fade = Math.max(0, remainingMs / 5000);
        if (audioRef.current) audioRef.current.volume = baseVolume * fade;
        if (englishAudioRef.current) englishAudioRef.current.volume = fade;
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      clearInterval(id);
      if (audioRef.current) audioRef.current.volume = baseVolume;
      if (englishAudioRef.current) englishAudioRef.current.volume = 1;
    };
  }, [active, sleepEndsAt]);

  return {
    settings,
    updateSettings,
    active,
    playing,
    loading,
    error,
    pausedForPrayer,
    surah,
    verseIndex,
    timed,
    verseCount: surah.verses,
    progress,
    text,
    sleepTimer,
    sleepRemainingMin,
    cycleSleepTimer,
    play,
    resume,
    toggle,
    continueAfterPrayer,
    stop,
    next,
    previous,
    pauseForPrayer
  };
}

/** 125 -> "2:05", 3725 -> "1:02:05" */
export function formatDuration(seconds: number): string {
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export function reciterName(id: number, i18n: I18n): string {
  const reciter = RECITERS.find((r) => r.id === id) ?? RECITERS[0];
  return i18n.isArabic ? reciter.nameAr : reciter.name;
}

/** Frequently recited surahs offered as 1-click shortcuts in the Quran picker. */
export const FREQUENT_SURAHS = [1, 2, 18, 36, 55, 56, 67] as const;

export interface SurahRange {
  id: 'all' | '1-20' | '21-50' | '51-80' | '81-114';
  label: string;
  from: number;
  to: number;
}

export const SURAH_RANGES: SurahRange[] = [
  { id: 'all', label: 'All', from: 1, to: 114 },
  { id: '1-20', label: '1–20', from: 1, to: 20 },
  { id: '21-50', label: '21–50', from: 21, to: 50 },
  { id: '51-80', label: '51–80', from: 51, to: 80 },
  { id: '81-114', label: '81–114', from: 81, to: 114 }
];

export function surahsInRange(rangeId: SurahRange['id']): Surah[] {
  const range = SURAH_RANGES.find((r) => r.id === rangeId) ?? SURAH_RANGES[0];
  return SURAHS.filter((s) => s.n >= range.from && s.n <= range.to);
}

/** Verse text sizes, largest first; a long verse steps down until it fits the panel */
const VERSE_SIZES = [64, 56, 48, 42, 36, 31, 27, 23, 20];
const PHONE_VERSE_SIZES = [32, 28, 24, 21, 18, 16];

interface QuranNowPlayingProps {
  player: QuranPlayer;
  i18n: I18n;
  showTranslation: boolean;
  onChoose: () => void;
  /** Native responsive layout on phones instead of CSS-zooming the TV panel */
  phone?: boolean;
}

/** Fills the Hadith panel while the Quran is playing: the verse being recited, with controls. */
export const QuranNowPlaying: React.FC<QuranNowPlayingProps> = ({ player, i18n, showTranslation, onChoose, phone }) => {
  const { t } = i18n;
  const { surah, text, verseIndex } = player;
  // Without verse timings the verse isn't known: show the surah's name instead
  const arabic = player.timed ? text?.arabic[verseIndex] : undefined;
  const english = player.timed ? text?.english[verseIndex] : undefined;
  const prevArabic = player.timed && verseIndex > 0 ? text?.arabic[verseIndex - 1] : undefined;
  const nextArabic = player.timed && text && verseIndex < text.arabic.length - 1 ? text.arabic[verseIndex + 1] : undefined;
  const verseNumber = verseIndex + 1;
  const showBismillah = player.timed && verseIndex === 0 && surah.bismillah && surah.n !== 1;
  const showContextVerses = !phone && !!arabic && arabic.length < 180 && !showBismillah;
  // English audio (a reading, or after each verse) shows its translation whatever the Hadith language
  const englishAudio = isEnglishReciter(player.settings.reciter) || (player.settings.englishAfterVerse && canAddEnglish(player.settings.reciter));
  const translationShown = (showTranslation || englishAudio) && english && (arabic?.length ?? 0) < 520;
  const sizes = phone ? PHONE_VERSE_SIZES : VERSE_SIZES;
  const verseAreaRef = useRef<HTMLDivElement>(null);
  const [sizeStep, setSizeStep] = useState(0);
  useLayoutEffect(() => setSizeStep(0), [arabic, translationShown, phone]);
  useLayoutEffect(() => {
    const area = verseAreaRef.current;
    if (area && area.scrollHeight > area.clientHeight + 1 && sizeStep < sizes.length - 1) setSizeStep(sizeStep + 1);
  }, [sizeStep, arabic, translationShown, sizes.length]);
  const fontSize = sizes[Math.min(sizeStep, sizes.length - 1)];

  const status = player.error
    ? t(player.error)
    : player.pausedForPrayer
    ? t('Paused for the prayer')
    : player.loading
    ? t('Loading…')
    : !player.playing
    ? t('Paused')
    : null;

  if (phone) {
    const phoneBtn = 'p-3 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/8 active:bg-white/16 text-white transition-colors duration-150 cursor-pointer';
    return (
      <div className="bg-[var(--tv-panel)] flex flex-col gap-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-emerald-300 text-xs font-medium shrink-0">
            <BookOpen className="w-4 h-4" strokeWidth={1.5} />
            <span>{t('Quran Recitation')}</span>
            {player.playing && (
              <span className="inline-flex items-end gap-0.5 h-3 ms-0.5" aria-hidden="true">
                <span className="quran-wave-bar w-0.5 h-full bg-emerald-300 rounded-sm" style={{ animationDelay: '0ms' }} />
                <span className="quran-wave-bar w-0.5 h-full bg-emerald-300 rounded-sm" style={{ animationDelay: '180ms' }} />
                <span className="quran-wave-bar w-0.5 h-full bg-emerald-300 rounded-sm" style={{ animationDelay: '340ms' }} />
              </span>
            )}
          </div>
          <div className="text-end min-w-0">
            <div className="text-base font-medium text-white truncate">
              <span className="font-arabic">سورة {surah.ar}</span>
              {!i18n.isArabic && <bdi className="text-neutral-400 text-xs font-normal"> · {surah.en}</bdi>}
            </div>
            <div className="text-xs text-neutral-400 truncate">{reciterName(player.settings.reciter, i18n)}</div>
          </div>
        </div>

        <div ref={verseAreaRef} className="min-h-[180px] max-h-[300px] flex flex-col items-center justify-center gap-3 overflow-hidden text-center py-2">
          {showBismillah && <div className="font-arabic text-xl text-amber-300/90">{BISMILLAH}</div>}
          {arabic ? (
            <p dir="rtl" lang="ar" data-latin-digits className="font-arabic leading-[1.8] text-white" style={{ fontSize }}>
              {arabic} <span className="text-amber-400/80 whitespace-nowrap">﴿{verseNumber.toLocaleString('ar-EG')}﴾</span>
            </p>
          ) : (
            <p className="font-arabic text-3xl text-white/80">سورة {surah.ar}</p>
          )}
          {translationShown && (
            <p dir="ltr" lang="en" className="font-serif text-sm leading-snug text-neutral-300">
              {english} <span className="text-neutral-500">({surah.n}:{verseNumber})</span>
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div className="h-1 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full w-full bg-emerald-400 origin-left rtl:origin-right transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ transform: `scaleX(${player.progress})` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-xs text-neutral-300">
            <span>{player.timed && t('Verse {n} of {total}', { n: verseNumber, total: player.verseCount })}</span>
            {status && <span className={player.error ? 'text-rose-300' : 'text-amber-300'}>{status}</span>}
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button onClick={player.previous} className={phoneBtn} title={t('Previous Surah')} aria-label={t('Previous Surah')}>
                <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
              </button>
              <button
                onClick={player.toggle}
                className="p-3 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-emerald-500 active:bg-emerald-400 text-neutral-950 cursor-pointer"
                title={t(player.playing ? 'Pause' : 'Play')}
                aria-label={t(player.playing ? 'Pause' : 'Play')}
              >
                {player.playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
              </button>
              <button onClick={player.next} className={phoneBtn} title={t('Next Surah')} aria-label={t('Next Surah')}>
                <ChevronRight className="w-5 h-5 rtl:rotate-180" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={player.cycleSleepTimer}
                aria-pressed={player.sleepTimer !== 0}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold cursor-pointer ${
                  player.sleepTimer !== 0
                    ? 'bg-amber-500/20 border border-amber-400/40 text-amber-200'
                    : 'bg-white/8 active:bg-white/16 text-neutral-300'
                }`}
                title={t('Sleep Timer')}
              >
                <Moon className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>
                  {player.sleepTimer === 0
                    ? t('Sleep')
                    : player.sleepTimer === 'surah'
                      ? t('End of Surah')
                      : t('{n} min', { n: player.sleepRemainingMin ?? player.sleepTimer })}
                </span>
              </button>
              <button onClick={onChoose} className="px-3.5 py-2.5 min-h-[44px] rounded-xl bg-white/10 active:bg-white/20 text-white text-xs font-semibold cursor-pointer">
                {t('Choose Surah')}
              </button>
              <button onClick={player.stop} className={phoneBtn} title={t('Stop and show Hadiths')} aria-label={t('Stop and show Hadiths')}>
                <Square className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const controlClass = 'p-4 rounded-xl bg-white/8 hover:bg-white/16 text-white transition-colors duration-150 cursor-pointer';

  return (
    <div className="absolute inset-0 z-20 bg-[var(--tv-panel)] flex flex-col px-12 py-10">
      <div className="shrink-0 flex items-center justify-between gap-6">
        <div className="inline-flex items-center gap-3 text-emerald-300 text-[22px] font-medium whitespace-nowrap">
          <BookOpen className="w-6 h-6" strokeWidth={1.5} />
          <span>{t('Quran Recitation')}</span>
          {player.playing && (
            <span className="inline-flex items-end gap-1 h-4 ms-1" aria-hidden="true">
              <span className="quran-wave-bar w-1 h-full bg-emerald-300 rounded-sm" style={{ animationDelay: '0ms' }} />
              <span className="quran-wave-bar w-1 h-full bg-emerald-300 rounded-sm" style={{ animationDelay: '180ms' }} />
              <span className="quran-wave-bar w-1 h-full bg-emerald-300 rounded-sm" style={{ animationDelay: '340ms' }} />
            </span>
          )}
        </div>
        <div className="text-end min-w-0">
          <div className="text-[32px] font-medium text-white whitespace-nowrap">
            <span className="font-arabic">سورة {surah.ar}</span>
            {!i18n.isArabic && <bdi className="text-neutral-400 text-[22px] font-normal"> · {surah.en} ({surah.meaning})</bdi>}
          </div>
          <div className="text-[20px] text-neutral-400 truncate">{reciterName(player.settings.reciter, i18n)}</div>
        </div>
      </div>

      {/* Scripture rests completely still — carried by type and calm space */}
      <div ref={verseAreaRef} className="flex-1 min-h-0 flex flex-col items-center justify-center gap-5 overflow-hidden text-center py-4">
        {showBismillah && <div className="font-arabic text-[40px] text-amber-300/90">{BISMILLAH}</div>}
        {showContextVerses && prevArabic && (
          <p dir="rtl" lang="ar" data-latin-digits className="font-arabic text-[26px] text-white/20 line-clamp-1 max-w-[90%]">
            {prevArabic} <span className="text-amber-400/25">﴿{(verseNumber - 1).toLocaleString('ar-EG')}﴾</span>
          </p>
        )}
        <div className="flex flex-col items-center gap-5 max-w-full">
          {arabic ? (
            <p dir="rtl" lang="ar" data-latin-digits className="font-arabic leading-[1.75] text-white" style={{ fontSize }}>
              {arabic} <span className="text-amber-400/80 whitespace-nowrap">﴿{verseNumber.toLocaleString('ar-EG')}﴾</span>
            </p>
          ) : (
            <p className="font-arabic text-[64px] text-white/80">سورة {surah.ar}</p>
          )}
          {translationShown && (
            <p dir="ltr" lang="en" className="font-serif leading-snug text-neutral-300 max-w-[95%]" style={{ fontSize: Math.min(28, Math.max(20, fontSize * 0.5)) }}>
              {english} <span className="text-neutral-500">({surah.n}:{verseNumber})</span>
            </p>
          )}
        </div>
        {showContextVerses && nextArabic && (
          <p dir="rtl" lang="ar" data-latin-digits className="font-arabic text-[26px] text-white/20 line-clamp-1 max-w-[90%]">
            {nextArabic} <span className="text-amber-400/25">﴿{(verseNumber + 1).toLocaleString('ar-EG')}﴾</span>
          </p>
        )}
      </div>

      <div className="shrink-0 flex flex-col gap-4">
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full w-full bg-emerald-400 origin-left rtl:origin-right transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `scaleX(${player.progress})` }}
          />
        </div>
        <div className="flex items-center justify-between gap-6">
          <div className="text-[22px] text-neutral-300 whitespace-nowrap">
            {player.timed && t('Verse {n} of {total}', { n: verseNumber, total: player.verseCount })}
            {status && <span className={`${player.timed ? 'ms-4 ' : ''}${player.error ? 'text-rose-300' : 'text-amber-300'}`}>{status}</span>}
          </div>
          <div className="flex items-center gap-3">
            <button onClick={player.previous} className={controlClass} title={t('Previous Surah')} aria-label={t('Previous Surah')}>
              <ChevronLeft className="w-7 h-7 rtl:rotate-180" />
            </button>
            <button
              onClick={player.toggle}
              className="p-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-neutral-950 cursor-pointer"
              title={t(player.playing ? 'Pause' : 'Play')}
              aria-label={t(player.playing ? 'Pause' : 'Play')}
            >
              {player.playing ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7" />}
            </button>
            <button onClick={player.next} className={controlClass} title={t('Next Surah')} aria-label={t('Next Surah')}>
              <ChevronRight className="w-7 h-7 rtl:rotate-180" />
            </button>
            <button
              onClick={player.cycleSleepTimer}
              aria-pressed={player.sleepTimer !== 0}
              className={`inline-flex items-center gap-2.5 px-5 py-4 rounded-2xl text-[20px] font-semibold cursor-pointer transition-colors duration-150 ${
                player.sleepTimer !== 0
                  ? 'bg-amber-500/20 border border-amber-400/45 text-amber-200'
                  : 'bg-white/8 hover:bg-white/16 text-neutral-200'
              }`}
              title={t('Sleep Timer')}
            >
              <Moon className="w-6 h-6" strokeWidth={1.5} />
              <span>
                {player.sleepTimer === 0
                  ? t('Sleep Timer')
                  : player.sleepTimer === 'surah'
                    ? t('End of Surah')
                    : t('{n} min', { n: player.sleepRemainingMin ?? player.sleepTimer })}
              </span>
            </button>
            <button onClick={onChoose} className="px-5 py-4 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-[20px] font-semibold cursor-pointer">
              {t('Choose Surah')}
            </button>
            <button onClick={player.stop} className={controlClass} title={t('Stop and show Hadiths')} aria-label={t('Stop and show Hadiths')}>
              <Square className="w-7 h-7" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface QuranDialogProps {
  player: QuranPlayer;
  i18n: I18n;
  onClose: () => void;
  /** A surah was picked and is starting */
  onPlay: () => void;
  onStop: () => void;
  /** Native responsive layout on phones */
  phone?: boolean;
}

/** Remote-friendly picker: reciter, frequent surahs, range tabs, and the 114 surahs. */
export const QuranDialog: React.FC<QuranDialogProps> = ({ player, i18n, onClose, onPlay, onStop, phone }) => {
  const { t } = i18n;
  const currentRef = useRef<HTMLButtonElement>(null);
  const { settings } = player;
  const [rangeId, setRangeId] = useState<SurahRange['id']>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!phone) {
      currentRef.current?.focus();
      currentRef.current?.scrollIntoView({ block: 'center' });
    }
  }, [phone]);

  // Where the last recitation of the current surah stopped (e.g. before the app was closed)
  const savedPosition = getQuranPosition();
  const saved =
    savedPosition?.surah === settings.surah && savedPosition.time > 10 && hasSurah(settings.reciter, savedPosition.surah) ? savedPosition : null;
  // The surah shown as chosen: for a reciter without the chosen surah, the next one he has
  const chosenSurah = stepSurah(settings.reciter, settings.surah, 0);
  const reciterRowRef = useRef<HTMLDivElement>(null);
  const surahListRef = useRef<HTMLDivElement>(null);
  const reciterIndex = Math.max(0, RECITERS.findIndex((r) => r.id === settings.reciter));
  const chooseReciter = (index: number) => {
    player.updateSettings({ reciter: RECITERS[(index + RECITERS.length) % RECITERS.length].id });
  };
  const visibleSurahs = useMemo(
    () => (search.trim() ? filterSurahs(SURAHS, search) : surahsInRange(rangeId)),
    [rangeId, search]
  );

  // Keep the chosen reciter in view in the scrolling row
  useEffect(() => {
    reciterRowRef.current
      ?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [settings.reciter]);

  const startSurah = (n: number) => {
    player.play(n);
    onPlay();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/85 ${
        phone ? 'p-3' : 'px-24 py-10'
      }`}
    >
      <div
        className={`w-full max-h-full flex flex-col bg-[var(--tv-dialog)] border border-white/10 shadow-2xl ${
          phone ? 'max-w-lg rounded-2xl p-4' : 'max-w-[1500px] rounded-[24px] p-10'
        }`}
      >
        <div className={`shrink-0 flex items-center justify-between gap-4 border-b border-white/10 ${phone ? 'pb-3 mb-3' : 'pb-5 mb-5'}`}>
          <div>
            <h3 className={`font-serif leading-tight font-bold text-white ${phone ? 'text-2xl' : 'text-[48px]'}`}>{t('Quran Recitation')}</h3>
            <p className={`text-neutral-400 ${phone ? 'text-xs' : 'text-[22px]'}`}>{t('Choose a surah to start. It pauses by itself for the Adhan.')}</p>
          </div>
          <button
            onClick={onClose}
            className={`shrink-0 bg-white/10 hover:bg-white/20 text-neutral-200 cursor-pointer ${phone ? 'p-2.5 rounded-xl' : 'p-4 rounded-2xl'}`}
            title={t('Close')}
            aria-label={t('Close')}
          >
            <X className={phone ? 'w-5 h-5' : 'w-8 h-8'} />
          </button>
        </div>

        {/* Reciter row */}
        <div className={`shrink-0 flex items-center ${phone ? 'gap-1.5 mb-3' : 'gap-3 mb-4'}`}>
          {!phone && <span className="shrink-0 text-[24px] text-neutral-400">{t('Reciter')}</span>}
          <button
            onClick={() => chooseReciter(reciterIndex - 1)}
            className={`shrink-0 bg-white/10 hover:bg-white/20 text-neutral-200 cursor-pointer ${phone ? 'p-2 rounded-xl' : 'p-4 rounded-2xl'}`}
            title={t('Previous reciter')}
            aria-label={t('Previous reciter')}
          >
            <ChevronLeft className={phone ? 'w-5 h-5 rtl:rotate-180' : 'w-8 h-8 rtl:rotate-180'} />
          </button>
          <div ref={reciterRowRef} className={`flex-1 min-w-0 flex overflow-x-auto scroll-smooth [scrollbar-width:thin] ${phone ? 'gap-2 py-1' : 'gap-3 p-2'}`}>
            {RECITERS.map((r, i) => {
              const selected = i === reciterIndex;
              return (
                <button
                  key={r.id}
                  onClick={() => chooseReciter(i)}
                  aria-pressed={selected}
                  className={`shrink-0 font-semibold whitespace-nowrap cursor-pointer border ${
                    phone ? 'px-3.5 py-2 rounded-xl text-xs' : 'px-6 py-4 rounded-3xl text-[24px]'
                  } ${
                    selected ? 'bg-amber-500 text-neutral-950 border-amber-400' : 'bg-white/5 hover:bg-white/15 text-white border-white/10'
                  }`}
                >
                  {i18n.isArabic ? r.nameAr : r.name}
                </button>
              );
            })}
          </div>
          <button
            onClick={() => chooseReciter(reciterIndex + 1)}
            className={`shrink-0 bg-white/10 hover:bg-white/20 text-neutral-200 cursor-pointer ${phone ? 'p-2 rounded-xl' : 'p-4 rounded-2xl'}`}
            title={t('Next reciter')}
            aria-label={t('Next reciter')}
          >
            <ChevronRight className={phone ? 'w-5 h-5 rtl:rotate-180' : 'w-8 h-8 rtl:rotate-180'} />
          </button>
        </div>

        {/* Playback options */}
        <div className={`shrink-0 flex items-center flex-wrap ${phone ? 'gap-2 mb-3' : 'gap-4 mb-4'}`}>
          <button
            onClick={() => player.updateSettings({ continuous: !settings.continuous })}
            aria-pressed={settings.continuous}
            className={`flex items-center font-semibold cursor-pointer ${
              phone ? 'gap-2 px-3 py-2 min-h-[40px] rounded-xl text-xs' : 'gap-3 px-6 py-3.5 rounded-2xl text-[22px]'
            } ${
              settings.continuous ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-white/5 text-neutral-300 border border-white/10'
            }`}
          >
            <Repeat className={phone ? 'w-4 h-4 shrink-0' : 'w-6 h-6 shrink-0'} />
            <span>{t(settings.continuous ? 'Continue to the next surah' : 'Stop after this surah')}</span>
          </button>
          {(() => {
            const available = canAddEnglish(settings.reciter);
            const on = available && settings.englishAfterVerse;
            const label = available
              ? on ? t('English translation after each verse') : t('No English translation')
              : isEnglishReciter(settings.reciter) ? t('Already includes English') : t('English translation not available for this reciter');
            return (
              <button
                onClick={() => player.updateSettings({ englishAfterVerse: !settings.englishAfterVerse })}
                disabled={!available}
                aria-pressed={on}
                className={`flex items-center font-semibold ${
                  phone ? 'gap-2 px-3 py-2 min-h-[40px] rounded-xl text-xs' : 'gap-3 px-6 py-3.5 rounded-2xl text-[22px] whitespace-nowrap'
                } ${
                  !available
                    ? 'bg-white/5 text-neutral-500 border border-white/5 opacity-60 cursor-not-allowed'
                    : on ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 cursor-pointer' : 'bg-white/5 text-neutral-300 border border-white/10 cursor-pointer'
                }`}
              >
                <Languages className={phone ? 'w-4 h-4 shrink-0' : 'w-6 h-6 shrink-0'} />
                <span>{label}</span>
              </button>
            );
          })()}
          <button
            onClick={player.cycleSleepTimer}
            aria-pressed={player.sleepTimer !== 0}
            className={`flex items-center font-semibold cursor-pointer ${
              phone ? 'gap-2 px-3 py-2 min-h-[40px] rounded-xl text-xs' : 'gap-3 px-6 py-3.5 rounded-2xl text-[22px]'
            } ${
              player.sleepTimer !== 0
                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/45'
                : 'bg-white/5 text-neutral-300 border border-white/10'
            }`}
          >
            <Moon className={phone ? 'w-4 h-4 shrink-0' : 'w-6 h-6 shrink-0'} strokeWidth={1.5} />
            <span>
              {t('Sleep Timer')}:{' '}
              <span className="text-white">
                {player.sleepTimer === 0
                  ? t('Off')
                  : player.sleepTimer === 'surah'
                    ? t('End of Surah')
                    : t('{n} min', { n: player.sleepRemainingMin ?? player.sleepTimer })}
              </span>
            </span>
          </button>
          {!player.active && saved && (
            <button
              onClick={() => {
                player.resume();
                onPlay();
              }}
              className={`flex items-center bg-amber-500/20 text-amber-200 border border-amber-500/40 font-semibold cursor-pointer ${
                phone ? 'gap-2 px-3 py-2 min-h-[40px] rounded-xl text-xs' : 'gap-3 px-6 py-3.5 rounded-2xl text-[22px] whitespace-nowrap'
              }`}
            >
              <Play className={phone ? 'w-4 h-4 shrink-0' : 'w-6 h-6 shrink-0'} />
              <span>
                {hasVerseTimings(saved.reciter)
                  ? t('Continue {surah} from verse {n}', {
                      surah: i18n.isArabic ? SURAHS[saved.surah - 1].ar : SURAHS[saved.surah - 1].en,
                      n: saved.verse
                    })
                  : t('Continue {surah} from {time}', {
                      surah: i18n.isArabic ? SURAHS[saved.surah - 1].ar : SURAHS[saved.surah - 1].en,
                      time: formatDuration(saved.time)
                    })}
              </span>
            </button>
          )}
          {player.active && (
            <button
              onClick={onStop}
              className={`flex items-center bg-rose-500/20 text-rose-200 border border-rose-500/40 font-semibold cursor-pointer ${
                phone ? 'gap-2 px-3 py-2 min-h-[40px] rounded-xl text-xs' : 'gap-3 px-6 py-3.5 rounded-2xl text-[22px]'
              }`}
            >
              <Square className={phone ? 'w-4 h-4 shrink-0' : 'w-6 h-6 shrink-0'} />
              <span>{t('Stop')}</span>
            </button>
          )}
        </div>

        {/* Surah search (browsers & phones) */}
        {!IN_ANDROID_APP && (
          <div className={`shrink-0 relative ${phone ? 'mb-2.5' : 'mb-3.5'}`}>
            <Search className={`pointer-events-none absolute top-1/2 -translate-y-1/2 start-3.5 text-neutral-400 ${phone ? 'w-4 h-4' : 'w-5 h-5'}`} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search surah by name or number…')}
              className={`w-full bg-white/5 border border-white/15 text-white placeholder:text-neutral-500 focus:outline-none focus:border-amber-400 ${
                phone ? 'ps-10 pe-3 py-2 rounded-xl text-sm' : 'ps-12 pe-4 py-2.5 rounded-2xl text-[20px]'
              }`}
            />
          </div>
        )}

        {/* Frequent Surahs quick-jump & Surah range tabs */}
        <div className={`shrink-0 flex flex-wrap items-center justify-between gap-2 ${phone ? 'mb-2.5' : 'mb-4'}`}>
          <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
            <span className={`shrink-0 text-neutral-400 font-medium ${phone ? 'text-[11px] me-1' : 'text-[18px] me-2'}`}>
              {t('Quick jump')}
            </span>
            {FREQUENT_SURAHS.map((n) => {
              const s = SURAHS[n - 1];
              const available = hasSurah(settings.reciter, n);
              return (
                <button
                  key={n}
                  disabled={!available}
                  onClick={() => startSurah(n)}
                  className={`shrink-0 border font-semibold whitespace-nowrap ${
                    phone ? 'px-2.5 py-1.5 rounded-lg text-xs' : 'px-4 py-2 rounded-xl text-[20px]'
                  } ${
                    !available
                      ? 'bg-white/5 text-neutral-500 border-white/5 opacity-40 cursor-not-allowed'
                      : 'bg-amber-500/10 hover:bg-amber-500/25 text-amber-200 border-amber-500/30 cursor-pointer'
                  }`}
                >
                  <span className="font-arabic">{s.ar}</span>
                  {!i18n.isArabic && <span className="ms-1.5 text-neutral-300 font-normal">{s.en}</span>}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {SURAH_RANGES.map((r) => {
              const active = r.id === rangeId;
              return (
                <button
                  key={r.id}
                  onClick={() => {
                    setRangeId(r.id);
                    surahListRef.current?.scrollTo({ top: 0 });
                  }}
                  aria-pressed={active}
                  className={`border font-semibold whitespace-nowrap cursor-pointer ${
                    phone ? 'px-2.5 py-1.5 rounded-lg text-[11px]' : 'px-4 py-2 rounded-xl text-[18px]'
                  } ${
                    active ? 'bg-amber-500 text-neutral-950 border-amber-400' : 'bg-white/5 hover:bg-white/15 text-neutral-300 border-white/10'
                  }`}
                >
                  {r.id === 'all' ? t('All') : r.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex gap-4 flex-1 min-h-0">
          <div
            ref={surahListRef}
            data-tv-center-focus
            className={`flex-1 grid overflow-y-auto ${phone ? 'grid-cols-2 gap-2 p-0.5' : 'grid-cols-6 gap-3 p-2'}`}
          >
            {visibleSurahs.length === 0 ? (
              <div className={`col-span-full text-center text-neutral-400 py-8 ${phone ? 'text-sm' : 'text-[24px]'}`}>
                {t('No surahs match your search')}
              </div>
            ) : visibleSurahs.map((s) => {
              const selected = s.n === chosenSurah;
              // Greyed out (and skipped by the remote) when the reciter hasn't recited it
              const available = hasSurah(settings.reciter, s.n);
              return (
                <button
                  key={s.n}
                  ref={selected ? currentRef : undefined}
                  onClick={() => startSurah(s.n)}
                  disabled={!available}
                  className={`flex items-center text-start border ${
                    phone ? 'gap-2.5 px-3 py-2.5 rounded-xl' : 'gap-3 px-4 py-3 rounded-2xl'
                  } ${
                    !available
                      ? 'bg-white/5 text-neutral-500 border-white/5 opacity-40 cursor-not-allowed'
                      : selected ? 'bg-amber-500 text-neutral-950 border-amber-400 cursor-pointer' : 'bg-white/5 hover:bg-white/15 text-white border-white/10 cursor-pointer'
                  }`}
                >
                  <span className={`shrink-0 font-mono font-bold ${phone ? 'w-7 text-xs' : 'w-11 text-[20px]'} ${selected ? 'text-neutral-900' : 'text-amber-400'}`}>{s.n}</span>
                  <span className="min-w-0">
                    <span className={`block font-arabic leading-tight ${phone ? 'text-lg' : 'text-[26px]'}`}>{s.ar}</span>
                    {!i18n.isArabic && <span className={`block truncate ${phone ? 'text-xs' : 'text-[16px]'} ${selected ? 'text-neutral-800' : 'text-neutral-400'}`}>{s.en}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          {!phone && visibleSurahs.length > 24 && <ScrollArrows listRef={surahListRef} t={t} />}
        </div>
      </div>
    </div>
  );
};
