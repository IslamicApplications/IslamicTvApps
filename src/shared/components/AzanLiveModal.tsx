import React, { useState, useEffect, useRef } from 'react';
import { IslamicPattern, IslamicCornerOrnament } from './IslamicPattern';
import { Mosque, PrayerTimesResult, mosqueDisplayName, mosqueLocationLabel, stripLeadingHourZero } from '../utils/prayerTimes';
import { SunMarkName } from '../utils/sunPath';
import { PrayerSunPath } from './tv/PrayerSunPath';
import { Volume2, X, Building2, Play, Square } from 'lucide-react';
import { useI18n } from '../i18n';
import { stopAdhan, playDua } from '../utils/azanAudio';
import { BACK_PRIORITY, useBackHandler } from '../hooks/useBackHandler';

interface AzanLiveModalProps {
  isOpen: boolean;
  prayerName: string;
  prayerTime: string;
  mosque: Mosque;
  prayerData: PrayerTimesResult;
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

/** Moving bars beside "Azan now playing" */
const Equalizer: React.FC<{ height: number }> = ({ height }) => (
  <span className="flex items-end gap-1" style={{ height }} aria-hidden="true">
    {EQUALIZER_BARS.map((h, idx) => (
      <span
        key={idx}
        className="azan-eq-bar w-1 bg-amber-300/80 rounded-sm"
        style={{
          height: `${Math.round((h / 100) * height)}px`,
          animationDelay: `${idx * 110}ms`,
          animationDuration: `${860 + (idx % 4) * 160}ms`
        }}
      />
    ))}
  </span>
);

export const AzanLiveModal: React.FC<AzanLiveModalProps> = ({
  isOpen,
  prayerName,
  prayerTime,
  mosque,
  prayerData,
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

  // On a phone the Du'a may be below the fold
  const duaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (showingDua && !tv) duaRef.current?.scrollIntoView({ block: 'nearest' });
  }, [showingDua, tv]);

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

  const shownPrayer = i18n.prayer(prayerData.isFriday && prayerName === 'Dhuhr' ? "Jumu'ah" : prayerName);
  const playing = !showingDua && !soundBlocked;
  const sunPath = { i18n, mosque, prayerData, prayer: prayerName as SunMarkName };

