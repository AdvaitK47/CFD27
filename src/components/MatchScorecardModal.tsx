import React, { useMemo } from 'react';
import { Award, Shield, Trophy, X } from 'lucide-react';
import { getLiveCapHolders } from '../engine/capsEngine';
import { useGame } from '../store/GameContext';
import type { Fixture, MatchScorecard } from '../types/game';
import { CapBadge } from './CapBadge';

interface MatchScorecardModalProps {
  fixture: Fixture;
  onClose: () => void;
}

export const MatchScorecardModal: React.FC<MatchScorecardModalProps> = ({
  fixture,
  onClose,
}) => {
  const { seasonPlayerStats, season } = useGame();
  const { orangeCapId, purpleCapId } = useMemo(
    () => getLiveCapHolders(seasonPlayerStats, season?.season_number ?? 1),
    [seasonPlayerStats, season?.season_number]
  );

  if (!fixture.scorecard_json) return null;
  const sc = JSON.parse(fixture.scorecard_json) as MatchScorecard;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#0F172A] px-4 py-3 text-white">
          <div>
            <div className="text-[10px] font-bold tracking-wider text-emerald-400 uppercase">
              Day {fixture.day} • {sc.stage} • {sc.venue}
            </div>
            <h2 className="text-sm font-extrabold sm:text-base">
              {sc.innings1.team_name} vs {sc.innings2.team_name}
            </h2>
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
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* Result & MoM Banner */}
          <div className="flex flex-col justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900 sm:text-sm">
              <Trophy className="h-4 w-4 text-amber-500" />
              {sc.result_text}
            </div>
            <div className="inline-flex items-center gap-1.5 rounded bg-white px-2.5 py-1 text-xs font-bold text-slate-800 shadow-2xs">
              <Award className="h-3.5 w-3.5 text-amber-500" />
              MoM: {sc.mom_name}{' '}
              <span className="font-mono-num text-slate-500">({sc.mom_summary})</span>
            </div>
          </div>

          {/* Two Innings Cards */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[sc.innings1, sc.innings2].map((inn, idx) => (
              <div
                key={idx}
                className="rounded-md border border-slate-200 bg-white shadow-2xs"
              >
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
                  <span className="text-xs font-extrabold text-slate-900">
                    {inn.team_name}
                  </span>
                  <span className="font-mono-num text-sm font-extrabold text-slate-900">
                    {inn.runs}/{inn.wickets}{' '}
                    <span className="text-xs font-semibold text-slate-500">
                      ({inn.overs_display} ov)
                    </span>
                  </span>
                </div>

                <div className="p-3 space-y-3">
                  <div>
                    <div className="mb-1 text-[10px] font-bold text-slate-400 uppercase">
                      Batting Card
                    </div>
                    <div className="divide-y divide-slate-100 text-xs">
                      {(inn.all_batters ?? inn.top_batters).map((b) => (
                        <div key={b.player_id} className="flex justify-between py-1">
                          <span className="flex flex-wrap items-center gap-1 font-semibold text-slate-800">
                            <span>
                              {b.name}
                              {!b.out && <span className="text-emerald-600">*</span>}
                              <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                                {b.out ? 'out' : 'not out'}
                              </span>
                            </span>
                            {b.player_id === orangeCapId && <CapBadge type="orange" compact />}
                            {b.player_id === purpleCapId && <CapBadge type="purple" compact />}
                          </span>
                          <span className="font-mono-num text-slate-700">
                            <strong>{b.runs}</strong> ({b.balls}) • {b.fours}×4 {b.sixes}×6
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 text-[10px] font-bold text-slate-400 uppercase">
                      Bowling Figures (Opponent)
                    </div>
                    <div className="divide-y divide-slate-100 text-xs">
                      {(inn.all_bowlers ?? inn.top_bowlers).map((bw) => (
                        <div key={bw.player_id} className="flex justify-between py-1">
                          <span className="flex flex-wrap items-center gap-1 font-semibold text-slate-800">
                            <span>{bw.name}</span>
                            {bw.player_id === orangeCapId && <CapBadge type="orange" compact />}
                            {bw.player_id === purpleCapId && <CapBadge type="purple" compact />}
                          </span>
                          <span className="font-mono-num text-slate-700">
                            <strong>
                              {bw.wickets}/{bw.runs}
                            </strong>{' '}
                            ({bw.overs} ov • Eco {bw.economy.toFixed(1)})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Balance / Morale / Rating Comparison */}
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5">
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold text-slate-800 uppercase">
              <Shield className="h-3.5 w-3.5 text-sky-600" />
              Pre-Match Tactical, Morale & Squad Balance Comparison
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[sc.home_comparison, sc.away_comparison].map((cmp) => (
                <div
                  key={cmp.team_name}
                  className="rounded border border-slate-200 bg-white p-3 text-xs"
                >
                  <div className="font-extrabold text-slate-900">{cmp.team_name}</div>
                  <div className="mt-1.5 grid grid-cols-4 gap-1 text-center font-mono-num">
                    <div className="rounded bg-blue-50 p-1">
                      <div className="text-[9px] text-blue-600">BAT</div>
                      <div className="font-bold text-slate-900">{cmp.bat_rating}</div>
                    </div>
                    <div className="rounded bg-red-50 p-1">
                      <div className="text-[9px] text-red-600">BOWL</div>
                      <div className="font-bold text-slate-900">{cmp.bowl_rating}</div>
                    </div>
                    <div className="rounded bg-emerald-50 p-1">
                      <div className="text-[9px] text-emerald-700">MORALE</div>
                      <div className="font-bold text-slate-900">{cmp.morale_avg}</div>
                    </div>
                    <div className="rounded bg-amber-50 p-1">
                      <div className="text-[9px] text-amber-700">BAL</div>
                      <div className="font-bold text-slate-900">{cmp.balance_score}</div>
                    </div>
                  </div>
                  {cmp.balance_notes.length > 0 && (
                    <ul className="mt-2 space-y-0.5 text-[10px] text-slate-600">
                      {cmp.balance_notes.slice(0, 3).map((n, i) => (
                        <li key={i}>• {n}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
