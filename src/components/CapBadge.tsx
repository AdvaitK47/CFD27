import React from 'react';
import { Flame } from 'lucide-react';

interface CapBadgeProps {
  type: 'orange' | 'purple';
  compact?: boolean;
}

export const CapBadge: React.FC<CapBadgeProps> = ({ type, compact = false }) => {
  const isOrange = type === 'orange';
  return (
    <span
      title={isOrange ? 'Orange Cap Holder (Most Runs)' : 'Purple Cap Holder (Most Wickets)'}
      className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 font-extrabold tracking-wide uppercase shadow-2xs ${
        compact ? 'text-[8px]' : 'text-[9px]'
      } ${
        isOrange
          ? 'border border-orange-400/60 bg-orange-500 text-white'
          : 'border border-purple-400/60 bg-purple-600 text-white'
      }`}
    >
      <Flame className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
      {isOrange ? 'ORANGE CAP' : 'PURPLE CAP'}
    </span>
  );
};
