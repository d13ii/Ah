import React, { useId } from 'react';

interface TajBrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  animated?: boolean;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<TajBrandLogoProps['size']>, string> = {
  sm: 'w-9 h-9',
  md: 'w-12 h-12',
  lg: 'w-20 h-20',
  xl: 'w-32 h-32 sm:w-36 sm:h-36',
};

export const TajBrandLogo: React.FC<TajBrandLogoProps> = ({
  size = 'md',
  animated = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const goldGradId = `taj-gold-${uid}`;
  const goldSoftId = `taj-gold-soft-${uid}`;
  const screenGradId = `taj-screen-${uid}`;
  const sheenGradId = `taj-sheen-${uid}`;

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${SIZE_MAP[size]} ${className}`}>
      <svg
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={goldGradId} x1="18" y1="12" x2="104" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF0B8" />
            <stop offset="40%" stopColor="#D4AF37" />
            <stop offset="75%" stopColor="#B8860B" />
            <stop offset="100%" stopColor="#F5D77F" />
          </linearGradient>

          <linearGradient id={goldSoftId} x1="20" y1="10" x2="100" y2="110" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#B8860B" stopOpacity="0.15" />
          </linearGradient>

          <linearGradient id={screenGradId} x1="40" y1="22" x2="84" y2="102" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1B1A16" />
            <stop offset="50%" stopColor="#0E0E12" />
            <stop offset="100%" stopColor="#17140D" />
          </linearGradient>

          <linearGradient id={sheenGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFF8DB" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFF8DB" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FFF8DB" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Outer Luxury Crest Frame */}
        <rect
          x="6"
          y="6"
          width="108"
          height="108"
          rx="26"
          fill="#09090B"
          stroke={`url(#${goldGradId})`}
          strokeWidth="2.5"
          className={animated ? 'taj-logo-frame' : ''}
        />

        {/* Subtle Inner Hairline Ring */}
        <rect
          x="12"
          y="12"
          width="96"
          height="96"
          rx="21"
          fill="none"
          stroke={`url(#${goldSoftId})`}
          strokeWidth="1"
        />

        {/* Smartphone Body */}
        <rect
          x="36"
          y="23"
          width="48"
          height="74"
          rx="10"
          fill={`url(#${screenGradId})`}
          stroke={`url(#${goldGradId})`}
          strokeWidth="3"
          className={animated ? 'taj-logo-phone' : ''}
        />

        {/* Dynamic Island / Speaker Bar */}
        <rect x="51" y="29" width="18" height="3.2" rx="1.6" fill={`url(#${goldGradId})`} opacity="0.9" />

        {/* Royal Crown Emblem (التاج) inside Phone Display */}
        <g className={animated ? 'taj-logo-crown' : ''}>
          <path
            d="M44 65L47.5 47.5L54.5 55L60 44L65.5 55L72.5 47.5L76 65H44Z"
            fill={`url(#${goldGradId})`}
          />
          <rect x="44" y="67.5" width="32" height="4" rx="2" fill={`url(#${goldGradId})`} />
          <circle cx="47.5" cy="45" r="2.2" fill="#FFF3C4" />
          <circle cx="60" cy="41.5" r="2.6" fill="#FFF3C4" />
          <circle cx="72.5" cy="45" r="2.2" fill="#FFF3C4" />
        </g>

        {/* Precision Circuit Accent Lines below Crown */}
        <g className={animated ? 'taj-logo-circuit' : ''} opacity="0.85">
          <path
            d="M47 78H55L57.5 81H62.5L65 78H73"
            stroke={`url(#${goldGradId})`}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="53" y="88.5" width="14" height="2.6" rx="1.3" fill={`url(#${goldGradId})`} opacity="0.7" />
        </g>

        {/* Animated Diagonal Specular Sheen */}
        {animated && (
          <clipPath id={`taj-clip-${uid}`}>
            <rect x="8" y="8" width="104" height="104" rx="24" />
          </clipPath>
        )}
        {animated && (
          <g clipPath={`url(#taj-clip-${uid})`}>
            <rect
              x="-60"
              y="-20"
              width="36"
              height="170"
              fill={`url(#${sheenGradId})`}
              transform="rotate(24 60 60)"
              className="taj-logo-sheen"
            />
          </g>
        )}
      </svg>
    </div>
  );
};
