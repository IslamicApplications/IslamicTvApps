import React, { useEffect, useRef } from 'react';
import { Keyboard, X } from 'lucide-react';
import { I18n } from '../../i18n';

interface RemoteHelpDialogProps {
  i18n: I18n;
  phone: boolean;
  onClose: () => void;
}

const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: '↑ ↓ ← → / OK', label: 'Move focus and select' },
  { keys: 'Back / Esc', label: 'Close menu, stop Quran, or dismiss overlay' },
  { keys: 'Ch + / Ch −', label: 'Next / previous Hadith or Surah' },
  { keys: 'Play / Pause', label: 'Pause or resume Quran recitation' },
  { keys: 'Q', label: 'Quran Recitation' },
  { keys: 'A', label: 'Morning & Evening Adhkar' },
  { keys: 'K', label: 'Qibla Direction' },
  { keys: 'P', label: 'Sun Path' },
  { keys: 'N', label: 'Announcements' },
  { keys: 'W', label: 'Wall-Clock Mode' },
  { keys: 'T', label: 'Switch Theme' },
  { keys: 'B', label: 'Screen brightness' },
  { keys: 'S', label: 'Hadith slide speed' },
  { keys: 'L', label: 'Language' },
  { keys: 'M', label: 'Mute or unmute Auto-Azan' },
  { keys: 'F', label: 'Toggle Fullscreen' },
  { keys: '? / H', label: 'Remote & Keyboard Shortcuts' }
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
        <div className={`shrink-0 flex items-center justify-between gap-4 border-b border-white/10 ${phone ? 'pb-3 mb-3' : 'pb-6 mb-6'}`}>
          <div className="flex items-center gap-3">
            <Keyboard className={`text-amber-400 shrink-0 ${phone ? 'w-6 h-6' : 'w-10 h-10'}`} />
            <div>
              <h3 className={`font-serif leading-tight font-bold text-white ${phone ? 'text-2xl' : 'text-[46px]'}`}>
                {t('Remote & Keyboard Shortcuts')}
              </h3>
              <p className={`text-neutral-400 ${phone ? 'text-xs' : 'text-[20px]'}`}>
                {t('Use your TV remote or keyboard for quick control')}
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            className={`shrink-0 bg-white/10 hover:bg-white/20 text-neutral-200 cursor-pointer ${phone ? 'p-2.5 rounded-xl' : 'p-4 rounded-2xl'}`}
            title={t('Close')}
            aria-label={t('Close')}
          >
            <X className={phone ? 'w-5 h-5' : 'w-8 h-8'} />
          </button>
        </div>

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
                className={`shrink-0 font-mono font-bold bg-amber-500/15 border border-amber-500/35 text-amber-200 whitespace-nowrap ${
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
