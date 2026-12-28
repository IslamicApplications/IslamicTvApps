import { PrayerTimesResult } from './prayerTimes';

export type AdhkarPeriod = 'morning' | 'evening';

export interface DhikrItem {
  id: string;
  titleEn: string;
  titleAr: string;
  arabic: string;
  english: string;
  sourceEn: string;
  sourceAr: string;
  repeat: number;
}

export const MORNING_ADHKAR: DhikrItem[] = [
  {
    id: 'm-kursi',
    titleEn: 'Ayat al-Kursi',
    titleAr: 'آية الكرسي',
    arabic:
      'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ',
    english:
      'Allah — there is no deity except Him, the Ever-Living, the Sustainer of all existence. Neither drowsiness overtakes Him nor sleep. To Him belongs whatever is in the heavens and whatever is on the earth.',
    sourceEn: 'Quran 2:255 · Protection until evening',
    sourceAr: 'سورة البقرة ٢٥٥ · حرز حتى يمسي',
    repeat: 1
  },
  {
    id: 'm-muawwidhat',
    titleEn: 'Al-Ikhlas, Al-Falaq & An-Nas',
    titleAr: 'الإخلاص والفلق والناس',
    arabic:
      'قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ — ثم المعوذتين (الفلق والناس)',
    english:
      'Recite Surah Al-Ikhlas, Surah Al-Falaq, and Surah An-Nas three times each: they will suffice you against everything.',
    sourceEn: 'Abu Dawud 5082 · Hasan Sahih',
    sourceAr: 'سنن أبي داود ٥٠٨٢ · تكفيك من كل شيء',
    repeat: 3
  },
  {
    id: 'm-asbahna',
    titleEn: 'Entering the Morning',
    titleAr: 'أصبحنا وأصبح الملك لله',
    arabic:
      'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ',
    english:
      'We have reached the morning and at this very time all sovereignty belongs to Allah, and all praise is for Allah. None has the right to be worshipped except Allah alone without partner. My Lord, I ask You for the good of this day and the good of what follows it, and I seek refuge in You from the evil of this day and what follows it.',
    sourceEn: 'Sahih Muslim 2723',
    sourceAr: 'صحيح مسلم ٢٧٢٣',
    repeat: 1
  },
  {
    id: 'm-sayyid',
    titleEn: 'Sayyid al-Istighfar',
    titleAr: 'سيد الاستغفار',
    arabic:
      'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
    english:
      'O Allah, You are my Lord, none has the right to be worshipped except You. You created me and I am Your servant, and I abide by Your covenant and promise as best I can. I seek refuge in You from the evil I have done. I acknowledge Your favor upon me and I acknowledge my sin, so forgive me, for none forgives sins except You.',
    sourceEn: 'Sahih al-Bukhari 6306',
    sourceAr: 'صحيح البخاري ٦٣٠٦',
    repeat: 1
  },
  {
    id: 'm-bismillah',
    titleEn: 'Protection in Allah’s Name',
    titleAr: 'بسم الله الذي لا يضر مع اسمه شيء',
    arabic:
      'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
    english:
      'In the Name of Allah, with whose Name nothing on earth or in the heavens can cause harm, and He is the All-Hearing, All-Knowing.',
    sourceEn: 'Abu Dawud 5088 · Sahih',
    sourceAr: 'سنن أبي داود ٥٠٨٨ · صحيح',
    repeat: 3
  },
  {
    id: 'm-raditu',
    titleEn: 'Contentment with Allah',
    titleAr: 'رضيت بالله رباً',
    arabic:
      'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا',
    english:
      'I am pleased with Allah as my Lord, with Islam as my religion, and with Muhammad (peace be upon him) as my Prophet.',
    sourceEn: 'Abu Dawud 5072 · Hasan',
    sourceAr: 'سنن أبي داود ٥٠٧٢ · حسن',
    repeat: 3
  },
  {
    id: 'm-afiyah',
    titleEn: 'Asking for Well-Being',
    titleAr: 'اللهم عافني في بدني',
    arabic:
      'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ',
    english:
      'O Allah, grant me health in my body; O Allah, grant me health in my hearing; O Allah, grant me health in my sight. None has the right to be worshipped except You.',
    sourceEn: 'Abu Dawud 5090 · Hasan',
    sourceAr: 'سنن أبي داود ٥٠٩٠ · حسن',
    repeat: 3
  },
  {
    id: 'm-tasbih',
    titleEn: 'Glory and Praise to Allah',
    titleAr: 'سبحان الله وبحمده',
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ',
    english:
      'Glory is to Allah and praise is to Him, by the multitude of His creation, by His pleasure, by the weight of His Throne, and by the ink of His words.',
    sourceEn: 'Sahih Muslim 2726',
    sourceAr: 'صحيح مسلم ٢٧٢٦',
    repeat: 3
  },
  {
    id: 'm-salawat',
    titleEn: 'Blessings upon the Prophet ﷺ',
    titleAr: 'الصلاة على النبي ﷺ',
    arabic: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ',
    english: 'O Allah, send peace and blessings upon our Prophet Muhammad.',
    sourceEn: 'Al-Tabarani · Hasan',
    sourceAr: 'الطبراني · من صلى عليّ حين يصبح عشراً أدركته شفاعتي',
    repeat: 10
  }
];

