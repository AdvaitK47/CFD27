import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Flame,
  Handshake,
  Send,
  Sparkles,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { getRivalryIntensity, isTradeWindowOpenDay } from '../db/database';
import {
  getOvrTierClasses,
  getPlayerJerseyNumber,
  ROLE_STYLE,
} from '../engine/squadEngine';
import {
  evaluateTradeOffer,
  type DealLikelihoodLabel,
  type TradeRollOutcome,
} from '../engine/tradeEngine';
import { useGame } from '../store/GameContext';
import type { TransferOffer } from '../types/game';
import { CricketJerseySvg } from './CricketJerseySvg';
import { NegotiateOfferModal } from './NegotiateOfferModal';
import { RoleTags } from './RoleTags';
import { TeamLogo } from './TeamLogo';

type TransferSubTab = 'club_squad' | 'sent_offers' | 'received_offers';

function getLikelihoodBadgeClasses(label: DealLikelihoodLabel): string {
  switch (label) {
    case 'Highly Likely':
      return 'bg-emerald-600 text-white';
    case 'Likely':
      return 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
    case '50 / 50 — Tough Negotiation':
      return 'bg-amber-500/20 text-amber-300 border border-amber-500/40';
    case 'Unlikely':
      return 'bg-orange-500/20 text-orange-300 border border-orange-500/40';
    case 'Highly Unlikely':
      return 'bg-red-500/20 text-red-300 border border-red-500/40';
    default:
      return 'bg-slate-700 text-slate-300';
  }
}

function getRivalryTag(intensity: number): { label: string; cls: string } {
  if (intensity >= 80) {
    return { label: `Fierce Rivals (${intensity})`, cls: 'bg-red-600 text-white' };
  }
  if (intensity >= 65) {
    return { label: `Derby (${intensity})`, cls: 'bg-amber-500 text-slate-950' };
  }
  return { label: `Neutral (${intensity})`, cls: 'bg-slate-700 text-slate-200' };
}

const HexBadge: React.FC<{ label: string; sub?: string; accent?: string }> = ({
  label,
  sub,
  accent = '#38BDF8',
}) => (
  <div className="flex items-center gap-2 rounded border border-white/10 bg-black/30 px-2.5 py-1.5">
    <svg viewBox="0 0 32 36" className="h-7 w-7 shrink-0" aria-hidden="true">
      <polygon
        points="16,2 30,9 30,27 16,34 2,27 2,9"
        fill="#0F172A"
        stroke={accent}
        strokeWidth="2.5"
      />
      <circle cx="16" cy="18" r="4.5" fill={accent} />
    </svg>
    <div className="min-w-0 leading-tight">
      <div className="truncate text-[11px] font-extrabold text-white">{label}</div>
      {sub && <div className="truncate text-[9px] text-slate-400">{sub}</div>}
    </div>
  </div>
);

