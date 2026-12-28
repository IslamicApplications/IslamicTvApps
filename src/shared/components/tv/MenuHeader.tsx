import React from 'react';
import { X } from 'lucide-react';
import { I18n } from '../../i18n';

interface MenuHeaderProps {
  i18n: I18n;
  phone: boolean;
  title: string;
  /** A line under the title */
  note?: React.ReactNode;
  /** Buttons beside Close */
  actions?: React.ReactNode;
  onClose: () => void;
  closeRef?: React.Ref<HTMLButtonElement>;
}

/** The title and Close button at the top of every menu. */
export const MenuHeader: React.FC<MenuHeaderProps> = ({ i18n, phone, title, note, actions, onClose, closeRef }) => (
  <div className={`shrink-0 flex items-center justify-between border-b border-white/10 ${phone ? 'gap-3 pb-3 mb-3' : 'gap-8 pb-5 mb-5'}`}>
    <div className="min-w-0">
      <h3 className={`font-serif font-medium leading-tight text-white ${phone ? 'text-2xl' : 'text-[44px]'}`}>{title}</h3>
      {note && <p className={`text-neutral-400 ${phone ? 'text-xs' : 'text-[20px]'}`}>{note}</p>}
    </div>
    <div className={`shrink-0 flex items-center ${phone ? 'gap-2' : 'gap-3'}`}>
      {actions}
      <button
        ref={closeRef}
        onClick={onClose}
        className={`shrink-0 bg-white/10 hover:bg-white/20 text-neutral-200 cursor-pointer transition-colors duration-150 ${phone ? 'p-2.5 rounded-xl' : 'p-4 rounded-2xl'}`}
        title={i18n.t('Close')}
        aria-label={i18n.t('Close')}
      >
        <X className={phone ? 'w-5 h-5' : 'w-8 h-8'} />
      </button>
    </div>
  </div>
);
