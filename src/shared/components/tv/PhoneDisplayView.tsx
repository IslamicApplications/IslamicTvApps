import React from 'react';
import {
  Bookmark,
  BookOpen,
  BookOpenText,
  Calendar,
  Check,
  CloudAlert,
  ChevronLeft,
  ChevronRight,
  Compass,
  Orbit,
  Languages,
  MapPin,
  Music,
  Palette,
  Share2,
  Utensils,
  Volume2,
  VolumeX
} from 'lucide-react';
import { Hadith } from '../../types/hadith';
import { Mosque, PrayerTimesResult, mosqueDisplayName, mosqueLocationLabel, prayerIntervalProgress, stripLeadingHourZero } from '../../utils/prayerTimes';
import { IslamicOccasion } from '../../utils/islamicOccasions';
import { AdhkarPeriod } from '../../utils/adhkar';
import { SAVED_TOPIC_ID } from '../../utils/tvSettings';
import { PrayerIcon } from '../PrayerIcon';
import { AzanSettings } from '../../utils/azanAudio';
import { HadithLanguage } from '../../hooks/useHadithLanguage';
import { HadithTopic, describeHadith } from '../../utils/hadithLibrary';
import { I18n } from '../../i18n';
import { AppLogo } from '../AppLogo';
import { TasbihIcon } from '../Tasbih';
import { GradeBadge } from '../GradeBadge';
import { IslamicPattern } from '../IslamicPattern';
import { QuranNowPlaying, QuranPlayer } from '../QuranPlayer';

export interface PrayerCardItem {
  name: string;
  arabic: string;
  time: string;
  iqama: string | undefined;
}

interface PhoneDisplayViewProps {
  i18n: I18n;
  selectedMosque: Mosque;
  prayerData: PrayerTimesResult;
  prayerCards: PrayerCardItem[];
  mosqueDay: Date;
  currentTimeStr: string;
  currentPeriod: 'AM' | 'PM';
  currentSecondsStr: string;
  currentHijriStr: string;
  occasion: IslamicOccasion | null;
  /** The prayer times on this device may be out of date */
  timesNote: string | null;
  adhkarWindow: AdhkarPeriod | null;
  qiblaDirection: string;
  quran: QuranPlayer;
  activeHadith: Hadith | null;
  shownHadith: Hadith | null;
  isDailyHadith: boolean;
  isHadithSaved: boolean;
  sharedKind: 'hadith' | 'schedule' | null;
  topics: HadithTopic[];
  topic: string | null;
  uiLanguage: HadithLanguage;
  hadithLanguage: HadithLanguage;
  themeLabel: string;
  azanSettings: AzanSettings;
  onOpenDialog: (kind: 'mosque' | 'azan' | 'topic' | 'language' | 'quran' | 'timetable' | 'help' | 'qibla' | 'adhkar' | 'sunpath') => void;
  onPlayAlKahf: () => void;
  onPreviousHadith: () => void;
  onNextHadith: () => void;
  onToggleSaveHadith: () => void;
  onShareHadith: () => void;
  onShareSchedule: () => void;
  onCycleTheme: () => void;
  onToggleAutoAzan: () => void;
  overlays: React.ReactNode;
}

/**
 * Native responsive phone layout: one column read top to bottom (mosque and clock, next
 * prayer, the day's times, then the Hadith or the Quran) with full-size touch controls
 * in a bottom bar and native mobile dialogs (no CSS zoom shrinking).
 */
