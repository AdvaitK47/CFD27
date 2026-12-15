import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Cross,
  Crown,
  Flame,
  Play,
  Shield,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wand2,
} from 'lucide-react';
import { dayToDateString, formatDisplayDate, getRivalryIntensity } from '../db/database';
import {
  pickBestPlayingXI,
  sortPlayingXIByBattingOrder,
} from '../engine/battingOrder';
import {
  evaluateCaptainStatus,
  pickDefaultCaptain,
} from '../engine/captainEngine';
import { getLiveCapHolders } from '../engine/capsEngine';
import {
  computeTeamMatchProfile,
  getPitchForMatch,
  selectMatchXI,
} from '../engine/matchSimulator';
import { getBowlingType, isBowlingOption } from '../engine/squadBalance';
import { useGame } from '../store/GameContext';
import type { Player, TacticalMentality, Team } from '../types/game';
import { CapBadge } from './CapBadge';
import { DragDropPlayingXI } from './DragDropPlayingXI';
import { TeamLogo } from './TeamLogo';

const HeadToHeadRow: React.FC<{
  label: string;
  userVal: number;
  oppVal: number;
  max?: number;
}> = ({ label, userVal, oppVal, max = 100 }) => {
  const safeUser = Math.min(max, Math.max(0, Math.round(userVal)));
  const safeOpp = Math.min(max, Math.max(0, Math.round(oppVal)));
  const userPct = Math.min(100, Math.round((safeUser / max) * 100));
  const oppPct = Math.min(100, Math.round((safeOpp / max) * 100));
  return (
    <div className="space-y-1 text-[11px]">
      <div className="flex items-center justify-between font-mono-num">
        <span className="font-extrabold text-emerald-700">{safeUser}</span>
        <span className="font-sans text-[10px] font-bold tracking-wider text-slate-500 uppercase">
          {label}
        </span>
        <span className="font-extrabold text-sky-700">{safeOpp}</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="flex h-2 justify-end overflow-hidden rounded-l-full bg-slate-200">
          <div className="h-full bg-emerald-600" style={{ width: `${userPct}%` }} />
        </div>
        <div className="flex h-2 justify-start overflow-hidden rounded-r-full bg-slate-200">
          <div className="h-full bg-sky-600" style={{ width: `${oppPct}%` }} />
        </div>
      </div>
    </div>
  );
};

