import type { Player, PlayerArchetype, ScoutProspect } from '../types/game';

export declare const CANONICAL_ROLE_TAGS: readonly PlayerArchetype[];

export declare function normalizeSingleRoleTag(
  rawTag: string,
  playerContext?: Partial<Player | ScoutProspect> | null
): PlayerArchetype[];

export declare function parseRoleTags(
  playerOrArchetype: Partial<Player | ScoutProspect> | string | null | undefined
): PlayerArchetype[];

export declare function hasRoleTag(
  playerOrArchetype: Partial<Player | ScoutProspect> | string | null | undefined,
  tag: PlayerArchetype | string
): boolean;

export declare function formatRoleTags(tags: string[]): string;

export declare function getRoleTagBadgeClasses(
  tag: string,
  tone?: 'dark' | 'light'
): string;
