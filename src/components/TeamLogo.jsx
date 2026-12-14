// @ts-nocheck
import React, { useEffect, useState } from 'react';

const SIZE_CLASSES = {
  xs: 'w-5 h-5 text-[8px]',
  sm: 'w-7 h-7 text-[9px]',
  md: 'w-10 h-10 md:w-11 md:h-11 text-[11px]',
  lg: 'w-14 h-14 text-xs',
  xl: 'w-16 h-16 md:w-20 md:h-20 text-sm',
};

const KNOWN_CODES = new Set([
  'MP',
  'BR',
  'CL',
  'GG',
  'PS',
  'KK',
  'DD',
  'LN',
  'SH',
  'RR',
]);

/**
 * Reusable Circular Franchise Logo with automatic root fallback & colored short-code fallback.
 */
export function TeamLogo({
  shortCode,
  teamName,
  primaryColor = '#0F172A',
  secondaryColor = '#CBD5E1',
  size = 'md',
  tone = 'dark',
  className = '',
}) {
  const code = String(shortCode || '').trim().toUpperCase();
  const hasKnownLogo = KNOWN_CODES.has(code);

  // stage 0: /logos/${code}.png, stage 1: /${code}.png, stage 2: colored short_code fallback
  const [stage, setStage] = useState(hasKnownLogo ? 0 : 2);

  useEffect(() => {
    setStage(KNOWN_CODES.has(code) ? 0 : 2);
  }, [code]);

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const ringClass =
    tone === 'light'
      ? 'ring-1 ring-slate-900/15 shadow-sm'
      : 'ring-1 ring-white/25 shadow-sm';

  if (stage >= 2 || !code) {
    return (
      <div
        className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 font-black uppercase select-none ${sizeClass} ${ringClass} ${className}`}
        style={{
          backgroundColor: primaryColor,
          color: secondaryColor,
        }}
        title={teamName || code}
      >
        {code || '?'}
      </div>
    );
  }

  const src = stage === 0 ? `/logos/${code}.png` : `/${code}.png`;

  return (
    <div
      className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 bg-slate-900 ${sizeClass} ${ringClass} ${className}`}
      title={teamName || code}
    >
      <img
        src={src}
        alt={teamName ? `${teamName} crest` : `${code} crest`}
        loading="eager"
        decoding="async"
        onError={() => setStage((s) => s + 1)}
        className="h-full w-full object-cover select-none"
      />
    </div>
  );
}
