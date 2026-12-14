import React, { useEffect, useMemo, useState } from 'react';
import { Award, CalendarDays, CheckCircle2, Eye, Flame, Trophy } from 'lucide-react';
import { dayToDateString, formatDisplayDate } from '../db/database';
import { getOrangeCapLeaderboard, getPurpleCapLeaderboard } from '../engine/capsEngine';
import { useGame } from '../store/GameContext';
import type { Fixture } from '../types/game';
import { CapBadge } from './CapBadge';
import { MatchScorecardModal } from './MatchScorecardModal';
import { TeamLogo } from './TeamLogo';

interface FixturesScreenProps {
  initialTab?: 'table' | 'fixtures' | 'stats';
}

export const FixturesScreen: React.FC<FixturesScreenProps> = ({ initialTab = 'table' }) => {
  const { teams, fixtures, userTeam, season, seasonPlayerStats, seasonHistory } = useGame();
  const [viewMode, setViewMode] = useState<'table' | 'fixtures' | 'stats'>(initialTab);
  const [filterMode, setFilterMode] = useState<'all' | 'mine' | 'playoffs'>('all');
  const [selectedFixture, setSelectedFixture] = useState<Fixture | null>(null);

  useEffect(() => {
    setViewMode(initialTab);
  }, [initialTab]);

  const currentSeasonNumber = season?.season_number ?? 1;
  const orangeCapTop10 = useMemo(
    () => getOrangeCapLeaderboard(seasonPlayerStats, currentSeasonNumber, 10),
    [seasonPlayerStats, currentSeasonNumber]
  );
  const purpleCapTop10 = useMemo(
    () => getPurpleCapLeaderboard(seasonPlayerStats, currentSeasonNumber, 10),
    [seasonPlayerStats, currentSeasonNumber]
  );

  const standings = useMemo(() => {
    return [...teams]
      .map((t) => {
        const played = t.wins + t.losses;
        const rrFor = t.overs_for > 0 ? t.runs_for / t.overs_for : 0;
        const rrAgainst = t.overs_against > 0 ? t.runs_against / t.overs_against : 0;
        const nrr = played > 0 ? rrFor - rrAgainst : 0;
        return { ...t, played, nrr };
      })
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        return b.nrr - a.nrr;
      });
  }, [teams]);

  const filteredFixtures = useMemo(() => {
    return fixtures.filter((f) => {
      if (filterMode === 'mine' && userTeam) {
        return f.home_team === userTeam.team_name || f.away_team === userTeam.team_name;
      }
      if (filterMode === 'playoffs') {
        return f.stage !== 'League';
      }
      return true;
    });
  }, [fixtures, filterMode, userTeam]);

  const teamByName = useMemo(
    () => new Map(teams.map((t) => [t.team_name, t])),
    [teams]
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#F1F5F9]">
      {/* Header Toolbar */}
      <div className="border-b border-slate-200 bg-white px-3 py-2.5 shadow-2xs sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold transition ${
                viewMode === 'table'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              Points Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('fixtures')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold transition ${
                viewMode === 'fixtures'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5 text-emerald-400" />
              Schedule & Results ({fixtures.filter((f) => f.played).length}/{fixtures.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('stats')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold transition ${
                viewMode === 'stats'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              Stats / Caps
            </button>
          </div>

          {viewMode === 'fixtures' && (
            <div className="flex items-center gap-1">
              {(['all', 'mine', 'playoffs'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setFilterMode(m)}
                  className={`rounded px-2.5 py-1 text-[11px] font-bold uppercase ${
                    filterMode === m
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {m === 'all' ? 'All' : m === 'mine' ? userTeam?.short_code ?? 'My Club' : 'Playoffs'}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Scroll Area */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4">
        {viewMode === 'table' ? (
          <div className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold tracking-wider text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Franchise</th>
                    <th className="px-2.5 py-2.5 text-center">P</th>
                    <th className="px-2.5 py-2.5 text-center">W</th>
                    <th className="px-2.5 py-2.5 text-center">L</th>
                    <th className="px-2.5 py-2.5 text-center">Pts</th>
                    <th className="px-3 py-2.5 text-right">NRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {standings.map((t, idx) => {
                    const isUser = t.team_id === userTeam?.team_id;
                    const isPlayoffZone = idx < 4;
                    return (
                      <tr
                        key={t.team_id}
                        className={`${
                          isUser ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                        } ${idx === 3 ? 'border-b-2 border-emerald-500' : ''}`}
                      >
                        <td className="px-3 py-2.5 font-mono-num font-bold text-slate-700">
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded-xs text-[11px] ${
                              isPlayoffZone
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {idx + 1}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <TeamLogo
                              shortCode={t.short_code}
                              teamName={t.team_name}
                              primaryColor={t.primary_color}
                              secondaryColor={t.secondary_color}
                              size="xs"
                              tone="light"
                            />
                            <span className="font-bold text-slate-900">
                              {t.team_name}
                            </span>
                            {isUser && (
                              <span className="rounded bg-emerald-600 px-1.5 py-0.2 text-[9px] font-bold text-white uppercase">
                                You
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num font-semibold text-slate-700">
                          {t.played}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num font-bold text-emerald-700">
                          {t.wins}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num font-semibold text-red-600">
                          {t.losses}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num text-sm font-extrabold text-slate-900">
                          {t.points}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-mono-num font-bold ${
                            t.nrr >= 0 ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {t.nrr >= 0 ? `+${t.nrr.toFixed(3)}` : t.nrr.toFixed(3)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px] text-slate-500">
              Top 4 teams qualify for Playoffs (Qualifier 1, Eliminator, Qualifier 2, Final).
            </div>
          </div>
        ) : viewMode === 'fixtures' ? (
          <div className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-xs divide-y divide-slate-200">
            {filteredFixtures.map((fx) => {
              const home = teamByName.get(fx.home_team);
              const away = teamByName.get(fx.away_team);
              const isUserMatch =
                userTeam &&
                (fx.home_team === userTeam.team_name ||
                  fx.away_team === userTeam.team_name);
              const isToday = season?.current_day === fx.day;

              return (
                <div
                  key={fx.match_id}
                  onClick={() => fx.played && setSelectedFixture(fx)}
                  className={`flex flex-col justify-between gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center ${
                    fx.played ? 'cursor-pointer hover:bg-slate-50' : ''
                  } ${isUserMatch ? 'bg-blue-50/40' : ''}`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-20 shrink-0 text-[10px]">
                      <div className="font-mono-num font-bold text-slate-800">
                        Day {fx.day}
                        {isToday && (
                          <span className="ml-1 rounded bg-emerald-600 px-1 text-[8px] text-white">
                            NOW
                          </span>
                        )}
                      </div>
                      <div className="text-slate-400">
                        {formatDisplayDate(dayToDateString(fx.day, season?.season_number ?? 1))}
                      </div>
                      <div className="font-bold text-slate-600 uppercase">{fx.stage}</div>
                    </div>

                    <div className="space-y-1 text-xs">
                      <div className="flex items-center gap-2">
                        <TeamLogo
                          shortCode={home?.short_code ?? fx.home_team.slice(0, 2)}
                          teamName={fx.home_team}
                          primaryColor={home?.primary_color ?? '#64748B'}
                          secondaryColor={home?.secondary_color ?? '#E2E8F0'}
                          size="xs"
                          tone="light"
                        />
                        <span
                          className={`font-bold ${
                            fx.winner === fx.home_team ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {fx.home_team}
                        </span>
                        {fx.played && (
                          <span className="font-mono-num text-[11px] font-bold text-slate-700">
                            {fx.home_score}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <TeamLogo
                          shortCode={away?.short_code ?? fx.away_team.slice(0, 2)}
                          teamName={fx.away_team}
                          primaryColor={away?.primary_color ?? '#64748B'}
                          secondaryColor={away?.secondary_color ?? '#E2E8F0'}
                          size="xs"
                          tone="light"
                        />
                        <span
                          className={`font-bold ${
                            fx.winner === fx.away_team ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {fx.away_team}
                        </span>
                        {fx.played && (
                          <span className="font-mono-num text-[11px] font-bold text-slate-700">
                            {fx.away_score}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    {fx.played ? (
                      <>
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          {fx.winner} won
                        </span>
                        <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700">
                          <Eye className="h-3 w-3" />
                          Scorecard
                        </span>
                      </>
                    ) : (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 uppercase">
                        Scheduled
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Side-by-Side Orange Cap & Purple Cap Leaderboards */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* ORANGE CAP TOP 10 */}
              <div className="overflow-hidden rounded-md border border-orange-300 bg-white shadow-xs">
                <div className="flex items-center justify-between bg-gradient-to-r from-orange-600 to-amber-500 px-3.5 py-2.5 text-white">
                  <div className="flex items-center gap-2 text-xs font-black tracking-wider uppercase">
                    <Flame className="h-4 w-4" />
                    Orange Cap — Top Run Scorers (Season {currentSeasonNumber})
                  </div>
                </div>

                {orangeCapTop10.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No league or playoff matches completed yet this season. Advance to Match Day!
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-orange-50/70 text-[10px] font-extrabold text-slate-600 uppercase">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-2.5 py-2">Player</th>
                          <th className="px-2.5 py-2">Team</th>
                          <th className="px-2 py-2 text-center">M</th>
                          <th className="px-2 py-2 text-right">Runs</th>
                          <th className="px-2 py-2 text-right">SR</th>
                          <th className="px-2 py-2 text-right">4s</th>
                          <th className="px-3 py-2 text-right">6s</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {orangeCapTop10.map((row, idx) => {
                          const team = teamByName.get(row.club);
                          return (
                            <tr
                              key={row.player_id}
                              className={idx === 0 ? 'bg-orange-50/80 font-semibold' : 'hover:bg-slate-50'}
                            >
                              <td className="px-3 py-2 font-mono-num font-bold text-slate-700">
                                {idx + 1}
                              </td>
                              <td className="px-2.5 py-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-900">
                                    {row.player_name}
                                  </span>
                                  {idx === 0 && <CapBadge type="orange" compact />}
                                </div>
                              </td>
                              <td className="px-2.5 py-2">
                                <div className="flex items-center gap-1.5">
                                  <TeamLogo
                                    shortCode={row.short_code}
                                    teamName={row.club}
                                    primaryColor={team?.primary_color}
                                    secondaryColor={team?.secondary_color}
                                    size="xs"
                                    tone="light"
                                  />
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    {row.club}
                                  </span>
                                </div>
                              </td>
                              <td className="px-2 py-2 text-center font-mono-num text-slate-600">
                                {row.matches}
                              </td>
                              <td className="px-2 py-2 text-right font-mono-num font-black text-orange-600">
                                {row.runs}
                              </td>
                              <td className="px-2 py-2 text-right font-mono-num text-slate-700">
                                {row.strikeRate.toFixed(1)}
                              </td>
                              <td className="px-2 py-2 text-right font-mono-num text-slate-600">
                                {row.fours}
                              </td>
                              <td className="px-3 py-2 text-right font-mono-num text-slate-600">
                                {row.sixes}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* PURPLE CAP TOP 10 */}
              <div className="overflow-hidden rounded-md border border-purple-300 bg-white shadow-xs">
                <div className="flex items-center justify-between bg-gradient-to-r from-purple-700 to-fuchsia-700 px-3.5 py-2.5 text-white">
                  <div className="flex items-center gap-2 text-xs font-black tracking-wider uppercase">
                    <Flame className="h-4 w-4" />
                    Purple Cap — Top Wicket Takers (Season {currentSeasonNumber})
                  </div>
                </div>

                {purpleCapTop10.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No league or playoff matches completed yet this season. Advance to Match Day!
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-purple-50/70 text-[10px] font-extrabold text-slate-600 uppercase">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-2.5 py-2">Player</th>
                          <th className="px-2.5 py-2">Team</th>
                          <th className="px-2 py-2 text-center">M</th>
                          <th className="px-2 py-2 text-right">Wkts</th>
                          <th className="px-2 py-2 text-right">Econ</th>
                          <th className="px-3 py-2 text-right">Best</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {purpleCapTop10.map((row, idx) => {
                          const team = teamByName.get(row.club);
                          return (
                            <tr
                              key={row.player_id}
                              className={idx === 0 ? 'bg-purple-50/80 font-semibold' : 'hover:bg-slate-50'}
                            >
                              <td className="px-3 py-2 font-mono-num font-bold text-slate-700">
                                {idx + 1}
                              </td>
                              <td className="px-2.5 py-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-900">
                                    {row.player_name}
                                  </span>
                                  {idx === 0 && <CapBadge type="purple" compact />}
                                </div>
                              </td>
                              <td className="px-2.5 py-2">
                                <div className="flex items-center gap-1.5">
                                  <TeamLogo
                                    shortCode={row.short_code}
                                    teamName={row.club}
                                    primaryColor={team?.primary_color}
                                    secondaryColor={team?.secondary_color}
                                    size="xs"
                                    tone="light"
                                  />
                                  <span className="text-[11px] font-semibold text-slate-700">
                                    {row.club}
                                  </span>
                                </div>
                              </td>
                              <td className="px-2 py-2 text-center font-mono-num text-slate-600">
                                {row.matches}
                              </td>
                              <td className="px-2 py-2 text-right font-mono-num font-black text-purple-700">
                                {row.wickets}
                              </td>
                              <td className="px-2 py-2 text-right font-mono-num text-slate-700">
                                {row.economy.toFixed(2)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono-num text-slate-700">
                                {row.best_wickets}/{row.best_runs_conceded}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* HALL OF FAME / PAST SEASONS ARCHIVE */}
            <div className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-xs">
              <div className="flex items-center gap-2 border-b border-slate-200 bg-[#0F172A] px-3.5 py-2.5 text-xs font-extrabold tracking-wider text-white uppercase">
                <Award className="h-4 w-4 text-amber-400" />
                Hall of Fame — Past IPL Seasons
              </div>
              {seasonHistory.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-500">
                  No completed IPL Finals archived yet. Complete Season {currentSeasonNumber} to enshrine the Champions, Orange Cap, Purple Cap &amp; MVP!
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold text-slate-500 uppercase">
                      <tr>
                        <th className="px-3 py-2">Season</th>
                        <th className="px-3 py-2">Champions</th>
                        <th className="px-3 py-2">Runners-Up</th>
                        <th className="px-3 py-2">Final Result</th>
                        <th className="px-3 py-2">Orange Cap</th>
                        <th className="px-3 py-2">Purple Cap</th>
                        <th className="px-3 py-2">MVP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {seasonHistory.map((h) => {
                        const champ = teamByName.get(h.champion_team);
                        const runner = teamByName.get(h.runner_up_team);
                        return (
                          <tr key={h.season_number} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5 font-mono-num font-black text-slate-900">
                              S{h.season_number}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-1.5 font-extrabold text-emerald-700">
                                <TeamLogo
                                  shortCode={h.champion_code}
                                  teamName={h.champion_team}
                                  primaryColor={champ?.primary_color}
                                  secondaryColor={champ?.secondary_color}
                                  size="xs"
                                  tone="light"
                                />
                                <span>{h.champion_team}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                                <TeamLogo
                                  shortCode={h.runner_up_code}
                                  teamName={h.runner_up_team}
                                  primaryColor={runner?.primary_color}
                                  secondaryColor={runner?.secondary_color}
                                  size="xs"
                                  tone="light"
                                />
                                <span>{h.runner_up_team}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-[11px] text-slate-600">
                              <div className="font-semibold text-slate-800">{h.final_margin}</div>
                              <div className="text-[10px] text-slate-400">{h.final_scoreline}</div>
                            </td>
                            <td className="px-3 py-2.5 text-[11px]">
                              <div className="font-bold text-orange-700">{h.orange_cap_player}</div>
                              <div className="text-[10px] text-slate-500">
                                {h.orange_cap_code} • {h.orange_cap_runs} runs
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-[11px]">
                              <div className="font-bold text-purple-700">{h.purple_cap_player}</div>
                              <div className="text-[10px] text-slate-500">
                                {h.purple_cap_code} • {h.purple_cap_wickets} wkts
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-[11px]">
                              <div className="font-bold text-amber-700">{h.mvp_player}</div>
                              <div className="text-[10px] text-slate-500">{h.mvp_team}</div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {selectedFixture && (
        <MatchScorecardModal
          fixture={selectedFixture}
          onClose={() => setSelectedFixture(null)}
        />
      )}
    </div>
  );
};
