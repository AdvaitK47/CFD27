import React, { useMemo } from 'react';
import { Calendar, Gavel, Sparkles, Users } from 'lucide-react';
import { getCalendarAnchors } from '../db/database';
import { buildInitialAuctionSets, isMegaAuctionSeason } from '../engine/auctionEngine';
import { getOvrTierClasses } from '../engine/squadEngine';
import { useGame } from '../store/GameContext';
import { TeamLogo } from './TeamLogo';

export const AuctionHubScreen: React.FC = () => {
  const { players, teams, userTeam, season, openLiveAuctionRoom, liveAuctionSessionActive } = useGame();

  const seasonNum = season?.season_number ?? 1;
  const anchors = getCalendarAnchors(seasonNum);
  const isMega = isMegaAuctionSeason(seasonNum);
  const isAuctionDayLive =
    Boolean(season) &&
    Number(season?.current_day) === anchors.AUCTION_DAY &&
    !season?.auction_completed;

  const sets = useMemo(() => buildInitialAuctionSets(players), [players]);
  const poolCount = useMemo(
    () => players.filter((p) => p.club === 'Auction Pool' && !p.is_retired).length,
    [players]
  );
  const academyProspects = useMemo(
    () =>
      players.filter(
        (p) => p.club === 'Auction Pool' && !p.is_retired && p.scouted_prospect
      ),
    [players]
  );
  const marqueePreview = sets.find((s) => s.key === 'marquee')?.players ?? [];

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#F1F5F9] p-3 pb-6 sm:p-5">
      <div className="mx-auto max-w-6xl space-y-4">
        {/* Top Banner */}
        <div className="overflow-hidden rounded-lg border border-slate-700 bg-[#0F172A] text-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-teal-950/60 px-4 py-4 sm:px-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950 shadow">
                <Gavel className="h-6 w-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-black tracking-widest text-amber-400 uppercase">
                    December 16, {seasonNum + 2025} • Auction Hall
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                      isMega
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-teal-500/20 text-teal-300'
                    }`}
                  >
                    {isMega ? 'Mega Auction (Max 6 Retained)' : 'Mini Auction'}
                  </span>
                </div>
                <h1 className="text-base font-black uppercase sm:text-lg">
                  {season?.auction_completed
                    ? `IPL ${seasonNum + 2026} Auction Complete`
                    : `IPL ${seasonNum + 2026} Player Auction Room`}
                </h1>
              </div>
            </div>

            {isAuctionDayLive ? (
              <button
                type="button"
                onClick={openLiveAuctionRoom}
                className="inline-flex items-center gap-2 rounded-md bg-[#16A34A] px-5 py-2.5 text-xs font-black tracking-wide text-white uppercase shadow-lg transition hover:bg-emerald-500"
              >
                <Gavel className="h-4 w-4" />
                {liveAuctionSessionActive
                  ? 'Resume Paused Auction >>'
                  : 'Enter Live Auction Room >>'}
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-300">
                <Calendar className="h-3.5 w-3.5 text-teal-400" />
                {season?.auction_completed
                  ? 'Next Auction: Next Season Dec 16'
                  : 'Scheduled for Dec 16 — Advance Calendar to Enter'}
              </div>
            )}
          </div>

          {/* Quick User Summary */}
          <div className="grid grid-cols-3 divide-x divide-slate-800 border-t border-slate-800 bg-[#111827] text-center text-xs">
            <div className="px-3 py-2.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Active Pool</div>
              <div className="font-mono-num text-sm font-black text-white sm:text-base">
                {poolCount} Players
              </div>
            </div>
            <div className="px-3 py-2.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Your Purse</div>
              <div className="font-mono-num text-sm font-black text-emerald-400 sm:text-base">
                ₹{userTeam?.remaining_purse_cr.toFixed(2) ?? '0.00'} Cr
              </div>
            </div>
            <div className="px-3 py-2.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Open Slots</div>
              <div className="font-mono-num text-sm font-black text-amber-300 sm:text-base">
                {userTeam?.slots_available ?? 0} ({userTeam?.overseas_slots_available ?? 0} OS)
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Sets Breakdown */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-black tracking-wider text-slate-800 uppercase">
                Official Auction Sets ({sets.length} Active Pools)
              </h2>
              {academyProspects.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded bg-cyan-50 px-2 py-0.5 text-[10px] font-extrabold text-cyan-700 ring-1 ring-cyan-200">
                  <Sparkles className="h-3 w-3" /> {academyProspects.length} Youth Academy Prospects
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {sets.map((s) => (
                <div
                  key={s.key}
                  className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <span className="truncate text-xs font-bold text-slate-800">{s.shortLabel}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[10px] font-black text-white">
                    {s.players.length}
                  </span>
                </div>
              ))}
            </div>

            {marqueePreview.length > 0 && (
              <div className="mt-4">
                <div className="mb-2 text-[11px] font-black tracking-wider text-slate-500 uppercase">
                  Set 1 Marquee Headliners
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {marqueePreview.slice(0, 8).map((p) => (
                    <div
                      key={p.player_id}
                      className="flex items-center justify-between rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-xs font-mono-num text-[10px] font-black ${getOvrTierClasses(
                            p.overall
                          )}`}
                        >
                          {p.overall}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-900">
                            {p.name}{' '}
                            {p.is_overseas && (
                              <span className="text-[9px] font-black text-amber-600">OS</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {p.role} • {p.archetype}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-num text-[11px] font-extrabold text-emerald-700">
                        ₹{Math.max(0.3, p.base_price_cr).toFixed(2)}Cr
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* All 10 Franchises Purse & Slots */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5">
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-slate-700" />
              <h2 className="text-xs font-black tracking-wider text-slate-800 uppercase">
                All 10 Franchises — Purse & Slots
              </h2>
            </div>

            <div className="divide-y divide-slate-100 rounded border border-slate-200">
              {teams.map((t) => {
                const isUser = t.team_id === userTeam?.team_id;
                return (
                  <div
                    key={t.team_id}
                    className={`flex items-center justify-between px-3 py-2 text-xs ${
                      isUser ? 'bg-emerald-50' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <TeamLogo
                        shortCode={t.short_code}
                        teamName={t.team_name}
                        primaryColor={t.primary_color}
                        secondaryColor={t.secondary_color}
                        size="sm"
                        tone="light"
                      />
                      <span className="font-bold text-slate-900">
                        {t.team_name}
                        {isUser && (
                          <span className="ml-1 text-[10px] font-black text-emerald-700">
                            (YOU)
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="font-mono-num text-right text-[11px]">
                      <div className="font-extrabold text-emerald-700">
                        ₹{t.remaining_purse_cr.toFixed(2)} Cr
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {t.current_squad_size}/25 • {t.overseas_players}/8 OS
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
