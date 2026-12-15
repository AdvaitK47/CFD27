import React from 'react';
import { getRoleTagBadgeClasses, parseRoleTags } from '../engine/roleTags';
import type { Player, ScoutProspect } from '../types/game';

interface RoleTagsProps {
  player: Partial<Player | ScoutProspect> | string | null | undefined;
  tone?: 'dark' | 'light';
  size?: 'xs' | 'sm';
  maxTags?: number;
}

export const RoleTags: React.FC<RoleTagsProps> = ({
  player,
  tone = 'dark',
  size = 'xs',
  maxTags,
}) => {
  const tags = parseRoleTags(player);
  const shown = maxTags ? tags.slice(0, maxTags) : tags;
  if (shown.length === 0) return null;

  const sizeCls =
    size === 'sm'
      ? 'px-2 py-0.5 text-[11px] font-bold'
      : 'px-1.5 py-0.2 text-[9px] sm:text-[10px] font-bold';

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {shown.map((tag) => (
        <span
          key={tag}
          className={`inline-flex items-center rounded border whitespace-nowrap ${sizeCls} ${getRoleTagBadgeClasses(
            tag,
            tone
          )}`}
        >
          {tag}
        </span>
      ))}
    </span>
  );
};
