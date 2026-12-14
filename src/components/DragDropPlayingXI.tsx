import React, { useMemo, useState } from 'react';
import {
  closestCenter,
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Cross, GripVertical, ListOrdered, Search } from 'lucide-react';
import { getLiveCapHolders } from '../engine/capsEngine';
import {
  getFormPillClasses,
  getOvrTierClasses,
  getPlayerJerseyNumber,
  ROLE_STYLE,
} from '../engine/squadEngine';
import { useGame } from '../store/GameContext';
import type { Player, Team } from '../types/game';
import { CapBadge } from './CapBadge';
import { CricketJerseySvg } from './CricketJerseySvg';

interface DragDropPlayingXIProps {
  team: Team;
  xiPlayers: Player[];
  benchPlayers: Player[];
  disabled?: boolean;
  showBenchFilters?: boolean;
  showJerseyOnRows?: boolean;
  feedbackText?: string | null;
  onChangeXI: (nextOrderedIds: string[]) => void | Promise<void>;
  onAutoOrder: () => void | Promise<void>;
}

const DraggableBenchCard: React.FC<{
  player: Player;
  team: Team;
  disabled: boolean;
  isOrangeCap?: boolean;
  isPurpleCap?: boolean;
}> = ({ player, team, disabled, isOrangeCap, isPurpleCap }) => {
  const isInj = player.injuredMatchesLeft > 0;
  const locked = disabled || isInj;
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `bench:${player.player_id}`,
    data: { source: 'bench', player },
    disabled: locked,
  });

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
      }
    : undefined;

  const jerseyNum = getPlayerJerseyNumber(player);

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(locked ? {} : attributes)}
      {...(locked ? {} : listeners)}
      className={`flex items-center justify-between gap-2 rounded-md border p-2.5 text-left transition select-none ${
        isInj
          ? 'cursor-not-allowed border-red-900/50 bg-red-950/25 opacity-60'
          : locked
          ? 'border-slate-700 bg-[#1E293B] opacity-75'
          : isDragging
          ? 'border-emerald-400 bg-emerald-950/40 opacity-35'
          : 'cursor-grab border-slate-700 bg-[#1E293B] hover:border-emerald-500 active:cursor-grabbing'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        {!locked && (
          <GripVertical className="h-4 w-4 shrink-0 text-slate-400" />
        )}
        <CricketJerseySvg
          primaryColor={team.primary_color}
          secondaryColor={team.secondary_color}
          shortCode={team.short_code}
          jerseyNumber={jerseyNum}
          className="h-10 w-10 shrink-0"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1">
            <span
              className={`rounded-xs px-1 py-0.2 font-mono-num text-[10px] font-black ${getOvrTierClasses(
                player.overall
              )}`}
            >
              {player.overall}
            </span>
            <span className="truncate text-xs font-extrabold text-white">
              {player.name}
            </span>
            {team.captain_player_id === player.player_id && (
              <span className="rounded bg-amber-400 px-1 text-[8px] font-black text-slate-950 uppercase">
                (C)
              </span>
            )}
            {isOrangeCap && <CapBadge type="orange" compact />}
            {isPurpleCap && <CapBadge type="purple" compact />}
            {player.is_overseas && (
              <span className="rounded bg-amber-500/20 px-1 text-[8px] font-bold text-amber-300">
                OS
              </span>
            )}
            {player.recently_acquired && (
              <span className="rounded border border-cyan-400/50 bg-cyan-500/20 px-1 text-[8px] font-black text-cyan-200 uppercase">
                NEW
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-[10px] text-slate-300">
            {ROLE_STYLE[player.role].short} • {player.archetype}
          </div>
          <div className="mt-0.5 flex items-center gap-2 font-mono-num text-[10px] text-slate-400">
            <span>Form {player.form.toFixed(1)}</span>
            <span>• M {player.morale}%</span>
            {isInj && (
              <span className="inline-flex items-center gap-0.5 rounded bg-red-600 px-1 text-[9px] font-extrabold text-white">
                <Cross className="h-2.5 w-2.5 fill-current" />
                {player.injuredMatchesLeft}m
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const SortableXIRow: React.FC<{
  player: Player;
  slotIdx: number;
  team: Team;
  disabled: boolean;
  showJersey: boolean;
  isOrangeCap?: boolean;
  isPurpleCap?: boolean;
}> = ({ player, slotIdx, team, disabled, showJersey, isOrangeCap, isPurpleCap }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({
    id: `xi:${player.player_id}`,
    data: { source: 'xi', player },
    disabled,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const jerseyNum = getPlayerJerseyNumber(player);

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(disabled ? {} : attributes)}
      {...(disabled ? {} : listeners)}
      className={`flex items-center justify-between gap-2 px-3 py-2 transition select-none ${
        isDragging
          ? 'bg-emerald-950/60 opacity-35'
          : isOver
          ? 'bg-emerald-900/45 ring-2 ring-inset ring-emerald-400'
          : disabled
          ? 'bg-[#1E293B]/60 text-white'
          : 'cursor-grab bg-[#1E293B]/70 text-white hover:bg-slate-800 active:cursor-grabbing'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        {!disabled && (
          <GripVertical className="h-4 w-4 shrink-0 text-slate-400" />
        )}
        <span className="w-5 font-mono-num text-xs font-black text-emerald-400">
          {slotIdx + 1}.
        </span>
        {showJersey && (
          <CricketJerseySvg
            primaryColor={team.primary_color}
            secondaryColor={team.secondary_color}
            shortCode={team.short_code}
            jerseyNumber={jerseyNum}
            className="h-8 w-8 shrink-0"
          />
        )}
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xs font-mono-num text-xs font-black ${getOvrTierClasses(
            player.overall
          )}`}
        >
          {player.overall}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1">
            <span className="truncate text-xs font-extrabold">{player.name}</span>
            {team.captain_player_id === player.player_id && (
              <span className="rounded bg-amber-400 px-1 text-[8px] font-black text-slate-950 uppercase">
                (C)
              </span>
            )}
            {isOrangeCap && <CapBadge type="orange" compact />}
            {isPurpleCap && <CapBadge type="purple" compact />}
            {player.is_overseas && (
              <span className="rounded bg-amber-500/20 px-1 text-[8px] font-bold text-amber-300">
                OS
              </span>
            )}
            {player.recently_acquired && (
              <span className="rounded border border-cyan-400/50 bg-cyan-500/20 px-1 text-[8px] font-black text-cyan-200 uppercase">
                NEW
              </span>
            )}
          </div>
          <div className="text-[10px] text-slate-400">
            {ROLE_STYLE[player.role].short} • {player.archetype} • BAT {player.bat} / BOWL{' '}
            {player.bowl}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 font-mono-num text-[10px]">
        <span
          className={`rounded-xs px-1.5 py-0.5 font-extrabold ${getFormPillClasses(
            player.form
          )}`}
        >
          {player.form.toFixed(1)}
        </span>
        <span className="hidden text-slate-400 sm:inline">M:{player.morale}</span>
      </div>
    </div>
  );
};

export const DragDropPlayingXI: React.FC<DragDropPlayingXIProps> = ({
  team,
  xiPlayers,
  benchPlayers,
  disabled = false,
  showBenchFilters = true,
  showJerseyOnRows = true,
  feedbackText,
  onChangeXI,
  onAutoOrder,
}) => {
  const { seasonPlayerStats, season } = useGame();
  const { orangeCapId, purpleCapId } = useMemo(
    () => getLiveCapHolders(seasonPlayerStats, season?.season_number ?? 1),
    [seasonPlayerStats, season?.season_number]
  );

  const [benchRoleFilter, setBenchRoleFilter] = useState<'ALL' | 'BAT' | 'BOWL' | 'AR' | 'WK'>(
    'ALL'
  );
  const [benchSearch, setBenchSearch] = useState('');
  const [activePlayer, setActivePlayer] = useState<Player | null>(null);
  const [activeSource, setActiveSource] = useState<'xi' | 'bench' | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } })
  );

  const { setNodeRef: setBenchDropRef, isOver: isOverBench } = useDroppable({
    id: 'bench-dropzone',
  });

  const { setNodeRef: setXIDropRef, isOver: isOverXI } = useDroppable({
    id: 'xi-dropzone',
  });

  const filteredBench = useMemo(() => {
    const q = benchSearch.trim().toLowerCase();
    return benchPlayers
      .filter((p) => {
        if (showBenchFilters && benchRoleFilter !== 'ALL') {
          if (ROLE_STYLE[p.role].short !== benchRoleFilter) return false;
        }
        if (q) {
          const hay = `${p.name} ${p.archetype} ${p.nationality}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.overall - a.overall);
  }, [benchPlayers, benchRoleFilter, benchSearch, showBenchFilters]);

  const xiOSCount = xiPlayers.filter((p) => p.is_overseas).length;
  const xiWKCount = xiPlayers.filter((p) => p.role === 'Wicketkeeper').length;
  const xiBowlCount = xiPlayers.filter(
    (p) => p.role === 'Bowler' || p.role === 'All-Rounder'
  ).length;

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as
      | { source: 'xi' | 'bench'; player: Player }
      | undefined;
    if (data) {
      setActivePlayer(data.player);
      setActiveSource(data.source);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActivePlayer(null);
    setActiveSource(null);

    if (!over || disabled) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    const xiIds = xiPlayers.map((p) => p.player_id);

    // 1. Reorder inside Playing XI
    if (activeId.startsWith('xi:') && overId.startsWith('xi:')) {
      const aPid = activeId.slice(3);
      const oPid = overId.slice(3);
      if (aPid !== oPid) {
        const oldIdx = xiIds.indexOf(aPid);
        const newIdx = xiIds.indexOf(oPid);
        if (oldIdx !== -1 && newIdx !== -1) {
          onChangeXI(arrayMove(xiIds, oldIdx, newIdx));
        }
      }
      return;
    }

    // 2. Drag Playing XI player back onto Bench container -> remove from XI
    if (activeId.startsWith('xi:') && (overId === 'bench-dropzone' || overId.startsWith('bench:'))) {
      const aPid = activeId.slice(3);
      onChangeXI(xiIds.filter((id) => id !== aPid));
      return;
    }

    // 3. Drag Bench card onto Playing XI row -> Swap cleanly
    if (activeId.startsWith('bench:') && overId.startsWith('xi:')) {
      const benchPid = activeId.slice(6);
      const targetXiPid = overId.slice(3);
      onChangeXI(xiIds.map((id) => (id === targetXiPid ? benchPid : id)));
      return;
    }

    // 4. Drag Bench card onto Playing XI dropzone when < 11 players -> append
    if (activeId.startsWith('bench:') && overId === 'xi-dropzone') {
      const benchPid = activeId.slice(6);
      if (!xiIds.includes(benchPid) && xiIds.length < 11) {
        onChangeXI([...xiIds, benchPid]);
      }
    }
  };

  const xiItemIds = xiPlayers.map((p) => `xi:${p.player_id}`);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      {feedbackText && (
        <div className="mb-3 rounded border border-emerald-500/40 bg-emerald-950/60 px-3 py-2 text-xs font-semibold text-emerald-200">
          {feedbackText}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN: Bench & Reserves */}
        <div
          ref={setBenchDropRef}
          className={`flex flex-col overflow-hidden rounded-md border bg-[#111827] transition lg:col-span-6 ${
            activeSource === 'xi' && isOverBench
              ? 'border-amber-400 ring-2 ring-amber-400/70'
              : 'border-slate-700'
          }`}
        >
          <div className="border-b border-slate-800 bg-slate-900/90 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-extrabold tracking-wide text-white uppercase">
                  Bench & Reserves ({filteredBench.length})
                </h2>
                <p className="text-[10px] text-slate-400">
                  Drag any fit bench player onto an XI slot to swap — or drag an XI player here to bench.
                </p>
              </div>
              {showBenchFilters && (
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={benchSearch}
                    onChange={(e) => setBenchSearch(e.target.value)}
                    placeholder="Filter bench..."
                    className="w-32 rounded border border-slate-700 bg-slate-950 py-1 pr-2 pl-6 text-[11px] text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {showBenchFilters && (
              <div className="mt-2 flex flex-wrap gap-1">
                {(['ALL', 'BAT', 'BOWL', 'AR', 'WK'] as const).map((rf) => (
                  <button
                    key={rf}
                    type="button"
                    onClick={() => setBenchRoleFilter(rf)}
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                      benchRoleFilter === rf
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {rf}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid max-h-[540px] grid-cols-1 gap-2 overflow-y-auto p-3 sm:grid-cols-2">
            {filteredBench.map((p) => (
              <DraggableBenchCard
                key={p.player_id}
                player={p}
                team={team}
                disabled={disabled}
                isOrangeCap={p.player_id === orangeCapId}
                isPurpleCap={p.player_id === purpleCapId}
              />
            ))}
          </div>
        </div>

        {/* RIGHT COLUMN: Playing XI — Batting Order 1 to 11 */}
        <div
          ref={setXIDropRef}
          className={`flex flex-col overflow-hidden rounded-md border bg-[#111827] transition lg:col-span-6 ${
            activeSource === 'bench' && isOverXI
              ? 'border-emerald-400 ring-2 ring-emerald-400/70'
              : 'border-slate-700'
          }`}
        >
          <div className="border-b border-slate-800 bg-slate-900/90 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-extrabold tracking-wide text-white uppercase">
                  Playing XI — Batting Order ({xiPlayers.length}/11)
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 font-mono-num text-[10px]">
                  <span
                    className={
                      xiPlayers.length === 11
                        ? 'font-bold text-emerald-400'
                        : 'font-bold text-red-400'
                    }
                  >
                    {xiPlayers.length}/11 XI
                  </span>
                  <span
                    className={
                      xiOSCount <= 4 ? 'font-bold text-emerald-400' : 'font-bold text-red-400'
                    }
                  >
                    OS {xiOSCount}/4
                  </span>
                  <span
                    className={
                      xiWKCount >= 1 ? 'font-bold text-emerald-400' : 'font-bold text-red-400'
                    }
                  >
                    WK {xiWKCount}
                  </span>
                  <span
                    className={
                      xiBowlCount >= 5
                        ? 'font-bold text-emerald-400'
                        : 'font-bold text-amber-400'
                    }
                  >
                    Bowl {xiBowlCount}
                  </span>
                </div>
              </div>

              {!disabled && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onAutoOrder}
                    className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-slate-100 hover:bg-slate-700"
                  >
                    <ListOrdered className="h-3 w-3 text-sky-400" />
                    Auto-Order XI
                  </button>
                </div>
              )}
            </div>
          </div>

          <SortableContext items={xiItemIds} strategy={verticalListSortingStrategy}>
            <div className="max-h-[540px] divide-y divide-slate-800 overflow-y-auto">
              {xiPlayers.map((p, idx) => (
                <SortableXIRow
                  key={p.player_id}
                  player={p}
                  slotIdx={idx}
                  team={team}
                  disabled={disabled}
                  showJersey={showJerseyOnRows}
                  isOrangeCap={p.player_id === orangeCapId}
                  isPurpleCap={p.player_id === purpleCapId}
                />
              ))}
              {xiPlayers.length < 11 && (
                <div className="border-t border-dashed border-emerald-500/40 bg-emerald-950/20 px-3 py-4 text-center text-xs font-bold text-emerald-300">
                  Drop a Bench player here to fill slot #{xiPlayers.length + 1}
                </div>
              )}
            </div>
          </SortableContext>
        </div>
      </div>

      {/* Floating Drag Preview */}
      <DragOverlay>
        {activePlayer ? (
          <div className="flex items-center gap-2.5 rounded-md border-2 border-emerald-400 bg-[#0F172A] px-3 py-2 text-white shadow-2xl">
            <GripVertical className="h-4 w-4 text-emerald-400" />
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-xs font-mono-num text-xs font-black ${getOvrTierClasses(
                activePlayer.overall
              )}`}
            >
              {activePlayer.overall}
            </span>
            <div className="text-xs">
              <div className="font-black">{activePlayer.name}</div>
              <div className="text-[10px] text-emerald-300">
                {ROLE_STYLE[activePlayer.role].short} • {activePlayer.archetype}
              </div>
            </div>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};
