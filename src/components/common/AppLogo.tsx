import React from 'react';

interface AppLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  withSquircle?: boolean;
}

export const AppLogo: React.FC<AppLogoProps> = ({
  size = 'md',
  className = '',
  withSquircle = true,
}) => {
  const sizeMap = {
    xs: 'w-6 h-6 rounded-lg',
    sm: 'w-9 h-9 rounded-xl',
    md: 'w-10 h-10 rounded-xl',
    lg: 'w-12 h-12 rounded-2xl',
    xl: 'w-16 h-16 rounded-2xl',
  };

  const pxMap = {
    xs: 24,
    sm: 36,
    md: 40,
    lg: 48,
    xl: 64,
  };

  const dim = pxMap[size];

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${
        withSquircle
          ? 'bg-[var(--neu-blue)] shadow-[-4px_-4px_10px_var(--neu-light),4px_4px_10px_var(--neu-dark)]'
          : ''
      } ${sizeMap[size]} ${className}`}
      style={{ width: dim, height: dim }}
    >
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full select-none p-1.5"
        aria-hidden="true"
      >
        {/* Outer soft concentric C-ring */}
        <path
          d="M 68 33 C 62 21, 39 18, 27 32 C 15 46, 17 65, 30 75 C 43 85, 64 79, 68 64"
          stroke="var(--neu-heading)"
          strokeWidth="11"
          strokeLinecap="round"
        />
        {/* Inner violet accent arc */}
        <path
          d="M 58 39 C 53 32, 42 32, 36 39 C 30 46, 30 57, 38 63 C 45 68, 55 66, 58 58"
          stroke="var(--neu-accent)"
          strokeWidth="7"
          strokeLinecap="round"
        />
        {/* Soft center focal orb */}
        <circle cx="69" cy="49" r="6.5" fill="var(--neu-accent)" />
      </svg>
    </div>
  );
};
