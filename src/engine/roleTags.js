// @ts-nocheck

export const CANONICAL_ROLE_TAGS = [
  'Powerplay Attacker',
  'Anchor',
  'Finisher',
  'Wicketkeeper',
  'Medium Pacer',
  'Fast Bowler',
  'Off Spinner',
  'Leg Spinner',
  'All Rounder',
];

const CANONICAL_MAP = new Map(CANONICAL_ROLE_TAGS.map((t) => [t.toLowerCase(), t]));

/**
 * Normalizes a single legacy or canonical role tag onto the 9 canonical tags.
 */
export function normalizeSingleRoleTag(rawTag, playerContext = null) {
  const clean = String(rawTag || '').trim();
  if (!clean) return [];
  const lower = clean.toLowerCase();

  if (CANONICAL_MAP.has(lower)) {
    return [CANONICAL_MAP.get(lower)];
  }

  // Legacy single-value mappings for backwards compatibility with older cloud saves
  if (lower.includes('wicketkeeper') || lower.includes('wicket-keeper') || lower.includes('wicket keeper') || lower === 'wk' || lower === 'keeper') {
    return ['Wicketkeeper'];
  }
  if (lower.includes('powerplay attacker') || lower.includes('opener')) {
    return ['Powerplay Attacker'];
  }
  if (lower.includes('anchor')) {
    return ['Anchor'];
  }
  if (lower.includes('finisher') || lower.includes('power hitter')) {
    return ['Finisher'];
  }
  if (lower.includes('radical 360')) {
    return ['Anchor', 'Finisher'];
  }
  if (lower.includes('leg spinner') || lower.includes('leg spin') || lower.includes('wrist')) {
    return ['Leg Spinner'];
  }
  if (
    lower.includes('off spinner') ||
    lower.includes('off spin') ||
    lower.includes('mystery') ||
    lower.includes('middle-overs spinner')
  ) {
    const sub = String(playerContext?.sub_role || '').toLowerCase();
    return sub.includes('leg') || sub.includes('wrist') ? ['Leg Spinner'] : ['Off Spinner'];
  }
  if (lower.includes('fast bowler') || lower.includes('express') || lower.includes('all-phase pace')) {
    return ['Fast Bowler'];
  }
  if (lower.includes('medium pacer') || lower.includes('swing') || lower.includes('powerplay bowler') || lower.includes('death bowler')) {
    const sub = String(playerContext?.sub_role || '').toLowerCase();
    return sub.includes('express') || sub.includes('fast') || sub.includes('bounce')
      ? ['Fast Bowler']
      : ['Medium Pacer'];
  }
  if (lower.includes('pace all-rounder')) {
    return ['All Rounder', 'Medium Pacer'];
  }
  if (lower.includes('spin all-rounder')) {
    return ['All Rounder', 'Off Spinner'];
  }
  if (lower.includes('all rounder') || lower.includes('all-rounder')) {
    return ['All Rounder'];
  }
  return [];
}

/**
 * Parses a player's multi-valued archetype string (or Player/ScoutProspect object)
 * into a deduplicated array of canonical role tags from the 9 supported roles.
 */
export function parseRoleTags(playerOrArchetype) {
  const isObj = playerOrArchetype && typeof playerOrArchetype === 'object';
  const raw = isObj ? playerOrArchetype.archetype : playerOrArchetype;
  const parts = String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const out = [];
  const seen = new Set();
  for (const part of parts) {
    const normalized = normalizeSingleRoleTag(part, isObj ? playerOrArchetype : null);
    for (const tag of normalized) {
      if (!seen.has(tag)) {
        seen.add(tag);
        out.push(tag);
      }
    }
  }

  if (isObj && playerOrArchetype.role === 'Wicketkeeper' && !seen.has('Wicketkeeper')) {
    seen.add('Wicketkeeper');
    out.unshift('Wicketkeeper');
  }

  if (out.length === 0 && isObj) {
    if (playerOrArchetype.role === 'Wicketkeeper') return ['Wicketkeeper', 'Anchor'];
    if (playerOrArchetype.role === 'All-Rounder') return ['All Rounder'];
    if (playerOrArchetype.role === 'Bowler') return ['Fast Bowler'];
    return ['Anchor'];
  }
  return out;
}

/**
 * Returns true if the player (or comma-separated role string) has the given canonical tag.
 */
export function hasRoleTag(playerOrArchetype, tag) {
  const target = String(tag || '').trim().toLowerCase();
  if (!target) return false;
  return parseRoleTags(playerOrArchetype).some((t) => t.toLowerCase() === target);
}

/**
 * Formats an array of canonical tags cleanly into the comma-separated storage string.
 */
export function formatRoleTags(tags) {
  const unique = [];
  const seen = new Set();
  for (const t of tags) {
    const clean = CANONICAL_MAP.get(String(t || '').trim().toLowerCase());
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      unique.push(clean);
    }
  }
  return unique.join(', ');
}

/**
 * Distinct, high-contrast Tailwind badge classes for each of the 9 canonical roles.
 */
export function getRoleTagBadgeClasses(tag, tone = 'dark') {
  const clean = CANONICAL_MAP.get(String(tag || '').trim().toLowerCase()) ?? tag;
  if (tone === 'light') {
    switch (clean) {
      case 'Powerplay Attacker':
        return 'border-amber-300 bg-amber-50 text-amber-800';
      case 'Anchor':
        return 'border-sky-300 bg-sky-50 text-sky-800';
      case 'Finisher':
        return 'border-rose-300 bg-rose-50 text-rose-800';
      case 'Wicketkeeper':
        return 'border-violet-300 bg-violet-50 text-violet-800';
      case 'Medium Pacer':
        return 'border-cyan-300 bg-cyan-50 text-cyan-800';
      case 'Fast Bowler':
        return 'border-red-300 bg-red-50 text-red-800';
      case 'Off Spinner':
        return 'border-teal-300 bg-teal-50 text-teal-800';
      case 'Leg Spinner':
        return 'border-indigo-300 bg-indigo-50 text-indigo-800';
      case 'All Rounder':
        return 'border-emerald-300 bg-emerald-50 text-emerald-800';
      default:
        return 'border-slate-300 bg-slate-100 text-slate-700';
    }
  }

  switch (clean) {
    case 'Powerplay Attacker':
      return 'border-amber-500/40 bg-amber-500/20 text-amber-200';
    case 'Anchor':
      return 'border-sky-500/40 bg-sky-500/20 text-sky-200';
    case 'Finisher':
      return 'border-rose-500/40 bg-rose-500/20 text-rose-200';
    case 'Wicketkeeper':
      return 'border-violet-500/40 bg-violet-500/20 text-violet-200';
    case 'Medium Pacer':
      return 'border-cyan-500/40 bg-cyan-500/20 text-cyan-200';
    case 'Fast Bowler':
      return 'border-red-500/40 bg-red-500/20 text-red-200';
    case 'Off Spinner':
      return 'border-teal-500/40 bg-teal-500/20 text-teal-200';
    case 'Leg Spinner':
      return 'border-indigo-500/40 bg-indigo-500/20 text-indigo-200';
    case 'All Rounder':
      return 'border-emerald-500/40 bg-emerald-500/20 text-emerald-200';
    default:
      return 'border-slate-600 bg-slate-800 text-slate-200';
  }
}
