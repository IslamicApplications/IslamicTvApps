import React, { useEffect, useRef, useState } from 'react';
import { Compass, Navigation, X } from 'lucide-react';
import { I18n } from '../../i18n';
import { Mosque, calculateDistanceKm, mosqueDisplayName, mosqueLocationLabel } from '../../utils/prayerTimes';

const KAABA_LAT = 21.422487;
const KAABA_LNG = 39.826206;

interface QiblaCompassDialogProps {
  i18n: I18n;
  mosque: Mosque;
  qiblaBearing: number;
  qiblaDirection: string;
  phone: boolean;
  onClose: () => void;
}

/** Shortest signed angle delta in [-180, 180] between two compass bearings. */
export function compassAngleDelta(targetDeg: number, currentDeg: number): number {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

type SensorState = 'idle' | 'needs-permission' | 'active' | 'unsupported';

export const QiblaCompassDialog: React.FC<QiblaCompassDialogProps> = ({
  i18n,
  mosque,
  qiblaBearing,
  qiblaDirection,
  phone,
  onClose
}) => {
  const { t } = i18n;
  const closeRef = useRef<HTMLButtonElement>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [sensorState, setSensorState] = useState<SensorState>(() => {
    if (!phone || typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return 'unsupported';
    const doe = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    return typeof doe.requestPermission === 'function' ? 'needs-permission' : 'idle';
  });

  const distanceKm = Math.round(calculateDistanceKm(mosque.lat, mosque.lng, KAABA_LAT, KAABA_LNG));

  useEffect(() => {
    if (!phone) closeRef.current?.focus();
  }, [phone]);

  useEffect(() => {
    if (sensorState !== 'idle' && sensorState !== 'active') return;

    const handleOrientation = (e: DeviceOrientationEvent) => {
      const webkitHeading = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        setHeading(Math.round(webkitHeading));
        setSensorState('active');
        return;
      }
      if (typeof e.alpha === 'number' && Number.isFinite(e.alpha)) {
        // Android deviceorientationabsolute: alpha is counter-clockwise from North
        const computed = (360 - e.alpha) % 360;
        setHeading(Math.round(computed));
        setSensorState('active');
      }
    };

    const eventName = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(eventName, handleOrientation as EventListener, true);
    return () => {
      window.removeEventListener(eventName, handleOrientation as EventListener, true);
    };
  }, [sensorState]);

  const requestIosPermission = async () => {
    try {
      const doe = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
      const res = await doe.requestPermission?.();
      setSensorState(res === 'granted' ? 'idle' : 'unsupported');
    } catch {
      setSensorState('unsupported');
    }
  };

  const liveDelta = heading !== null ? compassAngleDelta(qiblaBearing, heading) : null;
  const isAligned = liveDelta !== null && Math.abs(liveDelta) <= 5;
  // Dial rotates opposite to device heading so N tracks true north; needle points to Qibla
  const dialRotation = heading !== null ? -heading : 0;
  const needleRotation = heading !== null ? qiblaBearing - heading : qiblaBearing;

  const dialSize = phone ? 240 : 380;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/85 ${
        phone ? 'p-3' : 'px-24 py-12'
      }`}
    >
      <div
        className={`w-full max-h-full flex flex-col bg-[var(--tv-dialog)] border border-white/15 ${
          phone ? 'max-w-md rounded-2xl p-5' : 'max-w-[980px] rounded-[24px] p-10'
        }`}
      >
        <div className={`shrink-0 flex items-start justify-between gap-4 border-b border-white/10 ${phone ? 'pb-3 mb-4' : 'pb-5 mb-6'}`}>
          <div className="flex items-center gap-3 min-w-0">
            <Compass className={`text-amber-300 shrink-0 ${phone ? 'w-6 h-6' : 'w-9 h-9'}`} strokeWidth={1.5} />
            <div className="min-w-0">
              <h3 className={`font-serif font-bold text-white leading-tight ${phone ? 'text-2xl' : 'text-[42px]'}`}>
                {t('Qibla Direction')}
              </h3>
              <p className={`text-neutral-400 truncate ${phone ? 'text-xs' : 'text-[20px]'}`}>
                <bdi>{mosqueDisplayName(mosque, i18n.isArabic)}</bdi> · <bdi>{mosqueLocationLabel(mosque, i18n.isArabic)}</bdi>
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

        <div className={`flex-1 min-h-0 flex ${phone ? 'flex-col items-center gap-5' : 'items-center justify-around gap-10'}`}>
          {/* Compass Rose SVG */}
          <div className="relative flex items-center justify-center shrink-0" style={{ width: dialSize, height: dialSize }}>
            <svg viewBox="0 0 240 240" className="w-full h-full" aria-label={t('Qibla Direction')}>
              {/* Outer ring */}
              <circle
                cx="120"
                cy="120"
                r="108"
                fill="none"
                stroke={isAligned ? 'rgba(52, 211, 153, 0.7)' : 'rgba(255, 255, 255, 0.14)'}
                strokeWidth="2"
              />
              <circle cx="120" cy="120" r="88" fill="none" stroke="rgba(255, 255, 255, 0.07)" strokeWidth="1" />

              {/* Rotating compass dial (cardinals + degree ticks) */}
              <g
                style={{
                  transform: `rotate(${dialRotation}deg)`,
                  transformOrigin: '120px 120px',
                  transition: 'transform 160ms ease-out'
                }}
              >
                {Array.from({ length: 36 }).map((_, idx) => {
                  const deg = idx * 10;
                  const major = deg % 90 === 0;
                  const r1 = major ? 96 : 102;
                  return (
                    <line
                      key={deg}
                      x1="120"
                      y1={120 - r1}
                      x2="120"
                      y2="12"
                      stroke={major ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.16)'}
                      strokeWidth={major ? '2' : '1'}
                      transform={`rotate(${deg} 120 120)`}
                    />
                  );
                })}
                <text x="120" y="37" textAnchor="middle" fill="#fbbf24" fontSize="14" fontWeight="600">
                  {i18n.isArabic ? 'ش' : 'N'}
                </text>
                <text x="206" y="125" textAnchor="middle" fill="rgba(255,255,255,0.6)" fontSize="13" fontWeight="500">
                  {i18n.isArabic ? 'ق' : 'E'}
                </text>
                <text x="120" y="212" textAnchor="middle" fill="rgba(255,255,255,0.6)" fontSize="13" fontWeight="500">
                  {i18n.isArabic ? 'ج' : 'S'}
                </text>
                <text x="34" y="125" textAnchor="middle" fill="rgba(255,255,255,0.6)" fontSize="13" fontWeight="500">
                  {i18n.isArabic ? 'غ' : 'W'}
                </text>
              </g>

              {/* Qibla vector arrow + Kaaba marker */}
              <g
                style={{
                  transform: `rotate(${needleRotation}deg)`,
                  transformOrigin: '120px 120px',
                  transition: 'transform 160ms ease-out'
                }}
              >
                <line
                  x1="120"
                  y1="120"
                  x2="120"
                  y2="46"
                  stroke={isAligned ? '#34d399' : '#f59e0b'}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <polygon
                  points="120,30 112,50 128,50"
                  fill={isAligned ? '#34d399' : '#f59e0b'}
                />
                {/* Kaaba cube emblem at needle tip */}
                <rect x="113" y="56" width="14" height="14" rx="2" fill="#171717" stroke="#fbbf24" strokeWidth="1.5" />
                <line x1="113" y1="61" x2="127" y2="61" stroke="#fbbf24" strokeWidth="1.5" />
              </g>

              <circle cx="120" cy="120" r="6" fill={isAligned ? '#34d399' : '#fbbf24'} />
            </svg>
          </div>

          {/* Readouts & live compass control */}
          <div className={`flex flex-col ${phone ? 'w-full gap-3 text-center' : 'flex-1 gap-5 text-start'}`}>
            <div className="grid grid-cols-2 gap-3">
              <div className={`rounded-2xl bg-white/5 border border-white/10 ${phone ? 'p-3' : 'p-5'}`}>
                <div className={`text-neutral-400 ${phone ? 'text-xs' : 'text-[18px]'}`}>{t('Bearing from North')}</div>
                <div className={`font-sans tabular-nums font-medium text-amber-300 mt-1 ${phone ? 'text-2xl' : 'text-[38px]'}`}>
                  <bdi dir="ltr">{qiblaBearing}°</bdi>{' '}
                  <span className={`text-white ${phone ? 'text-base' : 'text-[24px]'}`}>{qiblaDirection}</span>
                </div>
              </div>
              <div className={`rounded-2xl bg-white/5 border border-white/10 ${phone ? 'p-3' : 'p-5'}`}>
                <div className={`text-neutral-400 ${phone ? 'text-xs' : 'text-[18px]'}`}>{t('Distance to Makkah')}</div>
                <div className={`font-sans tabular-nums font-medium text-white mt-1 ${phone ? 'text-2xl' : 'text-[38px]'}`}>
                  <bdi dir="ltr">{distanceKm.toLocaleString()}</bdi>{' '}
                  <span className={`text-neutral-400 ${phone ? 'text-sm' : 'text-[22px]'}`}>{t('km')}</span>
                </div>
              </div>
            </div>

            {isAligned ? (
              <div className={`rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 font-medium ${phone ? 'px-4 py-2.5 text-sm' : 'px-5 py-3 text-[20px]'}`}>
                {t('Aligned with Qibla')}
              </div>
            ) : sensorState === 'needs-permission' ? (
              <button
                onClick={requestIosPermission}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-semibold text-sm cursor-pointer"
              >
                <Navigation className="w-4 h-4" />
                <span>{t('Enable Live Compass')}</span>
              </button>
            ) : sensorState === 'active' && liveDelta !== null ? (
              <div className={`rounded-2xl bg-white/5 border border-white/10 text-neutral-300 ${phone ? 'px-4 py-2.5 text-sm' : 'px-5 py-3 text-[20px]'}`}>
                {liveDelta > 0
                  ? t('Turn {deg}° right', { deg: Math.round(Math.abs(liveDelta)) })
                  : t('Turn {deg}° left', { deg: Math.round(Math.abs(liveDelta)) })}
              </div>
            ) : (
              <p className={`text-neutral-400 leading-relaxed ${phone ? 'text-xs' : 'text-[20px]'}`}>
                {t('Face {deg}° {dir} from true North to align toward the Kaaba in Makkah.', {
                  deg: qiblaBearing,
                  dir: qiblaDirection
                })}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