export const PhoneDisplayView: React.FC<PhoneDisplayViewProps> = ({
  i18n,
  selectedMosque,
  prayerData,
  prayerCards,
  mosqueDay,
  currentTimeStr,
  currentPeriod,
  currentSecondsStr,
  currentHijriStr,
  occasion,
  timesNote,
  adhkarWindow,
  qiblaDirection,
  quran,
  activeHadith,
  shownHadith,
  isDailyHadith,
  isHadithSaved,
  sharedKind,
  topics,
  topic,
  uiLanguage,
  hadithLanguage,
  themeLabel,
  azanSettings,
  onOpenDialog,
  onPlayAlKahf,
  onPreviousHadith,
  onNextHadith,
  onToggleSaveHadith,
  onShareHadith,
  onShareSchedule,
  onCycleTheme,
  onToggleAutoAzan,
  overlays
}) => {
  const { t } = i18n;
  const nextIsJumuah = prayerData.isFriday && prayerData.nextPrayer.name === 'Dhuhr';
  const [hNow, mNow] = prayerData.localTime24.split(':').map(Number);
  const intervalProgress = prayerIntervalProgress(prayerData, hNow * 60 + mNow);
  const currentTopic = topics.find((x) => x.id === topic);
  const showTime = (raw: string) => i18n.time(stripLeadingHourZero(raw));
  const hadithText = shownHadith
    ? shownHadith.isArabic || /^\s*["“‘']/.test(shownHadith.text)
      ? shownHadith.text
      : <>&ldquo;{shownHadith.text}&rdquo;</>
    : t('Loading the Hadith of the day…');
  const barButton =
    'flex flex-col items-center justify-center gap-1 py-2 min-h-[56px] text-[11px] font-medium text-neutral-300 active:bg-white/10 cursor-pointer';

  const tile =
    'flex flex-col items-center justify-center gap-1 px-1 py-2 min-h-[60px] rounded-xl bg-white/8 active:bg-white/16 text-xs font-medium text-neutral-200 text-center cursor-pointer';
  const hadithButton = 'min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg cursor-pointer';

  return (
    <div className="phone-view fixed inset-0 z-50 app-bg text-white flex flex-col transition-colors duration-700">
      <IslamicPattern opacity={10} />

      <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 space-y-3">
        {/* Mosque (tap to change) | clock */}
        <header className="flex items-start justify-between gap-3">
          <button
            onClick={() => onOpenDialog('mosque')}
            className="min-w-0 flex items-start gap-2.5 text-start cursor-pointer"
            title={t('Choose mosque')}
          >
            <AppLogo size={40} glow={false} />
            <span className="min-w-0">
              <span className="block font-medium text-amber-200 leading-snug line-clamp-2">{mosqueDisplayName(selectedMosque, i18n.isArabic)}</span>
              <span className="flex items-center gap-1 text-xs text-neutral-400">
                <MapPin className="w-3 h-3 shrink-0" />
                {mosqueLocationLabel(selectedMosque, i18n.isArabic)}
              </span>
            </span>
          </button>
          <div dir="ltr" className="shrink-0 font-sans tabular-nums font-medium leading-none flex items-baseline gap-1">
            {i18n.isArabic && <span className="text-sm text-neutral-400 font-normal">{i18n.time(currentPeriod).trim()}</span>}
            <span className="text-3xl tracking-tight">{currentTimeStr}</span>
            <span className="text-sm text-amber-300/80 font-normal">:{currentSecondsStr}</span>
            {!i18n.isArabic && <span className="text-sm text-neutral-400 font-normal">{currentPeriod}</span>}
          </div>
        </header>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-arabic text-amber-300 font-medium">{i18n.hijri(currentHijriStr)}</span>
          <span className="text-neutral-400 text-end">
            {i18n.date(mosqueDay, { weekday: 'short', day: 'numeric', month: 'short' })}
          </span>
        </div>
        {timesNote && (
          <div data-sync-note className="flex items-center justify-center text-xs font-medium text-amber-200 gap-1.5">
            <CloudAlert className="w-4 h-4 shrink-0" />
            <span>{timesNote}</span>
          </div>
        )}
        {occasion && (
          <div className="flex items-center justify-center text-xs font-medium text-amber-300/90 gap-1.5">
            <span aria-hidden="true">✦</span>
            <span>{t(occasion.label, occasion.vars)}</span>
          </div>
        )}

        {/* Next prayer */}
        <section className="tv-surface-card relative overflow-hidden rounded-2xl px-5 py-4 bg-[var(--tv-hero-mid)] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-amber-300 font-medium">{t('Next prayer')}</div>
            <div className="font-serif text-3xl font-medium leading-tight mt-0.5">
              {i18n.prayer(nextIsJumuah ? "Jumu'ah" : prayerData.nextPrayer.name)}
            </div>
            <div className="text-xs text-neutral-300 flex flex-wrap gap-x-3 mt-1">
              <span>
                {t('Adhan')} <span className="font-sans tabular-nums text-amber-300 font-medium">{showTime(prayerData.nextPrayer.time)}</span>
              </span>
              {nextIsJumuah ? (
                <span className="text-emerald-300">
                  {t("Jumu'ah")} <span className="font-sans tabular-nums">{showTime(prayerData.jumuah)}</span>
                </span>
              ) : (
                prayerData.nextPrayer.iqamaTime && (
                  <span className="text-emerald-300">
                    {t('Iqamah')} <span className="font-sans tabular-nums">{showTime(prayerData.nextPrayer.iqamaTime)}</span>
                  </span>
                )
              )}
            </div>
          </div>
          <div className="shrink-0 text-end">
            <div className="text-xs text-neutral-400 font-normal">{t('Remaining')}</div>
            <div className="font-sans tabular-nums text-2xl font-medium text-amber-300 mt-0.5">
              {i18n.duration(prayerData.nextPrayer.remainingFormatted)}
            </div>
          </div>
          <div aria-hidden="true" className="absolute bottom-0 inset-x-0 h-[3px] bg-white/10 overflow-hidden">
            <div
              className="h-full w-full bg-accent/80 origin-left rtl:origin-right transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ transform: `scaleX(${intervalProgress})` }}
            />
          </div>
        </section>

        {/* The day's prayer times */}
        <section className="tv-surface-card rounded-2xl bg-[var(--tv-card)] border border-white/10 divide-y divide-white/8 overflow-hidden">
          <div className="flex items-center gap-3 px-4 py-2 text-xs text-neutral-500">
            <button
              onClick={onShareSchedule}
              className="inline-flex items-center gap-1.5 text-neutral-400 active:text-white cursor-pointer"
              title={t('Share prayer times')}
              aria-label={t('Share prayer times')}
            >
              {sharedKind === 'schedule' ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{t(sharedKind === 'schedule' ? 'Copied' : 'Share')}</span>
            </button>
            <span className="flex-1" />
            <span>{t('Iqamah')}</span>
            <span className="w-[5.5rem] text-end">{t('Adhan')}</span>
          </div>
          {prayerCards.map((p) => {
            const isNext = prayerData.nextPrayer.name === p.name;
            const isCurrent = prayerData.currentPrayer === p.name && !isNext;
            const isJumuah = prayerData.isFriday && p.name === 'Dhuhr';
            return (
              <div key={p.name} className={`flex items-center gap-3 px-4 py-3 ${isNext ? 'bg-[var(--tv-next-mid)]' : ''}`}>
                <span className="w-5 flex items-center justify-center shrink-0">
                  <PrayerIcon prayer={p.name} className={`w-5 h-5 ${isNext ? 'text-amber-300' : isCurrent ? 'text-emerald-300' : 'text-neutral-400'}`} />
                </span>
                <span className={`flex-1 min-w-0 font-medium ${isNext ? 'text-white' : 'text-neutral-200'}`}>
                  {i18n.prayer(isJumuah ? "Jumu'ah" : p.name)}
                  {isNext && (
                    <span className="ms-2 text-[11px] px-2 py-0.5 rounded-md bg-accent text-neutral-950 font-medium align-middle">
                      {t('Next')}
                    </span>
                  )}
                  {isCurrent && (
                    <span className="ms-2 inline-flex items-center gap-1 text-[11px] text-emerald-300 font-medium align-middle">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      {t('Now')}
                    </span>
                  )}
                </span>
                <span className="text-xs text-neutral-400 font-sans tabular-nums">
                  {isJumuah ? (
                    <span className="text-emerald-300">{showTime(prayerData.jumuah)}</span>
                  ) : p.iqama ? (
                    <span className="text-emerald-300">{showTime(p.iqama)}</span>
                  ) : null}
                </span>
                <span className={`w-[5.5rem] text-end font-sans tabular-nums text-lg font-medium ${isNext ? 'text-amber-300' : 'text-white'}`}>{showTime(p.time)}</span>
              </div>
            );
          })}
          <div className="px-4 py-3 space-y-3">
            <div className="flex items-center justify-between gap-2 min-h-7 text-xs text-neutral-300">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-neutral-400" />
                {t("Jumu'ah")} <span className="text-white font-medium font-sans tabular-nums">{showTime(prayerData.jumuah)}</span>
              </span>
              {prayerData.isFriday && !quran.active && (
                <button
                  onClick={onPlayAlKahf}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/8 active:bg-white/16 text-neutral-200 font-medium cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{t('Surah Al-Kahf')}</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button onClick={() => onOpenDialog('adhkar')} className={tile}>
                <TasbihIcon className="w-5 h-5 text-neutral-400" />
                <span>{t(adhkarWindow === 'evening' ? 'Evening Adhkar' : adhkarWindow === 'morning' ? 'Morning Adhkar' : 'Adhkar')}</span>
              </button>
              <button onClick={() => onOpenDialog('sunpath')} className={tile}>
                <Orbit className="w-5 h-5 text-neutral-400" />
                <span>{t('Sun path')}</span>
              </button>
              <button onClick={() => onOpenDialog('qibla')} className={tile} title={t('Qibla direction')}>
                <Compass className="w-5 h-5 text-neutral-400" />
                <span>
                  {t('Qibla')} <bdi dir="ltr" className="font-sans tabular-nums">{prayerData.qiblaBearing}°</bdi> {qiblaDirection}
                </span>
              </button>
            </div>
          </div>
        </section>

        {quran.active ? (
          <section className="relative rounded-2xl overflow-hidden border border-white/10">
            <QuranNowPlaying player={quran} i18n={i18n} showTranslation={hadithLanguage === 'en'} onChoose={() => onOpenDialog('quran')} phone />
          </section>
        ) : (
          <section className="tv-surface-card relative overflow-hidden rounded-2xl bg-[var(--tv-panel)] border border-white/10 p-4 space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 inline-flex items-center gap-2 text-amber-300 text-sm font-medium">
                <BookOpenText className="w-4 h-4 shrink-0" />
                <span>{activeHadith ? i18n.collection(activeHadith.collection) : 'sunnah.com'}</span>
              </span>
              {isDailyHadith && <span className="shrink-0 text-xs text-neutral-400">{t('Hadith of the day')}</span>}
            </div>
            <div className="flex items-center gap-1.5">
                <button
                  onClick={() => onOpenDialog('topic')}
                  className="flex-1 min-w-0 px-3 min-h-[44px] rounded-lg bg-white/8 active:bg-white/16 text-xs font-medium text-start truncate cursor-pointer"
                  title={t('Hadith topic for the slides')}
                >
                  {topic === SAVED_TOPIC_ID
                    ? t('Saved Hadiths')
                    : currentTopic
                      ? i18n.isArabic ? currentTopic.nameAr : currentTopic.name
                      : t('All topics')}
                </button>
                {activeHadith && (
                  <>
                    <button
                      onClick={onToggleSaveHadith}
                      aria-pressed={isHadithSaved}
                      title={t(isHadithSaved ? 'Remove from saved Hadiths' : 'Save Hadith')}
                      aria-label={t(isHadithSaved ? 'Remove from saved Hadiths' : 'Save Hadith')}
                      className={`${hadithButton} ${
                        isHadithSaved ? 'bg-white/20 text-white' : 'bg-white/8 active:bg-white/16 text-neutral-300'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${isHadithSaved ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      onClick={onShareHadith}
                      title={t(sharedKind === 'hadith' ? 'Copied' : 'Share Hadith')}
                      aria-label={t('Share Hadith')}
                      className={`${hadithButton} bg-white/8 active:bg-white/16`}
                    >
                      {sharedKind === 'hadith' ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                    </button>
                  </>
                )}
                <button onClick={onPreviousHadith} title={t('Previous Hadith')} aria-label={t('Previous Hadith')} className={`${hadithButton} bg-white/8 active:bg-white/16`}>
                  <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                </button>
                <button onClick={onNextHadith} title={t('Next Hadith')} aria-label={t('Next Hadith')} className={`${hadithButton} bg-white/8 active:bg-white/16`}>
                  <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                </button>
            </div>
            <div
              dir={shownHadith ? (shownHadith.isArabic ? 'rtl' : 'ltr') : undefined}
              lang={shownHadith ? (shownHadith.isArabic ? 'ar' : 'en') : undefined}
            >
              {shownHadith?.narrator && <div className="font-serif font-medium text-amber-300 mb-2">{shownHadith.narrator}</div>}
              <blockquote
                className={`${shownHadith?.isArabic ? 'font-arabic text-xl leading-[1.75]' : 'font-serif text-lg leading-relaxed'} text-neutral-100`}
              >
                {hadithText}
              </blockquote>
            </div>
            {activeHadith && (
              <div className="pt-3 border-t border-white/10 text-xs text-neutral-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                <GradeBadge hadith={activeHadith} />
                <span className="text-neutral-200 font-medium">{describeHadith(activeHadith, i18n.language).reference}</span>
                <span className="text-neutral-500">·</span>
                <span>{describeHadith(activeHadith, i18n.language).detail}</span>
              </div>
            )}
          </section>
        )}

        {prayerData.isRamadan && (
          <section className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/5 border border-white/10 text-sm">
            <Utensils className="w-4 h-4 text-neutral-400" />
            {prayerData.ramadanDay && <span className="text-white font-medium">{t('Ramadan {n}', { n: prayerData.ramadanDay })}</span>}
            <span className="text-neutral-300">
              {prayerData.nextFastingEvent.type === 'Iftar'
                ? t('Iftar {time}', { time: i18n.time(prayerData.maghrib) })
                : t('Suhoor ends {time}', { time: i18n.time(prayerData.nextFastingEvent.time) })}
            </span>
          </section>
        )}
      </div>

      {/* Controls */}
      <nav className="relative z-10 shrink-0 grid grid-cols-6 border-t border-white/10 bg-black/40 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        <button onClick={() => onOpenDialog('quran')} className={`${barButton} ${quran.active ? 'text-emerald-300' : ''}`}>
          <BookOpen className="w-5 h-5" />
          {t('Quran')}
        </button>
        <button onClick={() => onOpenDialog('mosque')} className={barButton}>
          <MapPin className="w-5 h-5" />
          {t('Mosque')}
        </button>
        <button onClick={() => onOpenDialog('azan')} className={barButton}>
          <Music className="w-5 h-5" />
          {t('Azan')}
        </button>
        <button onClick={() => onOpenDialog('language')} className={barButton}>
          <Languages className="w-5 h-5" />
          {uiLanguage === 'ar' ? 'العربية' : 'English'}
        </button>
        <button onClick={onCycleTheme} className={barButton}>
          <Palette className="w-5 h-5" />
          <span className="truncate max-w-full px-1">{themeLabel}</span>
        </button>
        <button
          onClick={onToggleAutoAzan}
          className={`${barButton} ${azanSettings.autoAzanEnabled ? '' : 'text-neutral-500'}`}
          aria-pressed={azanSettings.autoAzanEnabled}
        >
          {azanSettings.autoAzanEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          {t(azanSettings.autoAzanEnabled ? 'Azan on' : 'Azan off')}
        </button>
      </nav>

      {overlays}
    </div>
  );
};
