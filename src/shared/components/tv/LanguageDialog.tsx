import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { I18n } from '../../i18n';
import { HadithLanguage } from '../../hooks/useHadithLanguage';

interface LanguageDialogProps {
  i18n: I18n;
  uiLanguage: HadithLanguage;
  hadithLanguage: HadithLanguage;
  setUiLanguage: (l: HadithLanguage) => void;
  setHadithLanguage: (l: HadithLanguage) => void;
  phone: boolean;
  onClose: () => void;
}

export const LanguageDialog: React.FC<LanguageDialogProps> = ({
  i18n,
  uiLanguage,
  hadithLanguage,
  setUiLanguage,
  setHadithLanguage,
  phone,
  onClose
}) => {
  const { t } = i18n;
  const firstButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!phone) firstButtonRef.current?.focus();
  }, [phone]);

  const rows: { label: string; value: HadithLanguage; set: (l: HadithLanguage) => void }[] = [
    { label: t('Screen (menus, prayer times, dates)'), value: uiLanguage, set: setUiLanguage },
    { label: t('Hadith text'), value: hadithLanguage, set: setHadithLanguage }
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/85 ${
        phone ? 'p-3' : 'px-24 py-14'
      }`}
    >
      <div
        className={`w-full max-h-full flex flex-col bg-[var(--tv-dialog)] border border-white/15 ${
          phone ? 'max-w-lg rounded-2xl p-4' : 'max-w-[1100px] rounded-[24px] p-10'
        }`}
      >
        <div className={`shrink-0 flex items-center justify-between gap-3 border-b border-white/10 ${phone ? 'pb-3 mb-4' : 'pb-6 mb-6'}`}>
          <div>
            <h3 className={`font-serif leading-tight font-bold text-white ${phone ? 'text-2xl' : 'text-[48px]'}`}>
              {t('Language')}
            </h3>
            <p className={`text-neutral-400 ${phone ? 'text-xs' : 'text-[22px]'}`}>{t('Choose what is shown in Arabic')}</p>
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
        <div className={`flex flex-col ${phone ? 'gap-3' : 'gap-6'}`}>
          {rows.map((row, rowIndex) => (
            <div
              key={rowIndex}
              className={`flex justify-between bg-white/5 border border-white/10 ${
                phone ? 'flex-col gap-3 px-4 py-3.5 rounded-2xl' : 'items-center gap-6 px-7 py-5 rounded-3xl'
              }`}
            >
              <span className={`font-semibold text-white ${phone ? 'text-sm' : 'text-[28px]'}`}>{row.label}</span>
              <div className="flex gap-3">
                {(['en', 'ar'] as const).map((lang, i) => (
                  <button
                    key={lang}
                    ref={rowIndex === 0 && i === 0 ? firstButtonRef : undefined}
                    onClick={() => row.set(lang)}
                    aria-pressed={row.value === lang}
                    className={`font-bold cursor-pointer ${lang === 'ar' ? 'font-arabic' : ''} ${
                      phone ? 'flex-1 py-2.5 min-h-[44px] rounded-xl text-base' : 'px-8 py-4 rounded-2xl text-[26px]'
                    } ${row.value === lang ? 'bg-amber-500 text-neutral-950' : 'bg-white/10 hover:bg-white/20 text-white'}`}
                  >
                    {lang === 'ar' ? 'العربية' : 'English'}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
