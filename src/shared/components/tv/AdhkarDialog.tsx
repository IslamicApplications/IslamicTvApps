import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, MoonStar, RotateCcw, Sun, X } from 'lucide-react';
import { I18n } from '../../i18n';
import { AdhkarPeriod, EVENING_ADHKAR, MORNING_ADHKAR } from '../../utils/adhkar';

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
        {/* Header */}
        <div className={`shrink-0 flex items-start justify-between gap-3 border-b border-white/10 ${phone ? 'pb-3 mb-3' : 'pb-5 mb-5'}`}>
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className={`font-serif font-bold text-white leading-tight ${phone ? 'text-2xl' : 'text-[44px]'}`}>
                {t('Morning & Evening Adhkar')}
              </h3>
              <div className={`inline-flex rounded-2xl bg-white/5 border border-white/10 p-1 ${phone ? 'gap-1' : 'gap-1.5'}`}>
                <button
                  onClick={() => switchPeriod('morning')}
                  aria-pressed={period === 'morning'}
                  className={`inline-flex items-center gap-2 font-semibold whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                    phone ? 'px-3 py-1.5 rounded-xl text-xs' : 'px-5 py-2.5 rounded-xl text-[20px]'
                  } ${
                    period === 'morning' ? 'bg-amber-500 text-neutral-950' : 'text-neutral-300 hover:bg-white/10'
                  }`}
                >
                  <Sun className={phone ? 'w-3.5 h-3.5' : 'w-5 h-5'} strokeWidth={1.5} />
                  <span>{t('Morning Adhkar')}</span>
                </button>
                <button
                  onClick={() => switchPeriod('evening')}
                  aria-pressed={period === 'evening'}
                  className={`inline-flex items-center gap-2 font-semibold whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                    phone ? 'px-3 py-1.5 rounded-xl text-xs' : 'px-5 py-2.5 rounded-xl text-[20px]'
                  } ${
                    period === 'evening' ? 'bg-amber-500 text-neutral-950' : 'text-neutral-300 hover:bg-white/10'
                  }`}
                >
                  <MoonStar className={phone ? 'w-3.5 h-3.5' : 'w-5 h-5'} strokeWidth={1.5} />
                  <span>{t('Evening Adhkar')}</span>
                </button>
              </div>
            </div>
            <div className={`text-neutral-400 flex items-center gap-3 ${phone ? 'text-xs' : 'text-[20px]'}`}>
              <span>{t('{done} of {total} completed', { done: completedItems, total: items.length })}</span>
              <span className="text-neutral-600">·</span>
              <span className="text-amber-300 font-medium">{i18n.isArabic ? item.titleAr : item.titleEn}</span>
            </div>
          </div>

          <button
            onClick={onClose}
            className={`shrink-0 bg-white/10 hover:bg-white/20 text-neutral-200 cursor-pointer ${phone ? 'p-2.5 rounded-xl' : 'p-4 rounded-2xl'}`}
            title={t('Close')}
            aria-label={t('Close')}
          >
            <X className={phone ? 'w-5 h-5' : 'w-8 h-8'} />
          </button>
        </div>

        {/* Progress hairline */}
        <div className="shrink-0 h-1 rounded-full bg-white/10 overflow-hidden mb-5">
          <div
            className="h-full w-full bg-emerald-400 origin-left rtl:origin-right transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `scaleX(${completedItems / items.length})` }}
          />
        </div>

        {/* Dhikr card — scripture stays still */}
        <div className={`flex-1 min-h-0 overflow-y-auto flex flex-col justify-center text-center ${phone ? 'py-2 gap-4' : 'px-8 py-4 gap-6'}`}>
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

          <div className={`text-neutral-400 ${phone ? 'text-xs' : 'text-[19px]'}`}>
            {i18n.isArabic ? item.sourceAr : item.sourceEn}
          </div>
        </div>

        {/* Counter & Navigation footer */}
        <div className={`shrink-0 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 ${phone ? 'pt-3 mt-3' : 'pt-5 mt-5'}`}>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              disabled={index === 0}
              className={`border font-semibold cursor-pointer transition-colors duration-150 ${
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
              className={`border font-semibold cursor-pointer transition-colors duration-150 ${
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

          <div className="flex items-center gap-2.5">
            <button
              onClick={resetAll}
              className={`inline-flex items-center gap-2 bg-white/8 hover:bg-white/16 border border-white/10 text-neutral-300 font-medium cursor-pointer transition-colors duration-150 ${
                phone ? 'px-3 py-2.5 rounded-xl text-xs' : 'px-5 py-3.5 rounded-2xl text-[20px]'
              }`}
              title={t('Reset counter')}
            >
              <RotateCcw className={phone ? 'w-4 h-4' : 'w-5 h-5'} strokeWidth={1.5} />
              <span>{t('Reset')}</span>
            </button>

            <button
              ref={countBtnRef}
              onClick={incrementCount}
              className={`inline-flex items-center gap-2.5 font-semibold cursor-pointer transition-colors duration-150 ${
                phone ? 'px-5 py-2.5 rounded-xl text-sm min-w-[140px] justify-center' : 'px-8 py-4 rounded-2xl text-[24px] min-w-[230px] justify-center'
              } ${
                isItemDone
                  ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-200'
                  : 'bg-amber-500 hover:bg-amber-400 text-neutral-950'
              }`}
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
