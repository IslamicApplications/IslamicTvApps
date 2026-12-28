import React, { useEffect, useState } from 'react';
import { getHijriAdjustment, setHijriAdjustment, HIJRI_ADJUST_EVENT } from '../utils/hijri';
import { useI18n } from '../i18n';
import { toggle } from './tv/menuStyles';

/** −1 / 0 / +1 day correction to the Hijri date, for when the local moonsighting differs from Awqat. */
export const HijriAdjust: React.FC<{ size?: 'sm' | 'tv' }> = ({ size = 'sm' }) => {
  const { t } = useI18n();
  const [days, setDays] = useState(getHijriAdjustment);
  useEffect(() => {
    const sync = () => setDays(getHijriAdjustment());
    window.addEventListener(HIJRI_ADJUST_EVENT, sync);
    return () => window.removeEventListener(HIJRI_ADJUST_EVENT, sync);
  }, []);
  const button = size === 'tv' ? 'px-5 py-3 rounded-xl text-[20px]' : 'px-2.5 py-2 rounded-lg text-xs';

  return (
    <div className={`shrink-0 flex items-center whitespace-nowrap ${size === 'tv' ? 'gap-3 text-[20px]' : 'gap-1.5 text-xs'} text-neutral-400`}>
      <span>{t('Hijri date adjustment')}</span>
      {[-1, 0, 1].map((n) => (
        <button
          key={n}
          onClick={() => setHijriAdjustment(n)}
          aria-pressed={days === n}
          className={`${button} border font-medium transition-colors duration-150 cursor-pointer ${toggle(days === n)}`}
        >
          {n === 0 ? t('As Awqat') : t(n > 0 ? '+{n} day' : '{n} day', { n })}
        </button>
      ))}
    </div>
  );
};
