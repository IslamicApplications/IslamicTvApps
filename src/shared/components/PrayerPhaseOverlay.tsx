import React, { useEffect } from 'react';
import { Mosque, PrayerTimesResult } from '../utils/prayerTimes';
import { IqamaPrayer } from '../utils/awqat';
import { I18n } from '../i18n';
import { AzanSettings } from '../utils/azanAudio';
import { BACK_PRIORITY, useBackHandler } from '../hooks/useBackHandler';
import { IslamicPattern } from './IslamicPattern';
import { PrayerIcon } from './PrayerIcon';
import { PrayerSunPath } from './tv/PrayerSunPath';

const PRAYERS: IqamaPrayer[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

/** How long each prayer takes after the Iqamah (the defaults of Awqat's mosque displays). */
const PRAYER_MINUTES: Record<IqamaPrayer, number> = { Fajr: 12, Dhuhr: 7, Asr: 7, Maghrib: 10, Isha: 15 };

export type PrayerPhase =
  | { kind: 'countdown'; prayer: IqamaPrayer; secondsLeft: number; totalSeconds: number; key: string }
  | { kind: 'praying'; prayer: IqamaPrayer; key: string };

/**
 * Between a prayer's Adhan and its Iqamah: a countdown. From the Iqamah until the
 * prayer is over: "prayer in progress" with the screen dimmed. Null otherwise.
 * `minutesNow` is the mosque's local time in minutes after midnight (with seconds).
 */
export function getPrayerPhase(prayerData: PrayerTimesResult, minutesNow: number, skip?: (prayer: IqamaPrayer) => boolean): PrayerPhase | null {
  for (const prayer of PRAYERS) {
    if (skip?.(prayer)) continue;
    const adhan = prayerData.adhanMinutes[prayer];
    const iqama = prayerData.iqamaMinutes[prayer];
    if (iqama === undefined || iqama <= adhan) continue;
    if (minutesNow >= adhan && minutesNow < iqama) {
      return {
        kind: 'countdown',
        prayer,
        secondsLeft: Math.ceil((iqama - minutesNow) * 60),
        totalSeconds: Math.max(1, Math.round((iqama - adhan) * 60)),
        key: `${prayerData.localDateKey}-${prayer}-countdown`
      };
    }
    if (minutesNow >= iqama && minutesNow < iqama + PRAYER_MINUTES[prayer]) {
      return { kind: 'praying', prayer, key: `${prayerData.localDateKey}-${prayer}-praying` };
    }
  }
  return null;
}

/**
 * Whether the Iqamah should play now: in the first minute after the Iqamah time (only
 * live, not when the TV is switched on later in the prayer), unless Auto-Azan is muted or
 * the Iqamah is turned off, for all prayers or this one. Each prayer's Iqamah still plays
 * once (claimIqamahTrigger).
 */
export function shouldPlayIqamah(
  phase: PrayerPhase | null,
  prayerData: PrayerTimesResult,
  minutesNow: number,
  settings: Pick<AzanSettings, 'autoAzanEnabled' | 'iqamahSound' | 'iqamahPrayers'>
): boolean {
  if (phase?.kind !== 'praying' || !settings.autoAzanEnabled || settings.iqamahSound === false) return false;
  if (settings.iqamahPrayers?.[phase.prayer] === false) return false;
  const iqama = prayerData.iqamaMinutes[phase.prayer];
  return iqama !== undefined && minutesNow >= iqama && minutesNow - iqama <= 1;
}

/**
 * Whether the Quran, paused for a prayer, may carry on: the prayer it waited for
 * (`waitingFor`, "date-prayer") is over (its countdown and prayer time have passed) and no
 * Azan or Iqamah is playing. Without a prayer to wait for (paused for an Azan with no
 * Iqamah countdown, e.g. Jumu'ah on Friday) it stays paused until Play is pressed.
 */
export function quranMayContinue(waitingFor: string | null, currentPhaseKey: string | null, azanPlaying: boolean): boolean {
  return waitingFor !== null && currentPhaseKey !== waitingFor && !azanPlaying;
}

interface PrayerPhaseOverlayProps {
  phase: PrayerPhase;
  i18n: I18n;
  mosque: Mosque;
  prayerData: PrayerTimesResult;
  /** Behind the Azan popup, which shows the sun path itself */
  covered: boolean;
  onDismiss: () => void;
  /** Native responsive layout on phones */
  phone?: boolean;
}

/**
 * Full-screen TV overlay for the Iqamah countdown and the prayer itself, beside the sun path.
 * During the prayer the sun path is dim and still. Any key or tap hides it.
 */
export const PrayerPhaseOverlay: React.FC<PrayerPhaseOverlayProps> = ({ phase, i18n, mosque, prayerData, covered, onDismiss, phone }) => {
  const { t } = i18n;

  // The remote's Back in the Android app (it never arrives as a key) hides it too
  useBackHandler(true, BACK_PRIORITY.prayerScreen, onDismiss);

  useEffect(() => {
    const hide = (e: KeyboardEvent) => {
      // The Azan popup sits on top at the Adhan: its buttons get the remote, not this overlay
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onDismiss();
    };
    // Capture phase: the key only hides the overlay, it doesn't also trigger the TV shortcuts
    window.addEventListener('keydown', hide, true);
    return () => window.removeEventListener('keydown', hide, true);
  }, [onDismiss]);

  const praying = phase.kind === 'praying';
  return (
    <div
      onClick={onDismiss}
      className={`fixed inset-0 z-[80] flex text-center cursor-pointer overflow-hidden transition-colors duration-1000 ${
        praying ? 'bg-black text-neutral-500' : 'bg-(--s0) text-white'
      } ${phone ? 'flex-col' : ''}`}
    >
      {!praying && <IslamicPattern opacity={6} />}

      <div className={`relative z-10 min-w-0 transition-opacity duration-1000 ${praying ? 'opacity-25' : ''} ${phone ? 'h-[34vh] shrink-0' : 'flex-1'}`}>
        {!covered && (
          <PrayerSunPath i18n={i18n} mosque={mosque} prayerData={prayerData} prayer={phase.prayer} phone={phone} resting={praying} className="h-full" />
        )}
      </div>

      <div className={`relative z-10 flex flex-col items-center justify-center px-6 ${phone ? 'flex-1 min-h-0 gap-3' : 'w-[700px] shrink-0 gap-6'}`}>
        {phase.kind === 'praying' ? (
          <>
            <div className={`font-serif font-medium text-neutral-400 ${phone ? 'text-4xl' : 'text-[64px]'}`}>
              {t('{prayer} prayer', { prayer: i18n.prayer(phase.prayer) })}
            </div>
            <div className={phone ? 'text-xl' : 'text-[36px]'}>{t('Prayer in progress')}</div>
            <div className={`text-neutral-600 ${phone ? 'text-sm' : 'text-[22px]'}`}>{t('Please silence your phone')}</div>
          </>
        ) : (
          <Countdown phase={phase} i18n={i18n} phone={phone} />
        )}
      </div>
    </div>
  );
};

const Countdown: React.FC<{ phase: Extract<PrayerPhase, { kind: 'countdown' }>; i18n: I18n; phone?: boolean }> = ({ phase, i18n, phone }) => {
  const { t } = i18n;
  const minutes = Math.floor(phase.secondsLeft / 60);
  const seconds = String(phase.secondsLeft % 60).padStart(2, '0');
  const lastMinute = phase.secondsLeft <= 60;

  // Depleting circular countdown ring
  const ratio = Math.max(0, Math.min(1, phase.secondsLeft / Math.max(1, phase.totalSeconds)));
  const ringSize = phone ? 230 : 540;
  const strokeWidth = phone ? 8 : 12;
  const radius = (ringSize - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return (
    <>
      <div className="flex items-center gap-3">
        <PrayerIcon prayer={phase.prayer} className={`${phone ? 'w-7 h-7' : 'w-10 h-10'} text-amber-300`} />
        <div className={`font-serif font-medium text-amber-300 ${phone ? 'text-3xl' : 'text-[64px]'}`}>
          {t('{prayer} prayer', { prayer: i18n.prayer(phase.prayer) })}
        </div>
      </div>

      {/* Ceremonial depleting SVG ring framing the countdown */}
      <div className="relative shrink-0 flex items-center justify-center" style={{ width: ringSize, height: ringSize }}>
        <svg className="absolute inset-0 -rotate-90" width={ringSize} height={ringSize} aria-hidden="true">
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-white/10"
          />
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className={`transition-[stroke-dashoffset,color] duration-700 ease-linear ${
              lastMinute ? 'text-emerald-400' : 'text-amber-300'
            }`}
          />
        </svg>

        <div className="relative flex flex-col items-center">
          <div className={`text-neutral-400 font-normal ${phone ? 'text-base mb-1' : 'text-[32px] mb-2'}`}>{t('Iqamah in')}</div>
          <div
            dir="ltr"
            className={`font-sans tabular-nums font-medium leading-none tracking-tight ${
              lastMinute ? 'text-emerald-300' : 'text-white'
            } ${phone ? 'text-[64px]' : 'text-[176px]'}`}
          >
            {minutes}:{seconds}
          </div>
        </div>
      </div>

      <div className={`text-neutral-300 font-normal ${phone ? 'text-lg' : 'text-[32px]'}`}>
        {t(lastMinute ? 'Please straighten the rows' : 'Please silence your phone')}
      </div>
      <div className={`text-neutral-500 ${phone ? 'text-sm' : 'text-[20px]'}`}>
        {t(phone ? 'Tap to hide' : 'Press any key to hide')}
      </div>
    </>
  );
};
