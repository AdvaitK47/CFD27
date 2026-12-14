import React from 'react';
import { Award, Crown, Flame, Sparkles, Star, Trophy } from 'lucide-react';
import { useGame } from '../store/GameContext';
import type { CricketDailyIssue } from '../types/game';
import { TeamLogo } from './TeamLogo';

export const SeasonChampionModal: React.FC = () => {
  const {
    activeChampionCelebration,
    continueChampionToRollover,
    dismissChampionCelebration,
    openTabloidIssue,
    inbox,
  } = useGame();

  if (!activeChampionCelebration) return null;

  const {
    seasonNumber,
    championTeam,
    runnerUpTeam,
    titlesWonAfter,
    isUserChampion,
    finalMargin,
    finalScoreline,
    momName,
    momSummary,
    orangeCap,
    purpleCap,
    mvp,
  } = activeChampionCelebration;

  const championsIssue: CricketDailyIssue | null = (() => {
    const pressMsg = inbox.find(
      (m) => m.category === 'PRESS' && m.id.startsWith(`press-champ-s${seasonNumber}-`)
    );
    if (!pressMsg?.action_payload) return null;
    const raw = (pressMsg.action_payload as { issue?: CricketDailyIssue }).issue;
    return raw ?? null;
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-3 backdrop-blur-sm sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-amber-400/40 bg-[#0B1324] text-white shadow-2xl">
        {/* Champion Hero Section */}
        <div
          className="relative shrink-0 overflow-hidden border-b border-white/15 px-5 py-6 text-center sm:px-8 sm:py-7"
          style={{
            background: `linear-gradient(135deg, ${championTeam.primary_color}EE 0%, #0F172A 65%, ${championTeam.secondary_color}66 100%)`,
          }}
        >
          {/* Decorative Trophy Glow */}
          <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-amber-300/50 bg-amber-400/20 px-3.5 py-1 text-[11px] font-black tracking-widest text-amber-200 uppercase shadow-sm">
            <Trophy className="h-3.5 w-3.5 text-amber-300" />
            IPL Season {seasonNumber} Grand Final Champions
          </div>

          <div className="flex flex-col items-center justify-center gap-3">
            <div className="relative">
              <TeamLogo
                shortCode={championTeam.short_code}
                teamName={championTeam.team_name}
                primaryColor={championTeam.primary_color}
                secondaryColor={championTeam.secondary_color}
                size="xl"
                tone="dark"
                className="ring-4 ring-amber-300/70 shadow-2xl"
              />
              <span className="absolute -right-2 -bottom-1 flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-lg ring-2 ring-slate-950">
                <Crown className="h-4 w-4" />
              </span>
            </div>

            <div>
              <h1 className="text-xl font-black tracking-wide text-white uppercase drop-shadow sm:text-3xl">
                {championTeam.team_name.toUpperCase()} HAVE WON THE IPL!
              </h1>
              <p className="mt-1 text-xs font-bold tracking-wider text-amber-200 uppercase sm:text-sm">
                Season {seasonNumber} Champions • Title #{titlesWonAfter}
              </p>
            </div>
          </div>

          {isUserChampion && (
            <div className="mx-auto mt-4 flex max-w-2xl items-center justify-center gap-2 rounded-lg border border-amber-300/70 bg-gradient-to-r from-amber-500/25 via-yellow-400/25 to-amber-500/25 px-4 py-2.5 text-xs font-black tracking-wide text-amber-200 uppercase shadow-lg sm:text-sm">
              <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
              CHAMPIONS! YOU LIFTED THE TROPHY AS DIRECTOR OF CRICKET! (+₹25.0 Cr Ops Bonus)
            </div>
          )}
        </div>

        {/* Scrollable Awards & Final Summary Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {/* Final Result Bar */}
          <div className="rounded-lg border border-slate-700 bg-[#111827] p-3.5 sm:p-4">
            <div className="mb-2 flex items-center justify-between text-[10px] font-extrabold tracking-widest text-slate-400 uppercase">
              <span>Final Match Summary</span>
              <span className="text-amber-300">Player of the Final: {momName}</span>
            </div>

            <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
              <div className="flex items-center gap-2.5">
                <TeamLogo
                  shortCode={championTeam.short_code}
                  teamName={championTeam.team_name}
                  primaryColor={championTeam.primary_color}
                  secondaryColor={championTeam.secondary_color}
                  size="sm"
                  tone="dark"
                />
                <span className="text-xs font-extrabold text-white sm:text-sm">
                  {championTeam.team_name}
                </span>
                <span className="text-[11px] font-bold text-slate-400">defeated</span>
                <TeamLogo
                  shortCode={runnerUpTeam.short_code}
                  teamName={runnerUpTeam.team_name}
                  primaryColor={runnerUpTeam.primary_color}
                  secondaryColor={runnerUpTeam.secondary_color}
                  size="sm"
                  tone="dark"
                />
                <span className="text-xs font-bold text-slate-300 sm:text-sm">
                  {runnerUpTeam.team_name}
                </span>
              </div>

              <div className="text-center sm:text-right">
                <div className="font-mono-num text-xs font-extrabold text-emerald-400">
                  {finalMargin}
                </div>
                <div className="text-[11px] text-slate-400">{finalScoreline}</div>
              </div>
            </div>

            <div className="mt-2 border-t border-slate-800 pt-2 text-[11px] text-slate-300">
              Final Heroics: <strong className="text-white">{momName}</strong> — {momSummary}
            </div>
          </div>

          {/* End-of-Season Individual Awards Grid */}
          <div>
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-slate-300 uppercase">
              <Award className="h-4 w-4 text-amber-400" />
              Season {seasonNumber} End-of-Tournament Awards
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {/* Orange Cap */}
              <div className="rounded-lg border border-orange-500/50 bg-gradient-to-b from-orange-950/60 to-[#111827] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded bg-orange-500 px-2 py-0.5 text-[10px] font-black text-white uppercase">
                    <Flame className="h-3 w-3" />
                    Orange Cap
                  </span>
                  <span className="text-[10px] font-bold text-orange-300 uppercase">
                    Most Runs
                  </span>
                </div>
                {orangeCap ? (
                  <div className="mt-3">
                    <div className="truncate text-sm font-black text-white">
                      {orangeCap.player_name}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
                      <TeamLogo shortCode={orangeCap.short_code} size="xs" tone="dark" />
                      <span className="truncate font-semibold">{orangeCap.club}</span>
                    </div>
                    <div className="mt-2.5 flex items-baseline gap-2 border-t border-orange-500/20 pt-2 font-mono-num">
                      <span className="text-xl font-black text-orange-400">
                        {orangeCap.runs}
                      </span>
                      <span className="text-[11px] font-bold text-slate-400">
                        runs {orangeCap.strikeRate > 0 ? `• SR ${orangeCap.strikeRate}` : ''}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 text-xs text-slate-400">No batting data</div>
                )}
              </div>

              {/* Purple Cap */}
              <div className="rounded-lg border border-purple-500/50 bg-gradient-to-b from-purple-950/60 to-[#111827] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded bg-purple-600 px-2 py-0.5 text-[10px] font-black text-white uppercase">
                    <Flame className="h-3 w-3" />
                    Purple Cap
                  </span>
                  <span className="text-[10px] font-bold text-purple-300 uppercase">
                    Most Wickets
                  </span>
                </div>
                {purpleCap ? (
                  <div className="mt-3">
                    <div className="truncate text-sm font-black text-white">
                      {purpleCap.player_name}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
                      <TeamLogo shortCode={purpleCap.short_code} size="xs" tone="dark" />
                      <span className="truncate font-semibold">{purpleCap.club}</span>
                    </div>
                    <div className="mt-2.5 flex items-baseline gap-2 border-t border-purple-500/20 pt-2 font-mono-num">
                      <span className="text-xl font-black text-purple-300">
                        {purpleCap.wickets}
                      </span>
                      <span className="text-[11px] font-bold text-slate-400">
                        wkts {purpleCap.economy > 0 ? `• Econ ${purpleCap.economy.toFixed(2)}` : ''}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 text-xs text-slate-400">No bowling data</div>
                )}
              </div>

              {/* MVP */}
              <div className="rounded-lg border border-amber-400/50 bg-gradient-to-b from-amber-950/50 to-[#111827] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 uppercase">
                    <Star className="h-3 w-3 fill-current" />
                    MVP
                  </span>
                  <span className="text-[10px] font-bold text-amber-300 uppercase">
                    Player of Season
                  </span>
                </div>
                {mvp ? (
                  <div className="mt-3">
                    <div className="truncate text-sm font-black text-white">
                      {mvp.player_name}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
                      <TeamLogo shortCode={mvp.short_code} size="xs" tone="dark" />
                      <span className="truncate font-semibold">{mvp.club}</span>
                    </div>
                    <div className="mt-2.5 flex items-baseline gap-2 border-t border-amber-400/20 pt-2 font-mono-num">
                      <span className="text-xl font-black text-amber-300">
                        {mvp.points}
                      </span>
                      <span className="text-[11px] font-bold text-slate-400">
                        pts ({mvp.runs}r • {mvp.wickets}w)
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 text-xs text-slate-400">No MVP data</div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#111827] px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2">
            {championsIssue && (
              <button
                type="button"
                onClick={() => openTabloidIssue(championsIssue)}
                className="rounded border border-red-500/40 bg-red-600/20 px-3 py-2 text-xs font-extrabold text-red-200 uppercase transition hover:bg-red-600/35"
              >
                Read Cricket Daily Special
              </button>
            )}
            <button
              type="button"
              onClick={dismissChampionCelebration}
              className="rounded border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:bg-slate-700"
            >
              Inspect Final Table
            </button>
          </div>

          <button
            type="button"
            onClick={() => void continueChampionToRollover()}
            className="rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-black tracking-wide text-white uppercase shadow-lg transition hover:bg-emerald-500 active:scale-[0.98] sm:text-sm"
          >
            Continue to Off-Season &amp; Retirements &gt;&gt;
          </button>
        </div>
      </div>
    </div>
  );
};
