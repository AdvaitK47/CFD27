import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Send,
  X,
} from 'lucide-react';
import { getRivalryIntensity } from '../db/database';
import { getOvrTierClasses, ROLE_STYLE } from '../engine/squadEngine';
import {
  evaluateCounterOfferForAi,
  type DealLikelihoodLabel,
} from '../engine/tradeEngine';
import { useGame } from '../store/GameContext';
import type { TransferOffer } from '../types/game';
import { TeamLogo } from './TeamLogo';

interface NegotiateOfferModalProps {
  offer: TransferOffer;
  onSubmitted: (msg: string) => void;
  onClose: () => void;
}

function getBadgeStyle(label: DealLikelihoodLabel): string {
  switch (label) {
    case 'Highly Likely':
      return 'bg-emerald-600 text-white';
    case 'Likely':
      return 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
    case '50 / 50 — Tough Negotiation':
      return 'bg-amber-500/20 text-amber-300 border border-amber-500/40';
    case 'Unlikely':
      return 'bg-orange-500/20 text-orange-300 border border-orange-500/40';
    default:
      return 'bg-red-500/20 text-red-300 border border-red-500/40';
  }
}

export const NegotiateOfferModal: React.FC<NegotiateOfferModalProps> = ({
  offer,
  onSubmitted,
  onClose,
}) => {
  const { teams, players, userTeam, submitCounterOffer } = useGame();

  const aiTeam = teams.find((t) => t.team_name === offer.from_club);

  const initialAiIds = useMemo(() => {
    const c = offer.counter_json?.aiPlayersOutIds;
    return Array.isArray(c) && c.length > 0 ? (c as string[]) : offer.offered_player_ids;
  }, [offer]);

  const initialUserIds = useMemo(() => {
    const c = offer.counter_json?.userPlayersOutIds;
    return Array.isArray(c) && c.length > 0 ? (c as string[]) : [offer.requested_player_id];
  }, [offer]);

  const [aiPlayersOutIds, setAiPlayersOutIds] = useState<string[]>(initialAiIds);
  const [userPlayersOutIds, setUserPlayersOutIds] = useState<string[]>(initialUserIds);
  const [sending, setSending] = useState(false);

  const aiSquad = useMemo(
    () =>
      aiTeam
        ? players.filter((p) => p.club === aiTeam.team_name).sort((a, b) => b.overall - a.overall)
        : [],
    [players, aiTeam]
  );

  const userSquad = useMemo(
    () =>
      userTeam
        ? players.filter((p) => p.club === userTeam.team_name).sort((a, b) => b.overall - a.overall)
        : [],
    [players, userTeam]
  );

  const aiOutPlayers = useMemo(
    () => aiSquad.filter((p) => aiPlayersOutIds.includes(p.player_id)),
    [aiSquad, aiPlayersOutIds]
  );
  const userOutPlayers = useMemo(
    () => userSquad.filter((p) => userPlayersOutIds.includes(p.player_id)),
    [userSquad, userPlayersOutIds]
  );

  const evaluation = useMemo(() => {
    if (!aiTeam || !userTeam) return null;
    return evaluateCounterOfferForAi({
      aiTeam,
      userTeam,
      aiPlayersOut: aiOutPlayers,
      userPlayersOut: userOutPlayers,
      cashFromAiCr: 0,
      rivalryIntensity: getRivalryIntensity(aiTeam.team_name, userTeam.team_name),
      aiSquad,
      userSquad,
    });
  }, [aiTeam, userTeam, aiOutPlayers, userOutPlayers, aiSquad, userSquad]);

  if (!aiTeam || !userTeam || !evaluation) return null;

  const toggleAiPlayer = (id: string) => {
    setAiPlayersOutIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length >= 2
        ? [...prev.slice(1), id]
        : [...prev, id]
    );
  };

  const toggleUserPlayer = (id: string) => {
    setUserPlayersOutIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length >= 2
        ? [...prev.slice(1), id]
        : [...prev, id]
    );
  };

  const handleSend = async () => {
    if (!evaluation.legalityOk) return;
    setSending(true);
    try {
      const res = await submitCounterOffer({
        offerId: offer.offer_id,
        aiPlayersOutIds,
        userPlayersOutIds,
        cashFromAiCr: 0,
      });
      if (res.ok) {
        onSubmitted(res.message ?? 'Counter-offer sent.');
        onClose();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-2 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-slate-700 bg-[#0F172A] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-[#111827] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <TeamLogo
              shortCode={aiTeam.short_code}
              teamName={aiTeam.team_name}
              primaryColor={aiTeam.primary_color}
              secondaryColor={aiTeam.secondary_color}
              size="sm"
              tone="dark"
            />
            <div>
              <div className="text-[10px] font-bold tracking-wider text-amber-400 uppercase">
                Boardroom Counter-Offer
              </div>
              <h3 className="text-sm font-black">
                Negotiate with {aiTeam.team_name} ({aiTeam.short_code})
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {/* 2-Column Player Selectors */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {/* Left: You Receive from AI */}
            <div className="flex flex-col overflow-hidden rounded-md border border-slate-700 bg-[#1E293B]">
              <div className="flex items-center justify-between border-b border-slate-700 bg-slate-900/70 px-3 py-2 text-[11px] font-extrabold uppercase">
                <span className="text-emerald-400">
                  Receive from {aiTeam.short_code} ({aiPlayersOutIds.length}/2)
                </span>
                <span className="font-mono-num text-slate-400">
                  Purse: ₹{aiTeam.remaining_purse_cr.toFixed(1)}Cr
                </span>
              </div>
              <div className="max-h-56 divide-y divide-slate-800 overflow-y-auto">
                {aiSquad.map((p) => {
                  const selected = aiPlayersOutIds.includes(p.player_id);
                  const lockedNew = p.recently_acquired;
                  return (
                    <button
                      key={p.player_id}
                      type="button"
                      disabled={lockedNew}
                      title={
                        lockedNew
                          ? 'Just signed — club will not move a new signing immediately'
                          : undefined
                      }
                      onClick={() => !lockedNew && toggleAiPlayer(p.player_id)}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition ${
                        lockedNew
                          ? 'cursor-not-allowed bg-slate-950/60 text-slate-500 opacity-65'
                          : selected
                          ? 'bg-[#FEFCE8] font-bold text-slate-950'
                          : 'text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-xs font-mono-num text-[11px] font-extrabold ${getOvrTierClasses(
                            p.overall
                          )}`}
                        >
                          {p.overall}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 truncate font-bold">
                            <span className="truncate">
                              {p.name} {p.is_overseas ? '(OS)' : ''}
                            </span>
                            {lockedNew && (
                              <span className="shrink-0 rounded border border-cyan-400/50 bg-cyan-500/20 px-1 text-[8px] font-black text-cyan-200 uppercase">
                                NEW
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[10px] ${
                              selected ? 'text-slate-600' : 'text-slate-400'
                            }`}
                          >
                            {ROLE_STYLE[p.role].short} • ₹{p.current_salary_cr.toFixed(2)}Cr
                          </div>
                        </div>
                      </div>
                      {selected && <Check className="h-4 w-4 shrink-0 text-emerald-700" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: You Send to AI */}
            <div className="flex flex-col overflow-hidden rounded-md border border-slate-700 bg-[#1E293B]">
              <div className="flex items-center justify-between border-b border-slate-700 bg-slate-900/70 px-3 py-2 text-[11px] font-extrabold uppercase">
                <span className="text-sky-400">
                  Send from {userTeam.short_code} ({userPlayersOutIds.length}/2)
                </span>
                <span className="font-mono-num text-slate-400">
                  Purse: ₹{userTeam.remaining_purse_cr.toFixed(1)}Cr
                </span>
              </div>
              <div className="max-h-56 divide-y divide-slate-800 overflow-y-auto">
                {userSquad.map((p) => {
                  const selected = userPlayersOutIds.includes(p.player_id);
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
                      onClick={() => !lockedNew && toggleUserPlayer(p.player_id)}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition ${
                        lockedNew
                          ? 'cursor-not-allowed bg-slate-950/60 text-slate-500 opacity-65'
                          : selected
                          ? 'bg-[#FEFCE8] font-bold text-slate-950'
                          : 'text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-xs font-mono-num text-[11px] font-extrabold ${getOvrTierClasses(
                            p.overall
                          )}`}
                        >
                          {p.overall}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 truncate font-bold">
                            <span className="truncate">
                              {p.name} {p.is_overseas ? '(OS)' : ''}
                            </span>
                            {lockedNew && (
                              <span className="shrink-0 rounded border border-cyan-400/50 bg-cyan-500/20 px-1 text-[8px] font-black text-cyan-200 uppercase">
                                NEW SIGNING
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[10px] ${
                              selected ? 'text-slate-600' : 'text-slate-400'
                            }`}
                          >
                            {ROLE_STYLE[p.role].short} • ₹{p.current_salary_cr.toFixed(2)}Cr
                          </div>
                        </div>
                      </div>
                      {selected && <Check className="h-4 w-4 shrink-0 text-sky-700" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* IPL Salary Cap Impact Summary */}
          {(() => {
            const inSal = aiOutPlayers.reduce((s, p) => s + p.current_salary_cr, 0);
            const outSal = userOutPlayers.reduce((s, p) => s + p.current_salary_cr, 0);
            const netUserDelta = Number((outSal - inSal).toFixed(2));
            return (
              <div className="rounded-md border border-slate-700 bg-slate-900/85 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-300 uppercase">
                    IPL Salary Cap Impact
                  </span>
                  <span
                    className={`font-mono-num font-black ${
                      netUserDelta >= 0 ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {netUserDelta >= 0
                      ? `${userTeam.short_code} +₹${netUserDelta.toFixed(2)} Cr Purse`
                      : `${userTeam.short_code} -₹${Math.abs(netUserDelta).toFixed(2)} Cr Purse`}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  Incoming salary: ₹{inSal.toFixed(2)} Cr • Outgoing salary: ₹{outSal.toFixed(2)} Cr — contracts transfer cleanly without external club fees.
                </div>
              </div>
            );
          })()}

          {/* Live AI Likelihood & Legality */}
          <div className="rounded-md border border-slate-700 bg-[#1E293B] p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-300 uppercase">
                Rival Response Outlook
              </span>
              <span
                className={`rounded px-2.5 py-0.5 text-[11px] font-extrabold ${getBadgeStyle(
                  evaluation.likelihoodLabel
                )}`}
              >
                {evaluation.likelihoodLabel}
              </span>
            </div>

            {!evaluation.legalityOk && evaluation.legalityError ? (
              <div className="mt-2 flex items-center gap-1.5 rounded border border-red-500/40 bg-red-950/50 px-2.5 py-2 text-red-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{evaluation.legalityError}</span>
              </div>
            ) : (
              <ul className="mt-2 space-y-1 text-[11px] text-slate-300">
                {evaluation.reasons.map((r, i) => (
                  <li key={i}>• {r}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-800 bg-[#111827] px-4 py-3">
          <span className="text-[11px] text-slate-400">
            Rival board responds via Inbox in 1–2 simulated days.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-bold text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!evaluation.legalityOk || sending}
              onClick={handleSend}
              className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? 'Sending...' : 'Send Counter-Offer'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
