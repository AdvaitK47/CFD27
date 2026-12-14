import React, { useId } from 'react';

interface CricketJerseySvgProps {
  primaryColor: string;
  secondaryColor: string;
  shortCode: string;
  jerseyNumber: number | string;
  surname?: string;
  className?: string;
  showSurname?: boolean;
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.68;
}

/**
 * Sharp custom SVG Cricket Jersey styled with club primary/secondary colors,
 * collar trim, diagonal chevron kit pattern, chest crest, and bold squad number.
 */
export const CricketJerseySvg: React.FC<CricketJerseySvgProps> = ({
  primaryColor,
  secondaryColor,
  shortCode,
  jerseyNumber,
  surname,
  className = 'h-32 w-32',
  showSurname = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const lightBase = isLightColor(primaryColor);
  const numColor = lightBase ? '#0F172A' : '#FFFFFF';
  const strokeAccent = secondaryColor || '#E2E8F0';
  const displaySurname = surname ? surname.trim().split(/\s+/).slice(-1)[0].toUpperCase() : '';

  return (
    <svg
      viewBox="0 0 180 190"
      className={className}
      aria-label={`${shortCode} Jersey #${jerseyNumber}`}
    >
      <defs>
        <linearGradient id={`grad-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={primaryColor} stopOpacity="1" />
          <stop offset="100%" stopColor="#090D16" stopOpacity="0.45" />
        </linearGradient>
        <clipPath id={`body-${uid}`}>
          <path d="M52 24 L68 16 L90 26 L112 16 L128 24 L168 48 L154 84 L136 74 L136 172 C136 177, 132 180, 127 180 L53 180 C48 180, 44 177, 44 172 L44 74 L26 84 L12 48 Z" />
        </clipPath>
        <clipPath id={`chest-crest-clip-${uid}`}>
          <circle cx="117" cy="59" r="10.5" />
        </clipPath>
      </defs>

      {/* Main Jersey Silhouette */}
      <path
        d="M52 24 L68 16 L90 26 L112 16 L128 24 L168 48 L154 84 L136 74 L136 172 C136 177, 132 180, 127 180 L53 180 C48 180, 44 177, 44 172 L44 74 L26 84 L12 48 Z"
        fill={primaryColor}
      />

      {/* Clipped Kit Patterns (Diagonal stripes + Chevron + Side panels) */}
      <g clipPath={`url(#body-${uid})`}>
        <rect x="0" y="0" width="180" height="190" fill={`url(#grad-${uid})`} opacity="0.45" />
        {/* Subtle diagonal sash */}
        <polygon points="20,165 160,55 160,82 20,192" fill={strokeAccent} opacity="0.16" />
        <polygon points="20,130 160,20 160,36 20,146" fill={strokeAccent} opacity="0.1" />
        {/* Side accent trim */}
        <path d="M44 74 L51 78 L51 180 L44 180 Z" fill={strokeAccent} opacity="0.7" />
        <path d="M136 74 L129 78 L129 180 L136 180 Z" fill={strokeAccent} opacity="0.7" />
        {/* Sleeve cuffs */}
        <polygon points="12,48 22,42 36,78 26,84" fill={strokeAccent} opacity="0.9" />
        <polygon points="168,48 158,42 144,78 154,84" fill={strokeAccent} opacity="0.9" />
      </g>

      {/* Outer Crisp Outline */}
      <path
        d="M52 24 L68 16 L90 26 L112 16 L128 24 L168 48 L154 84 L136 74 L136 172 C136 177, 132 180, 127 180 L53 180 C48 180, 44 177, 44 172 L44 74 L26 84 L12 48 Z"
        fill="none"
        stroke={strokeAccent}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />

      {/* Collar Trim */}
      <path
        d="M68 16 L90 36 L112 16"
        fill="none"
        stroke={strokeAccent}
        strokeWidth="5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M72 15 L90 28 L108 15"
        fill="#0F172A"
        opacity="0.7"
      />

      {/* Chest Club Crest Badge (Real PNG logo for clubs, neutral shield for pre-bid Auction jersey) */}
      {shortCode && shortCode.toUpperCase() !== 'AUC' ? (
        <g>
          <circle cx="117" cy="59" r="11.2" fill="#0F172A" stroke={strokeAccent} strokeWidth="1.6" />
          <image
            href={`/logos/${shortCode.toUpperCase()}.png`}
            x="106.5"
            y="48.5"
            width="21"
            height="21"
            clipPath={`url(#chest-crest-clip-${uid})`}
            preserveAspectRatio="xMidYMid slice"
          />
          <circle cx="117" cy="59" r="10.8" fill="none" stroke={strokeAccent} strokeWidth="1.3" />
        </g>
      ) : (
        <g transform="translate(108, 48)">
          <path
            d="M0 0 L18 0 L18 14 C18 20, 9 24, 9 24 C9 24, 0 20, 0 14 Z"
            fill="#0F172A"
            stroke={strokeAccent}
            strokeWidth="1.8"
          />
          <text
            x="9"
            y="14"
            textAnchor="middle"
            fill={strokeAccent}
            fontSize="7.5"
            fontWeight="900"
            fontFamily="Inter, sans-serif"
          >
            {shortCode}
          </text>
        </g>
      )}

      {/* Optional Player Surname */}
      {showSurname && displaySurname && (
        <text
          x="90"
          y="88"
          textAnchor="middle"
          fill={numColor}
          opacity="0.92"
          fontSize="11"
          fontWeight="900"
          letterSpacing="1.2"
          fontFamily="Inter, sans-serif"
        >
          {displaySurname.slice(0, 11)}
        </text>
      )}

      {/* Bold Jersey Number */}
      <text
        x="90"
        y={showSurname ? '138' : '128'}
        textAnchor="middle"
        fill={numColor}
        fontSize="44"
        fontWeight="900"
        fontFamily="JetBrains Mono, monospace"
        style={{ letterSpacing: '-2px' }}
      >
        {jerseyNumber}
      </text>
      <text
        x="90"
        y={showSurname ? '138' : '128'}
        textAnchor="middle"
        fill="none"
        stroke={strokeAccent}
        strokeWidth="1.2"
        opacity="0.55"
        fontSize="44"
        fontWeight="900"
        fontFamily="JetBrains Mono, monospace"
        style={{ letterSpacing: '-2px' }}
      >
        {jerseyNumber}
      </text>
    </svg>
  );
};
