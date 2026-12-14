import type { SeasonPlayerStat } from '../types/game';

export interface OrangeCapEntry extends SeasonPlayerStat {
  strikeRate: number;
}

export interface PurpleCapEntry extends SeasonPlayerStat {
  economy: number;
}

export interface MVPEntry extends SeasonPlayerStat {
  mvpPoints: number;
}

/**
 * Orange Cap Leaderboard:
 * Ordered by total runs DESC, tiebroken by Strike Rate DESC, then fewer innings_bat ASC.
 */
export function getOrangeCapLeaderboard(
  stats: SeasonPlayerStat[],
  seasonNumber: number,
  limit = 10
): OrangeCapEntry[] {
  return stats
    .filter((s) => s.season_number === seasonNumber && s.runs > 0)
    .map((s) => ({
      ...s,
      strikeRate: s.balls_faced > 0 ? Number(((s.runs / s.balls_faced) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => {
      if (b.runs !== a.runs) return b.runs - a.runs;
      if (b.strikeRate !== a.strikeRate) return b.strikeRate - a.strikeRate;
      return a.innings_bat - b.innings_bat;
    })
    .slice(0, limit);
}

/**
 * Purple Cap Leaderboard:
 * Ordered by total wickets DESC, tiebroken by lower Economy ASC, then best_wickets DESC.
 */
export function getPurpleCapLeaderboard(
  stats: SeasonPlayerStat[],
  seasonNumber: number,
  limit = 10
): PurpleCapEntry[] {
  return stats
    .filter((s) => s.season_number === seasonNumber && s.wickets > 0)
    .map((s) => ({
      ...s,
      economy: s.overs_bowled > 0 ? Number((s.runs_conceded / s.overs_bowled).toFixed(2)) : 99.0,
    }))
    .sort((a, b) => {
      if (b.wickets !== a.wickets) return b.wickets - a.wickets;
      if (a.economy !== b.economy) return a.economy - b.economy;
      if (b.best_wickets !== a.best_wickets) return b.best_wickets - a.best_wickets;
      return a.best_runs_conceded - b.best_runs_conceded;
    })
    .slice(0, limit);
}

/**
 * Player of the Tournament / MVP Formula:
 * Weighted T20 impact across runs, boundaries, wickets, and economy discipline.
 */
export function getTournamentMVPLeader(
  stats: SeasonPlayerStat[],
  seasonNumber: number
): MVPEntry | null {
  const candidates = stats
    .filter((s) => s.season_number === seasonNumber && s.matches > 0)
    .map((s) => {
      const econBonus =
        s.overs_bowled >= 10 && s.runs_conceded / s.overs_bowled <= 7.5
          ? 24
          : s.overs_bowled >= 10 && s.runs_conceded / s.overs_bowled <= 8.2
          ? 12
          : 0;
      const srBonus =
        s.balls_faced >= 60 && (s.runs / s.balls_faced) * 100 >= 145
          ? 20
          : s.balls_faced >= 60 && (s.runs / s.balls_faced) * 100 >= 132
          ? 10
          : 0;
      const mvpPoints = Math.round(
        s.runs * 1 +
          s.fours * 1.5 +
          s.sixes * 3.5 +
          s.wickets * 22 +
          s.best_wickets * 4 +
          econBonus +
          srBonus
      );
      return { ...s, mvpPoints };
    })
    .sort((a, b) => b.mvpPoints - a.mvpPoints || b.runs - a.runs || b.wickets - a.wickets);

  return candidates[0] ?? null;
}

export function getLiveCapHolders(
  stats: SeasonPlayerStat[],
  seasonNumber: number
): {
  orangeCapId: string | null;
  orangeCapHolder: OrangeCapEntry | null;
  purpleCapId: string | null;
  purpleCapHolder: PurpleCapEntry | null;
} {
  const orange = getOrangeCapLeaderboard(stats, seasonNumber, 1)[0] ?? null;
  const purple = getPurpleCapLeaderboard(stats, seasonNumber, 1)[0] ?? null;
  return {
    orangeCapId: orange?.player_id ?? null,
    orangeCapHolder: orange,
    purpleCapId: purple?.player_id ?? null,
    purpleCapHolder: purple,
  };
}
