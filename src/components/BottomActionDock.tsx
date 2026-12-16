import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Building2,
  ClipboardCheck,
  Gavel,
  Inbox,
  Play,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useGame } from '../store/GameContext';
import type { NavTab } from '../types/game';
import { soundManager } from '../utils/soundManager';
import { getTutorialVisibility } from '../utils/tutorialState';

interface BottomActionDockProps {
  onNavigate: (tab: NavTab) => void;
  onOpenTactics: () => void;
  onOpenOverview: () => void;
}

export const BottomActionDock: React.FC<BottomActionDockProps> = ({
  onNavigate,
  onOpenTactics,
  onOpenOverview,
}) => {
  const {
    season,
    advanceDockState,
    calendarAdvancing,
    startPacedAdvance,
    enterPendingUserMatch,
    startNextSeason,
    openLiveAuctionRoom,
    setRetentionModalOpen,
    tutorialStep,
  } = useGame();
  const [busy, setBusy] = useState(false);

  if (!season) return null;

  const tutVis = getTutorialVisibility(tutorialStep);
  const canShowPrimary =
    tutVis.showAdvanceButton ||
    (tutorialStep === 'retention_day' && advanceDockState.mode === 'retention') ||
    (tutorialStep === 'inbox_trade_offer' && advanceDockState.mode === 'inbox');

  if (
    !tutVis.showBottomTacticsAndOverviewBtns &&
    !tutVis.showBottomFacilitiesBtn &&
    !tutVis.showBottomTransfersBtn &&
    !canShowPrimary
  ) {
    return null;
  }

  const handlePrimaryAction = async () => {
    if (advanceDockState.mode === 'retention') {
      setRetentionModalOpen(true);
      return;
    }
    if (advanceDockState.mode === 'auction') {
      openLiveAuctionRoom();
      return;
    }
    if (advanceDockState.mode === 'match') {
      enterPendingUserMatch();
      return;
    }
    if (advanceDockState.mode === 'inbox') {
      onNavigate('inbox');
      return;
    }
    if (advanceDockState.mode === 'season_end') {
      setBusy(true);
      try {
        await startNextSeason();
      } finally {
        setBusy(false);
      }
      return;
    }

    // Normal 'advance' -> play advance SFX, switch to Home Dashboard, let it paint, then slide up Bottom Calendar Drawer
    soundManager.playSfx('advance_click');
    onNavigate('home');
    await new Promise<void>((resolve) => window.setTimeout(resolve, 120));
    await startPacedAdvance();
  };

  const getButtonStyle = () => {
    switch (advanceDockState.mode) {
      case 'inbox':
        return 'bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-lg shadow-amber-950/50 border border-amber-300/60';
      case 'retention':
        return 'bg-gradient-to-r from-amber-500 to-red-600 text-white hover:brightness-110 shadow-lg shadow-red-950/60 border border-amber-300/40';
      case 'auction':
        return 'bg-gradient-to-r from-violet-600 to-amber-500 text-white hover:brightness-110 shadow-lg shadow-violet-950/60 border border-violet-300/40';
      case 'season_end':
        return 'bg-sky-600 text-white hover:bg-sky-500 shadow-lg shadow-sky-950/60 border border-sky-400/50';
      case 'match':
      case 'advance':
      default:
        return 'bg-[#16A34A] text-white hover:bg-emerald-500 shadow-lg shadow-emerald-950/60 border border-emerald-400/50';
    }
  };

  const renderModeIcon = () => {
    switch (advanceDockState.mode) {
      case 'inbox':
        return <Inbox className="h-5 w-5" />;
      case 'retention':
        return <ClipboardCheck className="h-5 w-5" />;
      case 'auction':
        return <Gavel className="h-5 w-5" />;
      case 'season_end':
        return <Sparkles className="h-5 w-5" />;
      case 'match':
        return <Play className="h-5 w-5 fill-current" />;
      default:
        return null;
    }
  };

  return (
    <div className="z-20 shrink-0 border-t border-slate-800 bg-[#111827] px-2.5 py-2.5 text-white shadow-lg sm:min-h-16 sm:px-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {/* Left Game Action Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {tutVis.showBottomTacticsAndOverviewBtns && (
            <button
              type="button"
              onClick={onOpenTactics}
              className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-800 px-2.5 py-2 text-[11px] font-bold text-slate-100 transition hover:border-slate-500 hover:bg-slate-700"
            >
              <Shield className="h-3.5 w-3.5 text-sky-400" />
              <span>Team Tactics</span>
            </button>
          )}

          {tutVis.showBottomFacilitiesBtn && (
            <button
              type="button"
              onClick={() => onNavigate('facilities')}
              className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-800 px-2.5 py-2 text-[11px] font-bold text-slate-100 transition hover:border-slate-500 hover:bg-slate-700"
            >
              <Building2 className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">Facilities</span>
            </button>
          )}

          {tutVis.showBottomTacticsAndOverviewBtns && (
            <button
              type="button"
              onClick={onOpenOverview}
              className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-800 px-2.5 py-2 text-[11px] font-bold text-slate-100 transition hover:border-slate-500 hover:bg-slate-700"
            >
              <BarChart3 className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Club Overview</span>
            </button>
          )}

          {tutVis.showBottomTransfersBtn && (
            <button
              type="button"
              onClick={() => onNavigate('transfers')}
              className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-800 px-2.5 py-2 text-[11px] font-bold text-slate-100 transition hover:border-slate-500 hover:bg-slate-700"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-violet-400" />
              <span className="hidden md:inline">Transfers</span>
            </button>
          )}
        </div>

        {/* Right: Bigger & Bolder Event-Driven Contextual Advance Button + Next Milestone */}
        {canShowPrimary && (
          <div className="flex w-full items-center justify-end gap-3 sm:ml-auto sm:w-auto">
            {advanceDockState.milestoneText && (
              <span className="hidden text-xs font-semibold text-slate-400 lg:inline">
                {advanceDockState.milestoneText}
              </span>
            )}
            <button
              type="button"
              disabled={busy || calendarAdvancing}
              data-sfx={advanceDockState.mode === 'advance' ? 'advance' : undefined}
              onClick={handlePrimaryAction}
              className={`inline-flex h-12 w-full items-center justify-center gap-2 rounded-md px-7 text-base font-extrabold tracking-wide uppercase transition-all duration-150 hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:h-14 sm:w-auto sm:min-w-[220px] ${getButtonStyle()}`}
            >
              {renderModeIcon()}
              <span>
                {calendarAdvancing || busy ? 'Advancing...' : advanceDockState.label}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
