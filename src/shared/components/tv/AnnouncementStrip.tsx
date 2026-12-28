import React from 'react';
import { Megaphone } from 'lucide-react';
import { I18n } from '../../i18n';
import { Announcement, KIND_LABELS } from '../../utils/announcements';

/** With several, each stays up this long */
const EACH_MS = 12_000;

/** "After Dhuhr", or "After Jumu'ah" on a Friday */
export function afterLabel(i18n: I18n, after: NonNullable<Announcement['after']>, isFriday: boolean): string {
  return i18n.t('After {prayer}', { prayer: i18n.prayer(isFriday && after === 'Dhuhr' ? "Jumu'ah" : after) });
}

interface AnnouncementStripProps {
  i18n: I18n;
  announcements: Announcement[];
  isFriday: boolean;
  now: Date;
}

/** The mosque's announcements, one at a time, in a strip across the TV screen. */
export const AnnouncementStrip: React.FC<AnnouncementStripProps> = ({ i18n, announcements, isFriday, now }) => {
  const { t } = i18n;
  if (announcements.length === 0) return null;
  const index = Math.floor(now.getTime() / EACH_MS) % announcements.length;
  const a = announcements[index];
  return (
    <section
      aria-label={t('Announcements')}
      className="tv-surface-card relative z-20 shrink-0 mt-4 px-8 py-3 rounded-2xl bg-[var(--tv-strip)] border border-amber-400/40 flex items-center gap-5 text-[28px] leading-snug"
    >
      <Megaphone className="w-8 h-8 shrink-0 text-amber-300 rtl:-scale-x-100" strokeWidth={1.5} />
      <span className="shrink-0 font-medium text-amber-300 whitespace-nowrap">{t(KIND_LABELS[a.kind])}</span>
      <span className={`flex-1 min-w-0 text-white line-clamp-2 ${a.text.length > 70 ? 'text-[23px]' : ''}`}>
        {a.text && <bdi>{a.text}</bdi>}
        {a.text && a.after && <span className="text-neutral-500"> · </span>}
        {a.after && <span className="font-medium">{afterLabel(i18n, a.after, isFriday)}</span>}
      </span>
      {announcements.length > 1 && (
        <span dir="ltr" className="shrink-0 text-[20px] text-neutral-400 font-sans tabular-nums">
          {index + 1}/{announcements.length}
        </span>
      )}
    </section>
  );
};
