import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BarChart3,
  Cross,
  Crown,
  Hash,
  Megaphone,
  Search,
  Send,
  Shield,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { getCalendarAnchors, isTradeWindowOpenDay } from '../db/database';
import { sortPlayingXIByBattingOrder } from '../engine/battingOrder';
import { RoleTags } from './RoleTags';
import { isPlayerCalmOrBigEgo, isPlayerLeader } from '../engine/captainEngine';
import { getLiveCapHolders } from '../engine/capsEngine';
import { getScoutObservation } from '../engine/progressionEngine';
import {
  filterAndSortSquad,
  getFormPillClasses,
  getOvrTierClasses,
  getPlayerJerseyNumber,
  getSquadSummaryStats,
  ROLE_STYLE,
  type SquadFilterTab,
  type SquadSortKey,
} from '../engine/squadEngine';
import { useGame } from '../store/GameContext';
import type { Player } from '../types/game';
import { CapBadge } from './CapBadge';
import { CricketJerseySvg } from './CricketJerseySvg';
import { DragDropPlayingXI } from './DragDropPlayingXI';
import { JerseyNumberModal } from './JerseyNumberModal';
import { SquadReportModal, TeamTacticsModal } from './SquadSummaryModals';

const FILTER_TABS: { id: SquadFilterTab; label: string }[] = [
  { id: 'All', label: 'ALL' },
  { id: 'Playing XI', label: 'PLAYING XI' },
  { id: 'Batsmen', label: 'BATSMEN' },
  { id: 'Bowlers', label: 'BOWLERS' },
  { id: 'All-Rounders', label: 'ALL-ROUNDERS' },
  { id: 'Wicketkeepers', label: 'WICKETKEEPERS' },
  { id: 'Youth (U23)', label: 'YOUTH' },
];

const SORT_OPTIONS: SquadSortKey[] = ['Overall', 'Form', 'Salary', 'Age', 'Morale'];

const MiniRing: React.FC<{
  percent: number;
  label: string;
  color: string;
}> = ({ percent, label, color }) => {
  const r = 20;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="flex items-center gap-2 rounded border border-slate-700 bg-slate-900/80 px-2.5 py-1.5">
      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
        <svg viewBox="0 0 48 48" className="h-11 w-11 -rotate-90">
          <circle
            cx="24"
            cy="24"
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="4"
          />
          <circle
            cx="24"
            cy="24"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
          />
        </svg>
        <span className="absolute font-mono-num text-[10px] font-extrabold text-white">
          {clamped}%
        </span>
      </div>
      <div className="text-[10px] font-bold text-slate-300">{label}</div>
    </div>
  );
};