export const EVENING_ADHKAR: DhikrItem[] = [
  {
    id: 'e-kursi',
    titleEn: 'Ayat al-Kursi',
    titleAr: 'آية الكرسي',
    arabic: MORNING_ADHKAR[0].arabic,
    english: MORNING_ADHKAR[0].english,
    sourceEn: 'Quran 2:255 · Protection until morning',
    sourceAr: 'سورة البقرة ٢٥٥ · حرز حتى يصبح',
    repeat: 1
  },
  {
    id: 'e-muawwidhat',
    titleEn: 'Al-Ikhlas, Al-Falaq & An-Nas',
    titleAr: 'الإخلاص والفلق والناس',
    arabic: MORNING_ADHKAR[1].arabic,
    english: MORNING_ADHKAR[1].english,
    sourceEn: 'Abu Dawud 5082 · Hasan Sahih',
    sourceAr: 'سنن أبي داود ٥٠٨٢ · تكفيك من كل شيء',
    repeat: 3
  },
  {
    id: 'e-amsayna',
    titleEn: 'Entering the Evening',
    titleAr: 'أمسينا وأمسى الملك لله',
    arabic:
      'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا',
    english:
      'We have reached the evening and at this very time all sovereignty belongs to Allah, and all praise is for Allah. None has the right to be worshipped except Allah alone without partner. My Lord, I ask You for the good of this night and the good of what follows it, and I seek refuge in You from the evil of this night and what follows it.',
    sourceEn: 'Sahih Muslim 2723',
    sourceAr: 'صحيح مسلم ٢٧٢٣',
    repeat: 1
  },
  {
    id: 'e-sayyid',
    titleEn: 'Sayyid al-Istighfar',
    titleAr: 'سيد الاستغفار',
    arabic: MORNING_ADHKAR[3].arabic,
    english: MORNING_ADHKAR[3].english,
    sourceEn: 'Sahih al-Bukhari 6306',
    sourceAr: 'صحيح البخاري ٦٣٠٦',
    repeat: 1
  },
  {
    id: 'e-bismillah',
    titleEn: 'Protection in Allah’s Name',
    titleAr: 'بسم الله الذي لا يضر مع اسمه شيء',
    arabic: MORNING_ADHKAR[4].arabic,
    english: MORNING_ADHKAR[4].english,
    sourceEn: 'Abu Dawud 5088 · Sahih',
    sourceAr: 'سنن أبي داود ٥٠٨٨ · صحيح',
    repeat: 3
  },
  {
    id: 'e-kalimat',
    titleEn: 'Seeking Refuge in Allah’s Words',
    titleAr: 'أعوذ بكلمات الله التامات',
    arabic: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
    english: 'I seek refuge in the perfect words of Allah from the evil of what He has created.',
    sourceEn: 'Sahih Muslim 2709',
    sourceAr: 'صحيح مسلم ٢٧٠٩',
    repeat: 3
  },
  {
    id: 'e-raditu',
    titleEn: 'Contentment with Allah',
    titleAr: 'رضيت بالله رباً',
    arabic: MORNING_ADHKAR[5].arabic,
    english: MORNING_ADHKAR[5].english,
    sourceEn: 'Abu Dawud 5072 · Hasan',
    sourceAr: 'سنن أبي داود ٥٠٧٢ · حسن',
    repeat: 3
  },
  {
    id: 'e-hasbiyallah',
    titleEn: 'Allah Is Sufficient for Me',
    titleAr: 'حسبي الله لا إله إلا هو',
    arabic: 'حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ ۖ عَلَيْهِ تَوَكَّلْتُ ۖ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',
    english: 'Allah is sufficient for me; there is no deity except Him. On Him I have relied, and He is the Lord of the Great Throne.',
    sourceEn: 'Abu Dawud 5081 · 7 times',
    sourceAr: 'سنن أبي داود ٥٠٨١ · سبع مرات',
    repeat: 7
  },
  {
    id: 'e-salawat',
    titleEn: 'Blessings upon the Prophet ﷺ',
    titleAr: 'الصلاة على النبي ﷺ',
    arabic: MORNING_ADHKAR[8].arabic,
    english: MORNING_ADHKAR[8].english,
    sourceEn: 'Al-Tabarani · Hasan',
    sourceAr: 'الطبراني · من صلى عليّ حين يمسي عشراً أدركته شفاعتي',
    repeat: 10
  }
];

/** Returns 'morning' between Fajr and Dhuhr, 'evening' between Asr and Isha, or null outside those windows. */
export function currentAdhkarWindow(prayerData: PrayerTimesResult, minutesNow: number): AdhkarPeriod | null {
  if (minutesNow >= prayerData.adhanMinutes.Fajr && minutesNow < prayerData.adhanMinutes.Dhuhr) {
    return 'morning';
  }
  if (minutesNow >= prayerData.adhanMinutes.Asr && minutesNow < prayerData.adhanMinutes.Isha) {
    return 'evening';
  }
  return null;
}
