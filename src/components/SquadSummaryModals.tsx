import React, { useMemo } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Crown,
  Lightbulb,
  Shield,
  X,
} from 'lucide-react';
import { sortPlayingXIByBattingOrder } from '../engine/battingOrder';
import { evaluateCaptainStatus, pickDefaultCaptain } from '../engine/captainEngine';
import { evaluateSquadBalance } from '../engine/squadBalance';
import { getEffectiveOverall } from '../engine/moraleEngine';
import { getSquadSummaryStats, ROLE_STYLE } from '../engine/squadEngine';
import { generateTacticalHints } from '../engine/tacticalHints';
import type { Coach, Player, Team } from '../types/game';

interface SquadModalProps {
  team: Team;
  squad: Player[];
  playingXIIds: string[];
  coaches: Coach[];
  onClose: () => void;
}

export const SquadReportModal: React.FC<SquadModalProps> = ({
  team,
  squad,
  playingXIIds,
  onClose,
}) => {
  const stats = getSquadSummaryStats(squad);
  const xiPlayers = squad.filter((p) => playingXIIds.includes(p.player_id));
  const xiAvgOvr =
    xiPlayers.length > 0
      ? Math.round(
          xiPlayers.reduce((sum, p) => sum + getEffectiveOverall(p), 0) / xiPlayers.length
        )
      : 0;
  const xiAvgBat =
    xiPlayers.length > 0
      ? Math.round(xiPlayers.reduce((s, p) => s + p.bat, 0) / xiPlayers.length)
      : 0;
  const xiAvgBowl =
    xiPlayers.length > 0
      ? Math.round(xiPlayers.reduce((s, p) => s + p.bowl, 0) / xiPlayers.length)
      : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-[#0F172A] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-bold uppercase tracking-wide">
              {team.team_name} — Club Overview
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 text-center">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Squad Avg OVR</div>
              <div className="mt-1 font-mono-num text-lg font-extrabold text-slate-900">
                {stats.avgOvr}
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 text-center">
              <div className="text-[10px] font-bold text-slate-500 uppercase">XI Avg OVR</div>
              <div className="mt-1 font-mono-num text-lg font-extrabold text-emerald-700">
                {xiAvgOvr}
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 text-center">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Payroll</div>
              <div className="mt-1 font-mono-num text-lg font-extrabold text-slate-900">
                ₹{stats.totalSalary.toFixed(1)}Cr
              </div>
            </div>
          </div>

          <div className="rounded border border-slate-200 p-3">
            <div className="mb-2 text-xs font-bold text-slate-700 uppercase">
              Role Depth Breakdown
            </div>
            <div className="space-y-2">
              {(['Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper'] as const).map((role) => {
                const count = stats.counts[role];
                const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                const st = ROLE_STYLE[role];
                return (
                  <div key={role} className="flex items-center gap-2 text-xs">
                    <span className="w-24 font-semibold text-slate-700">{role}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full ${st.barClass}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-10 text-right font-mono-num font-bold text-slate-900">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <span>
              Playing XI Balance ({xiPlayers.length}/11):{' '}
              <strong className="font-mono-num">BAT {xiAvgBat}</strong> •{' '}
              <strong className="font-mono-num">BOWL {xiAvgBowl}</strong>
            </span>
            <span className="font-mono-num font-bold text-emerald-700">
              {team.slots_available} slots open
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const TeamTacticsModal: React.FC<SquadModalProps> = ({
  team,
  squad,
  playingXIIds,
  coaches,
  onClose,
}) => {
  const xiPlayers = useMemo(() => {
    const raw = squad.filter((p) => playingXIIds.includes(p.player_id));
    const hasManual = raw.every((p) => p.xiOrder >= 1 && p.xiOrder <= 11);
    if (hasManual && raw.length > 0) {
      return [...raw].sort((a, b) => a.xiOrder - b.xiOrder);
    }
    return sortPlayingXIByBattingOrder(raw);
  }, [squad, playingXIIds]);
  const balance = useMemo(() => evaluateSquadBalance(xiPlayers), [xiPlayers]);
  const headCoach = coaches.find((c) => c.role === 'Head Coach');
  const osInXI = xiPlayers.filter((p) => p.is_overseas).length;

  const activeCaptain = useMemo(
    () =>
      team.captain_player_id === 'NONE'
        ? null
        : squad.find((p) => p.player_id === team.captain_player_id) ??
          pickDefaultCaptain(squad),
    [squad, team.captain_player_id]
  );
  const captainEval = useMemo(
    () => evaluateCaptainStatus(activeCaptain, squad),
    [activeCaptain, squad]
  );
  const tacticalHints = useMemo(
    () => generateTacticalHints({ squad, xiPlayers, captain: activeCaptain }),
    [squad, xiPlayers, activeCaptain]
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-[#0F172A] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-wide">
              {team.team_name} — TEAM TACTICS &amp; HINTS
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <div>
              <span className="text-slate-500">Head Coach Style: </span>
              <strong className="text-slate-900">
                {headCoach ? `${headCoach.tactical_style} (${headCoach.name})` : 'Vacant'}
              </strong>
            </div>
            <span className="font-mono-num font-bold text-slate-800">
              XI: {xiPlayers.length}/11 • OS: {osInXI}/4
            </span>
          </div>

          {/* Read-Only Current Captain Summary */}
          <div
            className={`rounded-md border p-3 ${
              (!captainEval.isLeader && captainEval.winChancePenaltyPct >= 30) ||
              captainEval.fanTier === 'backlash'
                ? 'border-red-300 bg-red-50/70'
                : captainEval.winChancePenaltyPct > 0 || captainEval.fanTier === 'mixed'
                ? 'border-amber-300 bg-amber-50/60'
                : 'border-emerald-300 bg-emerald-50/50'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 uppercase">
                <Crown className="h-4 w-4 text-amber-500" />
                Current Captain:{' '}
                <span className="text-slate-950">
                  {activeCaptain ? `${activeCaptain.name} (C)` : 'Unassigned'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold">
                <span
                  className={`rounded px-2 py-0.5 uppercase ${
                    captainEval.isLeader
                      ? 'bg-emerald-600 text-white'
                      : captainEval.winChancePenaltyPct <= 5
                      ? 'bg-amber-600 text-white'
                      : 'bg-red-600 text-white'
                  }`}
                >
                  {captainEval.isLeader
                    ? 'Leader Trait'
                    : activeCaptain
                    ? `${activeCaptain.attribute} (-${captainEval.winChancePenaltyPct}%)`
                    : 'No Captain (-30%)'}
                </span>
                {activeCaptain && (
                  <span
                    className={`rounded px-2 py-0.5 font-mono-num ${
                      captainEval.fanLikeness >= 70
                        ? 'bg-sky-100 text-sky-900'
                        : captainEval.fanLikeness >= 50
                        ? 'bg-amber-200 text-amber-950'
                        : 'bg-red-200 text-red-950'
                    }`}
                  >
                    Fan Likeness {captainEval.fanLikeness}%
                  </span>
                )}
              </div>
            </div>
            <div className="mt-1 text-[11px] text-slate-600">
              Appoint or change your Captain by clicking any player in <strong>Squad → All Players</strong>.
            </div>
          </div>

          {/* Bowling & Phase Balance Breakdown */}
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-800 uppercase">
                Bowling &amp; Phase Balance
              </span>
              <span
                className={`rounded px-2 py-0.5 font-mono-num text-xs font-extrabold ${
                  balance.balanceScore >= 80
                    ? 'bg-emerald-600 text-white'
                    : balance.balanceScore >= 60
                    ? 'bg-amber-500 text-white'
                    : 'bg-red-600 text-white'
                }`}
              >
                Balance {balance.balanceScore}/100
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
              <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                <div className="text-[10px] font-medium text-slate-600">PP Attackers</div>
                <div className="font-mono-num font-extrabold text-slate-900">
                  {balance.powerplayAttackers}
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                <div className="text-[10px] font-medium text-slate-600">Anchors (≥1)</div>
                <div className="font-mono-num font-extrabold text-slate-900">
                  {balance.anchors}
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                <div className="text-[10px] font-medium text-slate-600">Finishers (≥2)</div>
                <div className="font-mono-num font-extrabold text-slate-900">
                  {balance.powerHitters}
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                <div className="text-[10px] font-medium text-slate-600">All Rounders</div>
                <div className="font-mono-num font-extrabold text-slate-900">
                  {balance.allRounders}
                </div>
              </div>
            </div>

            {/* 4 High-Contrast T20 Bowling Balance Tiles */}
            <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
              <div
                className={`rounded border px-2.5 py-1.5 ${
                  balance.pureBowlers >= 3
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : 'border-red-300 bg-red-50 text-red-950'
                }`}
              >
                <div className="text-[10px] font-bold">Pure Bowlers (≥3)</div>
                <div className="font-mono-num text-sm font-black">
                  {balance.pureBowlers}
                </div>
              </div>

              <div
                className={`rounded border px-2.5 py-1.5 ${
                  balance.bowlingOptions >= 6
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : balance.bowlingOptions === 5
                    ? 'border-amber-300 bg-amber-50 text-amber-950'
                    : 'border-red-300 bg-red-50 text-red-950'
                }`}
              >
                <div className="text-[10px] font-bold">Bowling Options (≥6)</div>
                <div className="font-mono-num text-sm font-black">
                  {balance.bowlingOptions}
                </div>
              </div>

              <div
                className={`rounded border px-2.5 py-1.5 ${
                  balance.pacers >= 3
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : 'border-red-300 bg-red-50 text-red-950'
                }`}
              >
                <div className="text-[10px] font-bold">Pacers (≥3)</div>
                <div className="font-mono-num text-sm font-black">
                  {balance.pacers}
                </div>
              </div>

              <div
                className={`rounded border px-2.5 py-1.5 ${
                  balance.spinners >= 2
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : 'border-red-300 bg-red-50 text-red-950'
                }`}
              >
                <div className="text-[10px] font-bold">Spinners (≥2)</div>
                <div className="font-mono-num text-sm font-black">
                  {balance.spinners}
                </div>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap gap-2 text-[10px] font-semibold">
              <span className="rounded border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-slate-700 font-semibold">
                Fast: <strong className="font-mono-num text-slate-900">{balance.fastBowlers}</strong> • Med: <strong className="font-mono-num text-slate-900">{balance.mediumPacers}</strong>
              </span>
              <span className="rounded border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-slate-700 font-semibold">
                Off Spin: <strong className="font-mono-num text-slate-900">{balance.offSpinners}</strong> • Leg Spin: <strong className="font-mono-num text-slate-900">{balance.legSpinners}</strong>
              </span>
            </div>
          </div>

          {/* Actionable Dynamic Tactical Hints */}
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 uppercase">
                <Lightbulb className="h-4 w-4 text-amber-500" />
                Actionable Tactical Hints
              </span>
              <span className="text-[10px] font-bold text-slate-500">
                Live Squad &amp; XI Analysis
              </span>
            </div>

            {tacticalHints.length === 0 ? (
              <div className="flex items-center gap-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                Your Playing XI, Captaincy, Batting Order, and Bowling Phases look locked in!
              </div>
            ) : (
              <div className="space-y-2">
                {tacticalHints.map((hint) => (
                  <div
                    key={hint.id}
                    className={`rounded-md border px-3 py-2 text-xs ${
                      hint.severity === 'danger'
                        ? 'border-red-300 bg-red-50 text-red-950'
                        : hint.severity === 'warning'
                        ? 'border-amber-300 bg-amber-50 text-amber-950'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {hint.severity === 'ok' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertTriangle
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            hint.severity === 'danger' ? 'text-red-600' : 'text-amber-600'
                          }`}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-white/80 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-slate-700 uppercase border border-slate-200">
                            {hint.category}
                          </span>
                          <span className="font-extrabold">{hint.title}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug opacity-90">
                          {hint.detail}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
