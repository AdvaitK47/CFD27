import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  HeartHandshake,
  Lock,
  ShieldAlert,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { getEffectiveOverall, getEffectivePerformanceModifier } from '../engine/moraleEngine';
import { getScoutObservation } from '../engine/progressionEngine';
import { getFormPillClasses, getOvrTierClasses, ROLE_STYLE } from '../engine/squadEngine';
import { useGame } from '../store/GameContext';
import type { Player, Team } from '../types/game';
import { RoleTags } from './RoleTags';

interface PlayerProfileModalProps {
  player: Player;
  team: Team;
  onClose: () => void;
}

const StatBar: React.FC<{ label: string; value: number; colorClass: string }> = ({
  label,
  value,
  colorClass,
}) => (
  <div>
    <div className="mb-1 flex items-center justify-between text-xs">
      <span className="font-semibold text-slate-600">{label}</span>
      <span className="font-mono-num font-bold text-slate-900">{value}</span>
    </div>
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
      <div
        className={`h-full rounded-full transition-all ${colorClass}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  </div>
);

export const PlayerProfileModal: React.FC<PlayerProfileModalProps> = ({
  player: initialPlayer,
  team,
  onClose,
}) => {
  const {
    userTeam,
    players,
    activeCoaches,
    activePlayingXI,
    scoutedAuctionPlayers,
    isInspectingOtherTeam,
    togglePlayingXI,
    releasePlayer,
    toggleTransferList,
    simulateMoraleDrop,
  } = useGame();

  const [confirmRelease, setConfirmRelease] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const player =
    players.find((p) => p.player_id === initialPlayer.player_id) ?? initialPlayer;

  const isInXI = activePlayingXI.includes(player.player_id);
  const roleStyle = ROLE_STYLE[player.role];
  const perfMod = getEffectivePerformanceModifier(player);
  const effectiveOvr = getEffectiveOverall(player);
  const isOwnClub = Boolean(userTeam && player.club === userTeam.team_name);
  const isDiscoveredAuction =
    player.club === 'Auction Pool' &&
    scoutedAuctionPlayers.some((s) => s.player_id === player.player_id && s.status === 'DISCOVERED');
  const showPotential = (isOwnClub && (player.age <= 26 || player.isScouted)) || isDiscoveredAuction;

  const chiefScout = activeCoaches.find((c) => c.role === 'Chief Scout');
  const observation = getScoutObservation(
    player,
    team.analytics_facility_lvl,
    chiefScout?.quality_num ?? 2
  );

  const handleToggleXI = async () => {
    const res = await togglePlayingXI(player.player_id);
    if (!res.ok && res.message) {
      setFeedback(res.message);
    } else {
      setFeedback(isInXI ? 'Removed from Playing XI.' : 'Added to Playing XI.');
    }
  };

  const handleRelease = async () => {
    if (!confirmRelease) {
      setConfirmRelease(true);
      return;
    }
    const res = await releasePlayer(player.player_id);
    if (res.ok) {
      onClose();
    } else if (res.message) {
      setFeedback(res.message);
      setConfirmRelease(false);
    }
  };

  const handleSimMorale = async () => {
    await simulateMoraleDrop(player.player_id);
    setFeedback(
      'Morale & Fan Likeness dropped below 25. Trade/Release Request sent to Inbox!'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-xs sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 bg-[#0F172A] px-4 py-3.5 text-white sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-sm ${getOvrTierClasses(
                player.overall
              )}`}
            >
              <span className="font-mono-num text-lg leading-none font-extrabold">
                {player.overall}
              </span>
              <span className="mt-0.5 text-[8px] font-bold tracking-wider uppercase opacity-90">
                OVR
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-extrabold text-white sm:text-lg">
                  {player.name}
                </h2>
                {player.is_overseas && (
                  <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 uppercase">
                    OS
                  </span>
                )}
                {player.wantsToLeave && (
                  <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white uppercase">
                    Transfer Req!
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <span className={`h-2 w-2 rounded-full ${roleStyle.dotClass}`} />
                  {player.role} ({player.sub_role})
                </span>
                <span className="text-slate-500">•</span>
                <span>
                  {player.age} yrs • {player.nationality}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <RoleTags player={player} tone="dark" />
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                    player.is_capped !== false
                      ? 'bg-indigo-500/25 text-indigo-200'
                      : 'bg-teal-500/25 text-teal-200'
                  }`}
                >
                  {player.is_capped !== false ? 'Capped' : 'Uncapped'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {feedback && (
            <div className="rounded border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-900">
              {feedback}
            </div>
          )}

          {perfMod < 1 && (
            <div className="flex items-start gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <span className="font-bold">Rejected Transfer Request Penalty (-25%):</span>{' '}
                Effective Match OVR is currently{' '}
                <strong className="font-mono-num">{effectiveOvr}</strong> instead of{' '}
                <strong className="font-mono-num">{player.overall}</strong>.
              </div>
            </div>
          )}

          {/* Top Info Strip */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Salary</div>
              <div className="mt-0.5 font-mono-num text-sm font-extrabold text-slate-900">
                ₹{player.current_salary_cr.toFixed(2)} Cr
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Form</div>
              <div className="mt-0.5">
                <span
                  className={`inline-block rounded-sm px-2 py-0.5 font-mono-num text-xs font-extrabold ${getFormPillClasses(
                    player.form
                  )}`}
                >
                  {player.form.toFixed(2)}
                </span>
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Potential</div>
              <div className="mt-0.5 flex items-center gap-1 font-mono-num text-sm font-extrabold text-slate-900">
                {showPotential ? (
                  player.potential !== null ? (
                    <span className="text-emerald-700">{player.potential}</span>
                  ) : (
                    <span className="text-xs font-semibold text-slate-500">Peak Reached</span>
                  )
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                    <Lock className="h-3 w-3" /> {isOwnClub ? 'U26 / Scout' : 'Hidden'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Core Attributes */}
          <div className="rounded-md border border-slate-200 bg-white p-3.5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-extrabold tracking-wider text-slate-700 uppercase">
                Technical & Tactical Ratings
              </h3>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                {player.attribute}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <StatBar label="Batting (BAT)" value={player.bat} colorClass="bg-blue-600" />
              <StatBar label="Bowling (BOWL)" value={player.bowl} colorClass="bg-red-600" />
              <StatBar
                label="Fielding (FIELD)"
                value={player.field}
                colorClass="bg-emerald-600"
              />
              <StatBar
                label="Aggression (AGG)"
                value={player.aggression}
                colorClass="bg-orange-500"
              />
            </div>
            {player.special_attribute && (
              <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>
                  Specialty: <strong className="text-slate-900">{player.special_attribute}</strong>
                </span>
              </div>
            )}
          </div>

          {/* Morale & Fan Likeness Meters */}
          <div className="rounded-md border border-slate-200 bg-white p-3.5">
            <h3 className="mb-3 text-xs font-extrabold tracking-wider text-slate-700 uppercase">
              Dressing Room & Fan Standing
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                    <HeartHandshake className="h-3.5 w-3.5 text-emerald-600" />
                    Morale ({player.morale_status})
                  </span>
                  <span className="font-mono-num font-bold text-slate-900">
                    {player.morale}/100
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${
                      player.morale >= 70
                        ? 'bg-emerald-600'
                        : player.morale >= 35
                        ? 'bg-amber-500'
                        : 'bg-red-600'
                    }`}
                    style={{ width: `${player.morale}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                    <Flame className="h-3.5 w-3.5 text-orange-500" />
                    Fan Likeness
                  </span>
                  <span className="font-mono-num font-bold text-slate-900">
                    {player.fan_likeness}/100
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${
                      player.fan_likeness >= 70
                        ? 'bg-sky-600'
                        : player.fan_likeness >= 35
                        ? 'bg-amber-500'
                        : 'bg-red-600'
                    }`}
                    style={{ width: `${player.fan_likeness}%` }}
                  />
                </div>
              </div>
            </div>

            {observation && (
              <div className="mt-3 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                {observation}
              </div>
            )}
          </div>

          {/* Contract & Squad Actions */}
          {!isInspectingOtherTeam ? (
            <div className="space-y-2.5 border-t border-slate-200 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleXI}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded px-3 py-2 text-xs font-bold transition ${
                    isInXI
                      ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-[#0F172A] text-white hover:bg-slate-800'
                  }`}
                >
                  {isInXI ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      In Playing XI (Tap to Bench)
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-4 w-4" />
                      Select in Playing XI
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => toggleTransferList(player.player_id)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded border px-3 py-2 text-xs font-bold transition ${
                    player.isTransferListed
                      ? 'border-amber-400 bg-amber-50 text-amber-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Tag className="h-3.5 w-3.5" />
                  {player.isTransferListed ? 'Transfer Listed' : 'Transfer List'}
                </button>

                <button
                  type="button"
                  onClick={handleRelease}
                  className={`inline-flex items-center justify-center gap-1.5 rounded px-3 py-2 text-xs font-bold transition ${
                    confirmRelease
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {confirmRelease
                    ? `Confirm Release (+₹${player.current_salary_cr.toFixed(1)}Cr)`
                    : 'Release Player'}
                </button>
              </div>

              <div className="flex items-center justify-between rounded border border-dashed border-slate-300 bg-slate-50 px-3 py-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  Dev Tool: Test Trade Request Inbox drama
                </span>
                <button
                  type="button"
                  onClick={handleSimMorale}
                  className="rounded bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                >
                  Simulate Morale Drop
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              Inspection Mode: Switch back to your own franchise to manage squad roster or Playing XI.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
