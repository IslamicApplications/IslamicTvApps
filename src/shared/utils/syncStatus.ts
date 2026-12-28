/**
 * Whether the prayer times on this screen can be trusted to be current. The nightly sync
 * writes sync.json on the site (scripts/sync-status.mjs); a mosque changes its Iqamah
 * often, so a screen that misses updates should say so rather than look right.
 */
export interface SyncStatus {
  /** Last day the times were read from their sources without a problem, "YYYY-MM-DD" */
  checked: string;
  /** The date of the newest times on the site */
  data: string;
}

export type SyncNote = { kind: 'old'; checked: string } | { kind: 'reload' };

/** The sync runs every night; a site can be down for a day or two */
export const OLD_AFTER_DAYS = 3;

const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);

export function readSyncStatus(value: any): SyncStatus | null {
  return value && isDay(value.checked) && isDay(value.data) ? { checked: value.checked, data: value.data } : null;
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/**
 * What to tell the viewer, if anything. `shown` is the date of the times this copy of the
 * app was built with: a browser left open for weeks keeps them after the site has newer ones.
 */
export function syncNote(status: SyncStatus | null, shown: string, today: string): SyncNote | null {
  if (!status) return null;
  // From the day after, as the site's own cache takes a few minutes to serve a new build
  if (status.data > shown && daysBetween(status.data, today) >= 1) return { kind: 'reload' };
  if (daysBetween(status.checked, today) > OLD_AFTER_DAYS) return { kind: 'old', checked: status.checked };
  return null;
}
