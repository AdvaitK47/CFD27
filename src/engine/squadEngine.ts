import { pickBestPlayingXI } from './battingOrder';
import type { Player, PlayerRole, Team } from '../types/game';

export type SquadFilterTab =
  | 'All'
  | 'Playing XI'
  | 'Batsmen'
  | 'Bowlers'
  | 'All-Rounders'
  | 'Wicketkeepers'
  | 'Youth (U23)';

export type SquadSortKey = 'Overall' | 'Form' | 'Salary' | 'Age' | 'Morale';

export const ROLE_STYLE: Record<
  PlayerRole,
  { short: string; dotClass: string; badgeClass: string; barClass: string }
> = {
  Batsman: {
    short: 'BAT',
    dotClass: 'bg-blue-600',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    barClass: 'bg-blue-600',
  },
  Bowler: {
    short: 'BOWL',
    dotClass: 'bg-red-600',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    barClass: 'bg-red-600',
  },
  'All-Rounder': {
    short: 'AR',
    dotClass: 'bg-orange-500',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    barClass: 'bg-orange-500',
  },
  Wicketkeeper: {
    short: 'WK',
    dotClass: 'bg-emerald-600',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    barClass: 'bg-emerald-600',
  },
};

export function findNearestAvailableJerseyNumber(
  preferred: number,
  takenNumbers: Set<number>
): number {
  const start = preferred >= 1 && preferred <= 99 ? preferred : 10;
  if (!takenNumbers.has(start)) return start;
  for (let offset = 1; offset <= 99; offset++) {
    const up = start + offset;
    if (up <= 99 && !takenNumbers.has(up)) return up;
    const down = start - offset;
    if (down >= 1 && !takenNumbers.has(down)) return down;
  }
  return 99;
}

export function getPlayerJerseyNumber(player: Player): number {
  const saved = Number(player.jersey_number);
  if (Number.isInteger(saved) && saved >= 1 && saved <= 99) {
    return saved;
  }
  const digits = Number.parseInt(player.player_id.replace(/\D+/g, ''), 10);
  if (Number.isNaN(digits)) return 18;
  return ((digits * 17) % 97) + 2;
}

export function getOvrTierClasses(ovr: number): string {
  if (ovr >= 85) return 'bg-emerald-600 text-white shadow-emerald-900/15';
  if (ovr >= 78) return 'bg-green-600 text-white shadow-green-900/15';
  if (ovr >= 70) return 'bg-amber-500 text-white shadow-amber-900/15';
  return 'bg-slate-500 text-white shadow-slate-900/15';
}

export function getFormPillClasses(form: number): string {
  if (form >= 8.0) return 'bg-amber-500 text-white';
  if (form >= 7.0) return 'bg-amber-400 text-slate-950';
  if (form >= 6.0) return 'bg-amber-100 text-amber-900 border border-amber-300';
  return 'bg-slate-100 text-slate-700 border border-slate-300';
}

/**
 * Selects a balanced default Playing XI (max 4 overseas, at least 1 WK) sorted in proper cricket batting order.
 */
export function selectDefaultPlayingXI(teamPlayers: Player[]): string[] {
  return pickBestPlayingXI(teamPlayers).map((p) => p.player_id);
}

export function initializePlayingXIForAllTeams(
  teams: Team[],
  players: Player[]
): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const t of teams) {
    const squad = players.filter((p) => p.club === t.team_name);
    map[t.team_id] = selectDefaultPlayingXI(squad);
  }
  return map;
}

export function filterAndSortSquad(
  squad: Player[],
  playingXIIds: string[],
  filter: SquadFilterTab,
  sortBy: SquadSortKey,
  search: string
): Player[] {
  const xiSet = new Set(playingXIIds);
  const q = search.trim().toLowerCase();

  const filtered = squad.filter((p) => {
    if (q) {
      const hay = `${p.name} ${p.nationality} ${p.sub_role} ${p.attribute} ${p.special_attribute}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    switch (filter) {
      case 'Playing XI':
        return xiSet.has(p.player_id);
      case 'Batsmen':
        return p.role === 'Batsman';
      case 'Bowlers':
        return p.role === 'Bowler';
      case 'All-Rounders':
        return p.role === 'All-Rounder';
      case 'Wicketkeepers':
        return p.role === 'Wicketkeeper';
      case 'Youth (U23)':
        return p.age <= 23;
      default:
        return true;
    }
  });

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'Form':
        return b.form - a.form || b.overall - a.overall;
      case 'Salary':
        return b.current_salary_cr - a.current_salary_cr || b.overall - a.overall;
      case 'Age':
        return a.age - b.age || b.overall - a.overall;
      case 'Morale':
        return b.morale - a.morale || b.overall - a.overall;
      case 'Overall':
      default:
        return b.overall - a.overall || b.form - a.form;
    }
  });
}

export function getSquadSummaryStats(squad: Player[]) {
  const counts: Record<PlayerRole, number> = {
    Batsman: 0,
    Bowler: 0,
    'All-Rounder': 0,
    Wicketkeeper: 0,
  };
  let overseas = 0;
  let injured = 0;
  let totalSalary = 0;
  let avgOvr = 0;

  for (const p of squad) {
    counts[p.role]++;
    if (p.is_overseas) overseas++;
    if (p.injury_status.toLowerCase() !== 'fit') injured++;
    totalSalary += p.current_salary_cr;
    avgOvr += p.overall;
  }

  return {
    counts,
    total: squad.length,
    overseas,
    injured,
    totalSalary: Number(totalSalary.toFixed(2)),
    avgOvr: squad.length > 0 ? Math.round(avgOvr / squad.length) : 0,
  };
}
