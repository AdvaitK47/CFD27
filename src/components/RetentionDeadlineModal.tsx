import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import { isMegaAuctionSeason } from '../engine/auctionEngine';
import { getOvrTierClasses, ROLE_STYLE } from '../engine/squadEngine';
import { useGame } from '../store/GameContext';

export const RetentionDeadlineModal: React.FC = () => {
  const {
    retentionModalOpen,
    setRetentionModalOpen,
    userTeam,
    players,
    season,
    submitRetentionList,
  } = useGame();

  const isMegaAuction = isMegaAuctionSeason(season?.season_number ?? 1);
  const [releaseIds, setReleaseIds] = useState<Set<string>>(() => new Set());
  const [megaInitializedForSeason, setMegaInitializedForSeason] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const userSquad = useMemo(
    () =>
      userTeam
        ? players
            .filter((p) => p.club === userTeam.team_name)
            .sort((a, b) => b.overall - a.overall)
        : [],
    [players, userTeam]
  );

  // On Mega Auction Retention Day, default-retain only top 6 stars so user doesn't have to click 19 cuts manually
  React.useEffect(() => {
    if (!retentionModalOpen || !season || !isMegaAuction || userSquad.length === 0) return;
    if (megaInitializedForSeason === season.season_number) return;
    const lockedIds = new Set(userSquad.filter((p) => p.recently_acquired).map((p) => p.player_id));
    const keep = new Set<string>(lockedIds);
    for (const p of userSquad) {
      if (keep.size >= 6) break;
      keep.add(p.player_id);
    }
    setReleaseIds(
      new Set(userSquad.filter((p) => !keep.has(p.player_id)).map((p) => p.player_id))
    );
    setMegaInitializedForSeason(season.season_number);
  }, [retentionModalOpen, season, isMegaAuction, userSquad, megaInitializedForSeason]);

  if (!retentionModalOpen || !userTeam || !season) return null;

  const releasedPlayers = userSquad.filter((p) => releaseIds.has(p.player_id));
  const retainedPlayers = userSquad.filter((p) => !releaseIds.has(p.player_id));
  const retainedCount = retainedPlayers.length;
  const retainedSalarySum = retainedPlayers.reduce((s, p) => s + p.current_salary_cr, 0);
  const purseFreed = isMegaAuction
    ? Math.max(0, Number(Math.max(40, userTeam.auction_salary_cap_cr - retainedSalarySum).toFixed(2)) - userTeam.remaining_purse_cr)
    : releasedPlayers.reduce((s, p) => s + p.current_salary_cr, 0);
  const projectedPurse = isMegaAuction
    ? Math.max(40, userTeam.auction_salary_cap_cr - retainedSalarySum)
    : Math.min(userTeam.auction_salary_cap_cr, userTeam.remaining_purse_cr + purseFreed);
  const retainedOS = retainedPlayers.filter((p) => p.is_overseas).length;
  const limitViolated = isMegaAuction ? retainedCount > 6 : retainedCount < 12;

  const togglePlayer = (playerId: string) => {
    setErrorMsg(null);
    setReleaseIds((prev) => {
      const next = new Set(prev);
      if (next.has(playerId)) next.delete(playerId);
      else next.add(playerId);
      return next;
    });
  };

  const handleConfirm = async () => {
    if (limitViolated) {
      setErrorMsg(
        isMegaAuction
          ? 'Mega Auction rules permit maximum 6 retained players.'
          : 'Minimum 12 players must be retained on Retention Deadline Day.'
      );
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await submitRetentionList(Array.from(releaseIds));
      if (!res.ok && res.message) {
        setErrorMsg(res.message);
      } else {
        setReleaseIds(new Set());
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2 backdrop-blur-xs sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-amber-500/40 bg-[#0F172A] text-white shadow-2xl">
        {/* Header */}
        <div className="shrink-0 border-b border-slate-800 bg-gradient-to-r from-[#111827] via-slate-900 to-amber-950/40 px-4 py-3 sm:px-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-amber-500 text-slate-950">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[10px] font-black tracking-wider text-amber-400 uppercase">
                  November 17 • {isMegaAuction ? 'MEGA AUCTION RESET (MAX 6 RETAINED)' : 'Single-Day Deadline'}
                </div>
                <h2 className="text-sm font-black uppercase tracking-tight sm:text-base">
                  IPL {season.season_number + 2026} {isMegaAuction ? 'Mega' : 'Mini'} Retention Deadline Submission
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRetentionModalOpen(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Close retention screen temporarily"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Live Retention Counters */}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded border border-slate-700 bg-slate-900/90 px-3 py-2">
              <div className="text-[10px] font-bold text-slate-400 uppercase">
                {isMegaAuction ? 'Retained (Max 6)' : 'Retained (Min 12)'}
              </div>
              <div
                className={`font-mono-num text-base font-black ${
                  limitViolated ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {retainedCount} / {isMegaAuction ? 6 : userSquad.length}{' '}
                <span className="text-[11px] font-semibold text-slate-400">
                  ({retainedOS} OS)
                </span>
              </div>
            </div>
            <div className="rounded border border-slate-700 bg-slate-900/90 px-3 py-2">
              <div className="text-[10px] font-bold text-slate-400 uppercase">
                Releasing to Auction
              </div>
              <div className="font-mono-num text-base font-black text-amber-300">
                {releasedPlayers.length} Players
              </div>
            </div>
            <div className="rounded border border-slate-700 bg-slate-900/90 px-3 py-2">
              <div className="text-[10px] font-bold text-slate-400 uppercase">
                Purse Freed
              </div>
              <div className="font-mono-num text-base font-black text-emerald-400">
                +₹{purseFreed.toFixed(2)} Cr
              </div>
            </div>
            <div className="rounded border border-slate-700 bg-slate-900/90 px-3 py-2">
              <div className="text-[10px] font-bold text-slate-400 uppercase">
                Auction War-Chest
              </div>
              <div className="font-mono-num text-base font-black text-sky-300">
                ₹{projectedPurse.toFixed(2)} Cr
              </div>
            </div>
          </div>
        </div>

        {/* Squad Retain / Release List */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {errorMsg && (
            <div className="mb-3 flex items-center gap-2 rounded border border-red-500/50 bg-red-950/60 px-3 py-2 text-xs font-semibold text-red-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
              {errorMsg}
            </div>
          )}

          <div className="divide-y divide-slate-800 overflow-hidden rounded-md border border-slate-700 bg-[#1E293B]">
            {userSquad.map((p) => {
              const isReleased = releaseIds.has(p.player_id);
              return (
                <div
                  key={p.player_id}
                  className={`flex flex-col justify-between gap-2 px-3 py-2.5 transition sm:flex-row sm:items-center ${
                    isReleased ? 'bg-red-950/25' : 'hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-sm font-mono-num text-xs font-extrabold ${getOvrTierClasses(
                        p.overall
                      )}`}
                    >
                      {p.overall}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`truncate text-xs font-extrabold sm:text-sm ${
                            isReleased ? 'text-red-200 line-through' : 'text-white'
                          }`}
                        >
                          {p.name}
                        </span>
                        {p.is_overseas && (
                          <span className="rounded bg-amber-500/20 px-1 text-[9px] font-bold text-amber-300">
                            OS
                          </span>
                        )}
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.2 text-[10px] font-bold text-sky-200">
                          {p.archetype}
                        </span>
                        {p.inPlayingXI && (
                          <span className="rounded bg-emerald-600/80 px-1 py-0.2 text-[9px] font-extrabold text-white">
                            XI
                          </span>
                        )}
                        {p.recently_acquired && (
                          <span
                            title="Recently acquired — locked until next season"
                            className="rounded border border-cyan-400/50 bg-cyan-500/20 px-1.5 py-0.2 text-[9px] font-black text-cyan-200 uppercase"
                          >
                            NEW SIGNING
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {ROLE_STYLE[p.role].short} • {p.age}y • Morale {p.morale}% • Fan{' '}
                        {p.fan_likeness}%
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                    <div className="text-right font-mono-num">
                      <div className="text-xs font-extrabold text-emerald-400">
                        ₹{p.current_salary_cr.toFixed(2)} Cr
                      </div>
                      <div className="text-[10px] text-slate-400">Salary</div>
                    </div>

                    <div className="inline-flex rounded border border-slate-700 bg-slate-900 p-0.5">
                      <button
                        type="button"
                        onClick={() => isReleased && togglePlayer(p.player_id)}
                        className={`rounded-xs px-2.5 py-1 text-[11px] font-extrabold uppercase transition ${
                          !isReleased
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Retain
                      </button>
                      <button
                        type="button"
                        disabled={p.recently_acquired}
                        title={
                          p.recently_acquired
                            ? 'Recently acquired — locked until next season'
                            : undefined
                        }
                        onClick={() =>
                          !p.recently_acquired && !isReleased && togglePlayer(p.player_id)
                        }
                        className={`rounded-xs px-2.5 py-1 text-[11px] font-extrabold uppercase transition ${
                          p.recently_acquired
                            ? 'cursor-not-allowed text-slate-600 opacity-50'
                            : isReleased
                            ? 'bg-red-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Release
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#111827] px-4 py-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-300">
            {limitViolated ? (
              <>
                <ShieldAlert className="h-4 w-4 text-red-400" />
                <span className="font-semibold text-red-300">
                  {isMegaAuction
                    ? 'Mega Auction: retain maximum 6 players.'
                    : 'Retain at least 12 players to submit.'}
                </span>
              </>
            ) : (
              <>
                <TrendingUp className="h-4 w-4 text-emerald-400" />
                <span>
                  {isMegaAuction
                    ? 'All 9 rival clubs also cut down to max 6 stars & reset ₹130 Cr cap.'
                    : 'All 9 rival clubs will submit their retentions simultaneously.'}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            disabled={limitViolated || submitting}
            onClick={handleConfirm}
            className="inline-flex items-center gap-2 rounded bg-[#16A34A] px-5 py-2 text-xs font-extrabold tracking-wide text-white uppercase shadow-sm transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? 'Submitting Retentions...' : 'Confirm Final Retentions'}
          </button>
        </div>
      </div>
    </div>
  );
};
