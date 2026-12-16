import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2, Trophy, X } from 'lucide-react';
import { AuctionHubScreen } from './components/AuctionHubScreen';
import { BottomActionDock } from './components/BottomActionDock';
import { BottomCalendarDrawer } from './components/BottomCalendarDrawer';
import { CricketDailyModal } from './components/CricketDailyModal';
import { EntryAuthScreen } from './components/EntryAuthScreen';
import { FixturesScreen } from './components/FixturesScreen';
import { FranchisePickerModal } from './components/FranchisePickerModal';
import { HomeDashboard } from './components/HomeDashboard';
import { InboxScreen } from './components/InboxScreen';
import { LiveAuctionRoom } from './components/LiveAuctionRoom';
import { MatchDayScreen } from './components/MatchDayScreen';
import { RetentionDeadlineModal } from './components/RetentionDeadlineModal';
import { ScoutingScreen } from './components/ScoutingScreen';
import { SeasonChampionModal } from './components/SeasonChampionModal';
import { SeasonRolloverModal } from './components/SeasonRolloverModal';
import { SettingsScreen } from './components/SettingsScreen';
import { SidebarNav } from './components/SidebarNav';
import { SquadScreen } from './components/SquadScreen';
import { SquadReportModal, TeamTacticsModal } from './components/SquadSummaryModals';
import { StaffFacilitiesScreen } from './components/StaffFacilitiesScreen';
import { TopHeaderBar } from './components/TopHeaderBar';
import { TransfersScreen } from './components/TransfersScreen';
import { TutorialOverlay } from './components/TutorialOverlay';
import { GameProvider, useGame } from './store/GameContext';
import type { NavTab } from './types/game';
import { soundManager } from './utils/soundManager';

type ActiveScreen = NavTab | 'fixtures';