export const MatchDayScreen: React.FC = () => {
  const {
    activeMatchDayFixture,
    postMatchResult,
    teams,
    players,
    coaches,
    season,
    seasonPlayerStats,
    userTeam,
    savePlayingXI,
    setTeamCaptain,
    simulateActiveUserMatch,
    exitMatchDayToDashboard,
  } = useGame();

  const { orangeCapId, purpleCapId } = useMemo(
    () => getLiveCapHolders(seasonPlayerStats, season?.season_number ?? 1),
    [seasonPlayerStats, season?.season_number]
  );

  const fixture = activeMatchDayFixture;

  const homeTeam = useMemo(
    () => teams.find((t) => t.team_name === fixture?.home_team) ?? null,
    [teams, fixture]
  );
  const awayTeam = useMemo(
    () => teams.find((t) => t.team_name === fixture?.away_team) ?? null,
    [teams, fixture]
  );

  const pitch = useMemo(
    () => (homeTeam && fixture ? getPitchForMatch(homeTeam, fixture.match_id) : 'Balanced'),
    [homeTeam, fixture]
  );

  const userSquad = useMemo(
    () =>
      userTeam
        ? players
            .filter((p) => p.club === userTeam.team_name)
            .sort((a, b) => b.overall - a.overall)
        : [],
    [players, userTeam]
  );

  const [orderedXIIds, setOrderedXIIds] = useState<string[]>(() => {
    const initial = selectMatchXI(userSquad);
    return initial.map((p) => p.player_id);
  });
  const [mentality, setMentality] = useState<TacticalMentality>('Balanced');
  const [simulating, setSimulating] = useState(false);
  const [activeInningsTab, setActiveInningsTab] = useState<1 | 2>(1);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const postMatchScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!postMatchResult) return;
    postMatchScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    window.scrollTo(0, 0);
  }, [postMatchResult]);

  const leagueRankByTeam = useMemo(() => {
    const sorted = [...teams].sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      const nrrA =
        (a.overs_for > 0 ? a.runs_for / a.overs_for : 0) -
        (a.overs_against > 0 ? a.runs_against / a.overs_against : 0);
      const nrrB =
        (b.overs_for > 0 ? b.runs_for / b.overs_for : 0) -
        (b.overs_against > 0 ? b.runs_against / b.overs_against : 0);
      return nrrB - nrrA;
    });
    return new Map(sorted.map((t, i) => [t.team_name, i + 1]));
  }, [teams]);

  if (!fixture || !homeTeam || !awayTeam || !userTeam) return null;

  const isUserHome = homeTeam.team_id === userTeam.team_id;
  const oppTeam = isUserHome ? awayTeam : homeTeam;

  const xiPlayers: Player[] = orderedXIIds
    .map((id) => userSquad.find((p) => p.player_id === id))
    .filter((p): p is Player => Boolean(p));

  const xiIdSet = new Set(xiPlayers.map((p) => p.player_id));
  const benchPlayers = userSquad.filter((p) => !xiIdSet.has(p.player_id));

  const oppSquad = players.filter((p) => p.club === oppTeam.team_name);
  const oppXI = selectMatchXI(oppSquad);
  const userCoaches = coaches.filter((c) => c.team === userTeam.team_name);
  const oppCoaches = coaches.filter((c) => c.team === oppTeam.team_name);

  const xiFitPlayers = xiPlayers.filter((p) => p.injuredMatchesLeft === 0);
  const activeXIForCaptain = xiFitPlayers.length > 0 ? xiFitPlayers : xiPlayers;
  const regularCapId = userTeam.regular_captain_player_id || userTeam.captain_player_id;
  const matchCaptain =
    userTeam.captain_player_id === 'NONE'
      ? null
      : (regularCapId ? activeXIForCaptain.find((p) => p.player_id === regularCapId) : null) ??
        (userTeam.captain_player_id
          ? activeXIForCaptain.find((p) => p.player_id === userTeam.captain_player_id)
          : null) ??
        pickDefaultCaptain(activeXIForCaptain);
  const matchCaptainEval = evaluateCaptainStatus(matchCaptain, userSquad);
  const effectiveUserTeam: Team =
    matchCaptain && matchCaptain.player_id !== userTeam.captain_player_id
      ? { ...userTeam, captain_player_id: matchCaptain.player_id }
      : userTeam;

  const userProfile = computeTeamMatchProfile(
    effectiveUserTeam,
    xiPlayers,
    userCoaches,
    isUserHome,
    pitch,
    mentality,
    userSquad
  );
  const oppProfile = computeTeamMatchProfile(
    oppTeam,
    oppXI,
    oppCoaches,
    !isUserHome,
    pitch,
    'Balanced',
    oppSquad
  );

  // T20 XI Rules Check
  const osCount = xiPlayers.filter((p) => p.is_overseas).length;
  const wkCount = xiPlayers.filter((p) => p.role === 'Wicketkeeper').length;
  const injuredInXI = xiPlayers.filter((p) => p.injuredMatchesLeft > 0);
  const pureBowlersCount = xiPlayers.filter((p) => p.role === 'Bowler').length;
  const bowlingOptionsCount = xiPlayers.filter((p) => isBowlingOption(p)).length;
  const pacersCount = xiPlayers.filter((p) => getBowlingType(p) === 'PACE').length;
  const spinnersCount = xiPlayers.filter((p) => getBowlingType(p) === 'SPIN').length;
  const ruleViolations: string[] = [];
  if (xiPlayers.length !== 11) {
    ruleViolations.push(
      `Squad size invalid: ${xiPlayers.length}/11 selected (exactly 11 players required).`
    );
  }
  if (osCount > 4) {
    ruleViolations.push(
      `Overseas limit exceeded: ${osCount}/4 selected (maximum 4 allowed).`
    );
  }
  if (wkCount < 1) {
    ruleViolations.push(
      `Wicketkeeper required: 0 selected (at least 1 Wicketkeeper required).`
    );
  }
  if (injuredInXI.length > 0) {
    ruleViolations.push(
      `Injured player(s) in Playing XI: ${injuredInXI.map((p) => p.name).join(', ')}.`
    );
  }
  const rulesValid = ruleViolations.length === 0;

  const rivalryIntensity = getRivalryIntensity(homeTeam.team_name, awayTeam.team_name);
  const isRivalryClash = rivalryIntensity >= 75;

  const handleAutoOrder = () => {
    const ordered = sortPlayingXIByBattingOrder(xiPlayers);
    const nextIds = ordered.map((p) => p.player_id);
    setOrderedXIIds(nextIds);
    void savePlayingXI(nextIds);
  };

  const handleMatchDayCaptainChange = async (newCaptainId: string) => {
    await savePlayingXI(orderedXIIds);
    await setTeamCaptain(newCaptainId);
  };

  const handleSimulate = async () => {
    if (!rulesValid) {
      setShowRulesModal(true);
      return;
    }
    setSimulating(true);
    try {
      await simulateActiveUserMatch({
        orderedXIIds: xiPlayers.map((p) => p.player_id),
        mentality,
        pitchCondition: pitch,
      });
    } finally {
      setSimulating(false);
    }
  };

  const handleAutoFixXI = () => {
    const best = pickBestPlayingXI(userSquad);
    const nextIds = best.map((p) => p.player_id);
    setOrderedXIIds(nextIds);
    void savePlayingXI(nextIds);
    setShowRulesModal(false);
  };

  // ============================================================================
  // STAGE 2: FULL-SCREEN POST-MATCH CENTER
  // ============================================================================
  if (postMatchResult) {
    const sc = postMatchResult.scorecard;
    const activeInnings = activeInningsTab === 1 ? sc.innings1 : sc.innings2;
    const batters = activeInnings.all_batters ?? activeInnings.top_batters;
    const bowlers = activeInnings.all_bowlers ?? activeInnings.top_bowlers;

    return (
      <div
        key="post-match-center"
        className="fixed inset-0 z-50 flex flex-col bg-[#0B1324] text-white"
      >
        {/* Top Match Center Header */}
        <div className="shrink-0 border-b border-slate-800 bg-[#111827] px-4 py-3">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-bold tracking-wider text-emerald-400 uppercase">
                Post-Match Center • Day {fixture.day} • {sc.stage}
              </div>
              <h1 className="text-sm font-extrabold sm:text-base">{sc.venue}</h1>
            </div>
            <span className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-bold text-amber-300">
              Pitch: {sc.pitch ?? pitch}
            </span>
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          key="post-match-scroll"
          ref={postMatchScrollRef}
          className="flex-1 overflow-y-auto p-3 sm:p-5"
        >
          <div className="mx-auto max-w-6xl space-y-4">
            {/* Result Hero Banner */}
            <div
              className={`rounded-lg border p-4 shadow-lg sm:p-5 ${
                postMatchResult.userWon
                  ? 'border-emerald-500/50 bg-gradient-to-r from-emerald-950/90 via-slate-900 to-emerald-950/80'
                  : 'border-red-500/40 bg-gradient-to-r from-red-950/80 via-slate-900 to-slate-900'
              }`}
            >
              <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">
                {/* Innings 1 */}
                <div className="flex items-center gap-3">
                  <TeamLogo
                    shortCode={sc.innings1.short_code}
                    teamName={sc.innings1.team_name}
                    primaryColor={
                      teams.find((t) => t.team_name === sc.innings1.team_name)
                        ?.primary_color ?? '#1E293B'
                    }
                    secondaryColor={
                      teams.find((t) => t.team_name === sc.innings1.team_name)
                        ?.secondary_color ?? '#CBD5E1'
                    }
                    size="xl"
                    tone="dark"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-300">
                      {sc.innings1.team_name}
                    </div>
                    <div className="font-mono-num text-xl font-extrabold text-white">
                      {sc.innings1.runs}/{sc.innings1.wickets}{' '}
                      <span className="text-xs font-semibold text-slate-400">
                        ({sc.innings1.overs_display} ov)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Winner & MoM */}
                <div className="text-center">
                  <div className="inline-flex items-center gap-1.5 rounded bg-white/10 px-3 py-1 text-xs font-extrabold text-amber-300">
                    <Trophy className="h-4 w-4 text-amber-400" />
                    {sc.result_text}
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-200">
                    <Award className="h-4 w-4 text-emerald-400" />
                    <span>
                      Player of the Match: <strong>{sc.mom_name}</strong>{' '}
                      <span className="font-mono-num text-slate-400">
                        ({sc.mom_summary})
                      </span>
                    </span>
                  </div>
                </div>

                {/* Innings 2 */}
                <div className="flex items-center justify-start gap-3 md:justify-end">
                  <div className="text-left md:text-right">
                    <div className="text-xs font-bold text-slate-300">
                      {sc.innings2.team_name}
                    </div>
                    <div className="font-mono-num text-xl font-extrabold text-white">
                      {sc.innings2.runs}/{sc.innings2.wickets}{' '}
                      <span className="text-xs font-semibold text-slate-400">
                        ({sc.innings2.overs_display} ov)
                      </span>
                    </div>
                  </div>
                  <TeamLogo
                    shortCode={sc.innings2.short_code}
                    teamName={sc.innings2.team_name}
                    primaryColor={
                      teams.find((t) => t.team_name === sc.innings2.team_name)
                        ?.primary_color ?? '#1E293B'
                    }
                    secondaryColor={
                      teams.find((t) => t.team_name === sc.innings2.team_name)
                        ?.secondary_color ?? '#CBD5E1'
                    }
                    size="xl"
                    tone="dark"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left: Tabbed 1st & 2nd Innings Scorecards + Why Summary */}
              <div className="space-y-4 lg:col-span-8">
                {postMatchResult.youthBreakouts && postMatchResult.youthBreakouts.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-400/50 bg-emerald-950/75 px-3.5 py-2.5 text-xs text-emerald-100 shadow-sm">
                    <div className="flex items-center gap-2 font-extrabold uppercase">
                      <TrendingUp className="h-4 w-4 text-emerald-400" />
                      Mid-Season Youth Breakthrough
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {postMatchResult.youthBreakouts.map((y) => (
                        <span
                          key={y.player_id}
                          className="rounded border border-emerald-500/40 bg-emerald-900/60 px-2 py-0.5 font-bold text-white"
                        >
                          {y.name}:{' '}
                          <span className="font-mono-num text-emerald-300">
                            {y.oldOverall} → {y.nextOverall} OVR (+{y.ovrDelta})
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="overflow-hidden rounded-md border border-slate-300 bg-white text-slate-900 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      {[1, 2].map((num) => {
                        const inn = num === 1 ? sc.innings1 : sc.innings2;
                        const active = activeInningsTab === num;
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setActiveInningsTab(num as 1 | 2)}
                            className={`rounded px-3 py-1.5 text-xs font-extrabold transition ${
                              active
                                ? 'bg-[#0F172A] text-white'
                                : 'bg-white text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {num === 1 ? '1st' : '2nd'} Innings: {inn.short_code} ({inn.runs}/
                            {inn.wickets})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Batting Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-100 text-[10px] font-extrabold text-slate-500 uppercase">
                        <tr>
                          <th className="px-3 py-2">Batter</th>
                          <th className="px-2 py-2 text-right">R</th>
                          <th className="px-2 py-2 text-right">B</th>
                          <th className="px-2 py-2 text-right">4s</th>
                          <th className="px-2 py-2 text-right">6s</th>
                          <th className="px-3 py-2 text-right">SR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {batters.map((b) => {
                          const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                          return (
                            <tr key={b.player_id} className="hover:bg-slate-50">
                              <td className="px-3 py-2">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className="font-bold text-slate-900">{b.name}</span>
                                  {!b.out && (
                                    <span className="font-bold text-emerald-600">*</span>
                                  )}
                                  {b.player_id === orangeCapId && <CapBadge type="orange" compact />}
                                  {b.player_id === purpleCapId && <CapBadge type="purple" compact />}
                                  <span className="ml-1 text-[10px] text-slate-400">
                                    {b.out ? 'out' : 'not out'}
                                  </span>
                                </div>
                              </td>
                              <td className="px-2 py-2 text-right font-mono-num font-extrabold text-slate-900">
                                {b.runs}
                              </td>
                              <td className="px-2 py-2 text-right font-mono-num text-slate-600">
                                {b.balls}
                              </td>
                              <td className="px-2 py-2 text-right font-mono-num text-slate-600">
                                {b.fours}
                              </td>
                              <td className="px-2 py-2 text-right font-mono-num text-slate-600">
                                {b.sixes}
                              </td>
                              <td className="px-3 py-2 text-right font-mono-num font-semibold text-slate-700">
                                {sr}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Bowling Table */}
                  <div className="border-t border-slate-300 bg-slate-50 px-3 py-1.5 text-[10px] font-extrabold text-slate-500 uppercase">
                    Bowling Figures
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-100 text-[10px] font-extrabold text-slate-500 uppercase">
                        <tr>
                          <th className="px-3 py-2">Bowler</th>
                          <th className="px-2 py-2 text-right">O</th>
                          <th className="px-2 py-2 text-right">R</th>
                          <th className="px-2 py-2 text-right">W</th>
                          <th className="px-3 py-2 text-right">Econ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {bowlers.map((bw) => (
                          <tr key={bw.player_id} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-bold text-slate-900">
                              <div className="flex flex-wrap items-center gap-1">
                                <span>{bw.name}</span>
                                {bw.player_id === orangeCapId && <CapBadge type="orange" compact />}
                                {bw.player_id === purpleCapId && <CapBadge type="purple" compact />}
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-mono-num text-slate-600">
                              {bw.overs}
                            </td>
                            <td className="px-2 py-2 text-right font-mono-num text-slate-600">
                              {bw.runs}
                            </td>
                            <td className="px-2 py-2 text-right font-mono-num font-extrabold text-emerald-700">
                              {bw.wickets}
                            </td>
                            <td className="px-3 py-2 text-right font-mono-num font-semibold text-slate-700">
                              {bw.economy.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Why This Result Happened */}
                {sc.why_summary && sc.why_summary.length > 0 && (
                  <div className="rounded-md border border-slate-700 bg-[#1E293B] p-3.5 text-xs">
                    <div className="mb-2 flex items-center gap-1.5 font-extrabold tracking-wider text-sky-300 uppercase">
                      <Sparkles className="h-3.5 w-3.5" />
                      Why This Result Happened
                    </div>
                    <ul className="space-y-1 text-slate-200">
                      {sc.why_summary.map((line, i) => (
                        <li key={i}>• {line}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Right: Post-Match Club Impact Panel */}
              <div className="space-y-3 lg:col-span-4">
                <div className="rounded-md border border-slate-700 bg-[#1E293B] p-3.5">
                  <h2 className="border-b border-slate-700 pb-2 text-xs font-extrabold tracking-wider text-white uppercase">
                    Post-Match Club Impact
                  </h2>

                  {/* Board / Fan / Director Deltas */}
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded bg-slate-900 p-2">
                      <div className="text-[10px] text-slate-400">Fan Conf.</div>
                      <div
                        className={`mt-0.5 font-mono-num font-extrabold ${
                          postMatchResult.fanDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {postMatchResult.fanDelta >= 0 ? '+' : ''}
                        {postMatchResult.fanDelta}
                      </div>
                    </div>
                    <div className="rounded bg-slate-900 p-2">
                      <div className="text-[10px] text-slate-400">Board Trust</div>
                      <div
                        className={`mt-0.5 font-mono-num font-extrabold ${
                          postMatchResult.boardDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {postMatchResult.boardDelta >= 0 ? '+' : ''}
                        {postMatchResult.boardDelta}
                      </div>
                    </div>
                    <div className="rounded bg-slate-900 p-2">
                      <div className="text-[10px] text-slate-400">Director</div>
                      <div
                        className={`mt-0.5 font-mono-num font-extrabold ${
                          postMatchResult.directorDelta >= 0 ? 'text-amber-300' : 'text-red-400'
                        }`}
                      >
                        {postMatchResult.directorDelta >= 0 ? '+' : ''}
                        {postMatchResult.directorDelta}
                      </div>
                    </div>
                  </div>

                  {/* Injuries & Drama Triggers */}
                  {postMatchResult.newInjuries.length > 0 && (
                    <div className="mt-3 space-y-1 rounded border border-red-500/40 bg-red-950/50 p-2.5 text-xs text-red-200">
                      <div className="flex items-center gap-1 font-bold text-red-300">
                        <Cross className="h-3.5 w-3.5" /> New Injury Report
                      </div>
                      {postMatchResult.newInjuries.map((inj) => (
                        <div key={inj.player_id}>
                          • {inj.name}: {inj.injury_status}
                        </div>
                      ))}
                    </div>
                  )}

                  {postMatchResult.dramaTriggers.length > 0 && (
                    <div className="mt-3 space-y-1 rounded border border-amber-500/40 bg-amber-950/50 p-2.5 text-xs text-amber-200">
                      <div className="flex items-center gap-1 font-bold text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5" /> Transfer Request Submitted!
                      </div>
                      {postMatchResult.dramaTriggers.map((dr) => (
                        <div key={dr.player_id}>
                          • {dr.name} (Morale {dr.morale}, Fan {dr.fan_likeness}) — Check Inbox!
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Player Form & Morale Shifts */}
                  <div className="mt-3">
                    <div className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                      XI Form & Morale Shifts
                    </div>
                    <div className="max-h-60 divide-y divide-slate-800 overflow-y-auto rounded bg-slate-900/80 px-2.5 text-[11px]">
                      {postMatchResult.userPlayerUpdates.map((u) => (
                        <div
                          key={u.player_id}
                          className="flex items-center justify-between py-1.5"
                        >
                          <span className="truncate font-semibold text-slate-200">
                            {u.name}
                          </span>
                          <div className="flex shrink-0 items-center gap-2 font-mono-num">
                            <span
                              className={`inline-flex items-center gap-0.5 ${
                                u.formDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {u.formDelta >= 0 ? (
                                <TrendingUp className="h-3 w-3" />
                              ) : (
                                <TrendingDown className="h-3 w-3" />
                              )}
                              {u.formDelta >= 0 ? '+' : ''}
                              {u.formDelta.toFixed(2)}
                            </span>
                            <span
                              className={`rounded px-1 text-[10px] font-bold ${
                                u.moraleDelta >= 0
                                  ? 'bg-emerald-900/60 text-emerald-300'
                                  : 'bg-red-900/60 text-red-300'
                              }`}
                            >
                              M {u.moraleDelta >= 0 ? '+' : ''}
                              {u.moraleDelta}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Around the League Today */}
                {postMatchResult.aiResults.length > 0 && (
                  <div className="rounded-md border border-slate-700 bg-[#1E293B] p-3.5">
                    <div className="mb-2 text-[11px] font-extrabold tracking-wider text-slate-300 uppercase">
                      Around the League Today
                    </div>
                    <div className="space-y-1.5 text-[11px]">
                      {postMatchResult.aiResults.map((r) => (
                        <div
                          key={r.match_id}
                          className="rounded bg-slate-900 px-2.5 py-1.5 text-slate-200"
                        >
                          <div className="font-mono-num font-bold">
                            {r.home_short} {r.home_score} vs {r.away_short} {r.away_score}
                          </div>
                          <div className="text-[10px] text-emerald-400">
                            Winner: {r.winner}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Dock */}
        <div className="shrink-0 border-t border-slate-800 bg-[#111827] px-4 py-3">
          <div className="mx-auto flex max-w-6xl justify-end">
            <button
              type="button"
              onClick={exitMatchDayToDashboard}
              className="inline-flex items-center gap-2 rounded bg-[#16A34A] px-6 py-2.5 text-xs font-extrabold tracking-wide text-white uppercase shadow-sm hover:bg-emerald-500"
            >
              {fixture.match_id === 'PO-FIN'
                ? 'Season Champion & Awards >>'
                : 'Continue to Dashboard >>'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // STAGE 1: PRE-MATCH PLAYING XI & TACTICS SCREEN
  // ============================================================================
  const homeRank = leagueRankByTeam.get(homeTeam.team_name) ?? 1;
  const awayRank = leagueRankByTeam.get(awayTeam.team_name) ?? 2;

  return (
    <div
      key="pre-match-center"
      className="fixed inset-0 z-50 flex flex-col bg-[#0B1324] text-white"
    >
      {/* Matchup Header */}
      <div className="shrink-0 border-b border-slate-800 bg-[#111827] px-3 py-3 sm:px-5">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            {/* Home Crest */}
            <div className="flex items-center gap-2.5">
              <TeamLogo
                shortCode={homeTeam.short_code}
                teamName={homeTeam.team_name}
                primaryColor={homeTeam.primary_color}
                secondaryColor={homeTeam.secondary_color}
                size="lg"
                tone="dark"
              />
              <div>
                <div className="text-xs font-extrabold sm:text-sm">{homeTeam.team_name}</div>
                <div className="text-[10px] text-slate-400">
                  #{homeRank} • {homeTeam.wins}W-{homeTeam.losses}L
                </div>
              </div>
            </div>

            <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-extrabold text-amber-300">
              VS
            </span>

            {/* Away Crest */}
            <div className="flex items-center gap-2.5">
              <TeamLogo
                shortCode={awayTeam.short_code}
                teamName={awayTeam.team_name}
                primaryColor={awayTeam.primary_color}
                secondaryColor={awayTeam.secondary_color}
                size="lg"
                tone="dark"
              />
              <div>
                <div className="text-xs font-extrabold sm:text-sm">{awayTeam.team_name}</div>
                <div className="text-[10px] text-slate-400">
                  #{awayRank} • {awayTeam.wins}W-{awayTeam.losses}L
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {isRivalryClash && (
              <span className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 font-extrabold text-white uppercase">
                <Flame className="h-3.5 w-3.5" />
                Rivalry Clash ({rivalryIntensity})
              </span>
            )}
            <span className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 font-bold text-emerald-300">
              Pitch: {pitch}
            </span>
            <span className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-slate-300">
              {formatDisplayDate(dayToDateString(fixture.day, season?.season_number ?? 1))} •{' '}
              {homeTeam.home_ground}
            </span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 lg:grid-cols-12">
          {/* LEFT / CENTER (9 cols): Drag-and-Drop Bench & Playing XI Batting Order */}
          <div className="lg:col-span-9">
            <DragDropPlayingXI
              team={effectiveUserTeam}
              xiPlayers={xiPlayers}
              benchPlayers={benchPlayers}
              showBenchFilters={false}
              showJerseyOnRows={false}
              onChangeXI={(nextIds) => {
                setOrderedXIIds(nextIds);
                void savePlayingXI(nextIds);
              }}
              onAutoOrder={handleAutoOrder}
            />
          </div>

          {/* RIGHT-MOST: Rules, Mentality & Head-to-Head */}
          <div className="space-y-3 lg:col-span-3">
            {/* T20 XI Rules Check */}
            <div className="rounded-md border border-slate-700 bg-[#1E293B] p-3 text-xs">
              <div className="mb-2 font-extrabold tracking-wider text-slate-300 uppercase">
                T20 XI Rules Check
              </div>
              <div className="space-y-1.5 font-mono-num">
                <div className="flex items-center justify-between">
                  <span>Squad Size (11/11)</span>
                  <span
                    className={
                      xiPlayers.length === 11 ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'
                    }
                  >
                    {xiPlayers.length}/11
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Overseas (Max 4)</span>
                  <span
                    className={osCount <= 4 ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}
                  >
                    {osCount}/4
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Wicketkeeper (Min 1)</span>
                  <span
                    className={wkCount >= 1 ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}
                  >
                    {wkCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Pure Bowlers (Min 3)</span>
                  <span
                    className={
                      pureBowlersCount >= 3
                        ? 'font-bold text-emerald-400'
                        : 'font-bold text-red-400'
                    }
                  >
                    {pureBowlersCount}/3
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Bowling Options (Min 6)</span>
                  <span
                    className={
                      bowlingOptionsCount >= 6
                        ? 'font-bold text-emerald-400'
                        : bowlingOptionsCount === 5
                        ? 'font-bold text-amber-400'
                        : 'font-bold text-red-400'
                    }
                  >
                    {bowlingOptionsCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Pacers (Min 3) • Spinners (Min 2)</span>
                  <span
                    className={
                      pacersCount >= 3 && spinnersCount >= 2
                        ? 'font-bold text-emerald-400'
                        : 'font-bold text-amber-400'
                    }
                  >
                    {pacersCount}/3 • {spinnersCount}/2
                  </span>
                </div>
              </div>
            </div>

            {/* Tactical Mentality Toggle */}
            <div className="rounded-md border border-slate-700 bg-[#1E293B] p-3 text-xs">
              <div className="mb-2 flex items-center gap-1.5 font-extrabold tracking-wider text-slate-300 uppercase">
                <Shield className="h-3.5 w-3.5 text-sky-400" />
                Tactical Mentality
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['Aggressive', 'Balanced', 'Controlled'] as TacticalMentality[]).map(
                  (m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMentality(m)}
                      className={`rounded py-1.5 text-[11px] font-bold transition ${
                        mentality === m
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {m}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Team Captain (C) & Matchday Selector */}
            <div
              className={`rounded-md border p-3 text-xs ${
                (!matchCaptainEval.isLeader && matchCaptainEval.winChancePenaltyPct >= 30) ||
                matchCaptainEval.fanTier === 'backlash'
                  ? 'border-red-500/60 bg-red-950/35'
                  : matchCaptainEval.winChancePenaltyPct > 0 || matchCaptainEval.fanTier === 'mixed'
                  ? 'border-amber-500/60 bg-amber-950/30'
                  : 'border-slate-700 bg-[#1E293B]'
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-extrabold tracking-wider text-slate-200 uppercase">
                  <Crown className="h-3.5 w-3.5 text-amber-400" />
                  Captain (C)
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                    matchCaptainEval.isLeader
                      ? 'bg-emerald-600/80 text-white'
                      : matchCaptainEval.winChancePenaltyPct <= 5
                      ? 'bg-amber-600/90 text-white'
                      : 'bg-red-600 text-white'
                  }`}
                >
                  {matchCaptainEval.isLeader
                    ? 'Leader'
                    : matchCaptain
                    ? `${matchCaptain.attribute} (-${matchCaptainEval.winChancePenaltyPct}%)`
                    : 'Unassigned (-30%)'}
                </span>
              </div>
              <select
                value={matchCaptain?.player_id ?? ''}
                onChange={(e) => {
                  const id = e.target.value;
                  if (id) void handleMatchDayCaptainChange(id);
                }}
                aria-label="Select Match Day Captain"
                className="w-full rounded border border-slate-600 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white outline-none transition focus:border-amber-400"
              >
                {activeXIForCaptain.length === 0 ? (
                  <option value="">No XI players available</option>
                ) : (
                  [...activeXIForCaptain]
                    .sort((a, b) => {
                      const aL = a.attribute === 'Leader' ? 2 : a.attribute === 'Calm' || a.attribute === 'Big Ego' ? 1 : 0;
                      const bL = b.attribute === 'Leader' ? 2 : b.attribute === 'Calm' || b.attribute === 'Big Ego' ? 1 : 0;
                      if (bL !== aL) return bL - aL;
                      return b.overall - a.overall;
                    })
                    .map((p) => (
                      <option key={p.player_id} value={p.player_id}>
                        {p.name} ({p.overall}) • {p.attribute} • FL {p.fan_likeness}%
                      </option>
                    ))
                )}
              </select>
              <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                <span>Pick any fit XI starter right here</span>
                {matchCaptain && (
                  <span className="font-mono-num font-bold text-slate-300">
                    FL {matchCaptain.fan_likeness}%
                  </span>
                )}
              </div>
              {(!matchCaptainEval.isLeader || matchCaptainEval.fanTier !== 'positive') && (
                <div className="mt-2 space-y-1">
                  {matchCaptainEval.hints
                    .filter((h) => h.severity !== 'ok')
                    .map((h, i) => (
                      <div
                        key={i}
                        className={`rounded px-2 py-1 text-[10px] font-semibold leading-snug ${
                          h.severity === 'danger'
                            ? 'bg-red-950/80 text-red-200 border border-red-500/40'
                            : 'bg-amber-950/80 text-amber-200 border border-amber-500/40'
                        }`}
                      >
                        {h.text}
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Head-to-Head Comparison (Squad Balance box hidden per Fix 1) */}
            <div className="rounded-md border border-slate-300 bg-white p-3 text-slate-900 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase">
                <span className="text-emerald-700">{userTeam.short_code} (You)</span>
                <span className="text-slate-500">Head-to-Head</span>
                <span className="text-sky-700">{oppTeam.short_code}</span>
              </div>
              <HeadToHeadRow
                label="Batting"
                userVal={userProfile.batRating}
                oppVal={oppProfile.batRating}
              />
              <HeadToHeadRow
                label="Bowling"
                userVal={userProfile.bowlRating}
                oppVal={oppProfile.bowlRating}
              />
              <HeadToHeadRow
                label="Fielding"
                userVal={userProfile.fieldRating}
                oppVal={oppProfile.fieldRating}
              />
              <HeadToHeadRow
                label="Morale"
                userVal={userProfile.moraleAvg}
                oppVal={oppProfile.moraleAvg}
              />
              <HeadToHeadRow
                label="Form (×10)"
                userVal={Math.round(userProfile.formAvg * 10)}
                oppVal={Math.round(oppProfile.formAvg * 10)}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Match Kickoff Dock */}
      <div className="shrink-0 border-t border-slate-800 bg-[#111827] px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
              <CheckCircle2
                className={`h-4 w-4 ${rulesValid ? 'text-emerald-400' : 'text-amber-400'}`}
              />
              Playing XI ({xiPlayers.length}/11) • {mentality} mentality
            </span>
          </div>

          <button
            type="button"
            disabled={simulating}
            onClick={handleSimulate}
            className="inline-flex items-center gap-2 rounded bg-[#16A34A] px-6 py-2.5 text-xs font-extrabold tracking-wide text-white uppercase shadow-sm transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play className="h-4 w-4 fill-current" />
            {simulating ? 'Simulating Match...' : 'Simulate Match >>'}
          </button>
        </div>
      </div>

      {/* Centered Lineup Rules Violation Modal */}
      {showRulesModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-lg border border-red-500/50 bg-[#0F172A] text-white shadow-2xl">
            <div className="flex items-center gap-2.5 border-b border-red-500/30 bg-gradient-to-r from-red-950 via-amber-950/60 to-slate-900 px-4 py-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
              <h3 className="text-sm font-black tracking-wide text-amber-200 uppercase">
                Lineup Rules Violation
              </h3>
            </div>

            <div className="space-y-3 p-4 text-xs">
              <p className="text-slate-300">
                Your Playing XI cannot take the field until these league rules are resolved:
              </p>
              <ul className="space-y-1.5 rounded border border-red-500/30 bg-red-950/35 p-3 text-red-200">
                {ruleViolations.map((err, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
                    <span>{err}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-800 bg-slate-900/90 px-4 py-3">
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="rounded border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                Fix Lineup
              </button>
              <button
                type="button"
                onClick={handleAutoFixXI}
                className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-500"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Auto-Fix XI
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