  if (tv) {
    return (
      <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center px-16 py-10 bg-black/85 animate-fade-in select-none">
        <div className="relative w-full h-full max-w-[1760px] rounded-[24px] bg-[var(--tv-dialog)] border border-white/15 p-10 overflow-hidden flex flex-col gap-7 text-neutral-100">
          <IslamicPattern opacity={10} />
          <IslamicCornerOrnament className="absolute top-4 left-4 rotate-0 opacity-35 scale-125" />
          <IslamicCornerOrnament className="absolute top-4 right-4 rotate-90 opacity-35 scale-125" />
          <IslamicCornerOrnament className="absolute bottom-4 left-4 -rotate-90 opacity-35 scale-125" />
          <IslamicCornerOrnament className="absolute bottom-4 right-4 rotate-180 opacity-35 scale-125" />

          {/* Top Header */}
          <div className="relative z-10 shrink-0 flex items-center justify-between gap-6 pb-6 border-b border-white/10">
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span className="text-[20px] font-sans font-medium text-amber-300 whitespace-nowrap">
                {showingDua ? t("Du'a after Azan") : t('Azan now playing')}
              </span>
              {playing && <Equalizer height={28} />}
            </div>

            <div className="min-w-0 inline-flex items-center gap-2.5 text-neutral-300 text-[20px] font-medium">
              <Building2 className="w-5 h-5 shrink-0 text-neutral-400" />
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
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* The sun over the mosque now | the prayer being called, and the Du'a */}
          <div className="relative z-10 flex-1 min-h-0 flex gap-8">
            <PrayerSunPath {...sunPath} className="flex-1 min-w-0" viewClassName="rounded-[20px]" />

            <div className="w-[40%] min-w-[580px] shrink-0 flex flex-col gap-5">
              <div className="shrink-0 text-center">
                <div className="text-[20px] text-neutral-400 font-normal">{t('Time for')}</div>
                <h2 className="font-serif text-[64px] leading-tight font-medium text-white">
                  {t('{prayer} prayer', { prayer: shownPrayer })}
                </h2>
                <div className="text-[30px] font-sans tabular-nums text-amber-300 font-medium">{formattedTime}</div>
              </div>

              {soundBlocked && onTapToPlay ? (
                <button
                  autoFocus
                  onClick={onTapToPlay}
                  className="shrink-0 w-full flex items-center justify-center gap-3 py-4 rounded-xl bg-accent hover:bg-accent-hover text-neutral-950 font-medium text-[22px] transition-colors duration-150 cursor-pointer"
                >
                  <Play className="w-6 h-6 fill-current" />
                  <span>{t('Tap to play the Azan')}</span>
                </button>
              ) : !showingDua && (
                <div className="shrink-0 px-8 py-4 rounded-2xl bg-black/30 border border-white/10 text-center">
                  <p className="font-arabic text-[40px] text-amber-200 leading-relaxed">
                    حَيَّ عَلَى الصَّلَاةِ • حَيَّ عَلَى الْفَلَاحِ
                  </p>
                  {!i18n.isArabic && (
                    <p className="text-[20px] text-neutral-400 mt-1 font-serif">
                      &ldquo;Hasten to Prayer • Hasten to Success&rdquo;
                    </p>
                  )}
                </div>
              )}

              {/* Du'a after Azan: larger once it is being recited */}
              <div
                className={`flex-1 min-h-0 flex flex-col justify-between px-8 py-6 rounded-2xl bg-black/30 border transition-colors duration-300 ${
                  showingDua ? 'border-accent/50' : 'border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
                  <span className="text-[20px] text-amber-300 font-medium">{t("Du'a after Azan (Bukhari #614)")}</span>
                  <button
                    onClick={handleToggleReciteDua}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[20px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                      isRecitingDua
                        ? 'bg-accent text-neutral-950 font-medium'
                        : 'bg-white/8 hover:bg-white/16 text-neutral-100'
                    }`}
                    title={t("Listen to Du'a recitation")}
                  >
                    {isRecitingDua ? <Square className="w-5 h-5 fill-current" /> : <Volume2 className="w-5 h-5" />}
                    <span>{t(isRecitingDua ? "Stop Du'a" : "Recite Du'a")}</span>
                  </button>
                </div>

                <div className={`my-auto ${showingDua ? 'py-5 space-y-5' : 'py-3 space-y-3'}`}>
                  <p
                    dir="rtl"
                    lang="ar"
                    className={`font-arabic text-right ${
                      showingDua ? 'text-[40px] leading-[1.9] text-amber-100' : 'text-[30px] leading-[1.75] text-neutral-100'
                    }`}
                  >
                    {duaAfterAdhanArabic}
                  </p>
                  {!i18n.isArabic && (
                    <p className={`font-serif text-neutral-300 ${showingDua ? 'text-[24px] leading-relaxed' : 'text-[20px] leading-normal'}`}>
                      &ldquo;{duaTranslation}&rdquo;
                    </p>
                  )}
                </div>

                <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-4">
                  <div className="text-[18px] text-neutral-400">
                    {t('Source')}: <span className="text-neutral-300">Islamic Network API</span> &amp; <span className="text-neutral-300">Awqat.com.au</span>
                  </div>
                  <button
                    autoFocus={!soundBlocked}
                    onClick={handleStop}
                    className="px-8 py-3.5 rounded-xl bg-accent hover:bg-accent-hover text-neutral-950 font-medium text-[20px] whitespace-nowrap transition-colors duration-150 cursor-pointer"
                  >
                    {t('Dismiss Azan')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 animate-fade-in select-none">
      <div className="azan-live-modal relative w-full max-w-lg rounded-2xl bg-[var(--tv-dialog)] border border-white/15 p-6 overflow-hidden flex flex-col text-neutral-100 max-h-[92vh]">
        <IslamicPattern opacity={14} />
        <IslamicCornerOrnament className="absolute top-3 left-3 rotate-0 opacity-35" />
        <IslamicCornerOrnament className="absolute top-3 right-3 rotate-90 opacity-35" />
        <IslamicCornerOrnament className="absolute bottom-3 left-3 -rotate-90 opacity-35" />
        <IslamicCornerOrnament className="absolute bottom-3 right-3 rotate-180 opacity-35" />

        {/* Top Header */}
        <div className="relative z-10 shrink-0 flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="text-xs font-sans font-medium text-amber-300">
              {showingDua ? t("Du'a after Azan") : t('Azan now playing')}
            </span>
            {playing && <Equalizer height={18} />}
          </div>

          <button
            onClick={handleStop}
            className="p-1.5 rounded-lg hover:bg-white/10 text-neutral-400 hover:text-white transition-colors duration-150 cursor-pointer"
            aria-label={t('Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Center Azan Calligraphy */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto py-4 text-center space-y-4">
          {/* The sun over the mosque now */}
          <PrayerSunPath {...sunPath} phone className="h-[26vh]" viewClassName="rounded-xl" />

          <div className="inline-flex items-center gap-2 max-w-full text-neutral-300 text-xs font-medium">
            <Building2 className="w-3.5 h-3.5 shrink-0 text-neutral-400" />
            <span className="truncate">
              <bdi className="text-white">{mosqueDisplayName(mosque, i18n.isArabic)}</bdi> ·{' '}
              <bdi className="whitespace-nowrap text-neutral-400">{mosqueLocationLabel(mosque, i18n.isArabic)}</bdi>
            </span>
          </div>

          <div>
            <div className="text-xs text-neutral-400 font-normal">{t('Time for')}</div>
            <h2 className="font-serif text-3xl md:text-5xl font-medium text-white mt-1">
              {t('{prayer} prayer', { prayer: shownPrayer })}
            </h2>
            <div className="text-sm font-sans tabular-nums text-amber-300 font-medium mt-1">{formattedTime}</div>
          </div>

          {/* Arabic Calligraphy Banner */}
          {!showingDua && <div className="p-3 rounded-xl bg-black/35 border border-white/10">
            <p className="font-arabic text-2xl md:text-3xl text-amber-200 leading-loose">
              حَيَّ عَلَى الصَّلَاةِ • حَيَّ عَلَى الْفَلَاحِ
            </p>
            {!i18n.isArabic && (
              <p className="text-xs text-neutral-400 mt-1 font-serif">
                &ldquo;Hasten to Prayer • Hasten to Success&rdquo;
              </p>
            )}
          </div>}

          {soundBlocked && onTapToPlay && (
            <button
              autoFocus
              onClick={onTapToPlay}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-accent hover:bg-accent-hover text-neutral-950 font-medium text-sm transition-colors duration-150 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t('Tap to play the Azan')}</span>
            </button>
          )}

          {/* Du'a after Adhan */}
          <div ref={duaRef} className={`p-4 rounded-xl bg-black/35 border text-start space-y-2.5 ${showingDua ? 'border-accent/50' : 'border-white/10'}`}>
            <div className="flex items-center justify-between text-xs text-amber-300 font-medium">
              <span>{t("Du'a after Azan (Bukhari #614)")}</span>
              <button
                onClick={handleToggleReciteDua}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  isRecitingDua
                    ? 'bg-accent text-neutral-950 font-medium'
                    : 'bg-white/8 hover:bg-white/16 text-neutral-200'
                }`}
                title={t("Listen to Du'a recitation")}
              >
                {isRecitingDua ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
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
        <div className="relative z-10 shrink-0 pt-3 border-t border-white/10 flex items-center justify-between gap-3">
          <div className="text-xs text-neutral-400">
            {t('Source')}: <span className="text-neutral-300">Islamic Network API</span> &amp; <span className="text-neutral-300">Awqat.com.au</span>
          </div>

          <button
            autoFocus={!soundBlocked}
            onClick={handleStop}
            className="px-5 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-neutral-950 font-medium text-xs transition-colors duration-150 cursor-pointer"
          >
            {t('Dismiss Azan')}
          </button>
        </div>
      </div>
    </div>
  );
};
