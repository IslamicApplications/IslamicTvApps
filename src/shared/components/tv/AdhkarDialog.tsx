import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, MoonStar, RotateCcw, Sun } from 'lucide-react';
import { I18n } from '../../i18n';
import { AdhkarPeriod, EVENING_ADHKAR, MORNING_ADHKAR } from '../../utils/adhkar';
import { BeadString } from '../Tasbih';
import { MenuHeader } from './MenuHeader';
import { toggle } from './menuStyles';

interface AdhkarDialogProps {
  i18n: I18n;
  initialPeriod: AdhkarPeriod;
  phone: boolean;
  onClose: () => void;
}

export const AdhkarDialog: React.FC<AdhkarDialogProps> = ({ i18n, initialPeriod, phone, onClose }) => {
  const { t } = i18n;
  const [period, setPeriod] = useState<AdhkarPeriod>(initialPeriod);
  const [index, setIndex] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const countBtnRef = useRef<HTMLButtonElement>(null);

  const items = period === 'morning' ? MORNING_ADHKAR : EVENING_ADHKAR;
  const item = items[Math.min(index, items.length - 1)];
  const currentCount = counts[item.id] ?? 0;
  const isItemDone = currentCount >= item.repeat;

  const completedItems = items.filter((d) => (counts[d.id] ?? 0) >= d.repeat).length;

  useEffect(() => {
    if (!phone) countBtnRef.current?.focus();
  }, [phone, period, index]);

  const switchPeriod = (next: AdhkarPeriod) => {
    setPeriod(next);
    setIndex(0);
  };

  const incrementCount = () => {
    const nextVal = Math.min(item.repeat, currentCount + 1);
    setCounts((prev) => ({ ...prev, [item.id]: nextVal }));
    if (nextVal >= item.repeat && index < items.length - 1) {
      setTimeout(() => setIndex((i) => Math.min(items.length - 1, i + 1)), 220);
    }
  };

  const resetAll = () => {
    setCounts((prev) => {
      const next = { ...prev };
      for (const d of items) delete next[d.id];
      return next;
    });
    setIndex(0);
  };

  const periodTabs = (
    <div className={`flex gap-1 p-1 rounded-2xl bg-white/5 border border-white/10 ${phone ? 'w-full' : ''}`}>
      {([['morning', Sun, 'Morning Adhkar'], ['evening', MoonStar, 'Evening Adhkar']] as const).map(([value, Icon, label]) => (
        <button
          key={value}
          onClick={() => switchPeriod(value)}
          aria-pressed={period === value}
          className={`inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap rounded-xl cursor-pointer transition-colors duration-150 ${
            phone ? 'flex-1 px-2 py-2 min-h-[40px] text-xs' : 'px-5 py-3 text-[20px]'
          } ${period === value ? 'bg-white/15 text-white' : 'text-neutral-400 hover:bg-white/10'}`}
        >
          <Icon className={phone ? 'w-4 h-4' : 'w-5 h-5'} />
          <span>{t(label)}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/85 ${
        phone ? 'p-3' : 'px-24 py-10'
      }`}
    >
      <div
        className={`w-full max-h-full flex flex-col bg-[var(--tv-dialog)] border border-white/15 ${
          phone ? 'max-w-lg rounded-2xl p-4' : 'max-w-[1380px] rounded-[24px] p-10'
        }`}
      >
        <MenuHeader
          i18n={i18n}
          phone={phone}
          title={t('Morning & evening Adhkar')}
          actions={!phone && periodTabs}
          onClose={onClose}
        />
        {phone && <div className="shrink-0 mb-3">{periodTabs}</div>}

        {/* Prayer beads: one for each dhikr, gold once it is counted */}
        <div className={`shrink-0 flex items-center justify-center text-neutral-400 ${phone ? 'gap-3 text-xs' : 'gap-6 text-[20px]'}`}>
          <BeadString total={items.length} counted={(i) => (counts[items[i].id] ?? 0) >= items[i].repeat} current={index} phone={phone} />
          <span className="tabular-nums whitespace-nowrap">{t('{done} of {total} completed', { done: completedItems, total: items.length })}</span>
        </div>

        {/* Dhikr card — scripture stays still */}
        <div className={`flex-1 min-h-0 overflow-y-auto flex flex-col justify-center text-center ${phone ? 'py-2 gap-4' : 'px-8 py-4 gap-6'}`}>
          <div className={`font-medium text-amber-300 ${phone ? 'text-sm' : 'text-[24px]'}`}>{i18n.isArabic ? item.titleAr : item.titleEn}</div>
          <p
            dir="rtl"
            lang="ar"
            className={`font-arabic text-white leading-[1.85] ${
              phone
                ? item.arabic.length > 220
                  ? 'text-xl'
                  : 'text-2xl'
                : item.arabic.length > 240
                  ? 'text-[34px]'
                  : 'text-[44px]'
            }`}
          >
            {item.arabic}
          </p>

          {!i18n.isArabic && (
            <p dir="ltr" lang="en" className={`font-serif text-neutral-300 leading-relaxed max-w-[960px] mx-auto ${phone ? 'text-sm' : 'text-[24px]'}`}>
              {item.english}
            </p>
          )}

          <div className={`text-neutral-400 ${phone ? 'text-xs' : 'text-[20px]'}`}>
            {i18n.isArabic ? item.sourceAr : item.sourceEn}
          </div>
        </div>

        {/* Counter & Navigation footer */}
        <div className={`shrink-0 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 ${phone ? 'pt-3 mt-3' : 'pt-5 mt-5'}`}>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              disabled={index === 0}
              className={`border font-medium cursor-pointer transition-colors duration-150 ${
                phone ? 'p-2.5 rounded-xl' : 'p-4 rounded-2xl'
              } ${
                index === 0
                  ? 'bg-white/5 border-white/5 text-neutral-600 cursor-not-allowed'
                  : 'bg-white/10 hover:bg-white/20 border-white/10 text-white'
              }`}
              title={t('Previous')}
              aria-label={t('Previous')}
            >
              <ChevronLeft className={`${phone ? 'w-5 h-5' : 'w-7 h-7'} rtl:rotate-180`} />
            </button>
            <span className={`font-sans tabular-nums text-neutral-400 ${phone ? 'text-xs px-1' : 'text-[22px] px-2'}`}>
              {index + 1} / {items.length}
            </span>
            <button
              onClick={() => setIndex((i) => Math.min(items.length - 1, i + 1))}
              disabled={index >= items.length - 1}
              className={`border font-medium cursor-pointer transition-colors duration-150 ${
                phone ? 'p-2.5 rounded-xl' : 'p-4 rounded-2xl'
              } ${
                index >= items.length - 1
                  ? 'bg-white/5 border-white/5 text-neutral-600 cursor-not-allowed'
                  : 'bg-white/10 hover:bg-white/20 border-white/10 text-white'
              }`}
              title={t('Next')}
              aria-label={t('Next')}
            >
              <ChevronRight className={`${phone ? 'w-5 h-5' : 'w-7 h-7'} rtl:rotate-180`} />
            </button>
          </div>

          <div className={`flex items-center gap-3 ${phone ? 'w-full' : ''}`}>
            <button
              onClick={resetAll}
              className={`inline-flex items-center gap-2 bg-white/8 hover:bg-white/16 border border-white/10 text-neutral-300 font-medium cursor-pointer transition-colors duration-150 ${
                phone ? 'px-3 py-2.5 rounded-xl text-xs' : 'px-5 py-3.5 rounded-2xl text-[20px]'
              }`}
              title={t('Reset counter')}
            >
              <RotateCcw className={phone ? 'w-4 h-4' : 'w-5 h-5'} />
              <span>{t('Reset')}</span>
            </button>

            <button
              ref={countBtnRef}
              onClick={incrementCount}
              className={`inline-flex items-center gap-2.5 font-medium cursor-pointer transition-colors duration-150 ${
                phone ? 'flex-1 px-5 py-2.5 rounded-xl text-sm justify-center' : 'px-8 py-4 rounded-2xl text-[24px] min-w-[230px] justify-center'
              } border ${isItemDone ? toggle(true) : 'bg-accent hover:bg-accent-hover border-transparent text-neutral-950'}`}
            >
              {isItemDone ? (
                <>
                  <Check className={phone ? 'w-4 h-4' : 'w-6 h-6'} />
                  <span>{t('Completed')}</span>
                </>
              ) : (
                <>
                  <span>{t('Count')}</span>
                  <bdi dir="ltr" className="font-sans tabular-nums">
                    {currentCount} / {item.repeat}
                  </bdi>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
