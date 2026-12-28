import { useEffect, useState } from 'react';
import { AWQAT_FETCHED } from '../utils/awqat';
import { TIMETABLES_FETCHED } from '../utils/mosqueTimetable';
import { IN_ANDROID_APP } from '../utils/androidApp';
import { SITE_ROOT } from '../utils/siteRoot';
import { readSyncStatus, syncNote, SyncNote, SyncStatus } from '../utils/syncStatus';

const KEY = 'daily_hadith_sync_status_v1';
const CHECK_EVERY_MS = 6 * 3_600_000;
const SHOWN = AWQAT_FETCHED > TIMETABLES_FETCHED ? AWQAT_FETCHED : TIMETABLES_FETCHED;

function saved(): SyncStatus | null {
  try {
    return readSyncStatus(JSON.parse(localStorage.getItem(KEY) || 'null'));
  } catch {
    return null;
  }
}

/** A note when the prayer times on this screen may be out of date (see utils/syncStatus.ts). */
export function useSyncNote(today: string): SyncNote | null {
  // The last answer is kept: a TV that is offline for days should notice too
  const [status, setStatus] = useState<SyncStatus | null>(saved);

  useEffect(() => {
    const check = async () => {
      try {
        const res = await fetch(`${SITE_ROOT}sync.json?t=${Date.now()}`, { cache: 'no-store' });
        const fresh = res.ok ? readSyncStatus(await res.json()) : null;
        if (!fresh) return;
        localStorage.setItem(KEY, JSON.stringify(fresh));
        setStatus(fresh);
      } catch {
        // Offline, or a copy of the site without one
      }
    };
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, []);

  const note = syncNote(status, SHOWN, today);
  // The Android app reloads by itself (useReloadOnUpdate)
  return note?.kind === 'reload' && IN_ANDROID_APP ? null : note;
}
