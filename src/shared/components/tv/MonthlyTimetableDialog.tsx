import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Printer, X } from 'lucide-react';
import { I18n } from '../../i18n';
import {
  Mosque,
  calculateMosquePrayerTimes,
  mosqueDisplayName,
  mosqueLocationLabel,
  stripLeadingHourZero
} from '../../utils/prayerTimes';
import { getHijriDate } from '../../utils/hijri';

interface MonthlyTimetableDialogProps {
  i18n: I18n;
  mosque: Mosque;
  todayKey: string;
  phone: boolean;
  onClose: () => void;
}

/**
 * Full monthly prayer timetable for any Australian mosque or world city,
 * with clean Print / Save PDF support via the existing `.timetable-portal` print styles.
 */
export const MonthlyTimetableDialog: React.FC<MonthlyTimetableDialogProps> = ({
  i18n,
  mosque,
  todayKey,
  phone,
  onClose
}) => {
  const { t } = i18n;
  const [monthOffset, setMonthOffset] = useState(0);

  const { year, monthIndex, rows, monthLabel, hijriRange, jumuah } = useMemo(() => {
    const [ty, tm] = todayKey.split('-').map(Number);
    const target = new Date(ty, (tm - 1) + monthOffset, 1);
    const y = target.getFullYear();
    const m = target.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();

    const list = [];
    let firstHijri = '';
    let lastHijri = '';
    let jumuahStr = mosque.jumuah;

    for (let day = 1; day <= daysInMonth; day++) {
      const noon = new Date(Date.UTC(y, m, day, 12, 0, 0));
      const res = calculateMosquePrayerTimes(mosque, noon);
      const localDay = new Date(`${res.localDateKey}T12:00:00`);
      const hijri = getHijriDate(localDay);
      if (day === 1) {
        firstHijri = `${hijri.month} ${hijri.year} AH`;
        jumuahStr = res.jumuah;
      }
      if (day === daysInMonth) lastHijri = `${hijri.month} ${hijri.year} AH`;
      list.push({
        day,
        dateKey: res.localDateKey,
        weekday: i18n.date(localDay, { weekday: 'short' }),
        hijriDay: hijri.day,
        isFriday: res.isFriday,
        isToday: res.localDateKey === todayKey,
        res
      });
    }

    const label = i18n.date(new Date(y, m, 15), { month: 'long', year: 'numeric' });
    const hRange = firstHijri === lastHijri ? firstHijri : `${firstHijri.replace(/ \d+ AH$/, '')} – ${lastHijri}`;
    return { year: y, monthIndex: m, rows: list, monthLabel: label, hijriRange: hRange, jumuah: jumuahStr };
  }, [mosque, todayKey, monthOffset, i18n]);

  const handlePrint = () => {
    document.body.classList.add('printing-timetable');
    const cleanup = () => {
      document.body.classList.remove('printing-timetable');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 2000);
  };

  const showTime = (raw?: string) => (raw ? i18n.time(stripLeadingHourZero(raw)) : '—');
  const titleName = mosqueDisplayName(mosque, i18n.isArabic);
  const titleLoc = mosqueLocationLabel(mosque, i18n.isArabic);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`timetable-portal fixed inset-0 z-[60] flex items-center justify-center bg-black/85 ${
        phone ? 'p-2' : 'px-16 py-10'
      }`}
    >
      <div
        className={`w-full max-h-full flex flex-col bg-[var(--tv-dialog)] border border-white/15 print:bg-white print:text-black print:border-none print:shadow-none ${
          phone ? 'rounded-2xl p-3' : 'max-w-[1600px] rounded-[24px] p-8'
        }`}
      >
        {/* Header */}
        <div className={`shrink-0 flex items-center justify-between gap-3 border-b border-white/10 print:border-neutral-300 ${phone ? 'pb-3 mb-2' : 'pb-5 mb-4'}`}>
          <div className="min-w-0">
            <h3 className={`font-serif font-medium text-white print:text-black leading-tight ${phone ? 'text-xl' : 'text-[44px]'}`}>
              {t('Monthly prayer timetable')}
            </h3>
            <p className={`text-neutral-300 print:text-neutral-700 ${phone ? 'text-xs' : 'text-[20px]'}`}>
              <bdi className="text-white print:text-black">{titleName}</bdi> · <bdi>{titleLoc}</bdi> ·{' '}
              <span className="font-arabic">{i18n.hijri(hijriRange)}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 print:hidden">
            <button
              onClick={() => setMonthOffset((o) => o - 1)}
              className={`bg-white/10 hover:bg-white/20 text-white cursor-pointer ${phone ? 'p-2 rounded-xl' : 'p-3 rounded-2xl'}`}
              title={t('Previous month')}
              aria-label={t('Previous month')}
            >
              <ChevronLeft className={phone ? 'w-4 h-4 rtl:rotate-180' : 'w-6 h-6 rtl:rotate-180'} />
            </button>
            <span className={`font-medium text-white whitespace-nowrap ${phone ? 'text-xs px-1' : 'text-[22px] px-3'}`} data-year={year} data-month={monthIndex}>
              {monthLabel}
            </span>
            <button
              onClick={() => setMonthOffset((o) => o + 1)}
              className={`bg-white/10 hover:bg-white/20 text-white cursor-pointer ${phone ? 'p-2 rounded-xl' : 'p-3 rounded-2xl'}`}
              title={t('Next month')}
              aria-label={t('Next month')}
            >
              <ChevronRight className={phone ? 'w-4 h-4 rtl:rotate-180' : 'w-6 h-6 rtl:rotate-180'} />
            </button>
            {!phone && (
              <button
                onClick={handlePrint}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-accent hover:bg-accent-hover text-neutral-950 font-medium text-[20px] cursor-pointer ms-2"
              >
                <Printer className="w-5 h-5" />
                <span>{t('Print or save PDF')}</span>
              </button>
            )}
            <button
              onClick={onClose}
              className={`bg-white/10 hover:bg-white/20 text-neutral-200 cursor-pointer ${phone ? 'p-2 rounded-xl' : 'p-3.5 rounded-2xl'}`}
              title={t('Close')}
              aria-label={t('Close')}
            >
              <X className={phone ? 'w-5 h-5' : 'w-7 h-7'} />
            </button>
          </div>
        </div>

        <div className={`shrink-0 flex items-center justify-between gap-2 text-neutral-400 print:text-neutral-600 ${phone ? 'text-[11px] mb-2' : 'text-[18px] mb-3'}`}>
          <span>{t('Green: Iqamah. Fridays are shaded (Jumu’ah: {jumuah}).', { jumuah: showTime(jumuah) })}</span>
          {phone && (
            <button
              onClick={handlePrint}
              className="print:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent text-neutral-950 font-medium text-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t('Print or save PDF')}</span>
            </button>
          )}
        </div>

        {/* Table */}
        <div className="flex-1 min-h-0 overflow-auto rounded-2xl border border-white/10 print:overflow-visible print:border-neutral-300">
          <table className={`w-full border-collapse text-start ${phone ? 'text-[11px]' : 'text-[20px]'}`}>
            <thead className="sticky top-0 bg-(--s3) text-neutral-300 text-start print:bg-neutral-100 print:text-black">
              <tr className="border-b border-white/15 print:border-neutral-300">
                <th className={phone ? 'px-2 py-2 font-medium text-start' : 'px-4 py-3 font-medium text-start'}>{t('Date')}</th>
                <th className={phone ? 'px-1.5 py-2 font-medium text-start' : 'px-3 py-3 font-medium text-start'}>{i18n.prayer('Fajr')}</th>
                <th className={phone ? 'px-1.5 py-2 font-medium text-start' : 'px-3 py-3 font-medium text-start'}>{i18n.prayer('Sunrise')}</th>
                <th className={phone ? 'px-1.5 py-2 font-medium text-start' : 'px-3 py-3 font-medium text-start'}>{i18n.prayer('Dhuhr')}</th>
                <th className={phone ? 'px-1.5 py-2 font-medium text-start' : 'px-3 py-3 font-medium text-start'}>{i18n.prayer('Asr')}</th>
                <th className={phone ? 'px-1.5 py-2 font-medium text-start' : 'px-3 py-3 font-medium text-start'}>{i18n.prayer('Maghrib')}</th>
                <th className={phone ? 'px-1.5 py-2 font-medium text-start' : 'px-3 py-3 font-medium text-start'}>{i18n.prayer('Isha')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 print:divide-neutral-200 font-sans tabular-nums">
              {rows.map(({ day, dateKey, weekday, hijriDay, isFriday, isToday, res }) => (
                <tr
                  key={dateKey}
                  className={
                    isToday
                      ? 'bg-accent/15 text-white font-medium print:bg-amber-100 print:text-black'
                      : isFriday
                        ? 'bg-white/10 text-neutral-100 print:bg-neutral-100 print:text-black'
                        : 'text-neutral-200 print:text-black'
                  }
                >
                  <td className={`whitespace-nowrap ${phone ? 'px-2 py-1.5' : 'px-4 py-2.5'}`}>
                    <span className="font-medium">{day}</span>{' '}
                    <span className="text-neutral-400 print:text-neutral-600">{weekday}</span>
                    {!phone && <span className="ms-2 text-neutral-500 print:text-neutral-500 text-[16px]">({hijriDay})</span>}
                  </td>
                  {(['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const).map((p) => {
                    const adhan = res[p.toLowerCase() as 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'];
                    const iqama = p === 'Sunrise' ? undefined : res.iqama[p];
                    return (
                      <td key={p} className={`whitespace-nowrap ${phone ? 'px-1.5 py-1.5' : 'px-3 py-2.5'}`}>
                        <div>{showTime(adhan)}</div>
                        {iqama && (
                          <div className={`text-emerald-300 print:text-emerald-800 ${phone ? 'text-[11px]' : 'text-[16px]'}`}>
                            {showTime(iqama)}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
