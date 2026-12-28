import React from 'react';
import { CloudSun, MoonStar, Sun, SunMedium, Sunrise, Sunset } from 'lucide-react';

interface PrayerIconProps {
  prayer: string;
  className?: string;
}

/**
 * Cohesive celestial line icons (1.5 stroke) that inherit their text role color,
 * letting the active/next prayer card carry the accent instead of rainbow icon colors.
 */
export const PrayerIcon: React.FC<PrayerIconProps> = ({ prayer, className = 'w-6 h-6' }) => {
  const props = { className, strokeWidth: 1.5, 'aria-hidden': true as const };
  switch (prayer) {
    case 'Fajr':
      return <Sunrise {...props} />;
    case 'Sunrise':
      return <Sun {...props} />;
    case 'Dhuhr':
    case "Jumu'ah":
      return <SunMedium {...props} />;
    case 'Asr':
      return <CloudSun {...props} />;
    case 'Maghrib':
      return <Sunset {...props} />;
    case 'Isha':
    default:
      return <MoonStar {...props} />;
  }
};
