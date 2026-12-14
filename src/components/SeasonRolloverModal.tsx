import React from 'react';
import { Award, CalendarCheck, Shield, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { isMegaAuctionSeason } from '../engine/auctionEngine';
import { useGame } from '../store/GameContext';

export const SeasonRolloverModal: React.FC = () => {
  const { seasonRolloverSummary, dismissSeasonRolloverSummary, userTeam } = useGame();

  if (!seasonRolloverSummary) return null;

  const {
    newSeason,
    growthCount,
    declineCount,
    opsGrantCr,
    newSalaryCapCr,
    capInflationCr,
    userRetirements,
    notableLeagueRetirements,
    totalRetirements,
    regensCreated = [],
    cappedPromotions = [],
  } = seasonRolloverSummary;
  const isMegaNext = isMegaAuctionSeason(newSeason);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-700 bg-[#0F172A] text-white shadow-2xl">
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between border-b border-slate-800 px-5 py-3.5"
          style={{
            background: userTeam
              ? `linear-gradient(90deg, ${userTeam.primary_color}DD 0%, #0F172A 100%)`
              : '#111827',
          }}
        >
          <div className="flex items-center gap-2.5">
            <CalendarCheck className="h-5 w-5 text-amber-300" />
            <div>
              <div className="text-[10px] font-extrabold tracking-widest text-amber-300 uppercase">
                Annual Progression &amp; Retirements
              </div>
              <h2 className="text-base font-black tracking-wide uppercase">
                Welcome to Season {newSeason} (Nov 1, {2025 + newSeason})
              </h2>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {opsGrantCr !== undefined && opsGrantCr > 0 && (
            <div className="flex items-center justify-between rounded border border-emerald-500/40 bg-emerald-950/40 px-4 py-2.5 text-xs">
              <span className="font-extrabold text-emerald-200 uppercase">
                Annual Operations &amp; Facilities Grant Credited
              </span>
              <span className="font-mono-num text-sm font-black text-emerald-400">
                +₹{opsGrantCr.toFixed(2)} Cr
              </span>
            </div>
          )}

          {newSalaryCapCr !== undefined && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-sky-500/40 bg-sky-950/40 px-4 py-2.5 text-xs">
              <div>
                <span className="font-extrabold text-sky-200 uppercase">
                  Salary Cap Inflation (+₹{(capInflationCr ?? 5).toFixed(0)} Cr)
                </span>
                {isMegaNext && (
                  <span className="ml-2 rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-black text-slate-950 uppercase">
                    Mega Auction Ahead
                  </span>
                )}
              </div>
              <span className="font-mono-num text-sm font-black text-sky-300">
                New Cap: ₹{newSalaryCapCr.toFixed(0)} Cr
              </span>
            </div>
          )}

          {/* Metrics Strip */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded border border-emerald-500/30 bg-emerald-950/30 p-3">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-emerald-300 uppercase">
                <TrendingUp className="h-3.5 w-3.5" />
                Youth Grew
              </div>
              <div className="mt-1 font-mono-num text-xl font-black text-white">
                {growthCount}
              </div>
            </div>
            <div className="rounded border border-amber-500/30 bg-amber-950/30 p-3">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-amber-300 uppercase">
                <TrendingDown className="h-3.5 w-3.5" />
                Veterans Aged
              </div>
              <div className="mt-1 font-mono-num text-xl font-black text-white">
                {declineCount}
              </div>
            </div>
            <div className="rounded border border-slate-700 bg-slate-900 p-3">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-slate-300 uppercase">
                <Award className="h-3.5 w-3.5 text-amber-400" />
                Retired
              </div>
              <div className="mt-1 font-mono-num text-xl font-black text-white">
                {totalRetirements}
              </div>
            </div>
          </div>

          {/* Your Club Retirements */}
          <div className="overflow-hidden rounded-md border border-slate-700 bg-[#1E293B]">
            <div className="flex items-center justify-between border-b border-slate-700 bg-slate-900/75 px-3.5 py-2 text-xs font-extrabold uppercase">
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <Shield className="h-3.5 w-3.5" />
                Your Club Retirements ({userRetirements.length})
              </span>
            </div>
            {userRetirements.length === 0 ? (
              <div className="px-4 py-3 text-xs text-slate-400">
                No players from your franchise retired this offseason.
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {userRetirements.map((r) => (
                  <div
                    key={r.player_id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-900 px-2 py-0.5 font-mono-num font-black text-amber-300">
                        {r.overall}
                      </span>
                      <div>
                        <div className="flex items-center gap-1.5 font-extrabold text-white">
                          <span>{r.name}</span>
                          {r.hidden_note === 'Legend' && (
                            <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 uppercase">
                              Legend
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Retired at Age {r.age} • {r.role}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-extrabold text-emerald-400">
                      +₹{r.salary_freed_cr.toFixed(2)} Cr Purse Freed
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Notable League Retirements */}
          <div className="overflow-hidden rounded-md border border-slate-700 bg-[#1E293B]">
            <div className="border-b border-slate-700 bg-slate-900/75 px-3.5 py-2 text-xs font-extrabold text-slate-200 uppercase">
              Notable League Retirements ({notableLeagueRetirements.length})
            </div>
            {notableLeagueRetirements.length === 0 ? (
              <div className="px-4 py-3 text-xs text-slate-400">
                No marquee league retirements recorded this offseason.
              </div>
            ) : (
              <div className="grid grid-cols-1 divide-y divide-slate-800 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                {notableLeagueRetirements.map((r) => (
                  <div
                    key={r.player_id}
                    className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 truncate font-bold text-white">
                        <span className="truncate">{r.name}</span>
                        {r.hidden_note === 'Legend' && (
                          <span className="shrink-0 rounded bg-amber-400/20 px-1 text-[9px] font-black text-amber-300 uppercase">
                            Legend
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[10px] text-slate-400">
                        {r.club} • Age {r.age}
                      </div>
                    </div>
                    <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 font-mono-num text-[11px] font-black text-slate-200">
                      {r.overall}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {cappedPromotions.length > 0 && (
            <div className="overflow-hidden rounded-md border border-indigo-500/30 bg-[#1E293B]">
              <div className="border-b border-slate-700 bg-slate-900/75 px-3.5 py-2 text-xs font-extrabold text-indigo-300 uppercase">
                Uncapped → Capped Promotions ({cappedPromotions.length})
              </div>
              <div className="flex flex-wrap gap-1.5 p-3 text-[11px]">
                {cappedPromotions.map((cp) => (
                  <span
                    key={cp.player_id}
                    className="rounded border border-indigo-400/30 bg-indigo-950/60 px-2 py-1 font-bold text-indigo-100"
                  >
                    {cp.name} <span className="text-indigo-300">({cp.overall} OVR • {cp.club})</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {regensCreated.length > 0 && (
            <div className="overflow-hidden rounded-md border border-emerald-500/30 bg-[#1E293B]">
              <div className="flex items-center gap-1.5 border-b border-slate-700 bg-slate-900/75 px-3.5 py-2 text-xs font-extrabold text-emerald-300 uppercase">
                <Sparkles className="h-3.5 w-3.5" />
                Next-Gen Regens Added to Auction Pool ({regensCreated.length})
              </div>
              <div className="grid grid-cols-1 gap-1.5 p-3 text-[11px] sm:grid-cols-2">
                {regensCreated.slice(0, 8).map((rg) => (
                  <div
                    key={rg.player_id}
                    className="flex items-center justify-between rounded bg-slate-900/80 px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold text-white">{rg.name}</div>
                      <div className="truncate text-[10px] text-slate-400">
                        {rg.age}y • {rg.archetype} • Pot {rg.potential}
                      </div>
                    </div>
                    <span className="ml-2 shrink-0 rounded bg-emerald-900/70 px-1.5 py-0.5 font-mono-num text-[10px] font-black text-emerald-300">
                      {rg.overall}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-800 bg-[#111827] px-5 py-3">
          <span className="text-[11px] text-slate-400">
            Pre-Auction Trade Window is now open through Dec 9.
          </span>
          <button
            type="button"
            onClick={dismissSeasonRolloverSummary}
            className="rounded bg-[#16A34A] px-6 py-2 text-xs font-extrabold tracking-wide text-white uppercase shadow-sm hover:bg-emerald-500"
          >
            Continue &gt;&gt;
          </button>
        </div>
      </div>
    </div>
  );
};
