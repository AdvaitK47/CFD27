import React, { useMemo } from 'react';
import {
  Building2,
  CalendarDays,
  ChevronRight,
  Clock,
  Coins,
  Flame,
  GraduationCap,
  Heart,
  HeartPulse,
  Landmark,
  Megaphone,
  Shield,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  dayToDateString,
  formatDisplayDate,
  getCalendarAnchors,
} from '../db/database';
import { getLiveCapHolders } from '../engine/capsEngine';
import { getRemainingStaffBudget } from '../engine/financeEngine';
import { useGame } from '../store/GameContext';
import type { NavTab } from '../types/game';
import { getTutorialVisibility } from '../utils/tutorialState';
import { TeamLogo } from './TeamLogo';

interface HomeDashboardProps {
  onNavigate: (tab: NavTab | 'fixtures', subTab?: 'table' | 'fixtures' | 'stats') => void;
}

function getRatingBoxClass(val: number): string {
  if (val >= 80) return 'bg-emerald-600 text-white';
  if (val >= 60) return 'bg-amber-500 text-white';
  return 'bg-red-600 text-white';
}

function getSupporterStatusText(val: number): string {
  if (val >= 85) return 'Supporter Approval: Very High';
  if (val >= 70) return 'Supporter Approval: Strong';
  if (val >= 50) return 'Supporter Approval: Steady';
  return 'Supporter Approval: Restless';
}

function getBoardStatusText(val: number): string {
  if (val >= 85) return 'Board Trust: Very High';
  if (val >= 70) return 'Board Trust: Solid';
  if (val >= 50) return 'Board Trust: Watchful';
  return 'Board Trust: Under Pressure';
}