const GameShell: React.FC = () => {
  const {
    loading,
    error,
    hasCareer,
    needsDirectorSetup,
    liveAuctionOpen,
    liveAuctionSessionActive,
    activeMatchDayFixture,
    aroundLeagueBanner,
    activeTabloidIssue,
    closeTabloidIssue,
    dismissAroundLeagueBanner,
    baselineTeams,
    userTeam,
    activeTeam,
    activeSquad,
    activePlayingXI,
    activeCoaches,
    currentUser,
    accountSaves,
    guestSave,
    createAccount,
    loginAccount,
    logoutAccount,
    startNewAccountCareer,
    continueAccountCareer,
    deleteAccountCareer,
    startNewGuestCareer,
    continueGuestCareer,
    startNewCareer,
    closeDirectorSetup,
    tutorialStep,
    setTutorialStep,
  } = useGame();

  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('home');
  const [requestedSquadTab, setRequestedSquadTab] = useState<'All' | 'Playing XI' | null>(null);
  const [requestedScoutingTab, setRequestedScoutingTab] = useState<
    'dispatch' | 'auction_reports' | null
  >(null);
  const lastTutorialHandledRef = React.useRef<string>('');
  const [fixturesInitialTab, setFixturesInitialTab] = useState<'table' | 'fixtures' | 'stats'>(
    'table'
  );
  const [showTactics, setShowTactics] = useState(false);
  const [showOverview, setShowOverview] = useState(false);

  // Automatic screen/step hooks during the guided tutorial
  useEffect(() => {
    if (tutorialStep === 'welcome_inbox' && activeScreen === 'inbox') {
      void setTutorialStep('inbox_inspect');
    } else if (tutorialStep === 'inbox_inspect' && activeScreen === 'squad') {
      void setTutorialStep('squad_all');
    } else if (
      tutorialStep === 'scout_report_review' &&
      lastTutorialHandledRef.current !== 'scout_report_review'
    ) {
      lastTutorialHandledRef.current = 'scout_report_review';
      setRequestedScoutingTab('auction_reports');
      setActiveScreen('scouting');
    } else if (tutorialStep !== 'scout_report_review') {
      lastTutorialHandledRef.current = tutorialStep;
    }
  }, [tutorialStep, activeScreen, setTutorialStep]);

  // Creator BGM plays ONLY on Auth/Entry + Director Creation + Franchise Selection (stops cleanly on Career Dashboard)
  useEffect(() => {
    if (loading || error) return;
    if (!hasCareer || needsDirectorSetup) {
      soundManager.startCreatorBgm();
    } else {
      soundManager.stopCreatorBgm();
    }
  }, [loading, error, hasCareer, needsDirectorSetup]);

  // Global UI button & navigation click SFX (skips dedicated buttons such as ADVANCE >>)
  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const btn = target.closest('button, [role="button"]') as HTMLElement | null;
      if (!btn) return;
      if ((btn as HTMLButtonElement).disabled) return;
      const sfxTag = btn.getAttribute('data-sfx');
      if (sfxTag === 'advance' || sfxTag === 'none') return;
      soundManager.playSfx('btn_click');
    };
    document.addEventListener('click', handleGlobalClick);
    return () => document.removeEventListener('click', handleGlobalClick);
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0F172A] text-white">
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
          Initializing CFD 27: Cricket Franchise Director 27...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0F172A] p-4 text-white">
        <div className="max-w-md rounded-lg border border-red-500/40 bg-slate-900 p-5 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-red-400" />
          <h1 className="mt-2 text-base font-bold">Failed to Boot Database</h1>
          <p className="mt-1 text-xs text-slate-300">{error}</p>
        </div>
      </div>
    );
  }

  // App Entry Screen: Auth & Career Save Hub (when no career is currently loaded)
  if (!hasCareer) {
    return (
      <div className="min-h-screen w-full bg-[#0B1324]">
        <EntryAuthScreen
          teams={baselineTeams}
          currentUser={currentUser}
          accountSaves={accountSaves}
          guestSave={guestSave}
          onCreateAccount={createAccount}
          onLogin={loginAccount}
          onLogout={logoutAccount}
          onContinueAccountSave={continueAccountCareer}
          onDeleteAccountSave={deleteAccountCareer}
          onStartNewAccountCareer={startNewAccountCareer}
          onContinueGuestCareer={continueGuestCareer}
          onStartNewGuestCareer={startNewGuestCareer}
        />

        {needsDirectorSetup && baselineTeams.length > 0 && (
          <FranchisePickerModal
            teams={baselineTeams}
            defaultTeamId="T01"
            canDismiss={true}
            onStartCareer={async (args) => {
              await startNewCareer(args);
              setActiveScreen('home');
            }}
            onDismiss={closeDirectorSetup}
          />
        )}
      </div>
    );
  }

  // Dedicated Full-Screen Match Day Flow (pauses normal dashboard)
  if (activeMatchDayFixture) {
    return <MatchDayScreen />;
  }

  const sidebarActiveTab: NavTab =
    activeScreen === 'fixtures' ? 'home' : activeScreen;

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#0B1324]">
      {/* Left Icon Sidebar (Desktop) + Bottom Dock (Mobile) */}
      <SidebarNav
        activeTab={sidebarActiveTab}
        onSelectTab={(tab) => setActiveScreen(tab)}
      />

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col pb-14 md:pb-0">
        <TopHeaderBar />

        <TutorialOverlay
          activeScreen={activeScreen}
          suppressOverlay={showTactics || showOverview}
          onNavigate={(tab) => setActiveScreen(tab)}
          onRequestSquadTab={(tab) => setRequestedSquadTab(tab)}
          onRequestScoutingTab={(tab) => setRequestedScoutingTab(tab)}
        />

        {/* Compact "Around the League" Results Strip on AI-only match days */}
        {aroundLeagueBanner.length > 0 && (
          <div className="flex items-center justify-between gap-2 border-b border-emerald-500/30 bg-[#0F172A] px-3 py-1.5 text-[11px] text-slate-200 sm:px-4">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1 font-extrabold text-emerald-400 uppercase">
                <Trophy className="h-3 w-3" />
                Around the League:
              </span>
              {aroundLeagueBanner.slice(0, 3).map((r) => (
                <span key={r.match_id} className="font-mono-num">
                  <strong>{r.home_short}</strong> {r.home_score} vs{' '}
                  <strong>{r.away_short}</strong> {r.away_score}{' '}
                  <span className="text-emerald-400">({r.winner})</span>
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={dismissAroundLeagueBanner}
              className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Dismiss results"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeScreen === 'fixtures' && (
          <div className="flex items-center justify-between border-b border-slate-700 bg-[#1E293B] px-3 py-1.5 text-xs text-white sm:px-4">
            <button
              type="button"
              onClick={() => setActiveScreen('home')}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 font-bold text-slate-200 hover:bg-slate-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Club Dashboard
            </button>
            <span className="font-bold tracking-wide text-slate-300 uppercase">
              Full Season Fixtures & League Table
            </span>
          </div>
        )}

        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {activeScreen === 'home' && (
            <HomeDashboard
              onNavigate={(dest, subTab) => {
                if (dest === 'fixtures') {
                  setFixturesInitialTab(subTab ?? 'table');
                }
                setActiveScreen(dest);
              }}
            />
          )}
          {activeScreen === 'transfers' && <TransfersScreen />}
          {activeScreen === 'inbox' && (
            <InboxScreen onOpenScouting={() => setActiveScreen('scouting')} />
          )}
          {activeScreen === 'squad' && <SquadScreen requestedFilter={requestedSquadTab} />}
          {activeScreen === 'facilities' && <StaffFacilitiesScreen />}
          {activeScreen === 'scouting' && (
            <ScoutingScreen
              onOpenFacilities={() => setActiveScreen('facilities')}
              requestedTab={requestedScoutingTab}
            />
          )}
          {activeScreen === 'fixtures' && <FixturesScreen initialTab={fixturesInitialTab} />}
          {activeScreen === 'settings' && (
            <SettingsScreen
              onOpenFixtures={() => {
                setFixturesInitialTab('table');
                setActiveScreen('fixtures');
              }}
            />
          )}
          {activeScreen === 'auction' && <AuctionHubScreen />}
        </main>

        {/* Global CSD Game Action Dock */}
        <BottomActionDock
          onNavigate={(tab) => setActiveScreen(tab)}
          onOpenTactics={() => setShowTactics(true)}
          onOpenOverview={() => setShowOverview(true)}
        />
      </div>

      {/* Sliding CSD Bottom Advancing Calendar Drawer */}
      <BottomCalendarDrawer />

      {/* Global Tactics & Club Overview Modals */}
      {showTactics && activeTeam && (
        <TeamTacticsModal
          team={activeTeam}
          squad={activeSquad}
          playingXIIds={activePlayingXI}
          coaches={activeCoaches}
          onClose={() => setShowTactics(false)}
        />
      )}

      {showOverview && activeTeam && (
        <SquadReportModal
          team={activeTeam}
          squad={activeSquad}
          playingXIIds={activePlayingXI}
          coaches={activeCoaches}
          onClose={() => setShowOverview(false)}
        />
      )}

      {/* Retention Deadline Day Submission Modal (Nov 17) */}
      <RetentionDeadlineModal />

      {/* Season Champion Celebration Pop-Up (On IPL Final Completion) */}
      <SeasonChampionModal />

      {/* End-of-Season Rollover & Retirements Summary Modal */}
      <SeasonRolloverModal />

      {/* Immediate Breaking News Tabloid ("CRICKET DAILY") */}
      {activeTabloidIssue && (
        <CricketDailyModal issue={activeTabloidIssue} onClose={closeTabloidIssue} />
      )}

      {/* Live Player Auction Room (stays mounted when paused/minimized so Set/Lot/Bids are preserved) */}
      {liveAuctionSessionActive && <LiveAuctionRoom isMinimized={!liveAuctionOpen} />}

      {/* Director Creation & New Career Modal */}
      {needsDirectorSetup && baselineTeams.length > 0 && (
        <FranchisePickerModal
          teams={baselineTeams}
          defaultTeamId={userTeam?.team_id ?? 'T01'}
          canDismiss={hasCareer}
          onStartCareer={async (args) => {
            await startNewCareer(args);
            setActiveScreen('home');
          }}
          onDismiss={closeDirectorSetup}
        />
      )}
    </div>
  );
};

export function App() {
  return (
    <GameProvider>
      <GameShell />
    </GameProvider>
  );
}

export default App;
