import { IqamaPrayer } from './awqat';

/**
 * The mosque's own announcements (a Janazah, the Eid prayer, a class, any notice), typed on
 * this TV and kept on it. Each has a last day, after which it disappears by itself.
 */

export const ANNOUNCEMENT_KINDS = ['janazah', 'eid', 'class', 'notice'] as const;
export type AnnouncementKind = (typeof ANNOUNCEMENT_KINDS)[number];

export interface Announcement {
  id: string;
  kind: AnnouncementKind;
  /** Typed by the mosque; may be empty when `after` says it all ("Janazah Prayer, after Dhuhr") */
  text: string;
  /** Straight after this prayer */
  after: IqamaPrayer | null;
  /** Last day it is shown, "YYYY-MM-DD" at the mosque; null = until it is removed */
  until: string | null;
}

/** English text = translation key */
export const KIND_LABELS: Record<AnnouncementKind, string> = {
  janazah: 'Janazah Prayer',
  eid: 'Eid Prayer',
  class: 'Class',
  notice: 'Notice'
};

export const AFTER_PRAYERS: IqamaPrayer[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

export const TEXT_MAX = 120;

const KEY = 'daily_hadith_announcements_v1';
export const ANNOUNCEMENTS_EVENT = 'daily-hadith:announcements-change';

const isAnnouncement = (a: any): a is Announcement =>
  !!a &&
  typeof a.id === 'string' &&
  typeof a.text === 'string' &&
  (a.after === null || AFTER_PRAYERS.includes(a.after)) &&
  ANNOUNCEMENT_KINDS.includes(a.kind) &&
  (a.until === null || /^\d{4}-\d\d-\d\d$/.test(a.until));

export function getAnnouncements(): Announcement[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(saved) ? saved.filter(isAnnouncement) : [];
  } catch {
    return [];
  }
}

function save(list: Announcement[]): Announcement[] {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage blocked: nothing can be kept
  }
  window.dispatchEvent(new Event(ANNOUNCEMENTS_EVENT));
  return list;
}

/** Those to show on `today` ("YYYY-MM-DD" at the mosque), a Janazah first. */
export function currentAnnouncements(list: Announcement[], today: string): Announcement[] {
  return list
    .filter((a) => a.until === null || a.until >= today)
    .sort((a, b) => Number(b.kind === 'janazah') - Number(a.kind === 'janazah'));
}

/** The last day of something shown for `days` days from `today`. */
export function lastDay(today: string, days: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days - 1);
  return d.toISOString().slice(0, 10);
}

/** Adds an announcement (and forgets the ones that are over). Null if it says nothing. */
export function addAnnouncement(a: Omit<Announcement, 'id'>, today: string): Announcement | null {
  const text = a.text.trim().slice(0, TEXT_MAX);
  if (!text && !a.after) return null;
  const added: Announcement = { ...a, text, id: `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` };
  save([...currentAnnouncements(getAnnouncements(), today), added]);
  return added;
}

export function removeAnnouncement(id: string): void {
  save(getAnnouncements().filter((a) => a.id !== id));
}
