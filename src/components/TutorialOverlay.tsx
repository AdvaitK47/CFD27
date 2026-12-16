import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Eye,
  Gavel,
  Sparkles,
  X,
} from 'lucide-react';
import { useGame } from '../store/GameContext';
import type { NavTab, TutorialStep } from '../types/game';

interface TutorialOverlayProps {
  activeScreen: NavTab | 'fixtures';
  suppressOverlay?: boolean;
  onNavigate: (tab: NavTab) => void;
  onRequestSquadTab: (tab: 'All' | 'Playing XI') => void;
  onRequestScoutingTab: (tab: 'dispatch' | 'auction_reports') => void;
}

interface StepConfig {
  badge: string;
  title: string;
  body: string;
  ctaLabel?: string;
  allowViewScreen?: boolean;
  onCta?: () => void;
}

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  activeScreen,
  suppressOverlay = false,
  onNavigate,
  onRequestSquadTab,
  onRequestScoutingTab,
}) => {
  const {
    tutorialStep,
    setTutorialStep,
    userTeam,
    manager,
    season,
    advanceDockState,
    retentionModalOpen,
    calendarDrawerOpen,
    activeTabloidIssue,
    setRetentionModalOpen,
  } = useGame();

  const [minimized, setMinimized] = useState(false);

  // Re-open centered tutorial card automatically whenever advancing to a new tutorial step
  useEffect(() => {
    setMinimized(false);
  }, [tutorialStep]);

  if (tutorialStep === 'completed') return null;

  // Initial First-Time / Tutorial Prompt Modal (Centered)
  if (tutorialStep === 'ask') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
        <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-700 bg-[#0F172A] text-white shadow-2xl">
          <div className="border-b border-slate-800 bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-emerald-950/60 px-5 py-4">
            <div className="flex items-center gap-2 text-[10px] font-black tracking-widest text-emerald-400 uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              CFD 27: Cricket Franchise Director 27
            </div>
            <h2 className="mt-1 text-xl font-black tracking-tight text-white">
              Welcome to CFD27, {manager?.name ?? 'Director'}!
            </h2>
          </div>

          <div className="space-y-4 p-5 text-sm text-slate-200">
            <p className="leading-relaxed">
              Are you playing <strong className="text-white">CFD27</strong> for the first time or
              would you like a quick step-by-step guided tour around{' '}
              <strong className="text-emerald-300">{userTeam?.team_name ?? 'your club'}</strong>?
            </p>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs text-slate-300">
              The tour walks you through your Inbox, Squad &amp; Captaincy, Coaches &amp; Facilities,
              Retention Day, Auction Scouting, Transfers, and the Auction Room as they unlock.
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={async () => {
                  onNavigate('home');
                  await setTutorialStep('welcome_inbox');
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-black tracking-wide text-white uppercase shadow-lg transition hover:bg-emerald-500"
              >
                <Compass className="h-4 w-4" />
                Yes — Start Tutorial
              </button>
              <button
                type="button"
                onClick={() => void setTutorialStep('completed')}
                className="inline-flex flex-1 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
              >
                No — Play Normally
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const stepConfigMap: Partial<Record<TutorialStep, StepConfig>> = {
    welcome_inbox: {
      badge: 'Step 1 • Boardroom Inbox',
      title: 'Welcome to CFD27!',
      body: 'Start by checking your Boardroom Inbox on the left sidebar to read your welcome briefing and see where important club notices arrive.',
      ctaLabel: activeScreen !== 'inbox' ? 'Go to Inbox' : undefined,
      allowViewScreen: true,
      onCta: () => {
        onNavigate('inbox');
        void setTutorialStep('inbox_inspect');
      },
    },
    inbox_inspect: {
      badge: 'Step 2 • Squad Unlocked',
      title: 'Your Boardroom Inbox',
      body: 'Board notices, rival trade proposals, player requests, and scout reports arrive here. Squad is now unlocked in the sidebar — inspect your Inbox or head to Squad!',
      ctaLabel: 'Open Squad',
      allowViewScreen: true,
      onCta: () => {
        onRequestSquadTab('All');
        onNavigate('squad');
        void setTutorialStep('squad_all');
      },
    },
    squad_all: {
      badge: 'Step 3A • All Players',
      title: 'Browse All Players & Roles',
      body: 'Here you can view all squad players, filter by role (Batsmen, Bowlers, All-Rounders, Wicketkeepers, Youth), and click any player to inspect ratings, form, and morale.',
      ctaLabel: 'Next: Playing XI',
      allowViewScreen: true,
      onCta: () => {
        onRequestSquadTab('Playing XI');
        void setTutorialStep('squad_xi');
      },
    },
    squad_xi: {
      badge: 'Step 3B • Playing XI & Batting Order',
      title: 'Arrange Your Playing XI',
      body: 'Drag and drop players between Bench and Playing XI (slots 1–11), reorder your batting order, or click Auto-Order XI. Remember T20 rules: max 4 Overseas and at least 1 Wicketkeeper.',
      ctaLabel: 'Next: Select Captain',
      allowViewScreen: true,
      onCta: () => {
        onRequestSquadTab('All');
        void setTutorialStep('squad_captain');
      },
    },
    squad_captain: {
      badge: 'Step 3C • Captaincy',
      title: 'Select Your Club Captain (C)',
      body: 'Click any player in All Players and click Make Captain (C). Captains with the Leader trait avoid tactical penalties, and high Fan Likeness boosts supporter morale.',
      ctaLabel: 'Next: Reports & Tactics',
      allowViewScreen: true,
      onCta: () => {
        void setTutorialStep('squad_reports');
      },
    },
    squad_reports: {
      badge: 'Step 3D • Squad Reports & Team Tactics',
      title: 'Check Team Tactics & Club Overview',
      body: 'Open Team Tactics or Club Overview (Squad Reports) in the bottom bar below to review your batting/bowling depth, pace/spin balance, and tactical hints.',
      ctaLabel: 'Continue to Facilities',
      allowViewScreen: true,
      onCta: () => {
        onNavigate('facilities');
        void setTutorialStep('facilities_tour');
      },
    },
    facilities_tour: {
      badge: 'Step 4 • Coaches, Scouts & Facilities',
      title: 'Staff, Facility Ratings & Operations Budget',
      body: 'Top section shows your Coaches & Scouts (salaries come from Staff Budget). Below are your 4 Club Facilities. Use your annual Operations Budget (~₹20 Cr/yr) to hire coaches/scouts, send scouting missions, or upgrade facilities.',
      ctaLabel: 'Go to Home Dashboard',
      allowViewScreen: true,
      onCta: () => {
        onNavigate('home');
        void setTutorialStep('home_advance_retention');
      },
    },
    home_advance_retention: {
      badge: 'Step 5 • Club Dashboard Live',
      title: 'Advance to Retention Day (Nov 17)',
      body: 'All Club Dashboard panels and the Advance >> button below are now unlocked! Click Advance >> to fast-forward day-by-day until Retention Deadline Day on November 17.',
      ctaLabel: 'Got It — Click Advance',
      onCta: () => setMinimized(true),
    },
    retention_day: {
      badge: 'Step 6 • Retention Deadline (Nov 17)',
      title: 'Retain or Release Your Players',
      body: 'It is Retention Deadline Day! Open Retention Day to decide which players to retain and which ones to release into the Auction Pool to free up purse and squad slots.',
      ctaLabel:
        advanceDockState.mode === 'retention' ? 'Open Retention Day' : 'Got It',
      allowViewScreen: true,
      onCta: () => {
        if (advanceDockState.mode === 'retention') {
          setRetentionModalOpen(true);
        } else {
          setMinimized(true);
        }
      },
    },
    wait_for_scouting: {
      badge: 'Step 7 • 3-Day Countdown',
      title: 'Retentions Complete — Advance 3 Days',
      body: 'Great! Click Advance >> below to simulate 3 days until November 20, when your Scouting Department opens.',
      ctaLabel: 'Got It — Click Advance',
      onCta: () => setMinimized(true),
    },
    scouting_intro: {
      badge: 'Step 8 • Scouting Unlocked',
      title: 'Run an Auction Talents Scouting Mission',
      body: 'Open Scouting and dispatch a scout on a 20-day Auction Talents project to uncover Auction Pool players’ potentials and team fits (Scouting can also run 90-day Youth Talents missions for new young gems!).',
      ctaLabel: activeScreen !== 'scouting' ? 'Open Scouting' : 'Got It — Dispatch Scout',
      allowViewScreen: true,
      onCta: () => {
        if (activeScreen !== 'scouting') {
          onRequestScoutingTab('dispatch');
          onNavigate('scouting');
        }
        setMinimized(true);
      },
    },
    wait_for_transfers: {
      badge: 'Step 9 • Scout On Assignment',
      title: 'Advance 2 Days — Transfers Open Next',
      body: 'Your scout is searching the Auction Pool! Click Advance >> below to advance 2 days until the Transfer Market heats up.',
      ctaLabel: 'Got It — Click Advance',
      onCta: () => setMinimized(true),
    },
    inbox_trade_offer: {
      badge: 'Step 10 • Rival Trade Offer Arrived',
      title: 'Review Trade Offer in Your Inbox',
      body: 'Transfers are now open and a rival club wants to trade for one of your players! Check Inbox to Accept, Decline, Ask for More Time, or Negotiate (Counter-Offer) — then open the Transfers tab.',
      ctaLabel: activeScreen !== 'inbox' ? 'Open Inbox' : 'Next: Transfers Tab',
      allowViewScreen: true,
      onCta: () => {
        if (activeScreen !== 'inbox') {
          onNavigate('inbox');
          setMinimized(true);
        } else {
          onNavigate('transfers');
          void setTutorialStep('transfers_tour');
        }
      },
    },
    transfers_tour: {
      badge: 'Step 11 • Transfers Hub',
      title: 'Propose Trades to Any Franchise',
      body: 'Here in Transfers you can select any rival club, target players you want, offer players and/or purse adjustment (Offer Cash / Straight Swap / Ask Cash), and send trade requests. Next, advance until your 20-day Scout Report arrives!',
      ctaLabel: 'Back to Home & Advance',
      allowViewScreen: true,
      onCta: () => {
        onNavigate('home');
        void setTutorialStep('wait_for_scout_report');
      },
    },
    wait_for_scout_report: {
      badge: 'Step 12 • Awaiting Scout Report',
      title: 'Advance Until Your Scout Report Arrives',
      body: 'Click Advance >> below until your 20-day Auction Talents scout report returns and unlocks the Auction tab.',
      ctaLabel: 'Got It — Click Advance',
      onCta: () => setMinimized(true),
    },
    scout_report_review: {
      badge: 'Step 13 • Scout Report & Auction Unlocked',
      title: 'Review Discovered Potentials & Targets',
      body: 'Only players discovered by your scout reveal their Potential! Click red Target to set a Max Bid or Leave to dismiss them, then open the Auction tab.',
      ctaLabel: 'Open Auction Tab',
      allowViewScreen: true,
      onCta: () => {
        onNavigate('auction');
        void setTutorialStep('auction_tour');
      },
    },
    auction_tour: {
      badge: 'Step 14 • Auction Room Ready',
      title: 'Browse Sets, Strategy & Dec 16 Live Auction',
      body: 'In Auction you can browse all Official Sets, search any player, track your Auction Strategy targets, and enter the Live Auction on Dec 16 (Skip Rest of Auction auto-buys your targets while purse & slots allow). Enjoy CFD27!',
      ctaLabel: 'Finish Tutorial',
      allowViewScreen: true,
      onCta: () => void setTutorialStep('completed'),
    },
  };

  const cfg = stepConfigMap[tutorialStep];
  if (!cfg) return null;

  // Hide overlay whenever user is inside another blocking modal / sliding drawer
  if (
    suppressOverlay ||
    retentionModalOpen ||
    calendarDrawerOpen ||
    Boolean(activeTabloidIssue)
  ) {
    return null;
  }

  const dayInfo = season ? `Season ${season.season_number} • Day ${season.current_day}` : '';

  // Minimized floating pill when user chooses to inspect/interact with the screen behind
  if (minimized) {
    return (
      <div className="fixed right-3 bottom-20 z-40 flex items-center gap-2 rounded-full border border-emerald-400/60 bg-[#0F172A]/95 px-3.5 py-1.5 text-white shadow-xl backdrop-blur-xs sm:bottom-20">
        <Compass className="h-3.5 w-3.5 text-emerald-400" />
        <span className="max-w-[190px] truncate text-[11px] font-bold text-slate-100">
          {cfg.title}
        </span>
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-black text-white uppercase hover:bg-emerald-500"
        >
          Show Guide
        </button>
        <button
          type="button"
          onClick={() => void setTutorialStep('completed')}
          title="Skip tutorial"
          className="rounded-full p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  // Centered Card Overlay in the Middle of the Screen
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={() => setMinimized(true)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-emerald-500/50 bg-[#0F172A] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 bg-gradient-to-r from-[#0F172A] via-[#132238] to-emerald-950/70 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded bg-amber-400 px-2 py-0.5 text-[10px] font-black tracking-wider text-slate-950 uppercase">
              {tutorialStep === 'auction_tour' ? (
                <Gavel className="h-3 w-3" />
              ) : (
                <Compass className="h-3 w-3" />
              )}
              {cfg.badge}
            </span>
            {dayInfo && (
              <span className="font-mono-num text-[11px] font-bold text-slate-400">
                {dayInfo}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => void setTutorialStep('completed')}
            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900/70 px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-3 w-3" />
            Skip Tour
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div>
            <h3 className="text-lg font-black tracking-tight text-white">{cfg.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{cfg.body}</p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3.5">
            {cfg.allowViewScreen && (
              <button
                type="button"
                onClick={() => setMinimized(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
              >
                <Eye className="h-3.5 w-3.5 text-sky-300" />
                View Screen
              </button>
            )}
            {cfg.ctaLabel && cfg.onCta && (
              <button
                type="button"
                onClick={cfg.onCta}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-black tracking-wide text-white uppercase shadow-md transition hover:bg-emerald-500"
              >
                <span>{cfg.ctaLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
