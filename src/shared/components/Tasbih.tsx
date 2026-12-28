import React from 'react';

const BEADS = 8;
const LOOP = { x: 12, y: 8.6, r: 6.9 };

/** Prayer beads: the icon for the Adhkar. Takes the text colour, like the other icons. */
export const TasbihIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    {/* The loop leaves the bottom open for the long bead that joins it */}
    {Array.from({ length: BEADS }, (_, i) => {
      const angle = Math.PI / 2 + ((i + 1) / (BEADS + 1)) * Math.PI * 2;
      return <circle key={i} cx={(LOOP.x + LOOP.r * Math.cos(angle)).toFixed(2)} cy={(LOOP.y + LOOP.r * Math.sin(angle)).toFixed(2)} r="1.7" />;
    })}
    <rect x="10.6" y="13.4" width="2.8" height="4.6" rx="1.4" />
    <path d="M12 18v5M12 18.2 9.6 22.4M12 18.2l2.4 4.2" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

interface BeadStringProps {
  total: number;
  /** Is this bead already counted? */
  counted?: (index: number) => boolean;
  current: number;
  phone?: boolean;
}

/** Progress as beads on a thread: counted beads are gold, the one being read is larger. */
export const BeadString: React.FC<BeadStringProps> = ({ total, counted, current, phone }) => (
  <div className="relative inline-flex items-center" aria-hidden="true">
    <span className="absolute inset-x-1 h-px bg-white/20" />
    {Array.from({ length: total }, (_, i) => (
      <span key={i} className={`relative flex items-center justify-center ${phone ? 'w-4 h-4' : 'w-7 h-7'}`}>
        <span
          className={`rounded-full transition-[transform,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${phone ? 'w-2 h-2' : 'w-3.5 h-3.5'} ${
            i === current ? 'scale-[1.45]' : ''
          } ${counted?.(i) ? 'bg-accent' : i === current ? 'bg-white' : 'bg-neutral-600'}`}
        />
      </span>
    ))}
  </div>
);
