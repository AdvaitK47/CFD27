import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Crosshair,
  Gavel,
  Pencil,
  Search,
  Sparkles,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { getCalendarAnchors } from '../db/database';
import { buildInitialAuctionSets, isMegaAuctionSeason, roundCr } from '../engine/auctionEngine';
import { getOvrTierClasses } from '../engine/squadEngine';
import { useGame } from '../store/GameContext';
import type { AuctionTarget, Player } from '../types/game';
import { TeamLogo } from './TeamLogo';

type HubMainTab = 'pool' | 'strategy';

const ALL_SET_KEY = '__ALL__';

export const AuctionHubScreen: React.FC = () => {
  const {
    players,
    teams,
    userTeam,
    season,
    openLiveAuctionRoom,
    liveAuctionSessionActive,
    auctionTargets,
    setAuctionTarget,
    removeAuctionTarget,
  } = useGame();

  const [mainTab, setMainTab] = useState<HubMainTab>('pool');
  const [activeSetKey, setActiveSetKey] = useState<string>('marquee');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [draftMaxBid, setDraftMaxBid] = useState<string>('');
  const [draftNote, setDraftNote] = useState<string>('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const seasonNum = season?.season_number ?? 1;
  const anchors = getCalendarAnchors(seasonNum);
  const isMega = isMegaAuctionSeason(seasonNum);
  const isAuctionDayLive =
    Boolean(season) &&
    Number(season?.current_day) === anchors.AUCTION_DAY &&
    !season?.auction_completed;

  const sets = useMemo(() => buildInitialAuctionSets(players), [players]);

  const poolPlayers = useMemo(
    () =>
      players
        .filter((p) => p.club === 'Auction Pool' && !p.is_retired)
        .sort((a, b) => b.overall - a.overall || a.name.localeCompare(b.name)),
    [players]
  );

  const setLabelByPlayerId = useMemo(() => {
    const map = new Map<string, { key: string; shortLabel: string; index: number }>();
    sets.forEach((s, idx) => {
      for (const p of s.players) {
        map.set(p.player_id, { key: s.key, shortLabel: s.shortLabel, index: idx + 1 });
      }
    });
    return map;
  }, [sets]);

  const academyProspects = useMemo(
    () => poolPlayers.filter((p) => p.scouted_prospect),
    [poolPlayers]
  );

  // If currently selected set disappeared (e.g., all bought), fall back gracefully
  const resolvedSetKey = useMemo(() => {
    if (activeSetKey === ALL_SET_KEY) return ALL_SET_KEY;
    if (sets.some((s) => s.key === activeSetKey)) return activeSetKey;
    return sets[0]?.key ?? ALL_SET_KEY;
  }, [activeSetKey, sets]);

  const selectedSetObj = useMemo(
    () => sets.find((s) => s.key === resolvedSetKey) ?? null,
    [sets, resolvedSetKey]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const displayedPoolPlayers = useMemo(() => {
    if (normalizedQuery.length > 0) {
      return poolPlayers.filter((p) => {
        const hay = `${p.name} ${p.nationality} ${p.role} ${p.sub_role} ${p.archetype}`.toLowerCase();
        return hay.includes(normalizedQuery);
      });
    }
    if (resolvedSetKey === ALL_SET_KEY) return poolPlayers;
    return selectedSetObj?.players ?? [];
  }, [normalizedQuery, poolPlayers, resolvedSetKey, selectedSetObj]);

  const targetByPlayerId = useMemo(() => {
    const m = new Map<string, AuctionTarget>();
    for (const t of auctionTargets) {
      m.set(t.player_id, t);
    }
    return m;
  }, [auctionTargets]);

  const activeStrategyItems = useMemo(() => {
    const playerMap = new Map(poolPlayers.map((p) => [p.player_id, p]));
    return auctionTargets
      .map((t) => {
        const p = playerMap.get(t.player_id);
        if (!p) return null;
        const setMeta = setLabelByPlayerId.get(p.player_id);
        return {
          target: t,
          player: p,
          setIndex: setMeta?.index ?? 99,
          setLabel: setMeta?.shortLabel ?? 'Pool',
        };
      })
      .filter(
        (x): x is { target: AuctionTarget; player: Player; setIndex: number; setLabel: string } =>
          Boolean(x)
      )
      .sort((a, b) => a.setIndex - b.setIndex || b.player.overall - a.player.overall);
  }, [auctionTargets, poolPlayers, setLabelByPlayerId]);

  const strategyMetrics = useMemo(() => {
    const totalAllotted = roundCr(
      activeStrategyItems.reduce((sum, item) => sum + Number(item.target.max_bid_cr || 0), 0)
    );
    const osTargets = activeStrategyItems.filter((item) => item.player.is_overseas).length;
    const purse = userTeam?.remaining_purse_cr ?? 0;
    const openSlots = userTeam?.slots_available ?? 0;
    const openOsSlots = userTeam?.overseas_slots_available ?? 0;
    return {
      count: activeStrategyItems.length,
      osTargets,
      totalAllotted,
      purse,
      openSlots,
      openOsSlots,
      overBudget: totalAllotted > purse,
      overOsSlots: osTargets > openOsSlots,
      overTotalSlots: activeStrategyItems.length > openSlots,
    };
  }, [activeStrategyItems, userTeam]);

  const suggestDefaultMaxBid = (p: Player): number => {
    const base = Math.max(0.3, Number(p.base_price_cr || 0.3));
    if (p.overall >= 88) return roundCr(Math.max(base, 14.0));
    if (p.overall >= 84) return roundCr(Math.max(base, 9.0));
    if (p.overall >= 80) return roundCr(Math.max(base, 5.0));
    if (p.overall >= 76) return roundCr(Math.max(base, 2.5));
    return roundCr(Math.max(base, 1.0));
  };

  const openTargetEditor = (p: Player) => {
    const existing = targetByPlayerId.get(p.player_id);
    setEditingPlayerId(p.player_id);
    setDraftMaxBid(
      existing ? String(existing.max_bid_cr.toFixed(2)) : String(suggestDefaultMaxBid(p).toFixed(2))
    );
    setDraftNote(existing?.note ?? '');
    setFeedbackMsg(null);
  };

  const handleSaveTarget = async (p: Player) => {
    const base = Math.max(0.3, Number(p.base_price_cr || 0.3));
    const parsed = Number(draftMaxBid);
    if (!Number.isFinite(parsed) || parsed < base) {
      setFeedbackMsg(`Max bid must be at least ₹${base.toFixed(2)} Cr (base price).`);
      return;
    }
    const res = await setAuctionTarget({
      playerId: p.player_id,
      maxBidCr: parsed,
      note: draftNote.trim(),
    });
    if (!res.ok) {
      setFeedbackMsg(res.message ?? 'Could not save auction target.');
      return;
    }
    setEditingPlayerId(null);
    setFeedbackMsg(null);
  };

  const adjustDraftBid = (delta: number, base: number) => {
    const current = Number(draftMaxBid);
    const val = Number.isFinite(current) ? current : base;
    const next = roundCr(Math.max(base, val + delta));
    setDraftMaxBid(next.toFixed(2));
  };

  const renderInlineEditor = (p: Player, isTargeted: boolean) => {
    const base = Math.max(0.3, Number(p.base_price_cr || 0.3));
    const parsedBid = Number(draftMaxBid);
    const exceedsPurse = Number.isFinite(parsedBid) && parsedBid > (userTeam?.remaining_purse_cr ?? 0);
    const osBlocked = p.is_overseas && (userTeam?.overseas_slots_available ?? 0) <= 0;
    const slotsBlocked = (userTeam?.slots_available ?? 0) <= 0;

    return (
      <div className="mt-2 rounded-md border border-amber-300 bg-amber-50/90 p-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-black text-amber-950 uppercase">
            Set Target Strategy • {p.name}
          </div>
          <span className="font-mono-num text-[11px] font-bold text-slate-600">
            Base ₹{base.toFixed(2)} Cr • Purse ₹{(userTeam?.remaining_purse_cr ?? 0).toFixed(2)} Cr
          </span>
        </div>

        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label className="mb-1 block text-[10px] font-extrabold text-slate-700 uppercase">
              Willing Max Bid (₹ Cr)
            </label>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 font-mono-num text-xs font-black text-slate-500">
                  ₹
                </span>
                <input
                  type="number"
                  min={base}
                  step="0.25"
                  value={draftMaxBid}
                  onChange={(e) => setDraftMaxBid(e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white py-1.5 pr-7 pl-6 font-mono-num text-xs font-black text-slate-900 focus:border-amber-500 focus:outline-none"
                />
                <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] font-bold text-slate-500">
                  Cr
                </span>
              </div>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setDraftMaxBid(base.toFixed(2))}
                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
              >
                Base
              </button>
              {[0.5, 1, 2, 5].map((inc) => (
                <button
                  key={inc}
                  type="button"
                  onClick={() => adjustDraftBid(inc, base)}
                  className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                >
                  +{inc}
                </button>
              ))}
            </div>
          </div>

          <div className="sm:col-span-7">
            <label className="mb-1 block text-[10px] font-extrabold text-slate-700 uppercase">
              Strategy Note (Optional)
            </label>
            <input
              type="text"
              maxLength={80}
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder="e.g., Top priority death bowler / Backup keeper"
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
            />
            <div className="mt-1.5 flex flex-wrap items-center justify-end gap-1.5">
              {isTargeted && (
                <button
                  type="button"
                  onClick={() => {
                    void removeAuctionTarget(p.player_id);
                    setEditingPlayerId(null);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-extrabold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3 w-3" /> Remove
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditingPlayerId(null)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveTarget(p)}
                className="inline-flex items-center gap-1 rounded bg-emerald-600 px-3 py-1 text-[11px] font-black text-white shadow-xs hover:bg-emerald-500"
              >
                <Check className="h-3.5 w-3.5" /> Save Target
              </button>
            </div>
          </div>
        </div>

        {(exceedsPurse || osBlocked || slotsBlocked || feedbackMsg) && (
          <div className="mt-2 flex items-start gap-1.5 rounded bg-rose-100/90 px-2 py-1 text-[11px] font-semibold text-rose-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {feedbackMsg ??
                (slotsBlocked
                  ? 'Squad is currently full (25/25). Auto-buy cannot sign until a slot opens.'
                  : osBlocked
                    ? 'Overseas limit reached (8/8 OS). Auto-buy cannot sign another overseas player.'
                    : `Target max exceeds your current purse (₹${(userTeam?.remaining_purse_cr ?? 0).toFixed(2)} Cr). Auto-buy will cap at safe spendable purse.`)}
            </span>
          </div>
        )}
      </div>
    );
  };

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
          <div className="grid grid-cols-2 divide-x divide-slate-800 border-t border-slate-800 bg-[#111827] text-center text-xs sm:grid-cols-4">
            <div className="px-3 py-2.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Active Pool</div>
              <div className="font-mono-num text-sm font-black text-white sm:text-base">
                {poolPlayers.length} Players
              </div>
            </div>
            <div className="px-3 py-2.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Your Purse</div>
              <div className="font-mono-num text-sm font-black text-emerald-400 sm:text-base">
                ₹{userTeam?.remaining_purse_cr.toFixed(2) ?? '0.00'} Cr
              </div>
            </div>
            <div className="border-t border-slate-800 px-3 py-2.5 sm:border-t-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Open Slots</div>
              <div className="font-mono-num text-sm font-black text-amber-300 sm:text-base">
                {userTeam?.slots_available ?? 0} ({userTeam?.overseas_slots_available ?? 0} OS)
              </div>
            </div>
            <div className="border-t border-slate-800 px-3 py-2.5 sm:border-t-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Targeted Shortlist</div>
              <div className="font-mono-num text-sm font-black text-amber-400 sm:text-base">
                {strategyMetrics.count} • ₹{strategyMetrics.totalAllotted.toFixed(2)}Cr
              </div>
            </div>
          </div>
        </div>

        {/* Main Navigation Tabs (Pool Browser vs Auction Strategy) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setMainTab('pool')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-black uppercase transition ${
                mainTab === 'pool'
                  ? 'bg-[#0F172A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Gavel className="h-3.5 w-3.5" />
              Auction Pool & Sets
            </button>
            <button
              type="button"
              onClick={() => setMainTab('strategy')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-black uppercase transition ${
                mainTab === 'strategy'
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              Auction Strategy
              <span
                className={`rounded px-1.5 py-0.2 font-mono-num text-[10px] font-black ${
                  mainTab === 'strategy'
                    ? 'bg-slate-950 text-amber-300'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {strategyMetrics.count}
              </span>
            </button>
          </div>

          {academyProspects.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded bg-cyan-50 px-2.5 py-1 text-[11px] font-extrabold text-cyan-800 ring-1 ring-cyan-200">
              <Sparkles className="h-3.5 w-3.5" /> {academyProspects.length} Youth Academy Prospects in Pool
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Column: Pool Browser OR Auction Strategy */}
          <div className="space-y-4 lg:col-span-7">
            {mainTab === 'pool' ? (
              <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-black tracking-wider text-slate-800 uppercase">
                    Official Auction Sets ({sets.length} Active Pools)
                  </h2>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Click any set to browse players & mark targets
                  </span>
                </div>

                {/* Clickable Set Selector Pills */}
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setActiveSetKey(ALL_SET_KEY)}
                    className={`flex items-center justify-between rounded border px-2.5 py-2 text-left transition ${
                      resolvedSetKey === ALL_SET_KEY && normalizedQuery.length === 0
                        ? 'border-slate-900 bg-[#0F172A] text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate text-xs font-extrabold">All Pool Players</span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-black ${
                        resolvedSetKey === ALL_SET_KEY && normalizedQuery.length === 0
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-white'
                      }`}
                    >
                      {poolPlayers.length}
                    </span>
                  </button>

                  {sets.map((s) => {
                    const isActive = resolvedSetKey === s.key && normalizedQuery.length === 0;
                    return (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() => {
                          setActiveSetKey(s.key);
                          if (normalizedQuery.length > 0) setSearchQuery('');
                        }}
                        className={`flex items-center justify-between rounded border px-2.5 py-2 text-left transition ${
                          isActive
                            ? 'border-slate-900 bg-[#0F172A] text-white shadow-xs'
                            : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <span className="truncate text-xs font-bold">{s.shortLabel}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-black ${
                            isActive
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-white'
                          }`}
                        >
                          {s.players.length}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Search Input */}
                <div className="relative mt-3">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search any player across all sets by name, nationality, role, or archetype..."
                    className="w-full rounded-md border border-slate-300 bg-slate-50 py-2 pr-9 pl-9 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
                  />
                  {searchQuery.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Active List Header */}
                <div className="mt-3 mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <div className="text-[11px] font-black tracking-wider text-slate-600 uppercase">
                    {normalizedQuery.length > 0
                      ? `Search Results Across All Sets (${displayedPoolPlayers.length})`
                      : resolvedSetKey === ALL_SET_KEY
                        ? `All Auction Pool Players (${displayedPoolPlayers.length})`
                        : `${selectedSetObj?.title ?? 'Auction Set'} (${displayedPoolPlayers.length})`}
                  </div>
                </div>

                {/* Player Rows */}
                {displayedPoolPlayers.length === 0 ? (
                  <div className="rounded border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
                    {poolPlayers.length === 0
                      ? 'The Auction Pool currently has no available players.'
                      : 'No players matched your search query.'}
                  </div>
                ) : (
                  <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
                    {displayedPoolPlayers.map((p) => {
                      const target = targetByPlayerId.get(p.player_id);
                      const isEditing = editingPlayerId === p.player_id;
                      const setMeta = setLabelByPlayerId.get(p.player_id);
                      const base = Math.max(0.3, Number(p.base_price_cr || 0.3));

                      return (
                        <div
                          key={p.player_id}
                          className={`rounded-md border p-2.5 text-xs transition ${
                            target
                              ? 'border-amber-300 bg-amber-50/40'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded font-mono-num text-[11px] font-black ${getOvrTierClasses(
                                  p.overall
                                )}`}
                              >
                                {p.overall}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate font-extrabold text-slate-900">
                                    {p.name}
                                  </span>
                                  {p.is_overseas && (
                                    <span className="rounded bg-amber-100 px-1 py-0.2 text-[9px] font-black text-amber-800">
                                      OS
                                    </span>
                                  )}
                                  {p.scouted_prospect && (
                                    <span className="rounded bg-cyan-100 px-1 py-0.2 text-[9px] font-black text-cyan-800 uppercase">
                                      ACADEMY
                                    </span>
                                  )}
                                  {(normalizedQuery.length > 0 || resolvedSetKey === ALL_SET_KEY) &&
                                    setMeta && (
                                      <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[9px] font-bold text-slate-600">
                                        {setMeta.shortLabel}
                                      </span>
                                    )}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500">
                                  <span>
                                    {p.age}y • {p.nationality}
                                  </span>
                                  <span>•</span>
                                  <span className="font-semibold text-slate-700">
                                    {p.role} • {p.archetype}
                                  </span>
                                  <span>•</span>
                                  <span className="font-mono-num">
                                    BAT {p.bat} / BOWL {p.bowl}
                                    {p.age <= 24 && p.potential ? ` / POT ${p.potential}` : ''}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <div className="text-right font-mono-num">
                                <div className="text-[11px] font-extrabold text-emerald-700">
                                  Base ₹{base.toFixed(2)}Cr
                                </div>
                                {target && (
                                  <div className="text-[10px] font-black text-amber-700">
                                    Max ₹{target.max_bid_cr.toFixed(2)}Cr
                                  </div>
                                )}
                              </div>

                              {target ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openTargetEditor(p)}
                                    title="Edit target bid"
                                    className="inline-flex items-center gap-1 rounded border border-amber-400 bg-amber-100 px-2 py-1 text-[10px] font-black text-amber-900 hover:bg-amber-200"
                                  >
                                    <Pencil className="h-3 w-3" /> Target
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void removeAuctionTarget(p.player_id)}
                                    title="Remove from targets"
                                    className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:border-rose-300 hover:text-rose-600"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openTargetEditor(p)}
                                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-[10px] font-black text-slate-800 uppercase hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900"
                                >
                                  <Target className="h-3 w-3" /> Target
                                </button>
                              )}
                            </div>
                          </div>

                          {target?.note && !isEditing && (
                            <div className="mt-1.5 rounded bg-amber-100/70 px-2 py-1 text-[10px] font-semibold text-amber-900">
                              Strategy Note: {target.note}
                            </div>
                          )}

                          {isEditing && renderInlineEditor(p, Boolean(target))}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* Auction Strategy Tab */
              <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs font-black tracking-wider text-slate-800 uppercase">
                      Your Auction Strategy & Auto-Buy Shortlist
                    </h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Targeted players are flagged live during the auction. Clicking{' '}
                      <span className="font-bold text-slate-700">Skip Rest of Auction</span>{' '}
                      automatically bids up to your allotted max bid while purse &amp; slots allow.
                    </p>
                  </div>
                </div>

                {/* Budget & Slot Allocation Bar */}
                <div className="mb-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Targets</div>
                    <div className="font-mono-num text-sm font-black text-slate-900">
                      {strategyMetrics.count}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Allotted Sum</div>
                    <div
                      className={`font-mono-num text-sm font-black ${
                        strategyMetrics.overBudget ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      ₹{strategyMetrics.totalAllotted.toFixed(2)} Cr
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Purse Left</div>
                    <div className="font-mono-num text-sm font-black text-slate-900">
                      ₹{strategyMetrics.purse.toFixed(2)} Cr
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase">OS Targets / Slots</div>
                    <div
                      className={`font-mono-num text-sm font-black ${
                        strategyMetrics.overOsSlots ? 'text-rose-600' : 'text-slate-900'
                      }`}
                    >
                      {strategyMetrics.osTargets} / {strategyMetrics.openOsSlots} OS
                    </div>
                  </div>
                </div>

                {(strategyMetrics.overBudget ||
                  strategyMetrics.overOsSlots ||
                  strategyMetrics.overTotalSlots) && (
                  <div className="mb-3 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-[11px] font-semibold text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div className="space-y-0.5">
                      {strategyMetrics.overBudget && (
                        <div>
                          Allotted target sum (₹{strategyMetrics.totalAllotted.toFixed(2)} Cr)
                          exceeds your remaining purse (₹{strategyMetrics.purse.toFixed(2)} Cr).
                          Earlier sets get priority if you skip.
                        </div>
                      )}
                      {strategyMetrics.overOsSlots && (
                        <div>
                          You shortlisted {strategyMetrics.osTargets} overseas targets, but only{' '}
                          {strategyMetrics.openOsSlots} overseas slots remain.
                        </div>
                      )}
                      {strategyMetrics.overTotalSlots && (
                        <div>
                          Shortlist size ({strategyMetrics.count}) exceeds open squad slots (
                          {strategyMetrics.openSlots}).
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeStrategyItems.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
                    <Crosshair className="mx-auto h-8 w-8 text-slate-400" />
                    <div className="mt-2 text-xs font-extrabold text-slate-700 uppercase">
                      No Auction Targets Selected Yet
                    </div>
                    <p className="mx-auto mt-1 max-w-sm text-[11px] text-slate-500">
                      Browse the Auction Sets or use the search bar to shortlist players and set the
                      maximum price you are willing to pay.
                    </p>
                    <button
                      type="button"
                      onClick={() => setMainTab('pool')}
                      className="mt-3 rounded bg-[#0F172A] px-3.5 py-1.5 text-[11px] font-black text-white uppercase hover:bg-slate-800"
                    >
                      Browse Auction Sets
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activeStrategyItems.map(({ target, player: p, setLabel }) => {
                      const isEditing = editingPlayerId === p.player_id;
                      const base = Math.max(0.3, Number(p.base_price_cr || 0.3));
                      return (
                        <div
                          key={p.player_id}
                          className="rounded-md border border-amber-300 bg-amber-50/50 p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded font-mono-num text-[11px] font-black ${getOvrTierClasses(
                                  p.overall
                                )}`}
                              >
                                {p.overall}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-extrabold text-slate-900">{p.name}</span>
                                  {p.is_overseas && (
                                    <span className="rounded bg-amber-200 px-1 py-0.2 text-[9px] font-black text-amber-900">
                                      OS
                                    </span>
                                  )}
                                  <span className="rounded bg-slate-200 px-1.5 py-0.2 text-[9px] font-bold text-slate-700">
                                    {setLabel}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-600">
                                  {p.role} • {p.archetype} • Base ₹{base.toFixed(2)} Cr
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <div className="rounded border border-amber-300 bg-white px-2.5 py-1 text-right font-mono-num">
                                <div className="text-[9px] font-bold text-slate-500 uppercase">
                                  Max Bid
                                </div>
                                <div className="text-xs font-black text-emerald-700">
                                  ₹{target.max_bid_cr.toFixed(2)} Cr
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => openTargetEditor(p)}
                                className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                                title="Edit max bid"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void removeAuctionTarget(p.player_id)}
                                className="rounded border border-slate-300 bg-white p-1.5 text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                                title="Remove target"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {target.note && !isEditing && (
                            <div className="mt-1.5 text-[11px] font-semibold text-amber-900">
                              Note: {target.note}
                            </div>
                          )}

                          {isEditing && renderInlineEditor(p, true)}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Strategy Snapshot + All 10 Franchises Purse & Slots */}
          <div className="space-y-4 lg:col-span-5">
            {/* Compact Strategy Quick Card */}
            <div className="rounded-lg border border-amber-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Crosshair className="h-4 w-4 text-amber-600" />
                  <h2 className="text-xs font-black tracking-wider text-slate-800 uppercase">
                    Strategy Planner ({strategyMetrics.count})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setMainTab(mainTab === 'strategy' ? 'pool' : 'strategy')}
                  className="text-[11px] font-extrabold text-amber-700 hover:underline"
                >
                  {mainTab === 'strategy' ? 'Back to Sets →' : 'Manage Strategy →'}
                </button>
              </div>

              {activeStrategyItems.length === 0 ? (
                <p className="mt-2 text-[11px] text-slate-500">
                  No targets shortlisted yet. Click <span className="font-bold">Target</span> on any
                  player in the auction sets to set your max bid.
                </p>
              ) : (
                <div className="mt-2.5 space-y-1.5">
                  {activeStrategyItems.slice(0, 5).map(({ target, player: p }) => (
                    <div
                      key={p.player_id}
                      className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-xs font-mono-num text-[9px] font-black ${getOvrTierClasses(
                            p.overall
                          )}`}
                        >
                          {p.overall}
                        </span>
                        <span className="truncate font-bold text-slate-900">{p.name}</span>
                        {p.is_overseas && (
                          <span className="text-[9px] font-black text-amber-700">OS</span>
                        )}
                      </div>
                      <span className="font-mono-num shrink-0 font-black text-emerald-700">
                        Max ₹{target.max_bid_cr.toFixed(2)}Cr
                      </span>
                    </div>
                  ))}
                  {activeStrategyItems.length > 5 && (
                    <div className="text-center text-[10px] font-bold text-slate-500">
                      +{activeStrategyItems.length - 5} more in Strategy tab
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* All 10 Franchises Purse & Slots */}
            <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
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
    </div>
  );
};
