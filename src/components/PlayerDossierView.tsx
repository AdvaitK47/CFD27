import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Hash,
  Lock,
  ShieldAlert,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { getCalendarAnchors } from '../db/database';
import { getEffectiveOverall, getEffectivePerformanceModifier } from '../engine/moraleEngine';
import { getScoutObservation } from '../engine/progressionEngine';
import {
  getOvrTierClasses,
  getPlayerJerseyNumber,
  ROLE_STYLE,
} from '../engine/squadEngine';
import { useGame } from '../store/GameContext';
import type { Player, Team } from '../types/game';
import { CricketJerseySvg } from './CricketJerseySvg';
import { JerseyNumberModal } from './JerseyNumberModal';
import { RoleTags } from './RoleTags';

interface PlayerDossierViewProps {
  player: Player;
  team: Team;
  teammates: Player[];
  onSelectPlayer: (p: Player) => void;
  onBack: () => void;
}

const CircularRing: React.FC<{
  percent: number;
  label: string;
  sublabel: string;
  strokeColor: string;
  displayValue: string;
}> = ({ percent, label, sublabel, strokeColor, displayValue }) => {
  const r = 34;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative flex h-24 w-24 items-center justify-center">
        <svg viewBox="0 0 84 84" className="h-24 w-24 -rotate-90">
          <circle
            cx="42"
            cy="42"
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="5"
          />
          <circle
            cx="42"
            cy="42"
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono-num text-base font-extrabold text-white">
            {displayValue}
          </span>
        </div>
      </div>
      <div className="mt-1 text-xs font-bold text-slate-200">{label}</div>
      <div className="text-[10px] font-medium text-slate-400">{sublabel}</div>
    </div>
  );
};

const FormSparkline: React.FC<{ form: number; seedId: string }> = ({
  form,
  seedId,
}) => {
  const points = useMemo(() => {
    const seed = seedId
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const pts: number[] = [];
    for (let i = 0; i < 8; i++) {
      const wave = Math.sin(seed * 0.4 + i * 1.1) * 1.1;
      const trend = ((i - 7) / 7) * 0.4;
      const val = Math.max(3.5, Math.min(9.9, form + wave * 0.7 - trend));
      pts.push(Number(val.toFixed(2)));
    }
    pts[7] = form;
    return pts;
  }, [form, seedId]);

  const width = 280;
  const height = 56;
  const coords = points.map((val, idx) => {
    const x = 10 + (idx / (points.length - 1)) * (width - 20);
    const y = height - 8 - ((val - 3) / 7) * (height - 16);
    return `${x},${y}`;
  });

  return (
    <div className="rounded border border-white/10 bg-white/5 px-3 py-2">
      <div className="mb-1 flex items-center justify-between text-[10px] font-bold tracking-wider text-slate-400 uppercase">
        <span>Season Form Curve</span>
        <span className="font-mono-num text-amber-300">Current: {form.toFixed(2)}</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-12 w-full">
        <polyline
          fill="none"
          stroke="rgba(255,255,255,0.65)"
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={coords.join(' ')}
        />
        {points.map((val, idx) => {
          const x = 10 + (idx / (points.length - 1)) * (width - 20);
          const y = height - 8 - ((val - 3) / 7) * (height - 16);
          return (
            <circle
              key={idx}
              cx={x}
              cy={y}
              r={idx === points.length - 1 ? 3.5 : 2}
              fill={idx === points.length - 1 ? '#10B981' : '#FFFFFF'}
            />
          );
        })}
      </svg>
    </div>
  );
};

