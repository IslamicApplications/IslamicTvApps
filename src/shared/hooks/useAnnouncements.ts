import { useEffect, useMemo, useState } from 'react';
import { Announcement, ANNOUNCEMENTS_EVENT, currentAnnouncements, getAnnouncements } from '../utils/announcements';

/** The announcements to show on `today` ("YYYY-MM-DD" at the mosque), kept up to date. */
export function useAnnouncements(today: string): Announcement[] {
  const [all, setAll] = useState<Announcement[]>(getAnnouncements);
  useEffect(() => {
    const refresh = () => setAll(getAnnouncements());
    window.addEventListener(ANNOUNCEMENTS_EVENT, refresh);
    // Changed in another tab of the same browser
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(ANNOUNCEMENTS_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  return useMemo(() => currentAnnouncements(all, today), [all, today]);
}
