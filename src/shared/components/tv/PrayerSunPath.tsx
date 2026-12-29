import React from 'react';
import { I18n } from '../../i18n';
import { Mosque, PrayerTimesResult } from '../../utils/prayerTimes';
import { SunMarkName } from '../../utils/sunPath';
import { sunMeaning } from './SunPathDialog';
import { SunPathView, useSunTimes } from './SunPathView';

interface PrayerSunPathProps {
  i18n: I18n;
  mosque: Mosque;
  prayerData: PrayerTimesResult;
  /** The prayer being called or prayed: the one marked, as the next prayer is already the one after it */
  prayer: SunMarkName;
  phone?: boolean;
  resting?: boolean;
  /** For the picture itself */
  viewClassName?: string;
  className?: string;
}

/**
 * The sun over the mosque at this moment, for the Azan, the Iqamah countdown and the prayer.
 * On the TV, what the sun does at this prayer time is written below it.
 */
export const PrayerSunPath: React.FC<PrayerSunPathProps> = ({ i18n, mosque, prayerData, prayer, phone = false, resting = false, viewClassName = '', className = '' }) => {
  const { day, name } = useSunTimes(i18n, mosque, prayerData);
  return (
    <div className={`flex flex-col ${className}`}>
      <SunPathView
        i18n={i18n}
        mosque={mosque}
        prayerData={prayerData}
        phone={phone}
        marked={prayer}
        resting={resting}
        className={`flex-1 min-h-0 ${viewClassName}`}
      />
      {!phone && (
        <p className="shrink-0 px-8 py-5 text-center text-[22px] leading-snug text-neutral-300">
          <span className="font-medium text-white">{name(prayer)}</span> · {i18n.t(sunMeaning(day, prayer))}
        </p>
      )}
    </div>
  );
};