export const PlayerDossierView: React.FC<PlayerDossierViewProps> = ({
  player: initialPlayer,
  team,
  teammates,
  onSelectPlayer,
  onBack,
}) => {
  const {
    userTeam,
    players,
    inbox,
    season,
    activeCoaches,
    activePlayingXI,
    scoutedAuctionPlayers,
    isInspectingOtherTeam,
    togglePlayingXI,
    releasePlayer,
    toggleTransferList,
    simulateMoraleDrop,
    respondToTransferRequest,
    updatePlayerJerseyNumber,
  } = useGame();

  const [confirmRelease, setConfirmRelease] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [editingJersey, setEditingJersey] = useState(false);

  const player =
    players.find((p) => p.player_id === initialPlayer.player_id) ?? initialPlayer;

  const currentIdx = teammates.findIndex((t) => t.player_id === player.player_id);
  const prevPlayer =
    teammates.length > 0
      ? teammates[(currentIdx - 1 + teammates.length) % teammates.length]
      : null;
  const nextPlayer =
    teammates.length > 0
      ? teammates[(currentIdx + 1) % teammates.length]
      : null;

  const isInXI = activePlayingXI.includes(player.player_id);
  const jerseyNum = getPlayerJerseyNumber(player);
  const perfMod = getEffectivePerformanceModifier(player);
  const effectiveOvr = getEffectiveOverall(player);
  const isOwnClub = Boolean(userTeam && player.club === userTeam.team_name);
  const isDiscoveredAuction =
    player.club === 'Auction Pool' &&
    scoutedAuctionPlayers.some((s) => s.player_id === player.player_id && s.status === 'DISCOVERED');
  const showPotential = (isOwnClub && (player.age <= 26 || player.isScouted)) || isDiscoveredAuction;
  const anchors = getCalendarAnchors(season?.season_number ?? 1);
  const isRetentionDay =
    season?.current_day === anchors.RETENTION_DAY && !season?.retention_submitted;
  const canReleaseNow = isRetentionDay || player.wantsToLeave;

  const chiefScout = activeCoaches.find((c) => c.role === 'Chief Scout');
  const observation = getScoutObservation(
    player,
    team.analytics_facility_lvl,
    chiefScout?.quality_num ?? 2
  );

  const pendingTransferMsg = inbox.find(
    (m) =>
      m.category === 'TRANSFER_REQUEST' &&
      m.action_payload?.player_id === player.player_id &&
      m.action_payload?.status === 'pending'
  );

  const handleToggleXI = async () => {
    const res = await togglePlayingXI(player.player_id);
    if (!res.ok && res.message) setFeedback(res.message);
    else setFeedback(isInXI ? 'Moved to Bench.' : 'Selected in Playing XI.');
  };

  const handleRelease = async () => {
    if (!confirmRelease) {
      setConfirmRelease(true);
      return;
    }
    const res = await releasePlayer(player.player_id);
    if (res.ok) {
      onBack();
    } else if (res.message) {
      setFeedback(res.message);
      setConfirmRelease(false);
    }
  };

  const moraleColor =
    player.morale >= 70 ? '#10B981' : player.morale >= 35 ? '#F59E0B' : '#EF4444';
  const fanColor =
    player.fan_likeness >= 70
      ? '#38BDF8'
      : player.fan_likeness >= 35
      ? '#F59E0B'
      : '#EF4444';

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-y-auto text-white"
      style={{
        background: `radial-gradient(circle at 65% 45%, ${team.primary_color}88 0%, #091022 65%, #050914 100%)`,
      }}
    >
      {/* Top Bar: Back + Teammate Cycle Arrows */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Squad
        </button>

        <div className="flex items-center gap-2">
          <span className="hidden font-mono-num text-[11px] text-slate-300 sm:inline">
            {currentIdx + 1} / {teammates.length}
          </span>
          <button
            type="button"
            disabled={!prevPlayer}
            onClick={() => {
              if (prevPlayer) {
                setConfirmRelease(false);
                setFeedback(null);
                onSelectPlayer(prevPlayer);
              }
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-30"
            aria-label="Previous teammate"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!nextPlayer}
            onClick={() => {
              if (nextPlayer) {
                setConfirmRelease(false);
                setFeedback(null);
                onSelectPlayer(nextPlayer);
              }
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-30"
            aria-label="Next teammate"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Split-Screen Stage */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 p-4 sm:p-6">
        {/* Top Left Header: Role Pill + Nationality + OS + Massive Player Name + Mini Jersey */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider text-white uppercase ${ROLE_STYLE[player.role].dotClass}`}
              >
                {player.role}
              </span>
              <span className="text-xs font-semibold text-slate-200">
                {player.nationality}
              </span>
              {player.is_overseas && (
                <span className="rounded bg-amber-500/25 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 uppercase">
                  OS
                </span>
              )}
              {player.wantsToLeave && (
                <span className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white uppercase">
                  Transfer Request!
                </span>
              )}
            </div>
            <h1 className="mt-1.5 text-2xl font-black tracking-tight text-white sm:text-4xl">
              {player.name}
            </h1>
          </div>

          {/* Circular Mini Jersey Number Badge */}
          <div className="flex items-center gap-3 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 backdrop-blur-xs">
            <CricketJerseySvg
              primaryColor={team.primary_color}
              secondaryColor={team.secondary_color}
              shortCode={team.short_code}
              jerseyNumber={jerseyNum}
              className="h-10 w-10"
            />
            <div className="pr-2 font-mono-num">
              <div className="text-[10px] font-bold text-slate-300 uppercase">Kit #</div>
              <div className="text-sm font-extrabold text-white">{jerseyNum}</div>
            </div>
            {!isInspectingOtherTeam && (
              <button
                type="button"
                onClick={() => setEditingJersey(true)}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-extrabold text-white uppercase transition hover:bg-white/25"
              >
                <Hash className="h-3 w-3" />
                Edit #
              </button>
            )}
          </div>
        </div>

        {feedback && (
          <div className="rounded border border-sky-400/40 bg-sky-950/60 px-3 py-2 text-xs font-semibold text-sky-200">
            {feedback}
          </div>
        )}

        {perfMod < 1 && (
          <div className="flex items-center gap-2 rounded border border-red-400/50 bg-red-950/70 px-3 py-2 text-xs text-red-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
            <span>
              <strong>Rejected Transfer Request (-25% Penalty):</strong> Effective Match OVR is{' '}
              <strong className="font-mono-num">{effectiveOvr}</strong> instead of{' '}
              <strong className="font-mono-num">{player.overall}</strong>.
            </span>
          </div>
        )}

        {/* 3-Column Dossier Grid */}
        <div className="grid flex-1 grid-cols-1 items-center gap-5 lg:grid-cols-12">
          {/* LEFT GLASS PANEL: Relevant Cricket Stats ONLY */}
          <div className="space-y-4 rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-md lg:col-span-5">
            {/* Top Metric Strip */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded bg-black/25 p-2 text-center">
                <div className="text-[9px] font-bold text-slate-400 uppercase">OVR</div>
                <div
                  className={`mx-auto mt-1 inline-block rounded-xs px-2 py-0.5 font-mono-num text-sm font-extrabold ${getOvrTierClasses(
                    player.overall
                  )}`}
                >
                  {player.overall}
                </div>
              </div>
              <div className="rounded bg-black/25 p-2 text-center">
                <div className="text-[9px] font-bold text-slate-400 uppercase">Salary</div>
                <div className="mt-1 font-mono-num text-xs font-extrabold text-emerald-300">
                  ₹{player.current_salary_cr.toFixed(2)} Cr
                </div>
              </div>
              <div className="rounded bg-black/25 p-2 text-center">
                <div className="text-[9px] font-bold text-slate-400 uppercase">Age</div>
                <div className="mt-1 font-mono-num text-xs font-extrabold text-white">
                  {player.age}
                </div>
              </div>
              <div className="rounded bg-black/25 p-2 text-center">
                <div className="text-[9px] font-bold text-slate-400 uppercase">Pot</div>
                <div className="mt-1 font-mono-num text-xs font-extrabold text-amber-300">
                  {showPotential ? (
                    player.potential ?? 'Peak'
                  ) : (
                    <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-400">
                      <Lock className="h-2.5 w-2.5" /> {isOwnClub ? 'Peak' : 'Hidden'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Technical Ratings Bars */}
            <div className="space-y-2">
              {[
                { label: 'BAT', val: player.bat, color: 'bg-blue-500' },
                { label: 'BOWL', val: player.bowl, color: 'bg-red-500' },
                { label: 'FIELD', val: player.field, color: 'bg-emerald-500' },
                { label: 'AGGRESSION', val: player.aggression, color: 'bg-orange-500' },
              ].map((s) => (
                <div key={s.label} className="flex items-center gap-2 text-xs">
                  <span className="w-24 font-bold text-slate-300">{s.label}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/35">
                    <div
                      className={`h-full rounded-full ${s.color}`}
                      style={{ width: `${s.val}%` }}
                    />
                  </div>
                  <span className="w-7 text-right font-mono-num font-extrabold text-white">
                    {s.val}
                  </span>
                </div>
              ))}
            </div>

            {/* Role Tags, Attribute, Special Attribute */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <RoleTags player={player} tone="dark" size="sm" />
              <span className="rounded border border-white/15 bg-white/10 px-2 py-0.5 font-semibold text-slate-200">
                {player.attribute}
              </span>
              {player.special_attribute && (
                <span className="inline-flex items-center gap-1 rounded border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-amber-200">
                  <Sparkles className="h-3 w-3" />
                  {player.special_attribute}
                </span>
              )}
            </div>

            {observation && (
              <div className="rounded border border-white/10 bg-black/25 px-3 py-2 text-[11px] text-slate-300">
                {observation}
              </div>
            )}

            {/* Season Form Sparkline */}
            <FormSparkline form={player.form} seedId={player.player_id} />

            {/* Status & Actions Row */}
            {!isInspectingOtherTeam && (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleToggleXI}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded px-3 py-2 text-xs font-extrabold transition ${
                      isInXI
                        ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                        : 'bg-white text-slate-900 hover:bg-slate-200'
                    }`}
                  >
                    {isInXI ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        In Playing XI
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-4 w-4" />
                        Select in XI
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleTransferList(player.player_id)}
                    className={`inline-flex items-center gap-1 rounded border px-3 py-2 text-xs font-bold transition ${
                      player.isTransferListed
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-white/20 bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    <Tag className="h-3.5 w-3.5" />
                    {player.isTransferListed ? 'Listed' : 'Transfer List'}
                  </button>

                  {canReleaseNow && (
                    <button
                      type="button"
                      onClick={handleRelease}
                      className={`inline-flex items-center gap-1 rounded px-3 py-2 text-xs font-bold transition ${
                        confirmRelease
                          ? 'bg-red-600 text-white hover:bg-red-500'
                          : 'border border-red-400/50 bg-red-500/20 text-red-200 hover:bg-red-500/30'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {confirmRelease ? 'Confirm Release' : 'Release'}
                    </button>
                  )}
                </div>

                {pendingTransferMsg && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-red-400/50 bg-red-950/60 px-3 py-2">
                    <span className="text-[11px] font-bold text-red-200">
                      Pending Transfer Request
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          respondToTransferRequest(pendingTransferMsg.id, 'accepted').then(
                            (r) => {
                              if (r.ok) onBack();
                            }
                          )
                        }
                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        <Check className="h-3 w-3" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          respondToTransferRequest(pendingTransferMsg.id, 'rejected')
                        }
                        className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        <X className="h-3 w-3" /> Reject (-25%)
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between rounded border border-dashed border-white/20 bg-black/20 px-3 py-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-300">
                    <AlertTriangle className="h-3 w-3 text-amber-400" />
                    Dev Test: Trigger Morale Drop & Cricket Daily
                  </span>
                  <button
                    type="button"
                    onClick={() => simulateMoraleDrop(player.player_id)}
                    className="rounded bg-amber-500 px-2 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-amber-400"
                  >
                    Simulate Morale Drop
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* CENTER-RIGHT HERO STAGE: Oversized Detailed Cricket Jersey SVG */}
          <div className="flex flex-col items-center justify-center py-2 lg:col-span-5">
            <div className="relative flex flex-col items-center">
              <div
                className="absolute inset-0 -z-10 rounded-full opacity-35 blur-3xl"
                style={{ backgroundColor: team.primary_color }}
              />
              <CricketJerseySvg
                primaryColor={team.primary_color}
                secondaryColor={team.secondary_color}
                shortCode={team.short_code}
                jerseyNumber={jerseyNum}
                surname={player.name}
                showSurname
                className="h-64 w-64 drop-shadow-2xl sm:h-80 sm:w-80"
              />
              <div className="mt-2 rounded-full border border-white/15 bg-black/40 px-4 py-1 text-xs font-bold tracking-wider text-slate-200 uppercase">
                {team.team_name} • {player.sub_role}
              </div>
            </div>
          </div>

          {/* FAR-RIGHT CIRCULAR PROGRESS RINGS */}
          <div className="flex flex-row items-center justify-around gap-4 rounded-xl border border-white/10 bg-white/5 p-4 lg:col-span-2 lg:flex-col lg:py-6">
            <CircularRing
              percent={player.morale}
              displayValue={`${player.morale}%`}
              label="Morale"
              sublabel={player.morale_status}
              strokeColor={moraleColor}
            />
            <CircularRing
              percent={player.fan_likeness}
              displayValue={`${player.fan_likeness}%`}
              label="Fan Likeness"
              sublabel={player.fan_likeness >= 75 ? 'Fan Favorite' : 'Supporter Pulse'}
              strokeColor={fanColor}
            />
            <CircularRing
              percent={player.form * 10}
              displayValue={`${player.form.toFixed(1)}`}
              label="Current Form"
              sublabel="Out of 10.0"
              strokeColor="#F59E0B"
            />
          </div>
        </div>
      </div>

      {editingJersey && (
        <JerseyNumberModal
          player={player}
          team={team}
          teammates={teammates}
          onSave={updatePlayerJerseyNumber}
          onClose={() => setEditingJersey(false)}
        />
      )}
    </div>
  );
};
