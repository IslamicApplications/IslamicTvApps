import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Orbit, Play, RotateCw, Square, Sun, X } from 'lucide-react';
import { I18n, toArabicDigits } from '../../i18n';
import { Mosque, PrayerTimesResult, formatLocationLocalTime, mosqueDisplayName, mosqueLocationLabel, stripLeadingHourZero } from '../../utils/prayerTimes';
import { buildSunDay, shadowRatio, SUN_MARKS, SunMarkName } from '../../utils/sunPath';
import { PrayerIcon } from '../PrayerIcon';
import { SunPathScene, SunReading, SunSceneText, SunTarget } from './sunPathScene';

interface SunPathDialogProps {
  i18n: I18n;
  mosque: Mosque;
  prayerData: PrayerTimesResult;
  phone: boolean;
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

interface Reading {
  time: string;
  /** Whole degrees; negative below the horizon */
  degrees: number;
  shadow: string | null;
}

export const SunPathDialog: React.FC<SunPathDialogProps> = ({ i18n, mosque, prayerData, phone, onClose }) => {
  const { t } = i18n;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const sceneRef = useRef<SunPathScene | null>(null);
  const [target, setTargetState] = useState<SunTarget>('live');
  const [reading, setReading] = useState<Reading | null>(null);

  // The clock hands over a new prayerData every second: the scene only needs the day's times
  const timesKey = [prayerData.localDateKey, prayerData.fajr, prayerData.sunrise, prayerData.dhuhr, prayerData.asr, prayerData.maghrib, prayerData.isha].join('|');
  const day = useMemo(() => buildSunDay(mosque, prayerData, new Date()), [mosque.id, timesKey]);
  const next = prayerData.nextPrayer.name;

  const times: Record<SunMarkName, string> = {
    Fajr: prayerData.fajr,
    Sunrise: prayerData.sunrise,
    Dhuhr: prayerData.dhuhr,
    Asr: prayerData.asr,
    Maghrib: prayerData.maghrib,
    Isha: prayerData.isha
  };
  const showTime = (raw: string) => i18n.time(stripLeadingHourZero(raw));
  // The page turns its own digits Arabic; text on the canvas needs it done here
  const digits = (s: string) => (i18n.isArabic ? toArabicDigits(s) : s);
  const nameOf = (name: SunMarkName) => i18n.prayer(prayerData.isFriday && name === 'Dhuhr' ? "Jumu'ah" : name);

  const text = useMemo<SunSceneText>(
    () => ({
      rtl: i18n.isArabic,
      compass: i18n.isArabic ? ['ش', 'ق', 'ج', 'غ'] : ['N', 'E', 'S', 'W'],
      qibla: t('Qibla'),
      marks: Object.fromEntries(
        SUN_MARKS.map((name) => [name, { name: nameOf(name), time: phone ? undefined : digits(showTime(times[name])) }])
      ) as SunSceneText['marks'],
      next
    }),
    [i18n.language, timesKey, next, phone, prayerData.isFriday]
  );

  useEffect(() => {
    if (!phone) playRef.current?.focus();
  }, [phone]);

  useEffect(() => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const scene = new SunPathScene(canvasRef.current!, day, mosque, text, {
      still,
      onReading: ({ epoch, altitude }: SunReading) => {
        const at = new Date(epoch);
        const time = formatLocationLocalTime(mosque, at) ?? at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
        const degrees = Math.round(altitude);
        const ratio = shadowRatio(altitude);
        // Very long shadows, with the sun on the horizon, mean nothing to the eye
        const shadow = ratio !== null && ratio < 20 ? ratio.toFixed(1) : null;
        setReading((r) => (r && r.time === time && r.degrees === degrees && r.shadow === shadow ? r : { time, degrees, shadow }));
      },
      onPlayed: () => setTargetState('live')
    });
    sceneRef.current = scene;
    setTargetState('live');
    scene.start();
    return () => scene.stop();
  }, [mosque.id]);

  useEffect(() => sceneRef.current?.update(day, text), [day, text]);

  const setTarget = (to: SunTarget) => {
    setTargetState(to);
    sceneRef.current?.setTarget(to);
  };

  // Turning it with a finger or the mouse
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const endDrag = () => {
    dragRef.current = null;
    sceneRef.current?.endDrag();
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
          {/* The sky keeps its own colours in every theme, so its text is not the theme's white */}
          <div className={`relative overflow-hidden bg-[#0c1224] ${phone ? 'h-[300px] shrink-0 rounded-xl' : 'flex-1 min-w-0 rounded-[20px]'}`}>
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={t("3D view of the sun's path over the mosque, with the prayer times marked on it")}
              className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
              style={{ touchAction: 'pan-y' }}
              onPointerDown={(e) => {
                dragRef.current = { x: e.clientX, y: e.clientY };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!dragRef.current) return;
                sceneRef.current?.drag(e.clientX - dragRef.current.x, e.clientY - dragRef.current.y);
                dragRef.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            />
            {reading && (
              <div className={`absolute pointer-events-none text-[#fff] ${phone ? 'top-3 start-3.5' : 'top-7 start-8'}`}>
                <div className={`font-sans tabular-nums font-medium leading-none ${phone ? 'text-xl' : 'text-[46px]'}`}>{showTime(reading.time)}</div>
                <div className={`text-[#e8ecf4] ${phone ? 'text-[11px] mt-1' : 'text-[21px] mt-3'}`}>
                  {reading.degrees >= 0
                    ? t('Sun {deg}° above the horizon', { deg: reading.degrees })
                    : t('Sun {deg}° below the horizon', { deg: -reading.degrees })}
                </div>
                {reading.shadow && (
                  <div className={`text-[#e8ecf4] ${phone ? 'text-[11px]' : 'text-[21px] mt-1'}`}>{t('Shadow {n} × height', { n: reading.shadow })}</div>
                )}
              </div>
            )}
          </div>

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
                      {showTime(times[name])}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className={`text-neutral-300 leading-relaxed ${phone ? 'text-[13px] min-h-10' : 'text-[21px] min-h-[102px]'}`} aria-live="polite">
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
                <button onClick={() => sceneRef.current?.turn()} className={`${control} ${quiet}`} title={t('Turn the view')} aria-label={t('Turn the view')}>
                  <RotateCw className={iconSize} strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
