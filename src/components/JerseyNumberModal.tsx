import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Hash, X } from 'lucide-react';
import { getPlayerJerseyNumber } from '../engine/squadEngine';
import type { Player, Team } from '../types/game';
import { CricketJerseySvg } from './CricketJerseySvg';

interface JerseyNumberModalProps {
  player: Player;
  team: Team;
  teammates: Player[];
  onSave: (playerId: string, newNumber: number) => Promise<{ ok: boolean; message?: string }>;
  onClose: () => void;
}

export const JerseyNumberModal: React.FC<JerseyNumberModalProps> = ({
  player,
  team,
  teammates,
  onSave,
  onClose,
}) => {
  const currentNum = getPlayerJerseyNumber(player);
  const [inputVal, setInputVal] = useState<string>(String(currentNum));
  const [confirmSwapWith, setConfirmSwapWith] = useState<Player | null>(null);
  const [saving, setSaving] = useState(false);

  const parsedNum = Number.parseInt(inputVal, 10);
  const isValidNum = Number.isInteger(parsedNum) && parsedNum >= 1 && parsedNum <= 99;

  const ownerByNum = useMemo(() => {
    const map = new Map<number, Player>();
    for (const mate of teammates) {
      if (mate.player_id === player.player_id) continue;
      map.set(getPlayerJerseyNumber(mate), mate);
    }
    return map;
  }, [teammates, player.player_id]);

  const conflictingMate = isValidNum ? ownerByNum.get(parsedNum) ?? null : null;

  const handleApply = async () => {
    if (!isValidNum) return;
    if (parsedNum === currentNum) {
      onClose();
      return;
    }
    if (conflictingMate && confirmSwapWith?.player_id !== conflictingMate.player_id) {
      setConfirmSwapWith(conflictingMate);
      return;
    }
    setSaving(true);
    try {
      const res = await onSave(player.player_id, parsedNum);
      if (res.ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  const quickNumbers = [1, 3, 4, 5, 7, 8, 9, 10, 12, 17, 18, 19, 23, 33, 45, 63, 74, 77, 93, 99];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-lg border border-slate-700 bg-[#0F172A] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Hash className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-extrabold uppercase tracking-wide">
              Edit Squad Number
            </h3>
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
          <div className="flex items-center gap-4 rounded-md border border-slate-800 bg-slate-900/70 p-3">
            <CricketJerseySvg
              primaryColor={team.primary_color}
              secondaryColor={team.secondary_color}
              shortCode={team.short_code}
              jerseyNumber={isValidNum ? parsedNum : currentNum}
              surname={player.name}
              showSurname
              className="h-20 w-20 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-black text-white">{player.name}</div>
              <div className="text-[11px] text-slate-400">
                Current Kit: <strong className="text-emerald-400">#{currentNum}</strong>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <label className="text-[11px] font-bold text-slate-300 uppercase">
                  New # (1–99):
                </label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={inputVal}
                  onChange={(e) => {
                    setInputVal(e.target.value);
                    setConfirmSwapWith(null);
                  }}
                  className="w-20 rounded border border-slate-600 bg-slate-950 px-2.5 py-1 font-mono-num text-sm font-extrabold text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              Quick Pick (Green = Available, Amber = Swap with Teammate)
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {quickNumbers.map((num) => {
                const takenBy = ownerByNum.get(num);
                const selected = parsedNum === num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => {
                      setInputVal(String(num));
                      setConfirmSwapWith(null);
                    }}
                    title={takenBy ? `Worn by ${takenBy.name}` : 'Available'}
                    className={`rounded border py-1 font-mono-num text-xs font-bold transition ${
                      selected
                        ? 'border-white bg-white text-slate-950'
                        : takenBy
                        ? 'border-amber-500/40 bg-amber-950/40 text-amber-300 hover:bg-amber-900/50'
                        : 'border-emerald-500/30 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-900/40'
                    }`}
                  >
                    #{num}
                  </button>
                );
              })}
            </div>
          </div>

          {conflictingMate && (
            <div className="rounded border border-amber-500/50 bg-amber-950/45 p-3 text-xs text-amber-200">
              <div className="flex items-center gap-1.5 font-extrabold text-amber-300">
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Squad Number Conflict
              </div>
              <p className="mt-1">
                <strong>{conflictingMate.name}</strong> currently wears{' '}
                <strong className="font-mono-num">#{parsedNum}</strong>. Swap numbers with
                them ({conflictingMate.name} moves to #{currentNum})?
              </p>
            </div>
          )}

          {!isValidNum && (
            <p className="text-xs font-semibold text-red-400">
              Enter a jersey number between 1 and 99.
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 bg-slate-900/80 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-bold text-slate-300 hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!isValidNum || saving}
            onClick={handleApply}
            className={`inline-flex items-center gap-1.5 rounded px-4 py-1.5 text-xs font-extrabold text-white transition disabled:opacity-50 ${
              conflictingMate
                ? 'bg-amber-600 hover:bg-amber-500'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            <Check className="h-3.5 w-3.5" />
            {conflictingMate
              ? confirmSwapWith?.player_id === conflictingMate.player_id
                ? `Confirm Swap (#${parsedNum} ↔ #${currentNum})`
                : `Swap with ${conflictingMate.name.split(' ')[0]}`
              : 'Save Number'}
          </button>
        </div>
      </div>
    </div>
  );
};
