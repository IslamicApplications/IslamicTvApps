import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { I18n, toArabicDigits } from '../../i18n';
import { Mosque, PrayerTimesResult, formatLocationLocalTime, stripLeadingHourZero } from '../../utils/prayerTimes';
import { buildSunDay, shadowRatio, SUN_MARKS, SunDay, SunMarkName } from '../../utils/sunPath';
import { SunPathScene, SunReading, SunSceneText, SunTarget } from './sunPathScene';

export interface SunTimes {
  day: SunDay;
  time: (name: SunMarkName) => string;
  name: (name: SunMarkName) => string;
}

/** The day's sun and prayers, in the interface language */
export function useSunTimes(i18n: I18n, mosque: Mosque, prayerData: PrayerTimesResult): SunTimes {
  const times: Record<SunMarkName, string> = {
    Fajr: prayerData.fajr,
    Sunrise: prayerData.sunrise,
    Dhuhr: prayerData.dhuhr,
    Asr: prayerData.asr,
    Maghrib: prayerData.maghrib,
    Isha: prayerData.isha
  };
  // The clock hands over a new prayerData every second: rebuilt only when the day's times change
  const key = [mosque.id, prayerData.localDateKey, ...Object.values(times)].join('|');
  const day = useMemo(() => buildSunDay(mosque, prayerData, new Date()), [key]);
  return {
    day,
    time: (name) => i18n.time(stripLeadingHourZero(times[name])),
    name: (name) => i18n.prayer(prayerData.isFriday && name === 'Dhuhr' ? "Jumu'ah" : name)
  };
}

export interface SunPathHandle {
  setTarget: (target: SunTarget) => void;
  /** A quarter turn */
  turn: () => void;
}

interface SunPathViewProps {
  i18n: I18n;
  mosque: Mosque;
  prayerData: PrayerTimesResult;
  phone?: boolean;
  /** Turned with a finger or the mouse */
  draggable?: boolean;
  /** "Play the day" has reached the end, and the sun is back at the present time */
  onPlayed?: () => void;
  className?: string;
}

interface Reading {
  time: string;
  /** Whole degrees; negative below the horizon */
  degrees: number;
  shadow: string | null;
}

/** The 3D sun path with the time, the sun's height and the shadow's length written on it. */
export const SunPathView = forwardRef<SunPathHandle, SunPathViewProps>(
  ({ i18n, mosque, prayerData, phone = false, draggable = false, onPlayed, className = '' }, ref) => {
    const { t } = i18n;
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const sceneRef = useRef<SunPathScene | null>(null);
    const onPlayedRef = useRef(onPlayed);
    onPlayedRef.current = onPlayed;
    const [reading, setReading] = useState<Reading | null>(null);

    const sun = useSunTimes(i18n, mosque, prayerData);
    const next = prayerData.nextPrayer.name;
    const text = useMemo<SunSceneText>(() => {
      // The page turns its own digits Arabic; text on the canvas needs it done here
      const digits = (s: string) => (i18n.isArabic ? toArabicDigits(s) : s);
      return {
        rtl: i18n.isArabic,
        compass: i18n.isArabic ? ['ش', 'ق', 'ج', 'غ'] : ['N', 'E', 'S', 'W'],
        qibla: t('Qibla'),
        marks: Object.fromEntries(
          SUN_MARKS.map((name) => [name, { name: sun.name(name), time: phone ? undefined : digits(sun.time(name)) }])
        ) as SunSceneText['marks'],
        next
      };
    }, [i18n.language, sun.day, next, phone]);

    useEffect(() => {
      const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      const scene = new SunPathScene(canvasRef.current!, sun.day, mosque, text, {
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
        onPlayed: () => onPlayedRef.current?.()
      });
      sceneRef.current = scene;
      scene.start();
      return () => scene.stop();
    }, [mosque.id]);

    useEffect(() => sceneRef.current?.update(sun.day, text), [sun.day, text]);

    useImperativeHandle(ref, () => ({
      setTarget: (target) => sceneRef.current?.setTarget(target),
      turn: () => sceneRef.current?.turn()
    }));

    const dragRef = useRef<{ x: number; y: number } | null>(null);
    const endDrag = () => {
      dragRef.current = null;
      sceneRef.current?.endDrag();
    };

    return (
      // The sky keeps its own colours in every theme, so its text is not the theme's white
      <div className={`relative overflow-hidden bg-[#0c1224] ${className}`}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={t("3D view of the sun's path over the mosque, with the prayer times marked on it")}
          className={`absolute inset-0 w-full h-full ${draggable ? 'cursor-grab active:cursor-grabbing' : ''}`}
          {...(draggable && {
            style: { touchAction: 'pan-y' },
            onPointerDown: (e: React.PointerEvent<HTMLCanvasElement>) => {
              dragRef.current = { x: e.clientX, y: e.clientY };
              e.currentTarget.setPointerCapture(e.pointerId);
            },
            onPointerMove: (e: React.PointerEvent<HTMLCanvasElement>) => {
              if (!dragRef.current) return;
              sceneRef.current?.drag(e.clientX - dragRef.current.x, e.clientY - dragRef.current.y);
              dragRef.current = { x: e.clientX, y: e.clientY };
            },
            onPointerUp: endDrag,
            onPointerCancel: endDrag
          })}
        />
        {reading && (
          <div className={`absolute pointer-events-none text-[#fff] ${phone ? 'top-3 start-3.5' : 'top-7 start-8'}`}>
            <div data-sun-time className={`font-sans tabular-nums font-medium leading-none ${phone ? 'text-xl' : 'text-[46px]'}`}>
              {i18n.time(reading.time)}
            </div>
            <div className={`text-[#e8ecf4] ${phone ? 'text-[11px] mt-1' : 'text-[20px] mt-3'}`}>
              {reading.degrees >= 0
                ? t('Sun {deg}° above the horizon', { deg: reading.degrees })
                : t('Sun {deg}° below the horizon', { deg: -reading.degrees })}
            </div>
            {reading.shadow && (
              <div className={`text-[#e8ecf4] ${phone ? 'text-[11px]' : 'text-[20px] mt-1'}`}>{t('Shadow {n} × height', { n: reading.shadow })}</div>
            )}
          </div>
        )}
      </div>
    );
  }
);

/** The opening glide and the day playing through, then a moment at the present time */
const SLIDE_MS = 33_000;
const PLAY_AFTER_MS = 3_200;
/** Standing still (reduced motion), there is less to watch */
const STILL_SLIDE_MS = 15_000;

/** The sun path's turn between two Hadiths: plays the day through once, then calls onDone. */
export const SunPathSlide: React.FC<Pick<SunPathViewProps, 'i18n' | 'mosque' | 'prayerData' | 'className'> & { onDone: () => void }> = ({ onDone, ...view }) => {
  const viewRef = useRef<SunPathHandle>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const play = still ? undefined : setTimeout(() => viewRef.current?.setTarget('play'), PLAY_AFTER_MS);
    const done = setTimeout(() => onDoneRef.current(), still ? STILL_SLIDE_MS : SLIDE_MS);
    return () => {
      clearTimeout(play);
      clearTimeout(done);
    };
  }, []);
  return <SunPathView ref={viewRef} {...view} />;
};
