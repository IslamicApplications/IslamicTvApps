import React, { useEffect, useRef, useState } from 'react';
import { Check, Orbit, Play, RotateCw, Square, Sun, X } from 'lucide-react';
import { I18n } from '../../i18n';
import { Mosque, PrayerTimesResult, mosqueDisplayName, mosqueLocationLabel } from '../../utils/prayerTimes';
import { SUN_MARKS, SunMarkName } from '../../utils/sunPath';
import { PrayerIcon } from '../PrayerIcon';
import { SunTarget } from './sunPathScene';
import { SunPathHandle, SunPathView, useSunTimes } from './SunPathView';

interface SunPathDialogProps {
  i18n: I18n;
  mosque: Mosque;
  prayerData: PrayerTimesResult;
  phone: boolean;
  /** Whether it takes a turn between the Hadiths on the TV */
  slideOn: boolean;
  onToggleSlide: () => void;
  onClose: () => void;
}

/** What the sun does at each prayer time (English text = translation key) */
export const SUN_MEANINGS: Record<SunMarkName | 'AsrHanafi', string> = {
  Fajr: 'Begins at true dawn, when the first light spreads along the horizon.',
  Sunrise: 'The sun comes up over the horizon and the time for Fajr ends.',
  Dhuhr: 'Begins once the sun passes its highest point and starts to go down.',
  Asr: 'Begins when a shadow is as long as the object, plus its shadow at noon.',
  AsrHanafi: 'Begins when a shadow is twice as long as the object, plus its shadow at noon.',
  Maghrib: 'Begins as soon as the sun has set completely.',
  Isha: 'Begins when the evening twilight has faded from the sky.'
};

