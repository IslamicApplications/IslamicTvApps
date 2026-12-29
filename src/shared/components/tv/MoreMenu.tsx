import React, { useEffect, useRef } from 'react';
import { ChevronRight, CircleHelp, Clock, Maximize, Music, Orbit, Palette, SunDim, Timer } from 'lucide-react';
import { I18n } from '../../i18n';
import { IN_ANDROID_APP } from '../../utils/androidApp';
import { MenuHeader } from './MenuHeader';
import { QUIET } from './menuStyles';

interface MoreMenuProps {
  i18n: I18n;
  theme: string;
  slideSpeed: string;
  brightness: string;
  wallMode: boolean;
  fullscreen: boolean;
  onOpen: (menu: 'sunpath' | 'azan' | 'help') => void;
  onCycleTheme: () => void;
  onCycleSlideSpeed: () => void;
  onCycleBrightness: () => void;
  onToggleWallMode: () => void;
  onToggleFullscreen: () => void;
  onClose: () => void;
}

/**
 * What the TV's bottom bar has no room for: the less-used menus, and the settings. A setting
 * changes on the spot with each press, in view behind this menu, which stays open.
 */
export const MoreMenu: React.FC<MoreMenuProps> = ({ i18n, onOpen, onClose, ...now }) => {
  const { t } = i18n;
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => firstRef.current?.focus(), []);

  const onOff = (on: boolean) => t(on ? 'On' : 'Off');
  /** With a value: a setting. Without one: opens another menu */
  const rows: { icon: typeof Orbit; label: string; value?: string; pressed?: boolean; onClick: () => void }[] = [
    { icon: Orbit, label: t('Sun path'), onClick: () => onOpen('sunpath') },
    { icon: Music, label: t('Azan voices'), onClick: () => onOpen('azan') },
    { icon: Palette, label: t('Theme'), value: now.theme, onClick: now.onCycleTheme },
    { icon: Timer, label: t('Hadith slide speed'), value: now.slideSpeed, onClick: now.onCycleSlideSpeed },
    { icon: SunDim, label: t('Screen brightness'), value: now.brightness, onClick: now.onCycleBrightness },
    { icon: Clock, label: t('Wall-clock mode'), value: onOff(now.wallMode), pressed: now.wallMode, onClick: now.onToggleWallMode },
    // The Android app is always full screen
    ...(IN_ANDROID_APP ? [] : [{ icon: Maximize, label: t('Full screen'), value: onOff(now.fullscreen), pressed: now.fullscreen, onClick: now.onToggleFullscreen }]),
    { icon: CircleHelp, label: t('Remote & keyboard shortcuts'), onClick: () => onOpen('help') }
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('More')}
      className="fixed inset-0 z-50 bg-black/40"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="absolute bottom-10 end-16 w-[660px] flex flex-col bg-[var(--tv-dialog)] border border-white/15 rounded-[24px] p-8">
        <MenuHeader i18n={i18n} phone={false} title={t('More')} onClose={onClose} />
        <div className="flex flex-col gap-2.5">
          {rows.map(({ icon: Icon, label, value, pressed, onClick }, i) => (
            <button
              key={label}
              ref={i === 0 ? firstRef : undefined}
              onClick={onClick}
              aria-pressed={pressed}
              className={`h-[68px] shrink-0 flex items-center gap-4 px-6 rounded-2xl border cursor-pointer transition-colors duration-150 ${QUIET}`}
            >
              <Icon className="w-7 h-7 shrink-0 text-neutral-400" />
              <span className="flex-1 text-start text-[24px] font-medium text-white whitespace-nowrap">{label}</span>
              {value === undefined ? (
                <ChevronRight className="w-6 h-6 shrink-0 text-neutral-400 rtl:-scale-x-100" />
              ) : (
                <span className="text-[22px] whitespace-nowrap">{value}</span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
