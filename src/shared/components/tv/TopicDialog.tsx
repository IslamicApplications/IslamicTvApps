import React, { useEffect, useRef } from 'react';
import { Bookmark, X } from 'lucide-react';
import { I18n } from '../../i18n';
import { HadithTopic } from '../../utils/hadithLibrary';
import { SAVED_TOPIC_ID } from '../../utils/tvSettings';

interface TopicDialogProps {
  i18n: I18n;
  topics: HadithTopic[];
  currentTopic: string | null;
  savedCount?: number;
  phone: boolean;
  onSelect: (topicId: string | null) => void;
  onClose: () => void;
}

export const TopicDialog: React.FC<TopicDialogProps> = ({
  i18n,
  topics,
  currentTopic,
  savedCount = 0,
  phone,
  onSelect,
  onClose
}) => {
  const { t } = i18n;
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!phone) selectedRef.current?.focus();
  }, [phone]);

  const ids: (string | null)[] = [null, ...(savedCount > 0 || currentTopic === SAVED_TOPIC_ID ? [SAVED_TOPIC_ID] : []), ...topics.map((x) => x.id)];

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
          phone ? 'max-w-lg rounded-2xl p-4' : 'max-w-[1300px] rounded-[24px] p-10'
        }`}
      >
        <div className={`shrink-0 flex items-center justify-between gap-3 border-b border-white/10 ${phone ? 'pb-3 mb-3' : 'pb-6 mb-6'}`}>
          <div>
            <h3 className={`font-serif leading-tight font-bold text-white ${phone ? 'text-2xl' : 'text-[48px]'}`}>
              {t('Hadith topic for the slides')}
            </h3>
            <p className={`text-neutral-400 ${phone ? 'text-xs' : 'text-[22px]'}`}>
              {t('Topics are found by keyword, so a few Hadiths may only mention the topic.')}
            </p>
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
        <div className={`grid overflow-y-auto ${phone ? 'grid-cols-2 gap-2 p-0.5' : 'grid-cols-3 gap-4 p-2'}`}>
          {ids.map((id) => {
            const isSaved = id === SAVED_TOPIC_ID;
            const item = topics.find((x) => x.id === id);
            const selected = id === currentTopic;
            return (
              <button
                key={id ?? 'all'}
                ref={selected ? selectedRef : undefined}
                onClick={() => onSelect(id)}
                className={`border font-semibold text-start cursor-pointer ${
                  phone ? 'px-3.5 py-3 rounded-2xl text-sm' : 'px-6 py-5 rounded-3xl text-[26px]'
                } ${
                  selected ? 'bg-amber-500/20 border-amber-400 text-white' : 'bg-white/5 border-white/10 text-neutral-200 hover:bg-white/10'
                }`}
              >
                {isSaved ? (
                  <span className="inline-flex items-center gap-2">
                    <Bookmark className={`${phone ? 'w-4 h-4' : 'w-6 h-6'} text-amber-400 fill-amber-400 shrink-0`} />
                    <span>{t('Saved Hadiths')}</span>
                  </span>
                ) : item ? (
                  i18n.isArabic ? item.nameAr : item.name
                ) : (
                  t('All topics')
                )}
                {isSaved ? (
                  <div className={`text-neutral-400 ${phone ? 'text-xs mt-0.5' : 'text-[18px] mt-1'}`}>
                    {t('{n} Hadiths', { n: savedCount })}
                  </div>
                ) : item ? (
                  <div className={`text-neutral-400 ${phone ? 'text-xs mt-0.5' : 'text-[18px] mt-1'}`}>
                    {t('{n} Hadiths', { n: item.positions.length })}
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
