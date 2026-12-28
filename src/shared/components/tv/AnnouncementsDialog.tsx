import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { I18n } from '../../i18n';
import {
  addAnnouncement,
  AFTER_PRAYERS,
  Announcement,
  ANNOUNCEMENT_KINDS,
  AnnouncementKind,
  KIND_LABELS,
  lastDay,
  removeAnnouncement,
  TEXT_MAX
} from '../../utils/announcements';
import { IN_ANDROID_APP } from '../../utils/androidApp';
import { afterLabel } from './AnnouncementStrip';
import { MenuHeader } from './MenuHeader';
import { choice } from './menuStyles';

interface AnnouncementsDialogProps {
  i18n: I18n;
  announcements: Announcement[];
  /** "YYYY-MM-DD" at the mosque */
  today: string;
  isFriday: boolean;
  onClose: () => void;
}

const DURATIONS: { days: number | null; label: string }[] = [
  { days: 1, label: 'Today only' },
  { days: 3, label: '3 days' },
  { days: 7, label: 'A week' },
  { days: 30, label: '30 days' },
  { days: null, label: 'Until removed' }
];

/**
 * On Android TV a text box opens the on-screen keyboard as soon as it has the focus, and the
 * keyboard then takes the arrow keys: the remote could not go past the box to the choices
 * below. So there the box is read-only until OK is pressed on it, and again after typing.
 */
const typeAfterOk: React.InputHTMLAttributes<HTMLInputElement> = !IN_ANDROID_APP
  ? {}
  : {
      readOnly: true,
      onBlur: (e) => {
        e.currentTarget.readOnly = true;
      },
      onKeyDown: (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const box = e.currentTarget;
        const typing = box.readOnly;
        // Focused again, as the keyboard follows only a change of focus
        box.blur();
        box.readOnly = !typing;
        box.focus();
      }
    };

/**
 * Where the mosque writes its announcements, with the remote. Most need no typing at all
 * (Janazah Prayer, after Dhuhr, today only).
 */
export const AnnouncementsDialog: React.FC<AnnouncementsDialogProps> = ({ i18n, announcements, today, isFriday, onClose }) => {
  const { t } = i18n;
  const firstRef = useRef<HTMLButtonElement>(null);
  const [kind, setKind] = useState<AnnouncementKind>('janazah');
  const [text, setText] = useState('');
  const [after, setAfter] = useState<Announcement['after']>(null);
  const [days, setDays] = useState<number | null>(1);
  const ready = !!text.trim() || !!after;

  useEffect(() => firstRef.current?.focus(), []);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addAnnouncement({ kind, text, after, until: days === null ? null : lastDay(today, days) }, today)) return;
    setText('');
    setAfter(null);
    firstRef.current?.focus();
  };

  const remove = (id: string) => {
    removeAnnouncement(id);
    // The button pressed is gone: the remote needs somewhere to go on from
    firstRef.current?.focus();
  };

  const shownUntil = (until: string | null) =>
    until === null
      ? t('Until removed')
      : until === today
        ? t('Today only')
        : t('Until {date}', { date: i18n.date(new Date(`${until}T12:00:00`), { weekday: 'short', day: 'numeric', month: 'short' }) });

  const option = (selected: boolean) =>
    `px-5 py-3 rounded-2xl border text-[22px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${choice(selected)}`;
  const label = 'text-[20px] text-neutral-400 mb-2.5';

  return (
    <div role="dialog" aria-modal="true" aria-label={t('Announcements')} className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 px-16 py-10">
      <div className="w-full max-w-[1640px] max-h-full flex flex-col bg-[var(--tv-dialog)] border border-white/15 rounded-[24px] p-10">
        <MenuHeader
          i18n={i18n}
          phone={false}
          title={t('Announcements')}
          note={t('Shown across the top of this screen. They are kept on this device only.')}
          onClose={onClose}
        />

        <div className="flex-1 min-h-0 flex gap-10">
          <form onSubmit={add} className="flex-1 min-w-0 flex flex-col gap-6">
            <div className="flex flex-wrap gap-3">
              {ANNOUNCEMENT_KINDS.map((k, i) => (
                <button key={k} ref={i === 0 ? firstRef : undefined} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={option(kind === k)}>
                  {t(KIND_LABELS[k])}
                </button>
              ))}
            </div>
            <label className="block">
              <div className={label}>{t('What it says (name, time, place…)')}</div>
              <input
                type="text"
                dir="auto"
                value={text}
                maxLength={TEXT_MAX}
                placeholder={IN_ANDROID_APP ? t('Press OK to type') : undefined}
                {...typeAfterOk}
                onChange={(e) => setText(e.target.value)}
                className="w-full bg-white/5 border border-white/15 text-white placeholder:text-neutral-500 px-5 py-3.5 rounded-2xl text-[24px]"
              />
            </label>
            <div>
              <div className={label}>{t('Straight after a prayer (optional)')}</div>
              <div className="flex flex-wrap gap-3">
                {AFTER_PRAYERS.map((p) => (
                  <button key={p} type="button" aria-pressed={after === p} onClick={() => setAfter(after === p ? null : p)} className={option(after === p)}>
                    {i18n.prayer(isFriday && p === 'Dhuhr' ? "Jumu'ah" : p)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className={label}>{t('How long to show it')}</div>
              <div className="flex flex-wrap gap-3">
                {DURATIONS.map((d) => (
                  <button key={d.label} type="button" aria-pressed={days === d.days} onClick={() => setDays(d.days)} className={option(days === d.days)}>
                    {t(d.label)}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="submit"
              disabled={!ready}
              className="self-start inline-flex items-center gap-3 px-7 py-4 rounded-2xl bg-accent hover:bg-accent-hover text-neutral-950 text-[24px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-default"
            >
              <Plus className="w-7 h-7" />
              <span>{t('Show on the screen')}</span>
            </button>
          </form>

          <div className="w-[560px] shrink-0 min-h-0 flex flex-col">
            <div className={label}>{t('On the screen now')}</div>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 p-1">
              {announcements.length === 0 && <p className="text-[22px] text-neutral-400">{t('No announcements')}</p>}
              {announcements.map((a) => (
                <div key={a.id} className="flex items-center gap-4 px-5 py-4 rounded-2xl bg-white/5 border border-white/10">
                  <div className="flex-1 min-w-0">
                    <div className="text-[18px] text-white font-medium">
                      {t(KIND_LABELS[a.kind])}
                      <span className="text-neutral-500"> · </span>
                      <span className="text-neutral-400 font-normal">{shownUntil(a.until)}</span>
                    </div>
                    <div className="text-[22px] text-white line-clamp-3 break-words">
                      {a.text && <bdi>{a.text}</bdi>}
                      {a.text && a.after && ' · '}
                      {a.after && afterLabel(i18n, a.after, isFriday)}
                    </div>
                  </div>
                  <button
                    onClick={() => remove(a.id)}
                    className="shrink-0 p-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-neutral-200 cursor-pointer"
                    title={t('Remove')}
                    aria-label={t('Remove')}
                  >
                    <Trash2 className="w-6 h-6" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
