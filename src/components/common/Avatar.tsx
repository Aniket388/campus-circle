import React from 'react';
import type { AvatarStyle } from '../../types';

interface AvatarProps {
  seed: string;
  avatarStyle?: AvatarStyle;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const PASTEL_CHIPS = [
  'bg-[var(--neu-blue)] text-[var(--neu-heading)]',
  'bg-[var(--neu-pink)] text-[var(--neu-heading)]',
];

export const Avatar: React.FC<AvatarProps> = ({
  seed,
  avatarStyle,
  size = 'md',
  className = '',
}) => {
  let tint: string;
  if (avatarStyle === 'blue') {
    tint = PASTEL_CHIPS[0];
  } else if (avatarStyle === 'pink') {
    tint = PASTEL_CHIPS[1];
  } else {
    let hash = 0;
    for (let i = 0; i < (seed || '').length; i++) {
      hash = seed.charCodeAt(i) + ((hash << 5) - hash);
    }
    tint = PASTEL_CHIPS[Math.abs(hash) % PASTEL_CHIPS.length];
  }

  const sizeClasses = {
    xs: 'w-7 h-7 text-[10px] rounded-lg shadow-[-2px_-2px_5px_var(--neu-light),2px_2px_5px_var(--neu-dark)]',
    sm: 'w-8 h-8 text-xs rounded-xl shadow-[-3px_-3px_7px_var(--neu-light),3px_3px_7px_var(--neu-dark)]',
    md: 'w-10 h-10 text-xs rounded-2xl shadow-[-4px_-4px_10px_var(--neu-light),4px_4px_10px_var(--neu-dark)]',
    lg: 'w-14 h-14 text-base rounded-2xl shadow-[-5px_-5px_12px_var(--neu-light),5px_5px_12px_var(--neu-dark)]',
    xl: 'w-20 h-20 text-xl rounded-3xl shadow-[-6px_-6px_16px_var(--neu-light),6px_6px_16px_var(--neu-dark)]',
  };

  const cleanSeed = (seed || 'User').replace(/[^a-zA-Z0-9]/g, '');
  const initials = (cleanSeed.slice(0, 2) || 'CC').toUpperCase();

  return (
    <div
      className={`inline-flex items-center justify-center font-semibold tracking-wide select-none shrink-0 ${tint} ${sizeClasses[size]} ${className}`}
      aria-label={`Avatar for ${seed}`}
    >
      <span>{initials}</span>
    </div>
  );
};
