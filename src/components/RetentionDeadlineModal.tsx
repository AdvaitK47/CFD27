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
import {
  CAPPED_RETENTION_SLABS_CR,
  evaluateMegaRetentionPlan,
  evaluateMiniRetentionPlan,
  evaluateRetentionWillingness,
  getRequiredRetentionSlabCr,
  isPlayerCapped,
  MAX_MEGA_CAPPED_RETENTIONS,
  MAX_MEGA_RETENTIONS,
  MAX_MEGA_UNCAPPED_RETENTIONS,
  pickAiMegaRetentions,
  UNCAPPED_RETENTION_SLAB_CR,
} from '../engine/retentionEngine';
import { getOvrTierClasses, ROLE_STYLE } from '../engine/squadEngine';
import { useGame } from '../store/GameContext';
import { RoleTags } from './RoleTags';

export const RetentionDeadlineModal: React.FC = () => {
  const {
    retentionModalOpen,
    setRetentionModalOpen,
    userTeam,
    players,
    season,
    seasonPlayerStats,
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

  const seasonNum = season?.season_number ?? 1;
  const prevSeason = Math.max(1, seasonNum - 1);
  const prevSeasonHasStats = useMemo(
    () => seasonNum > 1 && seasonPlayerStats.some((s) => s.season_number === prevSeason),
    [seasonNum, prevSeason, seasonPlayerStats]
  );

  const matchesPlayedById = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of seasonPlayerStats) {
      if (s.season_number === prevSeason) {
        map.set(s.player_id, (map.get(s.player_id) ?? 0) + s.matches);
      }
    }
    return map;
  }, [prevSeason, seasonPlayerStats]);

  // Initialize default retentions/releases once per season:
  // - Mega Auction: retain valid <=6 core stars (no morale/game-time refusal checks)
  // - Mini Auction: pre-release players refusing retention (low morale/game-time/fan-likeness/transfer req)
  React.useEffect(() => {
    if (!retentionModalOpen || !season || !userTeam || userSquad.length === 0) return;
    if (megaInitializedForSeason === season.season_number) return;
    if (isMegaAuction) {
      const { retainedIds } = pickAiMegaRetentions(userTeam, userSquad, matchesPlayedById);
      for (const p of userSquad) {
        if (p.recently_acquired) retainedIds.add(p.player_id);
      }
      setReleaseIds(
        new Set(userSquad.filter((p) => !retainedIds.has(p.player_id)).map((p) => p.player_id))
      );
    } else {
      const autoRelease = new Set<string>();
      for (const p of userSquad) {
        if (p.recently_acquired) continue;
        const lastM = prevSeasonHasStats
          ? matchesPlayedById.get(p.player_id) ?? 0
          : matchesPlayedById.get(p.player_id);
        if (!evaluateRetentionWillingness(p, lastM).willing) {
          autoRelease.add(p.player_id);
        }
      }
      setReleaseIds(autoRelease);
    }
    setMegaInitializedForSeason(season.season_number);
  }, [
    retentionModalOpen,
    season,
    userTeam,
    isMegaAuction,
    userSquad,
    matchesPlayedById,
    prevSeasonHasStats,
    megaInitializedForSeason,
  ]);

  if (!retentionModalOpen || !userTeam || !season) return null;

  const releasedPlayers = userSquad.filter((p) => releaseIds.has(p.player_id));
  const retainedPlayers = userSquad.filter((p) => !releaseIds.has(p.player_id));
  const retainedCount = retainedPlayers.length;

  const megaPlan = isMegaAuction
    ? evaluateMegaRetentionPlan(retainedPlayers, matchesPlayedById)
    : null;
  const miniPlan = !isMegaAuction
    ? evaluateMiniRetentionPlan(retainedPlayers, matchesPlayedById, prevSeasonHasStats)
    : null;

  const retainedSalarySum = isMegaAuction && megaPlan
    ? megaPlan.totalRetainedSalaryCr
    : Number(retainedPlayers.reduce((s, p) => s + p.current_salary_cr, 0).toFixed(2));

  const projectedPurse = isMegaAuction
    ? Number(Math.max(0, userTeam.auction_salary_cap_cr - retainedSalarySum).toFixed(2))
    : Number(
        Math.min(
          userTeam.auction_salary_cap_cr,
          userTeam.auction_salary_cap_cr - retainedSalarySum
        ).toFixed(2)
      );

  const purseFreed = Number(
    Math.max(0, projectedPurse - userTeam.remaining_purse_cr).toFixed(2)
  );
  const retainedOS = retainedPlayers.filter((p) => p.is_overseas).length;
  const limitViolated = isMegaAuction
    ? !(megaPlan?.ok ?? false)
    : !(miniPlan?.ok ?? false);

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
          ? megaPlan?.error || 'Mega Auction retention rules or player demands violated.'
          : miniPlan?.error || 'Minimum 12 players must be retained on Retention Deadline Day.'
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
                  November 17 •{' '}
                  {isMegaAuction
                    ? `MEGA AUCTION RESET (MAX ${MAX_MEGA_RETENTIONS}: ≤${MAX_MEGA_CAPPED_RETENTIONS} CAPPED, ≤${MAX_MEGA_UNCAPPED_RETENTIONS} UNCAPPED)`
                    : 'Single-Day Deadline'}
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

          {isMegaAuction && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded border border-amber-500/30 bg-amber-950/30 px-3 py-1.5 text-[11px] text-amber-200">
              <span>
                <strong>Capped Slabs:</strong> ₹{CAPPED_RETENTION_SLABS_CR.join(' / ₹')} Cr (max 5) •{' '}
                <strong>Uncapped:</strong> ₹{UNCAPPED_RETENTION_SLAB_CR} Cr each (max 2)
              </span>
              <span className="font-mono-num font-bold text-amber-300">
                Cap: ₹{userTeam.auction_salary_cap_cr.toFixed(0)} Cr
              </span>
            </div>
          )}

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
                {retainedCount} / {isMegaAuction ? MAX_MEGA_RETENTIONS : userSquad.length}{' '}
                <span className="text-[11px] font-semibold text-slate-400">
                  ({retainedOS} OS)
                </span>
              </div>
              {isMegaAuction && megaPlan && (
                <div className="mt-0.5 text-[10px] font-bold text-slate-400">
                  <span className={megaPlan.cappedCount > MAX_MEGA_CAPPED_RETENTIONS ? 'text-red-400' : ''}>
                    {megaPlan.cappedCount}/5 Capped
                  </span>{' '}
                  •{' '}
                  <span className={megaPlan.uncappedCount > MAX_MEGA_UNCAPPED_RETENTIONS ? 'text-red-400' : ''}>
                    {megaPlan.uncappedCount}/2 Uncapped
                  </span>
                </div>
              )}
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
                {isMegaAuction ? 'Retention Cost' : 'Purse Freed'}
              </div>
              <div className="font-mono-num text-base font-black text-emerald-400">
                {isMegaAuction
                  ? `₹${retainedSalarySum.toFixed(2)} Cr`
                  : `+₹${purseFreed.toFixed(2)} Cr`}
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
              const capped = isPlayerCapped(p);
              const lastMatches = prevSeasonHasStats
                ? matchesPlayedById.get(p.player_id) ?? 0
                : matchesPlayedById.get(p.player_id);
              const willingness = !isMegaAuction
                ? evaluateRetentionWillingness(p, lastMatches)
                : { willing: true, reason: null };
              const slabAssignment = isMegaAuction && !isReleased
                ? megaPlan?.assignments.get(p.player_id)
                : undefined;
              const requiredSlab = isMegaAuction ? getRequiredRetentionSlabCr(p) : p.current_salary_cr;
              const hasIssue = isMegaAuction
                ? Boolean(slabAssignment && !slabAssignment.accepted)
                : !willingness.willing;

              return (
                <div
                  key={p.player_id}
                  className={`flex flex-col justify-between gap-2 px-3 py-2.5 transition sm:flex-row sm:items-center ${
                    hasIssue && !isReleased
                      ? 'bg-red-950/45 ring-1 ring-inset ring-red-500/40'
                      : isReleased
                      ? 'bg-red-950/25'
                      : 'hover:bg-slate-800/60'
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
                        <span
                          className={`rounded px-1.5 py-0.2 text-[9px] font-black uppercase ${
                            capped
                              ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/30'
                              : 'bg-teal-500/25 text-teal-200 border border-teal-400/30'
                          }`}
                        >
                          {capped ? 'CAPPED' : 'UNCAPPED'}
                        </span>
                        {p.is_overseas && (
                          <span className="rounded bg-amber-500/20 px-1 text-[9px] font-bold text-amber-300">
                            OS
                          </span>
                        )}
                        <RoleTags player={p} tone="dark" />
                        {p.age <= 26 && p.potential !== null && (
                          <span
                            title={`Young player potential: ${p.potential}`}
                            className="rounded border border-emerald-500/50 bg-emerald-500/20 px-1.5 py-0.2 font-mono-num text-[9px] font-black text-emerald-300 uppercase"
                          >
                            POT {p.potential}
                          </span>
                        )}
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
                        {isMegaAuction && capped && ` • Min Demand: ₹${requiredSlab} Cr`}
                      </div>
                      {(isMegaAuction
                        ? Boolean(slabAssignment && !slabAssignment.accepted)
                        : !willingness.willing) && (
                        <div className="mt-1 flex items-center gap-1 text-[10px] font-bold text-red-300">
                          <AlertTriangle className="h-3 w-3 shrink-0 text-red-400" />
                          <span>
                            {isMegaAuction ? slabAssignment?.rejectionReason : willingness.reason}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                    <div className="text-right font-mono-num">
                      {isMegaAuction && slabAssignment ? (
                        <>
                          <div
                            className={`text-xs font-extrabold ${
                              slabAssignment.accepted ? 'text-amber-300' : 'text-red-400'
                            }`}
                          >
                            ₹{slabAssignment.slabCr.toFixed(2)} Cr
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {slabAssignment.slotLabel.split(' (')[0]}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-xs font-extrabold text-emerald-400">
                            ₹{p.current_salary_cr.toFixed(2)} Cr
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {isMegaAuction ? (capped ? 'Min ₹11–18Cr' : 'Slab ₹4Cr') : 'Salary'}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="inline-flex rounded border border-slate-700 bg-slate-900 p-0.5">
                      <button
                        type="button"
                        onClick={() => isReleased && togglePlayer(p.player_id)}
                        className={`rounded-xs px-2.5 py-1 text-[11px] font-extrabold uppercase transition ${
                          !isReleased
                            ? hasIssue
                              ? 'bg-red-700 text-white'
                              : 'bg-emerald-600 text-white'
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
                    ? megaPlan?.error || 'Mega Auction retention rules violated.'
                    : miniPlan?.error || 'Retain at least 12 players to submit.'}
                </span>
              </>
            ) : (
              <>
                <TrendingUp className="h-4 w-4 text-emerald-400" />
                <span>
                  {isMegaAuction
                    ? `All 9 rival clubs cut to max 6 stars & reset to ₹${userTeam.auction_salary_cap_cr.toFixed(0)} Cr cap.`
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