function getRatingBarClass(val: number): string {
  if (val >= 80) return 'bg-emerald-600';
  if (val >= 60) return 'bg-amber-500';
  return 'bg-red-600';
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({ onNavigate }) => {
  const {
    teams,
    activeTeam,
    activeSquad,
    activeCoaches,
    fixtures,
    season,
    seasonPlayerStats,
    tutorialStep,
  } = useGame();
  const tutVis = getTutorialVisibility(tutorialStep);

  const liveCaps = useMemo(
    () => getLiveCapHolders(seasonPlayerStats, season?.season_number ?? 1),
    [seasonPlayerStats, season?.season_number]
  );

  const teamByName = useMemo(
    () => new Map(teams.map((t) => [t.team_name, t])),
    [teams]
  );

  const nextMatch = useMemo(() => {
    if (!activeTeam) return null;
    return (
      fixtures.find(
        (f) =>
          !f.played &&
          !f.home_team.startsWith('TBD') &&
          (f.home_team === activeTeam.team_name ||
            f.away_team === activeTeam.team_name)
      ) ?? null
    );
  }, [fixtures, activeTeam]);

  const clubFixturesPreview = useMemo(() => {
    if (!activeTeam) return [];
    const mine = fixtures.filter(
      (f) =>
        f.home_team === activeTeam.team_name || f.away_team === activeTeam.team_name
    );
    const unplayedIdx = mine.findIndex((f) => !f.played);
    const start = Math.max(0, unplayedIdx === -1 ? mine.length - 5 : unplayedIdx - 1);
    return mine.slice(start, start + 5);
  }, [fixtures, activeTeam]);

  const miniStandings = useMemo(() => {
    return [...teams]
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        const nrrA =
          (a.overs_for > 0 ? a.runs_for / a.overs_for : 0) -
          (a.overs_against > 0 ? a.runs_against / a.overs_against : 0);
        const nrrB =
          (b.overs_for > 0 ? b.runs_for / b.overs_for : 0) -
          (b.overs_against > 0 ? b.runs_against / b.overs_against : 0);
        return nrrB - nrrA;
      })
      .slice(0, 7);
  }, [teams]);

  if (!activeTeam || !season) return null;

  const remainingStaffBudget = getRemainingStaffBudget(activeTeam, activeCoaches);
  const financialHealth =
    activeTeam.club_wealth_cr >= 22
      ? 'Elite'
      : activeTeam.club_wealth_cr >= 12
      ? 'Good'
      : 'Tight';

  const avgStaffQuality =
    activeCoaches.length > 0
      ? Math.round(
          (activeCoaches.reduce((s, c) => s + c.quality_num, 0) / activeCoaches.length) *
            18 +
            6
        )
      : 68;
  const staffMoraleLabel =
    avgStaffQuality >= 82 ? 'High' : avgStaffQuality >= 70 ? 'Good' : 'Low';

  const avgSquadMorale =
    activeSquad.length > 0
      ? Math.round(
          activeSquad.reduce((s, p) => s + p.morale, 0) / activeSquad.length
        )
      : 75;
  const squadOvr =
    activeSquad.length > 0
      ? Math.round(
          activeSquad.slice(0, 11).reduce((s, p) => s + p.overall, 0) /
            Math.min(11, activeSquad.length)
        )
      : 78;
  const squadDynamicLabel =
    avgSquadMorale >= 75
      ? 'Supportive'
      : avgSquadMorale >= 58
      ? 'Steady'
      : 'Restless';

  const academyScore = 40 + activeTeam.youth_academy_lvl * 10;
  const academyLabel =
    activeTeam.youth_academy_lvl >= 5
      ? 'Top'
      : activeTeam.youth_academy_lvl >= 4
      ? 'Strong'
      : 'Developing';

  const nextHome = nextMatch ? teamByName.get(nextMatch.home_team) : null;
  const nextAway = nextMatch ? teamByName.get(nextMatch.away_team) : null;

  const anchors = getCalendarAnchors(season.season_number);
  const isOffSeason = season.current_day < anchors.SEASON_START_DAY;
  const offSeasonBannerText =
    season.current_day < anchors.RETENTION_DAY
      ? `Pre-Auction Trade Window (${anchors.RETENTION_DAY - season.current_day}d to Retention Deadline Nov 17)`
      : season.current_day === anchors.RETENTION_DAY && !season.retention_submitted
      ? 'Retention Deadline Day (Nov 17) — Submit Final Retentions'
      : season.current_day < anchors.AUCTION_DAY
      ? `Countdown to Auction Day (${anchors.AUCTION_DAY - season.current_day}d to Dec 16)`
      : season.current_day === anchors.AUCTION_DAY && !season.auction_completed
      ? 'Player Auction Day (Dec 16) — Quick-Fill Ready'
      : season.current_day <= anchors.POST_TRADE_END_DAY
      ? `Post-Auction Trade Window (${anchors.POST_TRADE_END_DAY - season.current_day + 1}d left until Feb 10)`
      : `Pre-Season Training Camp (${anchors.SEASON_START_DAY - season.current_day}d to Season Opener)`;

  if (!tutVis.showHomeCards) {
    return (
      <div className="flex flex-1 items-center justify-center overflow-y-auto bg-[#0B1324] p-4">
        <div className="w-full max-w-lg rounded-xl border border-slate-700/80 bg-[#111827]/90 p-6 text-center text-white shadow-xl">
          <div className="mx-auto flex w-fit items-center justify-center">
            <TeamLogo
              shortCode={activeTeam.short_code}
              teamName={activeTeam.team_name}
              primaryColor={activeTeam.primary_color}
              secondaryColor={activeTeam.secondary_color}
              size="xl"
              tone="dark"
            />
          </div>
          <div className="mt-3 text-[11px] font-black tracking-widest text-emerald-400 uppercase">
            Welcome to CFD27
          </div>
          <h2 className="mt-1 text-xl font-black tracking-tight text-white">
            {activeTeam.team_name} Boardroom
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Follow the guided tour banner above to inspect your Inbox, Squad, Staff &amp; Facilities
            before your full Club Dashboard unlocks.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#0B1324] p-2.5 sm:p-3.5">
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-3 lg:grid-cols-12">
        {/* LEFT / CENTER MAIN GAME CARDS */}
        <div className="space-y-3 lg:col-span-8">
          {/* 1. NEXT MATCH / OFF-SEASON WINDOW CARD */}
          <button
            type="button"
            onClick={() => {
              if (isOffSeason) {
                if (tutVis.visibleTabs.includes('transfers')) onNavigate('transfers');
              } else {
                onNavigate('fixtures');
              }
            }}
            className="w-full overflow-hidden rounded-md border border-slate-300 bg-white text-left shadow-sm transition hover:border-emerald-500"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2">
              <span className="text-xs font-extrabold tracking-wider text-slate-800 uppercase">
                {isOffSeason ? `NEXT MILESTONE • ${season.phase}` : 'NEXT MATCH'}
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </div>

            {nextMatch && nextHome && nextAway ? (
              <div className="px-4 py-3.5">
                {isOffSeason && (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-sky-900">
                      <Clock className="h-3.5 w-3.5 text-sky-600" />
                      {offSeasonBannerText}
                    </span>
                    <span className="font-mono-num text-[11px] font-bold text-sky-700">
                      Opener: {formatDisplayDate(dayToDateString(nextMatch.day, season.season_number))}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3">
                  {/* Home Club */}
                  <div className="flex flex-1 flex-col items-center text-center">
                    <TeamLogo
                      shortCode={nextHome.short_code}
                      teamName={nextHome.team_name}
                      primaryColor={nextHome.primary_color}
                      secondaryColor={nextHome.secondary_color}
                      size="xl"
                      tone="light"
                    />
                    <div className="mt-1.5 text-xs font-extrabold text-slate-900 sm:text-sm">
                      {nextHome.team_name}
                    </div>
                  </div>

                  {/* Center Match Details */}
                  <div className="flex flex-col items-center text-center">
                    <div className="text-[11px] font-bold text-slate-700">
                      {formatDisplayDate(dayToDateString(nextMatch.day, season.season_number), true)}
                    </div>
                    <div className="my-1 text-base font-extrabold tracking-widest text-slate-900">
                      VS
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {nextHome.home_ground}
                    </div>
                    <span className="mt-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 uppercase">
                      {nextMatch.stage} • Day {nextMatch.day}
                    </span>
                  </div>

                  {/* Away Club */}
                  <div className="flex flex-1 flex-col items-center text-center">
                    <TeamLogo
                      shortCode={nextAway.short_code}
                      teamName={nextAway.team_name}
                      primaryColor={nextAway.primary_color}
                      secondaryColor={nextAway.secondary_color}
                      size="xl"
                      tone="light"
                    />
                    <div className="mt-1.5 text-xs font-extrabold text-slate-900 sm:text-sm">
                      {nextAway.team_name}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-5 text-center text-xs font-semibold text-slate-600">
                Season Complete! Review final League Table and Fixtures.
              </div>
            )}
          </button>

          {/* LIVE ORANGE & PURPLE CAP RACE (Visible Once League Matches Start) */}
          {(liveCaps.orangeCapHolder || liveCaps.purpleCapHolder) && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {liveCaps.orangeCapHolder && (
                <button
                  type="button"
                  onClick={() => onNavigate('fixtures', 'stats')}
                  className="flex items-center justify-between gap-3 rounded-md border border-orange-300 bg-gradient-to-r from-orange-50 via-white to-amber-50 px-3.5 py-2.5 text-left shadow-sm transition hover:border-orange-500"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded bg-orange-500 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-white uppercase">
                        <Flame className="h-2.5 w-2.5" />
                        Orange Cap
                      </span>
                      <span className="truncate text-xs font-extrabold text-slate-900">
                        {liveCaps.orangeCapHolder.player_name}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                      <TeamLogo
                        shortCode={liveCaps.orangeCapHolder.short_code}
                        teamName={liveCaps.orangeCapHolder.club}
                        primaryColor={
                          teamByName.get(liveCaps.orangeCapHolder.club)?.primary_color
                        }
                        secondaryColor={
                          teamByName.get(liveCaps.orangeCapHolder.club)?.secondary_color
                        }
                        size="xs"
                        tone="light"
                      />
                      <span className="truncate">{liveCaps.orangeCapHolder.club}</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono-num">
                    <div className="text-base font-black text-orange-600">
                      {liveCaps.orangeCapHolder.runs}
                    </div>
                    <div className="text-[9px] font-bold text-slate-500 uppercase">Runs</div>
                  </div>
                </button>
              )}

              {liveCaps.purpleCapHolder && (
                <button
                  type="button"
                  onClick={() => onNavigate('fixtures', 'stats')}
                  className="flex items-center justify-between gap-3 rounded-md border border-purple-300 bg-gradient-to-r from-purple-50 via-white to-fuchsia-50 px-3.5 py-2.5 text-left shadow-sm transition hover:border-purple-500"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded bg-purple-600 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-white uppercase">
                        <Flame className="h-2.5 w-2.5" />
                        Purple Cap
                      </span>
                      <span className="truncate text-xs font-extrabold text-slate-900">
                        {liveCaps.purpleCapHolder.player_name}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                      <TeamLogo
                        shortCode={liveCaps.purpleCapHolder.short_code}
                        teamName={liveCaps.purpleCapHolder.club}
                        primaryColor={
                          teamByName.get(liveCaps.purpleCapHolder.club)?.primary_color
                        }
                        secondaryColor={
                          teamByName.get(liveCaps.purpleCapHolder.club)?.secondary_color
                        }
                        size="xs"
                        tone="light"
                      />
                      <span className="truncate">{liveCaps.purpleCapHolder.club}</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono-num">
                    <div className="text-base font-black text-purple-700">
                      {liveCaps.purpleCapHolder.wickets}
                    </div>
                    <div className="text-[9px] font-bold text-slate-500 uppercase">Wkts</div>
                  </div>
                </button>
              )}
            </div>
          )}

          {/* 2. FINANCIAL SNAPSHOT CARD */}
          <button
            type="button"
            onClick={() => onNavigate('facilities')}
            className="w-full overflow-hidden rounded-md border border-slate-300 bg-white text-left shadow-sm transition hover:border-emerald-500"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2">
              <span className="text-xs font-extrabold tracking-wider text-slate-800 uppercase">
                FINANCIAL SNAPSHOT
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </div>

            <div className="grid grid-cols-2 gap-3 px-3.5 py-3.5 sm:grid-cols-5">
              <div className="flex flex-col items-center text-center">
                <Coins className="h-6 w-6 text-amber-500" />
                <div className="mt-1.5 font-mono-num text-xs font-extrabold text-slate-900 sm:text-sm">
                  ₹{activeTeam.club_wealth_cr.toFixed(1)} Cr
                </div>
                <div className="text-[10px] font-medium text-slate-500">Ops Budget</div>
              </div>

              <div className="flex flex-col items-center text-center">
                <Wallet className="h-6 w-6 text-emerald-600" />
                <div className="mt-1.5 font-mono-num text-xs font-extrabold text-slate-900 sm:text-sm">
                  ₹{activeTeam.remaining_purse_cr.toFixed(2)} Cr
                </div>
                <div className="text-[10px] font-medium text-slate-500">Purse Left</div>
              </div>

              <div className="flex flex-col items-center text-center">
                <Building2 className="h-6 w-6 text-sky-600" />
                <div className="mt-1.5 font-mono-num text-xs font-extrabold text-slate-900 sm:text-sm">
                  ₹{remainingStaffBudget.toFixed(1)} Cr
                </div>
                <div className="text-[10px] font-medium text-slate-500">Staff Budget</div>
              </div>

              <div className="flex flex-col items-center text-center">
                <Users className="h-6 w-6 text-slate-700" />
                <div className="mt-1.5 font-mono-num text-xs font-extrabold text-slate-900 sm:text-sm">
                  {activeTeam.current_squad_size}/{activeTeam.max_squad_size}
                </div>
                <div className="text-[10px] font-medium text-slate-500">Squad Size</div>
              </div>

              <div className="col-span-2 flex flex-col items-center text-center sm:col-span-1">
                <HeartPulse
                  className={`h-6 w-6 ${
                    financialHealth === 'Elite'
                      ? 'text-emerald-600'
                      : financialHealth === 'Good'
                      ? 'text-sky-600'
                      : 'text-amber-500'
                  }`}
                />
                <div
                  className={`mt-1.5 text-xs font-extrabold sm:text-sm ${
                    financialHealth === 'Elite'
                      ? 'text-emerald-700'
                      : financialHealth === 'Good'
                      ? 'text-sky-700'
                      : 'text-amber-600'
                  }`}
                >
                  {financialHealth}
                </div>
                <div className="text-[10px] font-medium text-slate-500">
                  Financial Health
                </div>
              </div>
            </div>
          </button>

          {/* 3. FAN CONFIDENCE & BOARD CONFIDENCE (Clean Vector Icons & Gauges — No Faces) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* FAN CONFIDENCE */}
            <div className="overflow-hidden rounded-md border border-slate-300 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2">
                <span className="text-xs font-extrabold tracking-wider text-slate-800 uppercase">
                  FAN CONFIDENCE
                </span>
                <Flame className="h-3.5 w-3.5 text-orange-500" />
              </div>
              <div className="space-y-3 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-orange-50 text-orange-600 ring-1 ring-orange-200">
                      <Megaphone className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-slate-900">
                        {getSupporterStatusText(activeTeam.fan_confidence)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Fan Base Rating: <strong className="font-mono-num">{activeTeam.fan_base_rating}</strong>/100
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-xs px-2.5 py-1 font-mono-num text-sm font-extrabold shadow-2xs ${getRatingBoxClass(
                      activeTeam.fan_confidence
                    )}`}
                  >
                    {activeTeam.fan_confidence}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full transition-all ${getRatingBarClass(
                      activeTeam.fan_confidence
                    )}`}
                    style={{ width: `${activeTeam.fan_confidence}%` }}
                  />
                </div>
              </div>
            </div>

            {/* BOARD CONFIDENCE */}
            <div className="overflow-hidden rounded-md border border-slate-300 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2">
                <span className="text-xs font-extrabold tracking-wider text-slate-800 uppercase">
                  BOARD CONFIDENCE
                </span>
                <Shield className="h-3.5 w-3.5 text-sky-600" />
              </div>
              <div className="space-y-3 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-sky-50 text-sky-700 ring-1 ring-sky-200">
                      <Landmark className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-slate-900">
                        {getBoardStatusText(activeTeam.board_confidence)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Club Reputation: <strong className="font-mono-num">{activeTeam.club_reputation}</strong>/100
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-xs px-2.5 py-1 font-mono-num text-sm font-extrabold shadow-2xs ${getRatingBoxClass(
                      activeTeam.board_confidence
                    )}`}
                  >
                    {activeTeam.board_confidence}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full transition-all ${getRatingBarClass(
                      activeTeam.board_confidence
                    )}`}
                    style={{ width: `${activeTeam.board_confidence}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 4. BOTTOM QUICK-JUMP TILES (STAFF, SQUAD, ACADEMY when unlocked) */}
          <div
            className={`grid grid-cols-1 gap-3 ${
              tutVis.visibleTabs.includes('scouting') ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            }`}
          >
            {/* STAFF */}
            <button
              type="button"
              onClick={() => onNavigate('facilities')}
              className="flex flex-col justify-between overflow-hidden rounded-md border border-slate-300 bg-white text-left shadow-sm transition hover:border-emerald-500"
            >
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-1.5">
                <span className="text-[11px] font-extrabold tracking-wider text-slate-800 uppercase">
                  STAFF
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <div className="px-3 py-3 text-center">
                <div className="text-sm font-extrabold text-slate-900">
                  {staffMoraleLabel}
                </div>
                <div className="text-[11px] text-slate-500">Staff Morale</div>
              </div>
              <div className="flex items-center justify-between px-3 pb-2.5">
                <span className="rounded-xs bg-emerald-600 px-2 py-0.5 font-mono-num text-sm font-extrabold text-white">
                  {avgStaffQuality}
                </span>
                <Users className="h-5 w-5 text-slate-600" />
              </div>
            </button>

            {/* SQUAD */}
            <button
              type="button"
              onClick={() => onNavigate('squad')}
              className="flex flex-col justify-between overflow-hidden rounded-md border border-slate-300 bg-white text-left shadow-sm transition hover:border-emerald-500"
            >
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-1.5">
                <span className="text-[11px] font-extrabold tracking-wider text-slate-800 uppercase">
                  SQUAD
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <div className="px-3 py-3 text-center">
                <div className="text-sm font-extrabold text-slate-900">
                  {squadDynamicLabel}
                </div>
                <div className="text-[11px] text-slate-500">Squad Dynamic</div>
              </div>
              <div className="flex items-center justify-between px-3 pb-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="rounded-xs bg-emerald-600 px-2 py-0.5 font-mono-num text-sm font-extrabold text-white">
                    {squadOvr}
                  </span>
                  <Heart className="h-4 w-4 fill-red-500 text-red-500" />
                  <Zap className="h-4 w-4 fill-red-500 text-red-500" />
                </div>
                <Users className="h-5 w-5 text-slate-600" />
              </div>
            </button>

            {/* ACADEMY (Hidden until Scouting unlocks) */}
            {tutVis.visibleTabs.includes('scouting') && (
              <button
                type="button"
                onClick={() => onNavigate('scouting')}
                className="flex flex-col justify-between overflow-hidden rounded-md border border-slate-300 bg-white text-left shadow-sm transition hover:border-emerald-500"
              >
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-1.5">
                  <span className="text-[11px] font-extrabold tracking-wider text-slate-800 uppercase">
                    ACADEMY
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                </div>
                <div className="px-3 py-3 text-center">
                  <div className="text-sm font-extrabold text-slate-900">
                    {academyLabel}
                  </div>
                  <div className="text-[11px] text-slate-500">Youth Prospects</div>
                </div>
                <div className="flex items-center justify-between px-3 pb-2.5">
                  <span className="rounded-xs bg-emerald-600 px-2 py-0.5 font-mono-num text-sm font-extrabold text-white">
                    {academyScore}
                  </span>
                  <GraduationCap className="h-5 w-5 text-slate-600" />
                </div>
              </button>
            )}
          </div>
        </div>

        {/* RIGHT DARK NAVY COLUMN (#1E293B) */}
        <div className="space-y-3 lg:col-span-4">
          {/* 1. FIXTURES / RESULTS PANEL */}
          <button
            type="button"
            onClick={() => onNavigate('fixtures')}
            className="w-full overflow-hidden rounded-md border border-slate-700 bg-[#1E293B] text-left text-white shadow-sm transition hover:border-emerald-500"
          >
            <div className="flex items-center justify-between border-b border-slate-700 bg-slate-900/60 px-3.5 py-2">
              <span className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider uppercase">
                <CalendarDays className="h-3.5 w-3.5 text-emerald-400" />
                FIXTURES / RESULTS
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </div>

            <div className="divide-y divide-slate-700/70">
              {clubFixturesPreview.map((fx) => {
                const isHome = fx.home_team === activeTeam.team_name;
                const opponentName = isHome ? fx.away_team : fx.home_team;
                const oppTeam = teamByName.get(opponentName);
                const iso = dayToDateString(fx.day, season.season_number);
                const shortDate = `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
                const won = fx.played && fx.winner === activeTeam.team_name;

                return (
                  <div
                    key={fx.match_id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-10 shrink-0 font-mono-num text-[11px] text-slate-400">
                        {shortDate}
                      </span>
                      <span
                        className={`w-4 shrink-0 text-center font-mono-num text-[10px] font-extrabold ${
                          isHome ? 'text-sky-400' : 'text-amber-300'
                        }`}
                      >
                        {isHome ? 'H' : 'A'}
                      </span>
                      <TeamLogo
                        shortCode={oppTeam?.short_code ?? opponentName.slice(0, 2)}
                        teamName={opponentName}
                        primaryColor={oppTeam?.primary_color ?? '#64748B'}
                        secondaryColor={oppTeam?.secondary_color ?? '#E2E8F0'}
                        size="xs"
                        tone="dark"
                      />
                      <span className="truncate font-semibold text-slate-100">
                        {opponentName}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 font-mono-num">
                      <span className="text-[10px] text-slate-400">
                        {fx.stage === 'League' ? 'LGE' : fx.stage.slice(0, 3).toUpperCase()}
                      </span>
                      {fx.played ? (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                            won
                              ? 'bg-emerald-600 text-white'
                              : 'bg-red-600/80 text-white'
                          }`}
                        >
                          {won ? 'W' : 'L'}
                        </span>
                      ) : (
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">
                          -
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </button>

          {/* 2. LEAGUE TABLE PANEL */}
          <button
            type="button"
            onClick={() => onNavigate('fixtures')}
            className="w-full overflow-hidden rounded-md border border-slate-700 bg-[#1E293B] text-left text-white shadow-sm transition hover:border-emerald-500"
          >
            <div className="flex items-center justify-between border-b border-slate-700 bg-slate-900/60 px-3.5 py-2">
              <span className="text-xs font-extrabold tracking-wider uppercase">
                LEAGUE TABLE
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </div>

            <div className="overflow-x-auto p-2">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-700 text-[10px] font-bold text-slate-400 uppercase">
                    <th className="px-2 py-1.5">#</th>
                    <th className="px-2 py-1.5">Team</th>
                    <th className="px-1.5 py-1.5 text-center">P</th>
                    <th className="px-1.5 py-1.5 text-center">W</th>
                    <th className="px-1.5 py-1.5 text-center">L</th>
                    <th className="px-2 py-1.5 text-right">PTS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {miniStandings.map((t, idx) => {
                    const isActive = t.team_id === activeTeam.team_id;
                    return (
                      <tr
                        key={t.team_id}
                        className={isActive ? 'bg-emerald-600/20 font-bold' : ''}
                      >
                        <td className="px-2 py-1.5 font-mono-num text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-2 py-1.5">
                          <div className="flex items-center gap-1.5 truncate">
                            <TeamLogo
                              shortCode={t.short_code}
                              teamName={t.team_name}
                              primaryColor={t.primary_color}
                              secondaryColor={t.secondary_color}
                              size="xs"
                              tone="dark"
                            />
                            <span className="truncate text-slate-100">{t.team_name}</span>
                          </div>
                        </td>
                        <td className="px-1.5 py-1.5 text-center font-mono-num text-slate-300">
                          {t.wins + t.losses}
                        </td>
                        <td className="px-1.5 py-1.5 text-center font-mono-num text-emerald-400">
                          {t.wins}
                        </td>
                        <td className="px-1.5 py-1.5 text-center font-mono-num text-red-400">
                          {t.losses}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono-num font-extrabold text-white">
                          {t.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