const PreviewFormSparkline: React.FC<{ form: number; seedId: string }> = ({
  form,
  seedId,
}) => {
  const points = useMemo(() => {
    const seed = seedId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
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

  const width = 260;
  const height = 54;
  const coords = points.map((val, idx) => {
    const x = 10 + (idx / (points.length - 1)) * (width - 20);
    const y = height - 8 - ((val - 3) / 7) * (height - 16);
    return `${x},${y}`;
  });

  return (
    <div className="rounded border border-slate-700 bg-slate-900/75 px-3 py-2">
      <div className="mb-1 flex items-center justify-between text-[10px] font-bold tracking-wider text-slate-400 uppercase">
        <span>Season Form Curve</span>
        <span className="font-mono-num text-amber-300">{form.toFixed(2)} / 10</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-12 w-full">
        <polyline
          fill="none"
          stroke="rgba(255,255,255,0.7)"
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

export const SquadScreen: React.FC<{
  requestedFilter?: SquadFilterTab | null;
}> = ({ requestedFilter }) => {
  const {
    activeTeam,
    activeSquad,
    activePlayingXI,
    activeCoaches,
    season,
    seasonPlayerStats,
    inbox,
    playerListings,
    isInspectingOtherTeam,
    savePlayingXI,
    togglePlayingXI,
    releasePlayer,
    respondToTransferRequest,
    updatePlayerJerseyNumber,
    shopPlayerToClubs,
    setTeamCaptain,
  } = useGame();

  const [activeFilter, setActiveFilter] = useState<SquadFilterTab>('All');
  React.useEffect(() => {
    if (requestedFilter) setActiveFilter(requestedFilter);
  }, [requestedFilter]);
  const [sortBy, setSortBy] = useState<SquadSortKey>('Overall');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<'stats' | 'form'>('stats');
  const [previewFeedback, setPreviewFeedback] = useState<string | null>(null);
  const [editJerseyPlayer, setEditJerseyPlayer] = useState<Player | null>(null);
  const [confirmReleaseId, setConfirmReleaseId] = useState<string | null>(null);
  const [xiFeedback, setXiFeedback] = useState<string | null>(null);
  const [shopModalPlayer, setShopModalPlayer] = useState<Player | null>(null);
  const [shopMode, setShopMode] = useState<'swap_or_cash' | 'cash_only'>('swap_or_cash');

  const [showReport, setShowReport] = useState(false);
  const [showTactics, setShowTactics] = useState(false);

  const { orangeCapId, purpleCapId } = useMemo(
    () => getLiveCapHolders(seasonPlayerStats, season?.season_number ?? 1),
    [seasonPlayerStats, season?.season_number]
  );

  const visiblePlayers = useMemo(
    () =>
      filterAndSortSquad(
        activeSquad,
        activePlayingXI,
        activeFilter,
        sortBy,
        searchQuery
      ),
    [activeSquad, activePlayingXI, activeFilter, sortBy, searchQuery]
  );

  const selectedPlayer = useMemo(
    () =>
      visiblePlayers.find((p) => p.player_id === selectedPlayerId) ??
      visiblePlayers[0] ??
      null,
    [visiblePlayers, selectedPlayerId]
  );

  // Ordered Playing XI (sorted by xiOrder 1..11, fallback cricket batting order)
  const orderedXIPlayers = useMemo(() => {
    const rawXI = activeSquad.filter((p) => p.inPlayingXI);
    const hasManualOrder = rawXI.every((p) => p.xiOrder >= 1 && p.xiOrder <= 11);
    if (hasManualOrder && rawXI.length > 0) {
      return [...rawXI].sort((a, b) => a.xiOrder - b.xiOrder);
    }
    return sortPlayingXIByBattingOrder(rawXI);
  }, [activeSquad]);

  const xiIdSet = useMemo(
    () => new Set(orderedXIPlayers.map((p) => p.player_id)),
    [orderedXIPlayers]
  );

  const benchPlayers = useMemo(
    () =>
      activeSquad
        .filter((p) => !xiIdSet.has(p.player_id))
        .sort((a, b) => b.overall - a.overall),
    [activeSquad, xiIdSet]
  );

  const summary = useMemo(() => getSquadSummaryStats(activeSquad), [activeSquad]);

  if (!activeTeam) return null;

  const anchors = getCalendarAnchors(season?.season_number ?? 1);
  const canReleaseWindow =
    season?.current_day === anchors.RETENTION_DAY && !season?.retention_submitted;
  const isTradeOpen = isTradeWindowOpenDay(
    season?.current_day ?? 1,
    season?.season_number ?? 1
  );

  const flashXiMessage = (msg: string) => {
    setXiFeedback(msg);
    window.setTimeout(() => setXiFeedback(null), 3500);
  };

  const handleAutoOrderXI = async () => {
    if (isInspectingOtherTeam) return;
    const ordered = sortPlayingXIByBattingOrder(orderedXIPlayers);
    await savePlayingXI(ordered.map((p) => p.player_id));
    flashXiMessage('Batting order auto-sorted (Openers -> Top Order -> ARs -> Bowlers).');
  };

  const renderPreviewPanel = (player: Player, isMobileModal = false) => {
    const jerseyNum = getPlayerJerseyNumber(player);
    const canRel =
      !isInspectingOtherTeam &&
      !player.recently_acquired &&
      (canReleaseWindow || player.wantsToLeave);
    const isConfirmRel = confirmReleaseId === player.player_id;
    const isInXI = xiIdSet.has(player.player_id);
    const isOwnClub = !isInspectingOtherTeam;
    const showPotential = isOwnClub && (player.age <= 26 || player.isScouted);
    const chiefScout = activeCoaches.find((c) => c.role === 'Chief Scout');
    const scoutObs = getScoutObservation(
      player,
      activeTeam.analytics_facility_lvl,
      chiefScout?.quality_num ?? 2
    );
    const pendingTR = inbox.find(
      (m) =>
        m.category === 'TRANSFER_REQUEST' &&
        m.action_payload?.player_id === player.player_id &&
        m.action_payload?.status === 'pending'
    );

    return (
      <div className="flex flex-col gap-3 rounded-md border border-slate-700 bg-[#1E293B] p-4 text-white">
        {isMobileModal && (
          <div className="flex items-center justify-between border-b border-slate-700 pb-2">
            <span className="text-xs font-extrabold tracking-wider text-slate-300 uppercase">
              Player Preview
            </span>
            <button
              type="button"
              onClick={() => setMobilePreviewOpen(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Top Jersey + Name Header */}
        <div
          className="flex items-center gap-3 rounded-md border border-white/10 p-3"
          style={{
            background: `linear-gradient(135deg, ${activeTeam.primary_color}55 0%, #0F172A 100%)`,
          }}
        >
          <CricketJerseySvg
            primaryColor={activeTeam.primary_color}
            secondaryColor={activeTeam.secondary_color}
            shortCode={activeTeam.short_code}
            jerseyNumber={jerseyNum}
            surname={player.name}
            showSurname
            className="h-24 w-24 shrink-0 drop-shadow-lg"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-xs px-1.5 py-0.5 font-mono-num text-xs font-black ${getOvrTierClasses(
                  player.overall
                )}`}
              >
                {player.overall} OVR
              </span>
              {player.is_overseas && (
                <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                  OS
                </span>
              )}
              <span
                className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                  player.is_capped !== false
                    ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/30'
                    : 'bg-teal-500/25 text-teal-200 border border-teal-400/30'
                }`}
              >
                {player.is_capped !== false ? 'Capped' : 'Uncapped'}
              </span>
              {isInXI && (
                <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  XI
                </span>
              )}
              {player.recently_acquired && (
                <span
                  title="Recently acquired — locked until next season"
                  className="rounded border border-cyan-400/50 bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-black text-cyan-200 uppercase"
                >
                  NEW SIGNING
                </span>
              )}
              {!isInspectingOtherTeam && (
                <button
                  type="button"
                  onClick={() => setEditJerseyPlayer(player)}
                  className="inline-flex items-center gap-0.5 rounded border border-slate-600 bg-slate-800 px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold text-slate-200 hover:border-emerald-400 hover:text-white"
                  title="Edit or swap squad number"
                >
                  <Hash className="h-2.5 w-2.5 text-emerald-400" />
                  Edit #{jerseyNum}
                </button>
              )}
            </div>
            <h3 className="mt-1 truncate text-base font-black text-white">
              {player.name}
            </h3>
            <div className="text-[11px] text-slate-300">
              {player.role} • {player.age}y • {player.nationality}
            </div>
            <div className="mt-1 font-mono-num text-xs font-extrabold text-emerald-400">
              Salary: ₹{player.current_salary_cr.toFixed(2)} Cr
            </div>
          </div>
        </div>

        {/* 2 Compact Inline Tabs: Stats | Form */}
        <div className="grid grid-cols-2 gap-1 rounded border border-slate-700 bg-slate-900 p-1">
          {(
            [
              { id: 'stats', label: 'Stats' },
              { id: 'form', label: 'Form' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setPreviewTab(tab.id);
                setPreviewFeedback(null);
              }}
              className={`rounded-xs py-1 text-[11px] font-extrabold tracking-wide uppercase transition ${
                previewTab === tab.id
                  ? 'bg-[#FEFCE8] text-slate-950 shadow-2xs'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {previewTab === 'stats' ? (
          <>
            {/* Quick Metric Pills */}
            <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
              <div className="rounded bg-slate-900/75 px-1.5 py-1.5">
                <div className="font-bold text-slate-400 uppercase">Age</div>
                <div className="font-mono-num text-xs font-black text-white">
                  {player.age}y
                </div>
              </div>
              <div className="rounded bg-slate-900/75 px-1.5 py-1.5">
                <div className="font-bold text-slate-400 uppercase">Pot</div>
                <div className="font-mono-num text-xs font-black text-sky-300">
                  {showPotential ? player.potential ?? 'Peak' : isOwnClub ? 'Peak' : 'Hidden'}
                </div>
              </div>
              <div className="rounded bg-slate-900/75 px-1.5 py-1.5">
                <div className="font-bold text-slate-400 uppercase">Form</div>
                <div className="font-mono-num text-xs font-black text-amber-300">
                  {player.form.toFixed(1)}
                </div>
              </div>
              <div className="rounded bg-slate-900/75 px-1.5 py-1.5">
                <div className="font-bold text-slate-400 uppercase">Salary</div>
                <div className="font-mono-num text-xs font-black text-emerald-400">
                  ₹{player.current_salary_cr.toFixed(1)}
                </div>
              </div>
            </div>

            {/* BAT / BOWL / FIELD / AGG Bars */}
            <div className="space-y-1.5 rounded bg-slate-900/75 p-3 text-[11px]">
              {[
                { label: 'BAT', val: player.bat, cls: 'bg-blue-500' },
                { label: 'BOWL', val: player.bowl, cls: 'bg-red-500' },
                { label: 'FIELD', val: player.field, cls: 'bg-emerald-500' },
                { label: 'AGG', val: player.aggression, cls: 'bg-orange-500' },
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

            {/* Morale & Fan Likeness Rings */}
            <div className="grid grid-cols-2 gap-2">
              <MiniRing
                percent={player.morale}
                label="Morale"
                color={
                  player.morale >= 70
                    ? '#10B981'
                    : player.morale >= 45
                    ? '#F59E0B'
                    : '#EF4444'
                }
              />
              <MiniRing
                percent={player.fan_likeness}
                label="Fan Pulse"
                color={player.fan_likeness >= 70 ? '#38BDF8' : '#F59E0B'}
              />
            </div>

            {/* Role Tags, Personality & Special Attribute */}
            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
              <RoleTags player={player} tone="dark" />
              <span className="rounded border border-slate-600 bg-slate-800 px-2 py-0.5 font-semibold text-slate-200">
                {player.attribute}
              </span>
              {player.special_attribute && (
                <span className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-amber-200">
                  <Sparkles className="h-3 w-3" />
                  {player.special_attribute}
                </span>
              )}
            </div>

            {/* Captaincy Assignment & Leadership / Fan Likeness Check */}
            {(() => {
              const isCaptain = activeTeam.captain_player_id === player.player_id;
              const isLeader = isPlayerLeader(player);
              const isCalmOrEgo = isPlayerCalmOrBigEgo(player);
              const canCaptain = player.inPlayingXI && player.injuredMatchesLeft === 0;
              const capMatches = Number(player.captain_matches || 0);
              const capWins = Number(player.captain_wins || 0);
              const fanOk = player.fan_likeness >= 70;
              return (
                <div
                  className={`rounded border p-2.5 text-[11px] ${
                    isCaptain
                      ? 'border-amber-400/60 bg-amber-950/35'
                      : 'border-slate-700 bg-slate-900/75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          isLeader
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : isCalmOrEgo
                            ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                            : 'bg-red-500/15 text-red-300 border border-red-500/30'
                        }`}
                      >
                        <Crown className="h-3 w-3" />
                        {isLeader
                          ? 'Leader Trait'
                          : isCalmOrEgo
                          ? `${player.attribute} (-5% • 60%+ WR → Leader)`
                          : `Not Leader (${player.attribute})`}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold border ${
                          fanOk
                            ? 'border-sky-500/30 bg-sky-500/15 text-sky-200'
                            : player.fan_likeness >= 50
                            ? 'border-amber-500/30 bg-amber-500/15 text-amber-200'
                            : 'border-red-500/30 bg-red-500/15 text-red-200'
                        }`}
                      >
                        Fan Likeness {player.fan_likeness}%
                      </span>
                      {capMatches > 0 && (
                        <span className="rounded border border-slate-600 bg-slate-800 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-200">
                          Capt: {capWins}W/{capMatches}M ({Math.round((capWins / capMatches) * 100)}%)
                        </span>
                      )}
                    </div>

                    {!isInspectingOtherTeam && (
                      <button
                        type="button"
                        disabled={!isCaptain && !canCaptain}
                        title={
                          !isCaptain && !canCaptain
                            ? 'Only fit Playing XI players can be appointed Captain (C)'
                            : undefined
                        }
                        onClick={async () => {
                          const res = await setTeamCaptain(
                            isCaptain ? '' : player.player_id
                          );
                          setPreviewFeedback(res.message ?? null);
                        }}
                        className={`inline-flex shrink-0 items-center gap-1 rounded px-2.5 py-1 text-[10px] font-extrabold uppercase transition ${
                          !isCaptain && !canCaptain
                            ? 'cursor-not-allowed border border-slate-700 bg-slate-800 text-slate-500'
                            : isCaptain
                            ? 'border border-red-400/50 bg-red-950/70 text-red-200 hover:bg-red-900/80'
                            : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        }`}
                      >
                        <Crown className="h-3 w-3" />
                        {isCaptain
                          ? 'Remove Captain'
                          : canCaptain
                          ? 'Make Captain (C)'
                          : 'XI Required'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {previewFeedback && (
              <div className="rounded border border-sky-500/40 bg-sky-950/60 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200">
                {previewFeedback}
              </div>
            )}

            {!isInspectingOtherTeam && isTradeOpen && (
              (() => {
                const isAlreadyPitched = playerListings.some(
                  (l) => !l.resolved && l.player_id === player.player_id
                );
                const disabled = player.recently_acquired || isAlreadyPitched;
                return (
                  <button
                    type="button"
                    disabled={disabled}
                    title={
                      player.recently_acquired
                        ? 'Recently acquired — locked until next season'
                        : isAlreadyPitched
                        ? 'Already pitched to clubs — replies arriving in 1–3 days'
                        : 'Pitch player to all 9 rival franchises for Swap or All-Cash offers'
                    }
                    onClick={() => {
                      setShopMode('swap_or_cash');
                      setShopModalPlayer(player);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-[11px] font-extrabold text-amber-200 uppercase transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Megaphone className="h-3.5 w-3.5" />
                    {player.recently_acquired
                      ? 'New Signing (Trade Locked)'
                      : isAlreadyPitched
                      ? 'Pitched to Clubs (Pending)'
                      : 'Shop / Offer to Clubs'}
                  </button>
                );
              })()
            )}
          </>
        ) : (
          <div className="space-y-3">
            <PreviewFormSparkline form={player.form} seedId={player.player_id} />

            {/* Salary & Fitness Details */}
            <div className="grid grid-cols-2 gap-1.5 text-center text-[11px]">
              <div className="rounded border border-slate-700 bg-slate-900/75 p-2">
                <div className="text-[9px] font-bold text-slate-400 uppercase">Salary</div>
                <div className="mt-0.5 font-mono-num font-black text-emerald-400">
                  ₹{player.current_salary_cr.toFixed(2)} Cr
                </div>
              </div>
              <div className="rounded border border-slate-700 bg-slate-900/75 p-2">
                <div className="text-[9px] font-bold text-slate-400 uppercase">Fitness</div>
                <div
                  className={`mt-0.5 font-bold ${
                    player.injuredMatchesLeft > 0 ? 'text-red-400' : 'text-emerald-400'
                  }`}
                >
                  {player.injuredMatchesLeft > 0
                    ? `Out (${player.injuredMatchesLeft}m)`
                    : 'Fit'}
                </div>
              </div>
            </div>

            {/* Scout / Assistant Observation */}
            {scoutObs && (
              <div className="rounded border border-slate-700 bg-slate-900/60 px-3 py-2 text-[11px] leading-relaxed text-slate-300">
                <span className="font-bold text-sky-300">Backroom Report: </span>
                {scoutObs}
              </div>
            )}

            {previewFeedback && (
              <div className="rounded border border-sky-500/40 bg-sky-950/60 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200">
                {previewFeedback}
              </div>
            )}

            {/* In Playing XI / Bench Toggle + Release / Transfer Request Actions */}
            <div className="space-y-2 border-t border-slate-700 pt-2.5">
              {!isInspectingOtherTeam && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await togglePlayingXI(player.player_id);
                    setPreviewFeedback(
                      res.ok
                        ? isInXI
                          ? `${player.name} moved to Bench.`
                          : `${player.name} added to Playing XI.`
                        : res.message ?? null
                    );
                  }}
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded px-3 py-2 text-xs font-extrabold uppercase transition ${
                    isInXI
                      ? 'border border-emerald-500/40 bg-emerald-950/50 text-emerald-200 hover:bg-emerald-900/50'
                      : 'bg-emerald-600 text-white hover:bg-emerald-500'
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  {isInXI ? 'In Playing XI (Move to Bench)' : 'Select in Playing XI'}
                </button>
              )}

              {!isInspectingOtherTeam && isTradeOpen && (
                (() => {
                  const isAlreadyPitched = playerListings.some(
                    (l) => !l.resolved && l.player_id === player.player_id
                  );
                  const disabled = player.recently_acquired || isAlreadyPitched;
                  return (
                    <button
                      type="button"
                      disabled={disabled}
                      title={
                        player.recently_acquired
                          ? 'Recently acquired — locked until next season'
                          : isAlreadyPitched
                          ? 'Already pitched — replies arriving in 1–3 days'
                          : 'Circulate player to rival clubs for Trade or Cash offers'
                      }
                      onClick={() => {
                        setShopMode('swap_or_cash');
                        setShopModalPlayer(player);
                      }}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-extrabold text-amber-200 uppercase transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Megaphone className="h-3.5 w-3.5" />
                      {player.recently_acquired
                        ? 'New Signing (Locked)'
                        : isAlreadyPitched
                        ? 'Pitched to Clubs (Pending)'
                        : 'Shop / Offer to Clubs'}
                    </button>
                  );
                })()
              )}

              {canRel && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!isConfirmRel) {
                      setConfirmReleaseId(player.player_id);
                      return;
                    }
                    const res = await releasePlayer(player.player_id);
                    setConfirmReleaseId(null);
                    if (res.ok) setMobilePreviewOpen(false);
                    else if (res.message) setPreviewFeedback(res.message);
                  }}
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold transition ${
                    isConfirmRel
                      ? 'bg-red-600 text-white hover:bg-red-500'
                      : 'border border-red-500/40 bg-red-950/50 text-red-200 hover:bg-red-900/50'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {isConfirmRel
                    ? `Confirm Release (+₹${player.current_salary_cr.toFixed(2)}Cr)`
                    : 'Release Player'}
                </button>
              )}

              {pendingTR && !isInspectingOtherTeam && (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => respondToTransferRequest(pendingTR.id, 'accepted')}
                    className="flex-1 rounded bg-emerald-600 px-2 py-1.5 text-[11px] font-bold text-white"
                  >
                    Approve Req
                  </button>
                  <button
                    type="button"
                    onClick={() => respondToTransferRequest(pendingTR.id, 'rejected')}
                    className="flex-1 rounded bg-red-600 px-2 py-1.5 text-[11px] font-bold text-white"
                  >
                    Reject (-25%)
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0B1120] text-slate-100">
      {/* Top Horizontal Filter Bar */}
      <div className="shrink-0 border-b border-slate-800 bg-[#111827] px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
            {FILTER_TABS.map((tab) => {
              const isActive = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveFilter(tab.id);
                    setConfirmReleaseId(null);
                  }}
                  className={`shrink-0 rounded px-3 py-1.5 text-[11px] font-extrabold tracking-wide transition ${
                    isActive
                      ? 'bg-[#FEFCE8] text-slate-950 shadow-xs'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {tab.label}
                  {tab.id === 'Playing XI' && (
                    <span className="ml-1 font-mono-num opacity-80">
                      ({orderedXIPlayers.length}/11)
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeFilter !== 'Playing XI' && (
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search squad..."
                  className="w-36 rounded border border-slate-700 bg-slate-900 py-1 pr-2 pl-7 text-xs text-white placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none sm:w-48"
                />
              </div>
              <div className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1">
                <ArrowUpDown className="h-3 w-3 text-slate-400" />
                <select
                  aria-label="Sort squad"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SquadSortKey)}
                  className="bg-transparent text-xs font-bold text-white focus:outline-none"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} className="bg-slate-900 text-white">
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MAIN AREA: Dedicated Drag-and-Drop 2-Column Split for PLAYING XI vs EA FC Dark Rows */}
      {activeFilter === 'Playing XI' ? (
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          <div className="mx-auto max-w-[1440px]">
            <DragDropPlayingXI
              team={activeTeam}
              xiPlayers={orderedXIPlayers}
              benchPlayers={benchPlayers}
              disabled={isInspectingOtherTeam}
              showBenchFilters
              showJerseyOnRows
              feedbackText={xiFeedback}
              onChangeXI={async (nextIds) => {
                const res = await savePlayingXI(nextIds);
                if (!res.ok && res.message) flashXiMessage(res.message);
              }}
              onAutoOrder={handleAutoOrderXI}
            />
          </div>
        </div>
      ) : (
        /* EA FC / FIFA-STYLE DARK ROW LAYOUT FOR ALL / ROLE / YOUTH TABS */
        <div className="flex min-h-0 flex-1 overflow-hidden p-2 sm:p-3">
          <div className="mx-auto grid min-h-0 w-full max-w-[1440px] grid-cols-1 gap-3 lg:grid-cols-12">
            {/* LEFT / MAIN COLUMN: Compact Dark Selectable Rows */}
            <div className="flex min-h-0 flex-col overflow-x-auto overflow-y-hidden rounded-md border border-slate-700 bg-[#111827] lg:col-span-8">
              <div className="flex min-h-0 min-w-[340px] flex-1 flex-col">
                <div className="grid grid-cols-12 border-b border-slate-800 bg-slate-900 px-3 py-2 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                <span className="col-span-2 sm:col-span-1">ROLE</span>
                <span className="col-span-5 sm:col-span-4">NAME</span>
                <span className="hidden sm:col-span-3 sm:block">ARCHETYPE</span>
                <span className="col-span-1 text-center">AGE</span>
                <span className="col-span-2 sm:col-span-1 text-center">OVR</span>
                <span className="hidden sm:col-span-1 sm:block text-center">FORM</span>
                <span className="col-span-2 sm:col-span-1 text-right">SAL</span>
              </div>

              <div className="flex-1 divide-y divide-slate-800/80 overflow-y-auto">
                {visiblePlayers.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    No players match your filter.
                  </div>
                ) : (
                  visiblePlayers.map((p) => {
                    const isSelected = selectedPlayer?.player_id === p.player_id;
                    const isInXI = xiIdSet.has(p.player_id);
                    const isInj = p.injury_status.toLowerCase() !== 'fit';

                    return (
                      <button
                        key={p.player_id}
                        type="button"
                        onClick={() => {
                          setSelectedPlayerId(p.player_id);
                          setConfirmReleaseId(null);
                          if (window.innerWidth < 1024) {
                            setMobilePreviewOpen(true);
                          }
                        }}
                        className={`grid w-full grid-cols-12 items-center px-3 py-2 text-left text-xs transition ${
                          isSelected
                            ? 'bg-[#FEFCE8] font-bold text-slate-950'
                            : 'text-slate-200 hover:bg-slate-800/80'
                        }`}
                      >
                        <span className="col-span-2 flex items-center gap-1 text-[10px] font-extrabold sm:col-span-1">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${ROLE_STYLE[p.role].dotClass}`}
                          />
                          {ROLE_STYLE[p.role].short}
                        </span>

                        <span className="col-span-5 flex items-center gap-1 truncate pr-1 sm:col-span-4">
                          <span
                            title={`Morale ${p.morale}%`}
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              p.morale >= 70
                                ? 'bg-emerald-500'
                                : p.morale >= 45
                                ? 'bg-amber-400'
                                : 'bg-red-500'
                            }`}
                          />
                          <span className="truncate font-bold">{p.name}</span>
                          {activeTeam.captain_player_id === p.player_id && (
                            <span
                              title="Team Captain"
                              className="shrink-0 rounded bg-amber-400 px-1 text-[8px] font-black text-slate-950 uppercase"
                            >
                              (C)
                            </span>
                          )}
                          {p.player_id === orangeCapId && <CapBadge type="orange" compact />}
                          {p.player_id === purpleCapId && <CapBadge type="purple" compact />}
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
                          {isInXI && (
                            <span
                              className={`shrink-0 rounded px-1 text-[8px] font-extrabold ${
                                isSelected
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-emerald-600/30 text-emerald-300'
                              }`}
                            >
                              XI
                            </span>
                          )}
                          {isInj && (
                            <Cross className="h-3 w-3 shrink-0 fill-current text-red-500" />
                          )}
                          {p.wantsToLeave && (
                            <span className="shrink-0 rounded bg-red-600 px-1 text-[8px] font-extrabold text-white">
                              REQ
                            </span>
                          )}
                          {p.recently_acquired && (
                            <span
                              title="Recently acquired — locked until next season"
                              className="shrink-0 rounded border border-cyan-400/50 bg-cyan-500/20 px-1 text-[8px] font-black text-cyan-300 uppercase"
                            >
                              NEW
                            </span>
                          )}
                        </span>

                        <div className="hidden sm:col-span-3 sm:block pr-1">
                          <RoleTags player={p} tone={isSelected ? 'light' : 'dark'} />
                        </div>

                        <span className="col-span-1 text-center font-mono-num text-[11px]">
                          {p.age}
                        </span>

                        <span className="col-span-2 flex justify-center sm:col-span-1">
                          <span
                            className={`rounded-xs px-1.5 py-0.2 font-mono-num text-[11px] font-extrabold ${getOvrTierClasses(
                              p.overall
                            )}`}
                          >
                            {p.overall}
                          </span>
                        </span>

                        <span className="hidden justify-center sm:col-span-1 sm:flex">
                          <span
                            className={`rounded-xs px-1.5 py-0.2 font-mono-num text-[10px] font-bold ${getFormPillClasses(
                              p.form
                            )}`}
                          >
                            {p.form.toFixed(1)}
                          </span>
                        </span>

                        <span
                          className={`col-span-2 text-right font-mono-num text-[11px] font-bold sm:col-span-1 ${
                            isSelected ? 'text-emerald-700' : 'text-emerald-400'
                          }`}
                        >
                          ₹{p.current_salary_cr.toFixed(1)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
              </div>
            </div>

            {/* RIGHT COLUMN (Desktop Sticky Preview Panel) */}
            <div className="hidden overflow-y-auto lg:col-span-4 lg:block">
              {selectedPlayer ? (
                renderPreviewPanel(selectedPlayer)
              ) : (
                <div className="rounded-md border border-slate-700 bg-[#1E293B] p-6 text-center text-xs text-slate-400">
                  Select a player row to inspect ratings and kit.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Drawer / Modal Preview on narrow screens */}
      {mobilePreviewOpen && selectedPlayer && activeFilter !== 'Playing XI' && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-2 backdrop-blur-xs lg:hidden">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto">
            {renderPreviewPanel(selectedPlayer, true)}
          </div>
        </div>
      )}

      {/* Squad Summary Strip (sits cleanly above BottomActionDock with zero overlap) */}
      <div className="z-10 shrink-0 border-t border-slate-700 bg-[#1E293B] px-3 py-1.5 text-white sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-1.5 rounded-xs bg-blue-500" />
              BAT <strong className="font-mono-num">{summary.counts.Batsman}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-1.5 rounded-xs bg-red-500" />
              BOWL <strong className="font-mono-num">{summary.counts.Bowler}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-1.5 rounded-xs bg-orange-500" />
              AR <strong className="font-mono-num">{summary.counts['All-Rounder']}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-1.5 rounded-xs bg-emerald-500" />
              WK <strong className="font-mono-num">{summary.counts.Wicketkeeper}</strong>
            </span>
            <span className="hidden text-slate-600 sm:inline">|</span>
            <span className="font-mono-num text-slate-300">
              Squad <strong className="text-white">{summary.total}/{activeTeam.max_squad_size}</strong> • OS{' '}
              <strong className="text-amber-300">{summary.overseas}/{activeTeam.max_overseas}</strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowReport(true)}
              className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-100 hover:bg-slate-700"
            >
              <BarChart3 className="h-3.5 w-3.5 text-emerald-400" />
              Squad Report
            </button>
            <button
              type="button"
              onClick={() => setShowTactics(true)}
              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
            >
              <Shield className="h-3.5 w-3.5" />
              Team Tactics
            </button>
          </div>
        </div>
      </div>

      {showReport && (
        <SquadReportModal
          team={activeTeam}
          squad={activeSquad}
          playingXIIds={activePlayingXI}
          coaches={activeCoaches}
          onClose={() => setShowReport(false)}
        />
      )}

      {showTactics && (
        <TeamTacticsModal
          team={activeTeam}
          squad={activeSquad}
          playingXIIds={activePlayingXI}
          coaches={activeCoaches}
          onClose={() => setShowTactics(false)}
        />
      )}

      {editJerseyPlayer && (
        <JerseyNumberModal
          player={editJerseyPlayer}
          team={activeTeam}
          teammates={activeSquad}
          onSave={updatePlayerJerseyNumber}
          onClose={() => setEditJerseyPlayer(null)}
        />
      )}

      {/* Shop / Offer to Clubs Modal */}
      {shopModalPlayer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => setShopModalPlayer(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-lg border border-slate-700 bg-[#0F172A] text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 bg-[#111827] px-4 py-3">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-black tracking-wide uppercase">
                  Offer Player to Rival Clubs
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShopModalPlayer(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-4 text-xs">
              <div className="flex items-center justify-between rounded border border-slate-700 bg-[#1E293B] p-3">
                <div>
                  <div className="font-black text-white">{shopModalPlayer.name}</div>
                  <div className="mt-0.5 text-[11px] text-slate-300">
                    {shopModalPlayer.role} • {shopModalPlayer.archetype} •{' '}
                    {shopModalPlayer.age}y
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono-num text-sm font-black text-emerald-400">
                    OVR {shopModalPlayer.overall}
                  </div>
                  <div className="font-mono-num text-[11px] text-slate-300">
                    Sal ₹{shopModalPlayer.current_salary_cr.toFixed(2)} Cr
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                  Preferred Deal Structure
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'swap_or_cash',
                        title: 'Open to Swaps or Cash',
                        sub: 'Clubs pitch player swaps or cash',
                      },
                      {
                        id: 'cash_only',
                        title: 'All-Cash Only',
                        sub: 'Only purse-rich cash bids',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = shopMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setShopMode(opt.id)}
                        className={`rounded border p-2.5 text-left transition ${
                          active
                            ? 'border-amber-400 bg-amber-500/15 text-white'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-[11px] font-extrabold">{opt.title}</div>
                        <div className="mt-0.5 text-[10px] text-slate-400">{opt.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-400">
                Interested rival boards will send offers to your Inbox over the next 1–3
                simulated days. You can Accept, Negotiate, Ask for More Time, or Decline.
              </p>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-800 bg-[#111827] px-4 py-3">
              <button
                type="button"
                onClick={() => setShopModalPlayer(null)}
                className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const p = shopModalPlayer;
                  setShopModalPlayer(null);
                  const res = await shopPlayerToClubs({
                    playerId: p.player_id,
                    mode: shopMode,
                  });
                  setPreviewFeedback(res.message ?? null);
                }}
                className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white uppercase hover:bg-emerald-500"
              >
                <Send className="h-3.5 w-3.5" />
                Circulate to 9 Clubs
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