export const SunPathDialog: React.FC<SunPathDialogProps> = ({ i18n, mosque, prayerData, phone, slideOn, onToggleSlide, onClose }) => {
  const { t } = i18n;
  const viewRef = useRef<SunPathHandle>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const [target, setTargetState] = useState<SunTarget>('live');
  const { day, time, name: nameOf } = useSunTimes(i18n, mosque, prayerData);
  const next = prayerData.nextPrayer.name;

  useEffect(() => {
    if (!phone) playRef.current?.focus();
  }, [phone]);

  const setTarget = (to: SunTarget) => {
    setTargetState(to);
    viewRef.current?.setTarget(to);
  };

  const meaningOf: SunMarkName = SUN_MARKS.find((name) => name === target) ?? next;
  const meaning = SUN_MEANINGS[meaningOf === 'Asr' && day.asrShadow === 2 ? 'AsrHanafi' : meaningOf];
  const playing = target === 'play';

  const control = `inline-flex items-center justify-center gap-2.5 font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
    phone ? 'flex-1 px-3 py-2.5 rounded-xl text-sm' : 'px-6 py-3.5 rounded-2xl text-[21px]'
  }`;
  const quiet = 'bg-white/10 hover:bg-white/20 text-neutral-100';
  const iconSize = phone ? 'w-4 h-4' : 'w-6 h-6';

  return (
    <div role="dialog" aria-modal="true" aria-label={t('Sun Path')} className={`fixed inset-0 z-50 flex items-center justify-center bg-black/85 ${phone ? 'p-3' : 'px-16 py-10'}`}>
      <div
        className={`w-full flex flex-col bg-[var(--tv-dialog)] border border-white/15 ${
          phone ? 'max-w-md max-h-full overflow-y-auto rounded-2xl p-4' : 'max-w-[1760px] h-full rounded-[24px] p-10'
        }`}
      >
        <div className={`shrink-0 flex items-start justify-between gap-4 ${phone ? 'mb-3' : 'mb-7'}`}>
          <div className="flex items-center gap-3 min-w-0">
            <Orbit className={`text-amber-300 shrink-0 ${phone ? 'w-6 h-6' : 'w-9 h-9'}`} strokeWidth={1.5} />
            <div className="min-w-0">
              <h3 className={`font-serif font-bold text-white leading-tight ${phone ? 'text-2xl' : 'text-[42px]'}`}>{t('Sun Path')}</h3>
              <p className={`text-neutral-400 truncate ${phone ? 'text-xs' : 'text-[20px]'}`}>
                <bdi>{mosqueDisplayName(mosque, i18n.isArabic)}</bdi> · <bdi>{mosqueLocationLabel(mosque, i18n.isArabic)}</bdi>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`shrink-0 bg-white/10 hover:bg-white/20 text-neutral-200 cursor-pointer ${phone ? 'p-2.5 rounded-xl' : 'p-4 rounded-2xl'}`}
            title={t('Close')}
            aria-label={t('Close')}
          >
            <X className={phone ? 'w-5 h-5' : 'w-8 h-8'} />
          </button>
        </div>

        <div className={`flex ${phone ? 'flex-col gap-3' : 'flex-1 min-h-0 gap-8'}`}>
          <SunPathView
            ref={viewRef}
            i18n={i18n}
            mosque={mosque}
            prayerData={prayerData}
            phone={phone}
            draggable
            onPlayed={() => setTargetState('live')}
            className={phone ? 'h-[300px] shrink-0 rounded-xl' : 'flex-1 min-w-0 rounded-[20px]'}
          />

          <div className={`flex flex-col ${phone ? 'gap-3' : 'w-[440px] shrink-0 gap-6'}`}>
            <div className={`grid ${phone ? 'grid-cols-3 gap-2' : 'flex-1 min-h-0 grid-cols-1 gap-2.5'}`}>
              {SUN_MARKS.map((name) => {
                const chosen = target === name;
                return (
                  <button
                    key={name}
                    onClick={() => setTarget(chosen ? 'live' : name)}
                    aria-pressed={chosen}
                    className={`flex cursor-pointer border transition-colors duration-150 ${
                      phone ? 'flex-col items-start gap-0.5 px-3 py-2 rounded-xl' : 'items-center gap-4 px-6 rounded-2xl'
                    } ${chosen ? 'bg-amber-500/15 border-amber-400/55' : 'bg-white/5 hover:bg-white/10 border-white/10'}`}
                  >
                    {!phone && <PrayerIcon prayer={name} className={`w-7 h-7 shrink-0 ${name === next ? 'text-amber-300' : 'text-neutral-400'}`} />}
                    <span className={`font-medium ${phone ? 'text-xs text-neutral-300' : 'text-[25px] text-white flex-1 text-start'}`}>{nameOf(name)}</span>
                    <span className={`font-sans tabular-nums font-medium whitespace-nowrap ${phone ? 'text-sm' : 'text-[25px]'} ${name === next ? 'text-amber-300' : 'text-white'}`}>
                      {time(name)}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className={`text-neutral-300 leading-relaxed ${phone ? 'text-[13px] min-h-10' : 'text-[21px] min-h-[68px]'}`} aria-live="polite">
              <span className="font-semibold text-white">{nameOf(meaningOf)}</span> · {t(meaning)}
            </p>

            <div className={`shrink-0 flex ${phone ? 'gap-2' : 'gap-3'}`}>
              <button
                ref={playRef}
                onClick={() => setTarget(playing ? 'live' : 'play')}
                className={`${control} ${phone ? '' : 'flex-1'} bg-amber-400 hover:bg-amber-300 text-neutral-950`}
              >
                {playing ? <Square className={iconSize} strokeWidth={1.75} /> : <Play className={iconSize} strokeWidth={1.75} />}
                <span>{t(playing ? 'Stop' : 'Play the day')}</span>
              </button>
              <button onClick={() => setTarget('live')} disabled={target === 'live'} className={`${control} ${quiet} disabled:opacity-45 disabled:cursor-default`}>
                <Sun className={iconSize} strokeWidth={1.75} />
                <span>{t('Now')}</span>
              </button>
              {!phone && (
                <button onClick={() => viewRef.current?.turn()} className={`${control} ${quiet}`} title={t('Turn the view')} aria-label={t('Turn the view')}>
                  <RotateCw className={iconSize} strokeWidth={1.75} />
                </button>
              )}
            </div>

            {!phone && (
              <button
                onClick={onToggleSlide}
                role="switch"
                aria-checked={slideOn}
                className={`${control} ${quiet} justify-between -mt-3`}
              >
                <span>{t('Show between Hadiths')}</span>
                <span
                  className={`w-7 h-7 rounded-md border flex items-center justify-center ${slideOn ? 'bg-amber-400 border-amber-400 text-neutral-950' : 'border-white/30'}`}
                >
                  {slideOn && <Check className="w-5 h-5" strokeWidth={2.5} />}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
