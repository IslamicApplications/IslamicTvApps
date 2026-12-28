export interface IslamicOccasion {
  id: string;
  /** Translation key in i18n.ar.ts */
  label: string;
  /** Optional template vars for translate() */
  vars?: Record<string, string | number>;
  tone: 'gold' | 'emerald' | 'sky';
}

/**
 * Detects notable Islamic occasions and Sunnah fasting days from the mosque's
 * Hijri date and weekday (0 = Sunday .. 6 = Saturday).
 */
export function getIslamicOccasion(
  hijri: { day: number; month: string },
  weekday: number
): IslamicOccasion | null {
  const { day, month } = hijri;

  if (month === 'Shawwal' && day === 1) {
    return { id: 'eid-fitr', label: 'Eid al-Fitr', tone: 'gold' };
  }
  if (month === 'Dhuʻl-Hijjah' && day === 10) {
    return { id: 'eid-adha', label: 'Eid al-Adha', tone: 'gold' };
  }
  if (month === 'Dhuʻl-Hijjah' && day === 9) {
    return { id: 'arafah', label: 'Day of Arafah', tone: 'emerald' };
  }
  if (month === 'Muharram' && day === 10) {
    return { id: 'ashura', label: 'Day of Ashura', tone: 'emerald' };
  }
  if (month === 'Ramadan' && day >= 21) {
    const odd = day % 2 === 1;
    return {
      id: `ramadan-${day}`,
      label: odd ? 'The last ten nights: seek Laylat al-Qadr' : 'Ramadan, day {n} of 30',
      vars: odd ? undefined : { n: day },
      tone: 'gold'
    };
  }
  // Days of Tashreeq (11-13 Dhul-Hijjah) and Eid days are not fasting days
  const isTashreeq = month === 'Dhuʻl-Hijjah' && day >= 11 && day <= 13;
  if (month !== 'Ramadan' && !isTashreeq && day >= 13 && day <= 15) {
    return { id: 'white-days', label: 'Ayyam al-Beed (white days)', tone: 'sky' };
  }
  if (month !== 'Ramadan' && !isTashreeq && (weekday === 1 || weekday === 4)) {
    return { id: 'sunnah-fast', label: 'Sunnah fasting (Mon/Thu)', tone: 'emerald' };
  }
  return null;
}
