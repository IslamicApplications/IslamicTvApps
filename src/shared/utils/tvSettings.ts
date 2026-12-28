import { Hadith } from '../types/hadith';

/** How long each Hadith stays on the TV screen before the next one slides in. 0 = paused. */
export const SLIDE_SPEEDS = [10, 15, 25, 45, 60, 120, 300, 0] as const;
export type SlideSeconds = (typeof SLIDE_SPEEDS)[number];

const STORAGE_KEY = 'daily_hadith_tv_slide_seconds';
const DEFAULT_SECONDS: SlideSeconds = 25;

export function getSlideSeconds(): SlideSeconds {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const seconds = SLIDE_SPEEDS.find((s) => String(s) === saved);
    if (seconds !== undefined) return seconds;
  } catch {
    // Storage blocked: use the default
  }
  return DEFAULT_SECONDS;
}

export function saveSlideSeconds(seconds: SlideSeconds): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(seconds));
  } catch {
    // Storage blocked: the choice still applies until the page is reloaded
  }
}

export function nextSlideSeconds(current: SlideSeconds): SlideSeconds {
  return SLIDE_SPEEDS[(SLIDE_SPEEDS.indexOf(current) + 1) % SLIDE_SPEEDS.length];
}

export function describeSlideSeconds(seconds: SlideSeconds): string {
  if (seconds === 0) return 'Paused';
  return seconds < 60 ? `${seconds} sec` : `${seconds / 60} min`;
}

/**
 * How long a Hadith stays on screen in milliseconds. Longer Hadiths (> 45 words)
 * get 50% more reading time so viewers aren't cut off mid-sentence (0 when paused).
 */
export function hadithSlideDurationMs(seconds: SlideSeconds, wordCount: number = 0): number {
  if (!seconds) return 0;
  const multiplier = wordCount > 45 ? 1.5 : 1;
  return Math.round(seconds * 1000 * multiplier);
}

/** TV screen brightness in percent. Pages can't change the TV's backlight, so lower levels dim the picture. */
/** 'auto' = full by day, dimmed at night (after Isha until before Fajr) */
export const BRIGHTNESS_LEVELS = [100, 85, 70, 55, 40, 25, 'auto'] as const;
export type BrightnessLevel = (typeof BRIGHTNESS_LEVELS)[number];

const BRIGHTNESS_KEY = 'daily_hadith_tv_brightness';

export function getTvBrightness(): BrightnessLevel {
  try {
    const saved = localStorage.getItem(BRIGHTNESS_KEY);
    const level = BRIGHTNESS_LEVELS.find((b) => String(b) === saved);
    if (level !== undefined) return level;
  } catch {
    // Storage blocked: use full brightness
  }
  return 100;
}

export function saveTvBrightness(level: BrightnessLevel): void {
  try {
    localStorage.setItem(BRIGHTNESS_KEY, String(level));
  } catch {
    // Storage blocked: the choice still applies until the page is reloaded
  }
}

export function nextTvBrightness(current: BrightnessLevel): BrightnessLevel {
  return BRIGHTNESS_LEVELS[(BRIGHTNESS_LEVELS.indexOf(current) + 1) % BRIGHTNESS_LEVELS.length];
}

const TOPIC_KEY = 'daily_hadith_tv_topic';

/** Topic the TV's Hadith slides come from; null = the whole library. */
export function getTvTopic(): string | null {
  try {
    return localStorage.getItem(TOPIC_KEY) || null;
  } catch {
    return null;
  }
}

export function saveTvTopic(topic: string | null): void {
  try {
    if (topic) localStorage.setItem(TOPIC_KEY, topic);
    else localStorage.removeItem(TOPIC_KEY);
  } catch {}
}

const WALL_MODE_KEY = 'daily_hadith_tv_wall_mode_v1';

/** Minimal Masjid wall-clock mode (hides Hadith panel and scales prayer times to full screen). */
export function getWallMode(): boolean {
  try {
    return localStorage.getItem(WALL_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveWallMode(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(WALL_MODE_KEY, '1');
    else localStorage.removeItem(WALL_MODE_KEY);
  } catch {}
}

export const SAVED_TOPIC_ID = '__saved__';
const SAVED_HADITHS_KEY = 'daily_hadith_saved_hadiths_v1';

export function getSavedHadiths(): Hadith[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_HADITHS_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((h): h is Hadith => Boolean(h && typeof h.id === 'string' && typeof h.text === 'string')) : [];
  } catch {
    return [];
  }
}

export function isHadithSaved(id: string): boolean {
  return getSavedHadiths().some((h) => h.id === id);
}

export function toggleSavedHadith(hadith: Hadith): Hadith[] {
  const current = getSavedHadiths();
  const exists = current.some((h) => h.id === hadith.id);
  const next = exists ? current.filter((h) => h.id !== hadith.id) : [hadith, ...current].slice(0, 50);
  try {
    localStorage.setItem(SAVED_HADITHS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

/** Shares via Web Share API when available on mobile/desktop, falling back to clipboard copy. */
export async function shareOrCopyText(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title, text });
      return 'shared';
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') return 'failed';
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return 'copied';
    }
  } catch {}
  return 'failed';
}

const SUN_SLIDE_KEY = 'daily_hadith_tv_sun_slide_v1';

/** Whether the 3D sun path takes a turn between the Hadiths (on unless turned off in its dialog). */
export function getSunSlide(): boolean {
  try {
    return localStorage.getItem(SUN_SLIDE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveSunSlide(on: boolean): void {
  try {
    if (on) localStorage.removeItem(SUN_SLIDE_KEY);
    else localStorage.setItem(SUN_SLIDE_KEY, '0');
  } catch {}
}

/** The sun path comes after every fifth Hadith: about every three minutes at the usual speed */
export const SUN_SLIDE_EVERY = 5;

export function isSunSlideTurn(hadithsShown: number, on: boolean): boolean {
  return on && hadithsShown > 0 && hadithsShown % SUN_SLIDE_EVERY === 0;
}