export const TransfersScreen: React.FC = () => {
  const {
    teams,
    players,
    season,
    userTeam,
    transferOffers,
    submitTradeOffer,
    respondToIncomingTradeOffer,
    askMoreTimeOnOffer,
  } = useGame();

  const currentDay = season?.current_day ?? 1;
  const isTradeOpen = isTradeWindowOpenDay(currentDay, season?.season_number ?? 1);

  const [subTab, setSubTab] = useState<TransferSubTab>('club_squad');
  // Step 1: DO NOT pre-select a club! User picks from the 9 rival franchise cards first.
  const [selectedRivalName, setSelectedRivalName] = useState<string | null>(null);
  const [targetPlayerId, setTargetPlayerId] = useState<string>('');
  const [showOfferBuilder, setShowOfferBuilder] = useState<boolean>(true);
  const [offeredPlayerIds, setOfferedPlayerIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [negotiationModal, setNegotiationModal] = useState<TradeRollOutcome | null>(null);
  const [negotiatingOffer, setNegotiatingOffer] = useState<TransferOffer | null>(null);

  const rivalTeams = useMemo(
    () => teams.filter((t) => t.team_id !== userTeam?.team_id),
    [teams, userTeam]
  );

  const userSquad = useMemo(
    () =>
      players
        .filter((p) => p.club === userTeam?.team_name)
        .sort((a, b) => b.overall - a.overall),
    [players, userTeam]
  );

  const selectedRival = useMemo(
    () =>
      selectedRivalName
        ? teams.find((t) => t.team_name === selectedRivalName) ?? null
        : null,
    [teams, selectedRivalName]
  );

  const rivalSquad = useMemo(
    () =>
      selectedRival
        ? players
            .filter((p) => p.club === selectedRival.team_name)
            .sort((a, b) => b.overall - a.overall)
        : [],
    [players, selectedRival]
  );

  const targetPlayer = useMemo(
    () => rivalSquad.find((p) => p.player_id === targetPlayerId) ?? rivalSquad[0] ?? null,
    [rivalSquad, targetPlayerId]
  );

  const offeredPlayers = useMemo(
    () => userSquad.filter((p) => offeredPlayerIds.includes(p.player_id)),
    [userSquad, offeredPlayerIds]
  );

  const rivalryIntensity = useMemo(() => {
    if (!userTeam || !selectedRival) return 20;
    return getRivalryIntensity(userTeam.team_name, selectedRival.team_name);
  }, [userTeam, selectedRival]);

  const liveEval = useMemo(() => {
    if (!userTeam || !selectedRival || !targetPlayer) return null;
    return evaluateTradeOffer({
      buyingTeam: userTeam,
      sellingTeam: selectedRival,
      targetPlayer,
      offeredPlayers,
      cashCr: 0,
      rivalryIntensity,
      buyingSquad: userSquad,
      sellingSquad: rivalSquad,
    });
  }, [
    userTeam,
    selectedRival,
    targetPlayer,
    offeredPlayers,
    rivalryIntensity,
    userSquad,
    rivalSquad,
  ]);

  if (!userTeam || !season) return null;

  const sentOffers = transferOffers.filter((o) => o.from_club === userTeam.team_name);
  const receivedOffers = transferOffers.filter((o) => o.to_club === userTeam.team_name);
  const pendingReceivedCount = receivedOffers.filter((o) => o.status === 'pending').length;

  const toggleOfferedPlayer = (pid: string) => {
    setOfferedPlayerIds((prev) =>
      prev.includes(pid)
        ? prev.filter((id) => id !== pid)
        : prev.length < 3
        ? [...prev, pid]
        : prev
    );
  };

  const handleSubmitTrade = async () => {
    if (!selectedRival || !targetPlayer) return;
    const { outcome, result } = await submitTradeOffer({
      sellingClub: selectedRival.team_name,
      targetPlayerId: targetPlayer.player_id,
      offeredPlayerIds,
      cashCr: 0,
    });
    if (outcome && !outcome.accepted) {
      setNegotiationModal(outcome);
    } else if (outcome?.accepted && result.message) {
      // Note: Cricket Daily tabloid modal automatically fires from GameContext on accepted trades!
      setFeedback({ ok: true, text: result.message });
    } else if (result.message) {
      setFeedback({ ok: result.ok, text: result.message });
    }
    if (result.ok) {
      setOfferedPlayerIds([]);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0B1120] text-slate-100">
      {/* Top EA FC Style Sub-Tabs */}
      <div className="border-b border-slate-800 bg-[#111827] px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'club_squad', label: 'CLUB SQUAD' },
                { id: 'sent_offers', label: `SENT OFFERS (${sentOffers.length})` },
                {
                  id: 'received_offers',
                  label: `RECEIVED OFFERS${pendingReceivedCount > 0 ? ` (${pendingReceivedCount})` : ''}`,
                },
              ] as const
            ).map((t) => {
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`rounded px-3 py-1.5 text-[11px] font-extrabold tracking-wide transition ${
                    active
                      ? 'bg-[#FEFCE8] text-slate-950 shadow-xs'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 font-mono-num text-xs font-bold text-slate-300">
            <span>
              Squad {userTeam.current_squad_size}/{userTeam.max_squad_size}
            </span>
            <span>
              OS {userTeam.overseas_players}/{userTeam.max_overseas}
            </span>
            <span className="text-emerald-400">
              Purse ₹{userTeam.remaining_purse_cr.toFixed(2)} Cr
            </span>
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-2 rounded border px-3 py-2 text-xs font-semibold ${
              feedback.ok
                ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-200'
                : 'border-red-500/40 bg-red-950/60 text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4">
        {/* TAB: SENT OFFERS */}
        {subTab === 'sent_offers' && (
          <div className="mx-auto max-w-4xl space-y-2.5">
            {sentOffers.length === 0 ? (
              <div className="rounded-md border border-slate-700 bg-[#1E293B] p-8 text-center text-xs text-slate-400">
                No outgoing trade offers submitted yet. Pick a rival franchise in CLUB SQUAD to negotiate.
              </div>
            ) : (
              sentOffers.map((o) => {
                const target = players.find((p) => p.player_id === o.requested_player_id);
                const toTeam = teams.find((t) => t.team_name === o.to_club);
                return (
                  <div
                    key={o.offer_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-700 bg-[#1E293B] p-3.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <TeamLogo
                        shortCode={toTeam?.short_code ?? o.to_club.slice(0, 2)}
                        teamName={o.to_club}
                        primaryColor={toTeam?.primary_color}
                        secondaryColor={toTeam?.secondary_color}
                        size="sm"
                        tone="dark"
                      />
                      <div>
                        <div className="font-bold text-white">
                          Day {o.day} • Offer to {o.to_club} for{' '}
                          <span className="text-emerald-400">{target?.name}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">{o.ai_reason}</div>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[10px] font-extrabold uppercase ${
                        o.status === 'accepted'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-red-950/70 text-red-300 border border-red-500/40'
                      }`}
                    >
                      {o.status === 'rejected' && <XCircle className="h-3 w-3" />}
                      {o.status}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB: RECEIVED OFFERS */}
        {subTab === 'received_offers' && (
          <div className="mx-auto max-w-4xl space-y-2.5">
            {receivedOffers.length === 0 ? (
              <div className="rounded-md border border-slate-700 bg-[#1E293B] p-8 text-center text-xs text-slate-400">
                No incoming trade proposals received from AI franchises yet.
              </div>
            ) : (
              receivedOffers.map((off) => {
                const req = players.find((p) => p.player_id === off.requested_player_id);
                const fromTeam = teams.find((t) => t.team_name === off.from_club);
                const offeredNames = off.offered_player_ids
                  .map((id) => players.find((p) => p.player_id === id)?.name ?? id)
                  .join(', ');
                return (
                  <div
                    key={off.offer_id}
                    className="flex flex-col justify-between gap-3 rounded-md border border-slate-700 bg-[#1E293B] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
                      <div className="flex items-start gap-2.5">
                        <TeamLogo
                          shortCode={fromTeam?.short_code ?? off.from_club.slice(0, 2)}
                          teamName={off.from_club}
                          primaryColor={fromTeam?.primary_color}
                          secondaryColor={fromTeam?.secondary_color}
                          size="sm"
                          tone="dark"
                        />
                        <div>
                          <div className="font-extrabold text-white">
                          {off.from_club} offer{' '}
                          {offeredNames || `All-Cash IPL Trade (absorbs ₹${(req?.current_salary_cr ?? 0).toFixed(2)} Cr salary)`}{' '}
                          for <span className="text-amber-300">{req?.name}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {off.ai_reason}
                          {off.expires_on_date ? ` • Expires ${off.expires_on_date}` : ''}
                          {off.snoozed ? ' • On Hold (Snoozed)' : ''}
                        </div>
                      </div>
                      </div>
                      {off.status !== 'pending' && (
                        <span className="rounded bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-slate-300 uppercase">
                          {off.status}
                        </span>
                      )}
                    </div>
                    {off.status === 'pending' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await respondToIncomingTradeOffer(off.offer_id, 'accepted');
                            setFeedback({ ok: r.ok, text: r.message ?? '' });
                          }}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => setNegotiatingOffer(off)}
                          className="inline-flex items-center gap-1 rounded bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500"
                        >
                          <Handshake className="h-3.5 w-3.5" />
                          Negotiate
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await askMoreTimeOnOffer(off.offer_id);
                            setFeedback({ ok: r.ok, text: r.message ?? '' });
                          }}
                          className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-950/50 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-900/50"
                        >
                          <Clock className="h-3.5 w-3.5" />
                          {off.extensions_used >= 2
                            ? 'Ask More Time (Risky! 2/2)'
                            : `More Time +3d (${off.extensions_used}/2)`}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await respondToIncomingTradeOffer(off.offer_id, 'rejected');
                            setFeedback({ ok: r.ok, text: r.message ?? '' });
                          }}
                          className="rounded border border-red-500/40 bg-red-950/60 px-3 py-1.5 text-xs font-bold text-red-200 hover:bg-red-900/60"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB: CLUB SQUAD (Step 1: Select Team Grid -> Step 2: EA FC 3-Column Trade Hub) */}
        {subTab === 'club_squad' && !selectedRival && (
          <div className="mx-auto max-w-6xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold tracking-wide text-white uppercase sm:text-base">
                  Select Target Franchise to Scout & Negotiate
                </h2>
                <p className="text-xs text-slate-400">
                  Choose one of the 9 rival clubs below to inspect their squad and submit trade offers.
                </p>
              </div>
              {!isTradeOpen && (
                <span className="rounded border border-amber-500/40 bg-amber-950/50 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                  Trade Windows: Jul 1–Dec 9 & Dec 17–Feb 10 ({season.phase})
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rivalTeams.map((t) => {
                const riv = getRivalryIntensity(userTeam.team_name, t.team_name);
                const rivTag = getRivalryTag(riv);
                return (
                  <button
                    key={t.team_id}
                    type="button"
                    onClick={() => {
                      setSelectedRivalName(t.team_name);
                      setTargetPlayerId('');
                      setOfferedPlayerIds([]);
                    }}
                    className="group flex flex-col justify-between overflow-hidden rounded-lg border border-slate-700 bg-[#1E293B] text-left shadow-sm transition hover:border-emerald-400 hover:bg-slate-800"
                  >
                    <div
                      className="h-1.5 w-full"
                      style={{ backgroundColor: t.primary_color }}
                    />
                    <div className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <TeamLogo
                            shortCode={t.short_code}
                            teamName={t.team_name}
                            primaryColor={t.primary_color}
                            secondaryColor={t.secondary_color}
                            size="lg"
                            tone="dark"
                          />
                          <div>
                            <div className="text-sm font-extrabold text-white group-hover:text-emerald-300">
                              {t.team_name}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                              <Trophy className="h-3 w-3 text-amber-400" />
                              <span>{t.titles_won} Titles</span>
                            </div>
                          </div>
                        </div>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-extrabold ${rivTag.cls}`}
                        >
                          {rivTag.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded bg-slate-900/90 p-2.5 font-mono-num text-[11px]">
                        <div>
                          <div className="text-[9px] text-slate-400 uppercase">Purse</div>
                          <div className="font-extrabold text-emerald-400">
                            ₹{t.remaining_purse_cr.toFixed(1)}Cr
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-slate-400 uppercase">Squad</div>
                          <div className="font-extrabold text-white">
                            {t.current_squad_size}/{t.max_squad_size}
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-slate-400 uppercase">Overseas</div>
                          <div className="font-extrabold text-amber-300">
                            {t.overseas_players}/{t.max_overseas}
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: EA FC-STYLE 3-COLUMN DARK TRADE HUB */}
        {subTab === 'club_squad' && selectedRival && (
          <div className="mx-auto max-w-[1440px] space-y-3">
            {/* Switch Franchise Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-700 bg-[#1E293B] px-3 py-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedRivalName(null)}
                  className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Switch Franchise
                </button>
                <div className="flex items-center gap-2.5">
                  <TeamLogo
                    shortCode={selectedRival.short_code}
                    teamName={selectedRival.team_name}
                    primaryColor={selectedRival.primary_color}
                    secondaryColor={selectedRival.secondary_color}
                    size="md"
                    tone="dark"
                  />
                  <span className="text-sm font-extrabold text-white">
                    {selectedRival.team_name}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold ${
                    getRivalryTag(rivalryIntensity).cls
                  }`}
                >
                  <Flame className="h-3 w-3" />
                  {getRivalryTag(rivalryIntensity).label}
                </span>
                {!isTradeOpen && (
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                    Trade Windows: Jul 1–Dec 9 & Dec 17–Feb 10
                  </span>
                )}
              </div>
            </div>

            {/* 3-Column EA FC Transfer Hub Grid */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              {/* LEFT COLUMN (4 cols): Selectable Squad Table */}
              <div className="flex flex-col overflow-hidden rounded-md border border-slate-700 bg-[#111827] lg:col-span-4">
                <div className="grid grid-cols-12 border-b border-slate-700 bg-slate-900 px-3 py-2 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                  <span className="col-span-2">ROLE</span>
                  <span className="col-span-5">NAME</span>
                  <span className="col-span-1 text-center">AGE</span>
                  <span className="col-span-2 text-center">OVR</span>
                  <span className="col-span-2 text-right">SAL</span>
                </div>

                <div className="max-h-[540px] divide-y divide-slate-800/80 overflow-y-auto">
                  {rivalSquad.map((p) => {
                    const isSelected = targetPlayer?.player_id === p.player_id;
                    return (
                      <button
                        key={p.player_id}
                        type="button"
                        onClick={() => setTargetPlayerId(p.player_id)}
                        className={`grid w-full grid-cols-12 items-center px-3 py-2 text-left text-xs transition ${
                          isSelected
                            ? 'bg-[#FEFCE8] font-bold text-slate-950'
                            : 'text-slate-200 hover:bg-slate-800/80'
                        }`}
                      >
                        <span className="col-span-2 flex items-center gap-1 text-[10px] font-extrabold">
                          <span
                            className={`h-2 w-2 rounded-full ${ROLE_STYLE[p.role].dotClass}`}
                          />
                          {ROLE_STYLE[p.role].short}
                        </span>
                        <span className="col-span-5 flex items-center gap-1 truncate pr-1">
                          <span className="truncate font-bold">{p.name}</span>
                          {p.is_overseas && (
                            <span
                              className={`shrink-0 rounded px-1 text-[8px] font-extrabold ${
                                isSelected
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              OS
                            </span>
                          )}
                          {p.recently_acquired && (
                            <span
                              title="Just signed — club will not move a new signing immediately"
                              className="shrink-0 rounded border border-cyan-400/50 bg-cyan-500/20 px-1 text-[8px] font-black text-cyan-200 uppercase"
                            >
                              NEW
                            </span>
                          )}
                        </span>
                        <span className="col-span-1 text-center font-mono-num text-[11px]">
                          {p.age}
                        </span>
                        <span className="col-span-2 flex justify-center">
                          <span
                            className={`rounded-xs px-1.5 py-0.2 font-mono-num text-[11px] font-extrabold ${getOvrTierClasses(
                              p.overall
                            )}`}
                          >
                            {p.overall}
                          </span>
                        </span>
                        <span className="col-span-2 text-right font-mono-num text-[11px] font-bold">
                          ₹{p.current_salary_cr.toFixed(1)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* MIDDLE COLUMN (5 cols): Target Dossier & Offer Builder */}
              <div className="space-y-3 rounded-md border border-slate-700 bg-[#1E293B] p-4 lg:col-span-5">
                {targetPlayer && liveEval ? (
                  <>
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3 border-b border-slate-700 pb-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-sm shadow-sm ${getOvrTierClasses(
                            targetPlayer.overall
                          )}`}
                        >
                          <span className="font-mono-num text-lg leading-none font-black">
                            {targetPlayer.overall}
                          </span>
                          <span className="text-[8px] font-bold uppercase opacity-85">
                            OVR
                          </span>
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-lg font-black text-white">
                              {targetPlayer.name}
                            </h3>
                            {targetPlayer.is_overseas && (
                              <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                OS
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-300">
                            {targetPlayer.role} • {targetPlayer.age} yrs •{' '}
                            {targetPlayer.nationality}
                          </div>
                        </div>
                      </div>

                      <div className="text-right font-mono-num">
                        <div className="text-[10px] font-bold text-slate-400 uppercase">
                          Salary
                        </div>
                        <div className="text-base font-black text-emerald-400">
                          ₹{targetPlayer.current_salary_cr.toFixed(2)} Cr
                        </div>
                      </div>
                    </div>

                    {/* Morale & Fan Likeness + Stat Bars */}
                    <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                      <div className="rounded bg-slate-900/80 p-2">
                        <div className="mb-1 flex justify-between">
                          <span className="text-slate-400">Morale</span>
                          <strong className="font-mono-num text-white">
                            {targetPlayer.morale}%
                          </strong>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-700">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${targetPlayer.morale}%` }}
                          />
                        </div>
                      </div>
                      <div className="rounded bg-slate-900/80 p-2">
                        <div className="mb-1 flex justify-between">
                          <span className="text-slate-400">Fan Likeness</span>
                          <strong className="font-mono-num text-white">
                            {targetPlayer.fan_likeness}%
                          </strong>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-700">
                          <div
                            className="h-full rounded-full bg-sky-500"
                            style={{ width: `${targetPlayer.fan_likeness}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Stat Bars + Hexagonal Archetype & Trait Badges */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5 rounded bg-slate-900/70 p-2.5 text-[11px]">
                        {[
                          { label: 'BAT', val: targetPlayer.bat, cls: 'bg-blue-500' },
                          { label: 'BOWL', val: targetPlayer.bowl, cls: 'bg-red-500' },
                          { label: 'FIELD', val: targetPlayer.field, cls: 'bg-emerald-500' },
                          { label: 'AGG', val: targetPlayer.aggression, cls: 'bg-orange-500' },
                        ].map((s) => (
                          <div key={s.label} className="flex items-center gap-2">
                            <span className="w-11 font-bold text-slate-400">{s.label}</span>
                            <div className="h-1.5 flex-1 rounded-full bg-slate-700">
                              <div
                                className={`h-full rounded-full ${s.cls}`}
                                style={{ width: `${s.val}%` }}
                              />
                            </div>
                            <span className="w-6 text-right font-mono-num font-bold text-white">
                              {s.val}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1.5">
                        <div className="rounded border border-slate-700 bg-slate-900/75 p-2">
                          <div className="mb-1 text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                            Roles
                          </div>
                          <RoleTags player={targetPlayer} tone="dark" />
                        </div>
                        <HexBadge
                          label={targetPlayer.attribute}
                          sub={targetPlayer.special_attribute || 'Personality'}
                          accent="#F59E0B"
                        />
                      </div>
                    </div>

                    {/* Trade Offer Builder Toggle & Controls */}
                    <div className="space-y-2.5 border-t border-slate-700 pt-3">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setShowOfferBuilder((v) => !v)}
                          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300 uppercase hover:text-amber-200"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                          {showOfferBuilder ? 'Hide Trade Package' : 'Make Trade Offer'}
                        </button>
                        <span className="font-mono-num text-[11px] text-slate-400">
                          {offeredPlayerIds.length > 0
                            ? `${offeredPlayerIds.length}/3 player swap`
                            : 'All-Cash Salary Trade'}
                        </span>
                      </div>

                      {showOfferBuilder && (
                        <>
                          <div className="max-h-36 divide-y divide-slate-800 overflow-y-auto rounded border border-slate-700 bg-slate-900">
                            {userSquad.map((p) => {
                              const checked = offeredPlayerIds.includes(p.player_id);
                              const lockedNew = p.recently_acquired;
                              return (
                                <button
                                  key={p.player_id}
                                  type="button"
                                  disabled={lockedNew}
                                  title={
                                    lockedNew
                                      ? 'Recently acquired — locked until next season'
                                      : undefined
                                  }
                                  onClick={() => !lockedNew && toggleOfferedPlayer(p.player_id)}
                                  className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[11px] transition ${
                                    lockedNew
                                      ? 'cursor-not-allowed bg-slate-950/70 text-slate-500 opacity-65'
                                      : checked
                                      ? 'bg-emerald-900/50 text-white'
                                      : 'text-slate-300 hover:bg-slate-800'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 truncate">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={lockedNew}
                                      readOnly
                                      className="h-3 w-3 accent-emerald-500"
                                    />
                                    <span className="truncate font-bold">{p.name}</span>
                                    {lockedNew ? (
                                      <span className="shrink-0 rounded border border-cyan-400/50 bg-cyan-500/20 px-1.5 py-0.2 text-[9px] font-black text-cyan-200 uppercase">
                                        NEW SIGNING
                                      </span>
                                    ) : (
                                      <span className="text-[10px] text-slate-400">
                                        ({p.overall} • {p.archetype})
                                      </span>
                                    )}
                                  </div>
                                  <span className="ml-2 shrink-0 font-mono-num font-bold text-emerald-400">
                                    ₹{p.current_salary_cr.toFixed(1)}Cr
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {(() => {
                            const outSalary = offeredPlayers.reduce((s, p) => s + p.current_salary_cr, 0);
                            const inSalary = targetPlayer.current_salary_cr;
                            const netUserDelta = Number((outSalary - inSalary).toFixed(2));
                            return (
                              <div className="rounded border border-slate-700 bg-slate-900/85 p-2.5 text-[11px]">
                                <div className="mb-1 flex items-center justify-between font-extrabold text-slate-300 uppercase">
                                  <span>IPL Salary Cap Balance</span>
                                  <span
                                    className={`font-mono-num ${
                                      netUserDelta >= 0 ? 'text-emerald-400' : 'text-amber-300'
                                    }`}
                                  >
                                    {netUserDelta >= 0
                                      ? `+₹${netUserDelta.toFixed(2)} Cr Purse Freed`
                                      : `-₹${Math.abs(netUserDelta).toFixed(2)} Cr Purse Spent`}
                                  </span>
                                </div>
                                <div className="flex flex-wrap justify-between gap-2 text-[10px] text-slate-400">
                                  <span>
                                    In: ₹{inSalary.toFixed(2)} Cr • Out: ₹{outSalary.toFixed(2)} Cr
                                  </span>
                                  <span>Contracts swap cleanly under the cap (no external fees)</span>
                                </div>
                              </div>
                            );
                          })()}
                        </>
                      )}

                      {/* Likelihood Badge + Reasons */}
                      <div className="space-y-1.5 rounded border border-slate-700 bg-slate-900/70 p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-slate-400 uppercase">
                            Deal Likelihood
                          </span>
                          <span
                            className={`rounded px-2.5 py-0.5 text-[11px] font-extrabold ${getLikelihoodBadgeClasses(
                              liveEval.likelihoodLabel
                            )}`}
                          >
                            {liveEval.likelihoodLabel}
                          </span>
                        </div>
                        <ul className="space-y-0.5 text-[10px] text-slate-300">
                          {liveEval.clubReasons.slice(0, 2).map((r, i) => (
                            <li key={`c-${i}`}>• {r}</li>
                          ))}
                          {liveEval.playerReasons.slice(0, 2).map((r, i) => (
                            <li key={`p-${i}`}>• {r}</li>
                          ))}
                        </ul>
                        {liveEval.legalityOk && (
                          <div className="flex items-center gap-1 text-[10px] text-amber-300">
                            <Sparkles className="h-3 w-3 shrink-0" />
                            <span>Minimum 1% Shock Blockbuster Move chance active.</span>
                          </div>
                        )}
                      </div>

                      {!liveEval.legalityOk && (
                        <div className="flex items-start gap-1.5 rounded border border-red-500/40 bg-red-950/60 px-2.5 py-1.5 text-[11px] font-bold text-red-200">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                          <span>{liveEval.legalityError}</span>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={!isTradeOpen || !liveEval.legalityOk}
                        onClick={handleSubmitTrade}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#16A34A] px-4 py-2 text-xs font-extrabold text-white uppercase shadow-sm transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Submit Trade Offer
                      </button>
                    </div>
                  </>
                ) : null}
              </div>

              {/* RIGHT COLUMN (3 cols): Target Player Jersey Showcase */}
              <div
                className="flex flex-col items-center justify-between overflow-hidden rounded-md border border-slate-700 p-5 text-center lg:col-span-3"
                style={{
                  background: `radial-gradient(circle at 50% 42%, ${selectedRival.primary_color}66 0%, #0F172A 72%)`,
                }}
              >
                {targetPlayer ? (
                  <>
                    <div className="flex w-full items-center justify-between">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-full border-2 text-xs font-black text-white shadow-sm"
                        style={{
                          backgroundColor: selectedRival.primary_color,
                          borderColor: selectedRival.secondary_color,
                        }}
                      >
                        {selectedRival.short_code}
                      </div>
                      <span className="rounded bg-black/40 px-2.5 py-1 font-mono-num text-xs font-extrabold text-white">
                        Kit #{getPlayerJerseyNumber(targetPlayer)}
                      </span>
                    </div>

                    <div className="my-4 flex flex-col items-center">
                      <CricketJerseySvg
                        primaryColor={selectedRival.primary_color}
                        secondaryColor={selectedRival.secondary_color}
                        shortCode={selectedRival.short_code}
                        jerseyNumber={getPlayerJerseyNumber(targetPlayer)}
                        surname={targetPlayer.name}
                        showSurname
                        className="h-56 w-56 drop-shadow-2xl"
                      />
                    </div>

                    <div className="w-full rounded border border-white/10 bg-black/40 p-3">
                      <div className="text-sm font-black text-white">{targetPlayer.name}</div>
                      <div className="mt-0.5 text-[11px] font-semibold text-slate-300">
                        {selectedRival.team_name} • {targetPlayer.sub_role}
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Negotiation Declined Modal */}
      {negotiationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-lg border border-slate-700 bg-[#1E293B] text-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide">
                {negotiationModal.accepted ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-400" />
                )}
                {negotiationModal.accepted ? 'Trade Accepted' : 'Trade Declined'}
              </div>
              <button
                type="button"
                onClick={() => setNegotiationModal(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4">
              <h3 className="text-sm font-extrabold text-white">
                {negotiationModal.headline}
              </h3>
              <p className="text-xs leading-relaxed text-slate-300">
                {negotiationModal.quote}
              </p>
              <button
                type="button"
                onClick={() => setNegotiationModal(null)}
                className="w-full rounded bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {negotiatingOffer && (
        <NegotiateOfferModal
          offer={negotiatingOffer}
          onSubmitted={(text) => setFeedback({ ok: true, text })}
          onClose={() => setNegotiatingOffer(null)}
        />
      )}
    </div>
  );
};
