import React, { useState, useEffect, useRef } from 'react';
import { IslamicPattern, IslamicCornerOrnament } from './IslamicPattern';
import { Mosque, mosqueDisplayName, mosqueLocationLabel, stripLeadingHourZero } from '../utils/prayerTimes';
import { PrayerIcon } from './PrayerIcon';
import { Volume2, X, Building2, Play, Square } from 'lucide-react';
import { useI18n } from '../i18n';
import { stopAdhan, playDua } from '../utils/azanAudio';
import { BACK_PRIORITY, useBackHandler } from '../hooks/useBackHandler';

interface AzanLiveModalProps {
  isOpen: boolean;
  prayerName: string;
  prayerTime: string;
  mosque: Mosque;
  onClose: () => void;
  /** The browser blocked the Azan sound; show a button that plays it from a tap */
  soundBlocked?: boolean;
  onTapToPlay?: () => void;
  /** The Azan has finished: the popup turns to the Du'a, plays it, then closes */
  azanEnded?: boolean;
  /** Wide 16:9 living-room layout inside the 1920x1080 TV canvas */
  tv?: boolean;
}

const duaAfterAdhanArabic = "اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ";
const duaTranslation = "O Allah, Lord of this perfect call and established prayer, grant Muhammad the status of intercession and nobility, and raise him to the praised position which You have promised him.";

/** If the Du'a recording can't play (e.g. offline), the Du'a stays this long to be read */
const DUA_READING_MS = 30_000;
/** A recording that ends sooner than this didn't really play */
const DUA_MIN_PLAY_MS = 5_000;
/** The popup closes after this long on the Du'a even if the recording never reports its end */
const DUA_MAX_MS = 90_000;

const EQUALIZER_BARS = [42, 78, 56, 94, 68, 86, 48, 98, 64, 84, 52];

