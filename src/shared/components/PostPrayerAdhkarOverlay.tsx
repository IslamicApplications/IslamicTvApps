import React, { useEffect, useState } from 'react';
import { PrayerTimesResult } from '../utils/prayerTimes';
import { IqamaPrayer } from '../utils/awqat';
import { I18n } from '../i18n';
import { BACK_PRIORITY, useBackHandler } from '../hooks/useBackHandler';
import { IslamicPattern, IslamicCornerOrnament } from './IslamicPattern';

const PRAYERS: IqamaPrayer[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const PRAYER_MINUTES: Record<IqamaPrayer, number> = { Fajr: 12, Dhuhr: 7, Asr: 7, Maghrib: 10, Isha: 15 };
/** Show Post-Prayer Adhkar for 4 minutes right after the prayer phase finishes. */
export const POST_PRAYER_ADHKAR_MINUTES = 4;

export interface PostPrayerAdhkarPhase {
  prayer: IqamaPrayer;
  key: string;
}

/**
 * Active for 4 minutes immediately after the prayer-in-progress window ends,
 * so worshippers can read the Sunnah Adhkar after Salah on the screen.
 */
export function getPostPrayerAdhkarPhase(
  prayerData: PrayerTimesResult,
  minutesNow: number,
  enabled: boolean,
  skip?: (prayer: IqamaPrayer) => boolean
): PostPrayerAdhkarPhase | null {
  if (!enabled) return null;
  for (const prayer of PRAYERS) {
    if (skip?.(prayer)) continue;
    const adhan = prayerData.adhanMinutes[prayer];
    const iqama = prayerData.iqamaMinutes[prayer];
    if (iqama === undefined || iqama <= adhan) continue;
    const start = iqama + PRAYER_MINUTES[prayer];
    if (minutesNow >= start && minutesNow < start + POST_PRAYER_ADHKAR_MINUTES) {
      return { prayer, key: `${prayerData.localDateKey}-${prayer}-adhkar` };
    }
  }
  return null;
}

export interface PostPrayerDhikr {
  id: string;
  count: string;
  countAr: string;
  arabic: string;
  english: string;
  source: string;
}

export const POST_PRAYER_ADHKAR: PostPrayerDhikr[] = [
  {
    id: 'istighfar',
    count: '3× then 1×',
    countAr: '٣ مرات ثم مرة',
    arabic: 'أَسْتَغْفِرُ اللَّهَ (ثَلَاثًا) — اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ',
    english: 'I seek the forgiveness of Allah (3×). O Allah, You are Peace and from You comes peace. Blessed are You, O Possessor of majesty and honor.',
    source: 'Sahih Muslim #591'
  },
  {
    id: 'tawhid',
    count: '1×',
    countAr: 'مرة واحدة',
    arabic: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، اللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ',
    english: 'None has the right to be worshipped except Allah alone, without partner. To Him belongs sovereignty and praise, and He is over all things omnipotent. O Allah, none can withhold what You give, and none can give what You withhold.',
    source: 'Sahih al-Bukhari #844 & Muslim #593'
  },
  {
    id: 'tasbih',
    count: '33× each',
    countAr: '٣٣ مرة لكل ذكر',
    arabic: 'سُبْحَانَ اللَّهِ (٣٣) • الْحَمْدُ لِلَّهِ (٣٣) • اللَّهُ أَكْبَرُ (٣٣) — لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    english: 'Glory be to Allah (33×), Praise be to Allah (33×), Allah is the Greatest (33×), completed to 100 with: None has the right to be worshipped except Allah alone, without partner.',
    source: 'Sahih Muslim #597'
  },
  {
    id: 'kursi',
    count: '1×',
    countAr: 'مرة واحدة',
    arabic: 'اللَّهُ لَا إِلَهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ',
    english: 'Allah — there is no deity except Him, the Ever-Living, the Sustainer of all existence. Neither drowsiness overtakes Him nor sleep… (Ayat al-Kursi, 2:255)',
    source: "An-Nasa'i • Sahih al-Jami' #6464"
  },
  {
    id: 'muawwidhat',
    count: '1× (3× Fajr/Maghrib)',
    countAr: 'مرة (٣ للفجر والمغرب)',
    arabic: 'قُلْ هُوَ اللَّهُ أَحَدٌ • قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ • قُلْ أَعُوذُ بِرَبِّ النَّاسِ',
    english: 'Recite Surah Al-Ikhlas, Surah Al-Falaq, and Surah An-Nas once after every prayer (three times after Fajr and Maghrib).',
    source: 'Sunan Abi Dawud #1523'
  }
];

interface PostPrayerAdhkarOverlayProps {
  phase: PostPrayerAdhkarPhase;
  i18n: I18n;
  onDismiss: () => void;
  phone?: boolean;
}

/** Calm rotating Sunnah Adhkar screen shown right after prayer ends. Any key or tap hides it. */
export const PostPrayerAdhkarOverlay: React.FC<PostPrayerAdhkarOverlayProps> = ({ phase, i18n, onDismiss, phone }) => {
  const { t } = i18n;
  const [index, setIndex] = useState(0);

  useBackHandler(true, BACK_PRIORITY.prayerScreen, onDismiss);

  useEffect(() => {
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % POST_PRAYER_ADHKAR.length);
    }, 28_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const hide = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onDismiss();
    };
    window.addEventListener('keydown', hide, true);
    return () => window.removeEventListener('keydown', hide, true);
  }, [onDismiss]);

  const item = POST_PRAYER_ADHKAR[index];

  return (
    <div
      onClick={onDismiss}
      className={`fixed inset-0 z-[75] bg-(--s0)/96 flex flex-col items-center justify-center text-center cursor-pointer overflow-hidden ${
        phone ? 'px-5 py-8 gap-5' : 'px-28 py-16 gap-8'
      }`}
    >
      <IslamicPattern opacity={8} />
      {!phone && (
        <>
          <IslamicCornerOrnament className="absolute top-6 left-6 rotate-0 opacity-35 scale-125" />
          <IslamicCornerOrnament className="absolute top-6 right-6 rotate-90 opacity-35 scale-125" />
          <IslamicCornerOrnament className="absolute bottom-6 left-6 -rotate-90 opacity-35 scale-125" />
          <IslamicCornerOrnament className="absolute bottom-6 right-6 rotate-180 opacity-35 scale-125" />
        </>
      )}

      <div className="relative z-10 flex flex-wrap items-center justify-center gap-3">
        <span className={`text-emerald-300 font-medium ${phone ? 'text-sm' : 'text-[24px]'}`}>
          {t('Adhkar after Prayer')} · {i18n.prayer(phase.prayer)}
        </span>
        <span className="text-neutral-500">·</span>
        <span className={`text-amber-300 font-medium ${phone ? 'text-sm' : 'text-[22px]'}`}>
          {i18n.isArabic ? item.countAr : item.count}
        </span>
      </div>

      {/* Scripture sits still in quiet space — no animation */}
      <div
        className={`relative z-10 w-full rounded-[24px] bg-[var(--tv-panel)] border border-white/10 flex flex-col items-center justify-center ${
          phone ? 'p-5 gap-4' : 'max-w-[1440px] px-14 py-12 gap-7'
        }`}
      >
        <p
          dir="rtl"
          lang="ar"
          className={`font-arabic text-amber-100 leading-[1.9] ${
            phone ? (item.id === 'kursi' ? 'text-xl' : 'text-2xl') : item.id === 'kursi' ? 'text-[38px]' : 'text-[52px]'
          }`}
        >
          {item.arabic}
        </p>
        {!i18n.isArabic && (
          <p className={`font-serif text-neutral-300 leading-relaxed max-w-[92%] ${phone ? 'text-sm' : 'text-[26px]'}`}>
            &ldquo;{item.english}&rdquo;
          </p>
        )}
        <div className={`text-neutral-400 font-normal ${phone ? 'text-xs' : 'text-[20px]'}`}>{item.source}</div>
      </div>

      <div className="relative z-10 flex items-center gap-2" aria-hidden="true">
        {POST_PRAYER_ADHKAR.map((d, i) => (
          <span
            key={d.id}
            className={`rounded-full transition-colors duration-200 ${
              i === index
                ? phone
                  ? 'w-5 h-1.5 bg-amber-400'
                  : 'w-8 h-2 bg-amber-400'
                : phone
                  ? 'w-1.5 h-1.5 bg-white/20'
                  : 'w-2 h-2 bg-white/20'
            }`}
          />
        ))}
      </div>

      <div className={`relative z-10 text-neutral-500 ${phone ? 'text-xs' : 'text-[20px]'}`}>
        {t(phone ? 'Tap to hide' : 'Press any key to hide')}
      </div>
    </div>
  );
};
