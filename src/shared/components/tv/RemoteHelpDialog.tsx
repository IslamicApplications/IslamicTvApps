import React, { useEffect, useRef } from 'react';
import { I18n } from '../../i18n';
import { MenuHeader } from './MenuHeader';

interface RemoteHelpDialogProps {
  i18n: I18n;
  phone: boolean;
  onClose: () => void;
}

const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: '↑ ↓ ← → / OK', label: 'Move focus and select' },
  { keys: 'Back / Esc', label: 'Close menu, stop Quran, or dismiss overlay' },
  { keys: 'Ch + / Ch −', label: 'Next or previous Hadith or surah' },
  { keys: 'Play / Pause', label: 'Pause or resume Quran recitation' },
  { keys: 'Q', label: 'Quran recitation' },
  { keys: 'A', label: 'Morning & evening Adhkar' },
  { keys: 'K', label: 'Qibla direction' },
  { keys: 'P', label: 'Sun path' },
  { keys: 'N', label: 'Announcements' },
  { keys: 'W', label: 'Wall-clock mode' },
  { keys: 'T', label: 'Switch theme' },
  { keys: 'B', label: 'Screen brightness' },
  { keys: 'S', label: 'Hadith slide speed' },
  { keys: 'L', label: 'Language' },
  { keys: 'M', label: 'Mute or unmute Auto-Azan' },
  { keys: 'F', label: 'Toggle fullscreen' },
  { keys: '? / H', label: 'Remote & keyboard shortcuts' }
];

export const RemoteHelpDialog: React.FC<RemoteHelpDialogProps> = ({ i18n, phone, onClose }) => {
  const { t } = i18n;
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!phone) closeRef.current?.focus();
  }, [phone]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/85 ${
        phone ? 'p-3' : 'px-24 py-14'
      }`}
    >
      <div
        className={`w-full max-h-full flex flex-col bg-[var(--tv-dialog)] border border-white/15 ${
          phone ? 'max-w-lg rounded-2xl p-4' : 'max-w-[1260px] rounded-[24px] p-10'
        }`}
      >
        <MenuHeader
          i18n={i18n}
          phone={phone}
          title={t('Remote & keyboard shortcuts')}
          note={t('Use your TV remote or keyboard for quick control')}
          onClose={onClose}
          closeRef={closeRef}
        />

        <div className={`grid overflow-y-auto ${phone ? 'grid-cols-1 gap-2' : 'grid-cols-2 gap-4'}`}>
          {SHORTCUTS.map((s) => (
            <div
              key={s.keys}
              className={`flex items-center justify-between gap-4 bg-white/5 border border-white/10 ${
                phone ? 'px-3.5 py-2.5 rounded-xl' : 'px-6 py-4 rounded-2xl'
              }`}
            >
              <span className={`text-neutral-200 font-medium ${phone ? 'text-xs' : 'text-[22px]'}`}>{t(s.label)}</span>
              <kbd
                dir="ltr"
                className={`shrink-0 font-sans font-medium bg-white/10 border border-white/20 border-b-white/40 text-white whitespace-nowrap ${
                  phone ? 'px-2.5 py-1 rounded-lg text-xs' : 'px-4 py-1.5 rounded-xl text-[20px]'
                }`}
              >
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