export const AzanLiveModal: React.FC<AzanLiveModalProps> = ({
  isOpen,
  prayerName,
  prayerTime,
  mosque,
  onClose,
  soundBlocked = false,
  onTapToPlay,
  azanEnded = false,
  tv = false
}) => {
  const i18n = useI18n();
  const { t } = i18n;
  const [isRecitingDua, setIsRecitingDua] = useState(false);
  const recitingRef = useRef(false);
  // Set when the Stop Du'a button stops the recording, so the popup stays open
  const stoppedByUserRef = useRef(false);
  const readingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const showingDua = isOpen && azanEnded;

  const setReciting = (value: boolean) => {
    recitingRef.current = value;
    setIsRecitingDua(value);
  };

  // The Du'a of Masjid al-Haram; when it has played to the end, the popup closes and
  // the Iqamah countdown shows
  const reciteDua = () => {
    stoppedByUserRef.current = false;
    setReciting(true);
    const startedAt = Date.now();
    playDua(() => {
      setReciting(false);
      if (stoppedByUserRef.current) return;
      if (Date.now() - startedAt >= DUA_MIN_PLAY_MS) onCloseRef.current();
      else readingTimerRef.current = setTimeout(() => onCloseRef.current(), DUA_READING_MS);
    });
  };

  // The Azan has finished: the Du'a plays by itself
  useEffect(() => {
    if (!showingDua) return;
    reciteDua();
    const timer = setTimeout(() => onCloseRef.current(), DUA_MAX_MS);
    return () => clearTimeout(timer);
  }, [showingDua]);

  // The popup closed some other way: the Du'a doesn't carry on behind it
  useEffect(() => {
    if (isOpen) return;
    if (readingTimerRef.current) clearTimeout(readingTimerRef.current);
    readingTimerRef.current = null;
    stoppedByUserRef.current = true;
    if (recitingRef.current) stopAdhan();
    setReciting(false);
  }, [isOpen]);

  const handleStop = () => {
    stoppedByUserRef.current = true;
    stopAdhan();
    setReciting(false);
    onClose();
  };

  // The remote's Back dismisses the popup, like the Dismiss button
  useBackHandler(isOpen, BACK_PRIORITY.azanPopup, handleStop);

  if (!isOpen) return null;

  const handleToggleReciteDua = () => {
    if (isRecitingDua) {
      stoppedByUserRef.current = true;
      stopAdhan();
      setReciting(false);
    } else {
      reciteDua(); // takes over from the Azan if it is still playing
    }
  };

  const formattedTime = i18n.time(stripLeadingHourZero(prayerTime));

  if (tv) {
    return (
      <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center px-24 py-14 bg-black/85 animate-fade-in select-none">
        <div className="relative w-full max-w-[1520px] rounded-[24px] bg-[var(--tv-dialog)] border border-white/15 p-12 overflow-hidden flex flex-col gap-8 text-neutral-100">
          <IslamicPattern opacity={10} />
          <IslamicCornerOrnament className="absolute top-4 left-4 rotate-0 opacity-35 scale-125" />
          <IslamicCornerOrnament className="absolute top-4 right-4 rotate-90 opacity-35 scale-125" />
          <IslamicCornerOrnament className="absolute bottom-4 left-4 -rotate-90 opacity-35 scale-125" />
          <IslamicCornerOrnament className="absolute bottom-4 right-4 rotate-180 opacity-35 scale-125" />

          {/* Top Header */}
          <div className="relative z-10 flex items-center justify-between gap-6 pb-6 border-b border-white/10">
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span className="text-[20px] font-sans font-medium text-amber-300">
                {showingDua ? t("Du'a after Azan") : t('Azan (Adhan) Now Playing')}
              </span>
            </div>

            <div className="inline-flex items-center gap-2.5 text-neutral-300 text-[20px] font-medium">
              <Building2 className="w-5 h-5 shrink-0 text-neutral-400" strokeWidth={1.5} />
              <span className="truncate max-w-[680px]">
                <bdi className="text-white">{mosqueDisplayName(mosque, i18n.isArabic)}</bdi> ·{' '}
                <bdi className="whitespace-nowrap text-neutral-400">{mosqueLocationLabel(mosque, i18n.isArabic)}</bdi>
              </span>
            </div>

            <button
              onClick={handleStop}
              className="p-3 rounded-xl bg-white/8 hover:bg-white/16 text-neutral-300 hover:text-white transition-colors duration-150 cursor-pointer"
              title={t('Close')}
              aria-label={t('Close')}
            >
              <X className="w-6 h-6" strokeWidth={1.5} />
            </button>
          </div>

          {/* Widescreen 2-column body */}
          <div className="relative z-10 grid grid-cols-12 gap-10 items-center">
            {/* Left: Prayer Hero, Calligraphy & Animated Equalizer */}
            <div className="col-span-6 flex flex-col items-center text-center gap-6">
              <div className="w-16 h-16 rounded-2xl bg-white/6 border border-white/10 flex items-center justify-center">
                <PrayerIcon prayer={prayerName} className="w-9 h-9 text-amber-300" />
              </div>

              <div>
                <div className="text-[20px] text-neutral-400 font-normal">{t('Time for')}</div>
                <h2 className="font-serif text-[72px] leading-tight font-medium text-white mt-1">
                  {t('{prayer} Prayer', { prayer: i18n.prayer(prayerName) })}
                </h2>
                <div className="text-[30px] font-sans tabular-nums text-amber-300 font-medium mt-1">{formattedTime}</div>
              </div>

              <div className="w-full px-8 py-6 rounded-2xl bg-black/30 border border-white/10">
                <p className="font-arabic text-[44px] text-amber-200 leading-relaxed">
                  حَيَّ عَلَى الصَّلَاةِ • حَيَّ عَلَى الْفَلَاحِ
                </p>
                {!i18n.isArabic && (
                  <p className="text-[20px] text-neutral-400 mt-2 font-serif">
                    &ldquo;Hasten to Prayer • Hasten to Success&rdquo;
                  </p>
                )}
              </div>

              {soundBlocked && onTapToPlay && (
                <button
                  autoFocus
                  onClick={onTapToPlay}
                  className="w-full flex items-center justify-center gap-3 py-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 font-semibold text-[22px] transition-colors duration-150 cursor-pointer"
                >
                  <Play className="w-6 h-6 fill-current" />
                  <span>{t('Tap to play the Azan')}</span>
                </button>
              )}

              {!showingDua && !soundBlocked && (
                <div className="flex items-end justify-center gap-2 h-12 py-1" aria-hidden="true">
                  {EQUALIZER_BARS.map((h, idx) => (
                    <span
                      key={idx}
                      className="azan-eq-bar w-2 bg-amber-300/80 rounded-sm"
                      style={{
                        height: `${Math.round(h * 0.48)}px`,
                        animationDelay: `${idx * 110}ms`,
                        animationDuration: `${860 + (idx % 4) * 160}ms`
                      }}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Right: Elevated Du'a after Azan */}
            <div
              className={`col-span-6 h-full flex flex-col justify-between p-8 rounded-2xl bg-black/30 border transition-colors duration-300 ${
                showingDua ? 'border-amber-400/50' : 'border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/10">
                <span className="text-[20px] text-amber-300 font-medium">{t("Du'a after Azan (Bukhari #614)")}</span>
                <button
                  onClick={handleToggleReciteDua}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[19px] font-medium transition-colors duration-150 cursor-pointer ${
                    isRecitingDua
                      ? 'bg-amber-400 text-neutral-950 font-semibold'
                      : 'bg-white/8 hover:bg-white/16 text-neutral-100'
                  }`}
                  title={t("Listen to Du'a recitation")}
                >
                  {isRecitingDua ? <Square className="w-5 h-5 fill-current" /> : <Volume2 className="w-5 h-5" strokeWidth={1.5} />}
                  <span>{t(isRecitingDua ? "Stop Du'a" : "Recite Du'a")}</span>
                </button>
              </div>

              <div className="my-auto py-6 space-y-6">
                <p
                  dir="rtl"
                  lang="ar"
                  className={`font-arabic text-neutral-100 leading-[1.9] text-right ${
                    showingDua ? 'text-[40px] text-amber-100' : 'text-[32px]'
                  }`}
                >
                  {duaAfterAdhanArabic}
                </p>
                {!i18n.isArabic && (
                  <p className={`font-serif text-neutral-300 leading-relaxed ${showingDua ? 'text-[24px]' : 'text-[20px]'}`}>
                    &ldquo;{duaTranslation}&rdquo;
                  </p>
                )}
              </div>

              <div className="pt-5 border-t border-white/10 flex items-center justify-between gap-4">
                <div className="text-[18px] text-neutral-400">
                  {t('Source')}: <span className="text-neutral-300">Islamic Network API</span> &amp; <span className="text-neutral-300">Awqat.com.au</span>
                </div>
                <button
                  autoFocus={!soundBlocked}
                  onClick={handleStop}
                  className="px-8 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 font-semibold text-[20px] transition-colors duration-150 cursor-pointer"
                >
                  {t('Dismiss Azan')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 animate-fade-in select-none">
      <div className="azan-live-modal relative w-full max-w-lg rounded-2xl bg-[var(--tv-dialog)] border border-white/15 p-6 overflow-hidden flex flex-col justify-between text-neutral-100 max-h-[92vh] overflow-y-auto">
        <IslamicPattern opacity={14} />
        <IslamicCornerOrnament className="absolute top-3 left-3 rotate-0 opacity-35" />
        <IslamicCornerOrnament className="absolute top-3 right-3 rotate-90 opacity-35" />
        <IslamicCornerOrnament className="absolute bottom-3 left-3 -rotate-90 opacity-35" />
        <IslamicCornerOrnament className="absolute bottom-3 right-3 rotate-180 opacity-35" />

        {/* Top Header */}
        <div className="relative z-10 flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="text-xs font-sans font-medium text-amber-300">
              {showingDua ? t("Du'a after Azan") : t('Azan (Adhan) Now Playing')}
            </span>
          </div>

          <button
            onClick={handleStop}
            className="p-1.5 rounded-lg hover:bg-white/10 text-neutral-400 hover:text-white transition-colors duration-150 cursor-pointer"
            aria-label={t('Close')}
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>

        {/* Center Azan Calligraphy */}
        <div className="relative z-10 py-5 text-center space-y-4">
          <div className="inline-flex items-center gap-2 max-w-full text-neutral-300 text-xs font-medium">
            <Building2 className="w-3.5 h-3.5 shrink-0 text-neutral-400" strokeWidth={1.5} />
            <span className="truncate">
              <bdi className="text-white">{mosqueDisplayName(mosque, i18n.isArabic)}</bdi> ·{' '}
              <bdi className="whitespace-nowrap text-neutral-400">{mosqueLocationLabel(mosque, i18n.isArabic)}</bdi>
            </span>
          </div>

          <div>
            <div className="text-xs text-neutral-400 font-normal">{t('Time for')}</div>
            <h2 className="font-serif text-3xl md:text-5xl font-medium text-white mt-1">
              {t('{prayer} Prayer', { prayer: i18n.prayer(prayerName) })}
            </h2>
            <div className="text-sm font-sans tabular-nums text-amber-300 font-medium mt-1">{formattedTime}</div>
          </div>

          {/* Arabic Calligraphy Banner */}
          <div className="p-4 rounded-xl bg-black/35 border border-white/10">
            <p className="font-arabic text-2xl md:text-3xl text-amber-200 leading-loose">
              حَيَّ عَلَى الصَّلَاةِ • حَيَّ عَلَى الْفَلَاحِ
            </p>
            {!i18n.isArabic && (
              <p className="text-xs text-neutral-400 mt-1 font-serif">
                &ldquo;Hasten to Prayer • Hasten to Success&rdquo;
              </p>
            )}
          </div>

          {soundBlocked && onTapToPlay && (
            <button
              autoFocus
              onClick={onTapToPlay}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 font-semibold text-sm transition-colors duration-150 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t('Tap to play the Azan')}</span>
            </button>
          )}

          {/* Animated Audio Equalizer Bars */}
          {!showingDua && !soundBlocked && (
            <div className="flex items-end justify-center gap-1.5 h-9 py-1" aria-hidden="true">
              {EQUALIZER_BARS.map((h, idx) => (
                <span
                  key={idx}
                  className="azan-eq-bar w-1.5 bg-amber-300/80 rounded-sm"
                  style={{
                    height: `${Math.round(h * 0.34)}px`,
                    animationDelay: `${idx * 110}ms`,
                    animationDuration: `${860 + (idx % 4) * 160}ms`
                  }}
                />
              ))}
            </div>
          )}

          {/* Du'a after Adhan */}
          <div className={`p-4 rounded-xl bg-black/35 border text-start space-y-2.5 ${showingDua ? 'border-amber-400/50' : 'border-white/10'}`}>
            <div className="flex items-center justify-between text-xs text-amber-300 font-medium">
              <span>{t("Du'a after Azan (Bukhari #614)")}</span>
              <button
                onClick={handleToggleReciteDua}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  isRecitingDua
                    ? 'bg-amber-400 text-neutral-950 font-semibold'
                    : 'bg-white/8 hover:bg-white/16 text-neutral-200'
                }`}
                title={t("Listen to Du'a recitation")}
              >
                {isRecitingDua ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" strokeWidth={1.5} />}
                <span>{t(isRecitingDua ? "Stop Du'a" : "Recite Du'a")}</span>
              </button>
            </div>
            <p dir="rtl" className={`font-arabic text-neutral-100 leading-relaxed text-right ${showingDua ? 'text-xl md:text-2xl' : 'text-sm'}`}>
              {duaAfterAdhanArabic}
            </p>
            {!i18n.isArabic && (
              <p className={`font-serif text-neutral-400 ${showingDua ? 'text-sm' : 'text-xs'}`}>
                &ldquo;{duaTranslation}&rdquo;
              </p>
            )}
          </div>
        </div>

        {/* Action Button */}
        <div className="relative z-10 pt-3 border-t border-white/10 flex items-center justify-between gap-3">
          <div className="text-xs text-neutral-400">
            {t('Source')}: <span className="text-neutral-300">Islamic Network API</span> &amp; <span className="text-neutral-300">Awqat.com.au</span>
          </div>

          <button
            autoFocus={!soundBlocked}
            onClick={handleStop}
            className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 font-semibold text-xs transition-colors duration-150 cursor-pointer"
          >
            {t('Dismiss Azan')}
          </button>
        </div>
      </div>
    </div>
  );
};
