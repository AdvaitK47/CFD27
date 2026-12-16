import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearDbInIndexedDB,
  createNewCareerDatabase,
  DB_VERSION,
  dismissScoutedAuctionPlayerInDb,
  executeSql,
  getCalendarAnchors,
  getRivalryIntensity,
  getTutorialStateInDb,
  initDatabaseFromBlob,
  isTradeWindowOpenDay,
  loadAllStateFromDb,
  persistDb,
  queryOne,
  reconcileTeamCaptainInDb,
  removeAuctionTargetInDb,
  setPersistCallback,
  setTutorialStateInDb,
  upsertAuctionTargetInDb,
} from '../db/database';
import {
  clearGuestCareerLocal,
  createUserAccount,
  deleteCareerSaveForUser,
  getGuestCareerSummary,
  listCareerSavesForUser,
  loadCareerSaveBlobForUser,
  loadGuestCareerBlob,
  loginUserAccount,
  restoreRememberedUser,
  saveGuestCareerToLocal,
  signOutUserAccount,
  upsertCareerSaveForUser,
} from '../db/accountStore';
import {
  askMoreTimeOnOfferInDb,
  buildChampionCelebrationFromDb,
  executeMutualTradeInDb,
  executeTradeInDb,
  getAdvanceDockState,
  playUserMatchDayInDb,
  quickFillEmptySlotsAndEnterSeason,
  releasePlayerInDb,
  setTeamCaptainInDb,
  shopPlayerToClubsInDb,
  smartAdvanceInDb,
  startNextSeasonInDb,
  stepSingleCalendarDayInDb,
  submitCounterOfferInDb,
  submitRetentionListInDb,
  updatePlayerJerseyInDb,
  type AdvanceDockState,
  type AroundLeagueResult,
  type MatchDayPostResult,
  type SmartAdvanceResult,
} from '../engine/calendarEngine';
import { loadInitialGameData } from '../engine/csvLoader';
import { soundManager } from '../utils/soundManager';
import {
  canAffordFacilityUpgrade,
  canHireStaffMember,
  getContractTerminationFee,
  isScoutRole,
} from '../engine/financeEngine';
import { deriveMoraleStatus } from '../engine/moraleEngine';
import { isMegaAuctionSeason } from '../engine/auctionEngine';
import {
  buildAuctionTabloidIssue,
  buildDramaTabloidIssue,
  buildReleaseTabloidIssue,
  buildRetirementTabloidIssue,
  buildTradeTabloidIssue,
} from '../engine/pressEngine';
import {
  discardScoutProspectInDb,
  dispatchScoutAssignmentInDb,
  keepProspectInAcademyInDb,
  nominateProspectToAuctionInDb,
} from '../engine/scoutingEngine';
import {
  evaluateTradeOffer,
  rollTradeOutcome,
  type TradeEvaluation,
  type TradeRollOutcome,
} from '../engine/tradeEngine';
import type {
  AuctionTarget,
  AuthSession,
  CareerSaveSummary,
  ChampionCelebrationData,
  Coach,
  CricketDailyIssue,
  DirectorAvatarId,
  DirectorOutfitId,
  FacilityKey,
  Fixture,
  InboxMessage,
  ManagerProfile,
  PitchCondition,
  Player,
  PlayerListing,
  Rivalry,
  ScoutAssignment,
  ScoutedAuctionPlayer,
  ScoutMissionType,
  ScoutProspect,
  SeasonHistoryEntry,
  SeasonPlayerStat,
  SeasonRolloverSummary,
  SeasonState,
  TacticalMentality,
  Team,
  TransferOffer,
  TutorialStep,
  UserAccount,
} from '../types/game';

interface ActionResult {
  ok: boolean;
  message?: string;
}

interface GameContextValue {
  loading: boolean;
  error: string | null;
  hasCareer: boolean;
  needsDirectorSetup: boolean;
  authSession: AuthSession | null;
  currentUser: UserAccount | null;
  accountSaves: CareerSaveSummary[];
  guestSave: CareerSaveSummary | null;
  activeSaveId: string | null;
  lastSavedAt: string | null;
  createAccount: (args: {
    username: string;
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; message: string }>;
  loginAccount: (args: {
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; message: string }>;
  logoutAccount: () => Promise<void>;
  startNewAccountCareer: () => void;
  continueAccountCareer: (saveId: string) => Promise<void>;
  deleteAccountCareer: (saveId: string) => Promise<void>;
  startNewGuestCareer: () => void;
  continueGuestCareer: () => Promise<void>;
  manualSaveCareer: () => Promise<string>;
  saveAndExitToMenu: () => Promise<void>;
  liveAuctionOpen: boolean;
  liveAuctionSessionActive: boolean;
  openLiveAuctionRoom: () => void;
  minimizeLiveAuctionRoom: () => void;
  finishLiveAuctionSession: (summary: {
    userSignings: { player: Player; priceCr: number }[];
    topLeagueBuys: { player: Player; clubName: string; priceCr: number }[];
  }) => void;
  retentionModalOpen: boolean;
  setRetentionModalOpen: (open: boolean) => void;
  refreshFromDb: () => void;
  calendarDrawerOpen: boolean;
  calendarAdvancing: boolean;
  calendarLandingLabel: string | null;
  advanceDockState: AdvanceDockState;
  activeMatchDayFixture: Fixture | null;
  postMatchResult: MatchDayPostResult | null;
  aroundLeagueBanner: AroundLeagueResult[];
  activeTabloidIssue: CricketDailyIssue | null;
  openTabloidIssue: (issue: CricketDailyIssue) => void;
  closeTabloidIssue: () => void;
  dismissAroundLeagueBanner: () => void;
  exitMatchDayToDashboard: () => void;
  simulateActiveUserMatch: (args: {
    orderedXIIds: string[];
    mentality: TacticalMentality;
    pitchCondition: PitchCondition;
  }) => Promise<void>;
  baselineTeams: Team[];
  teams: Team[];
  players: Player[];
  coaches: Coach[];
  rivalries: Rivalry[];
  manager: ManagerProfile | null;
  season: SeasonState | null;
  fixtures: Fixture[];
  transferOffers: TransferOffer[];
  inbox: InboxMessage[];
  playerListings: PlayerListing[];
  scoutAssignments: ScoutAssignment[];
  scoutProspects: ScoutProspect[];
  scoutedAuctionPlayers: ScoutedAuctionPlayer[];
  seasonPlayerStats: SeasonPlayerStat[];
  seasonHistory: SeasonHistoryEntry[];
  auctionTargets: AuctionTarget[];
  tutorialStep: TutorialStep;
  tutorialAnchorDay: number;
  setTutorialStep: (step: TutorialStep, anchorDay?: number) => Promise<void>;
  activeChampionCelebration: ChampionCelebrationData | null;
  dismissChampionCelebration: () => void;
  continueChampionToRollover: () => Promise<void>;
  seasonRolloverSummary: SeasonRolloverSummary | null;
  dismissSeasonRolloverSummary: () => void;
  userTeam: Team | null;
  activeTeam: Team | null;
  isInspectingOtherTeam: boolean;
  activeSquad: Player[];
  activeCoaches: Coach[];
  freeAgentCoaches: Coach[];
  activePlayingXI: string[];
  unreadInboxCount: number;
  startNewCareer: (args: {
    teamId: string;
    managerName: string;
    managerGender: 'Male' | 'Female';
    avatarId: DirectorAvatarId;
    outfitId: DirectorOutfitId;
  }) => Promise<void>;
  openDirectorSetup: () => void;
  closeDirectorSetup: () => void;
  switchViewTeam: (teamId: string) => void;
  returnToUserTeam: () => void;
  smartAdvance: () => Promise<SmartAdvanceResult | null>;
  startPacedAdvance: () => Promise<void>;
  stopPacedAdvance: () => void;
  enterPendingUserMatch: () => void;
  submitRetentionList: (releasePlayerIds: string[]) => Promise<ActionResult>;
  startNextSeason: () => Promise<ActionResult>;
  updatePlayerJerseyNumber: (playerId: string, newNumber: number) => Promise<ActionResult>;
  setTeamCaptain: (playerId: string) => Promise<ActionResult>;
  quickFillAuctionAndStartSeason: () => Promise<ActionResult>;
  togglePlayingXI: (playerId: string) => Promise<ActionResult>;
  savePlayingXI: (orderedPlayerIds: string[]) => Promise<ActionResult>;
  releasePlayer: (playerId: string) => Promise<ActionResult>;
  toggleTransferList: (playerId: string) => Promise<void>;
  simulateMoraleDrop: (playerId: string) => Promise<void>;
  respondToTransferRequest: (
    messageId: string,
    decision: 'accepted' | 'rejected'
  ) => Promise<ActionResult>;
  submitTradeOffer: (args: {
    sellingClub: string;
    targetPlayerId: string;
    offeredPlayerIds: string[];
    cashCr: number;
  }) => Promise<{
    evaluation: TradeEvaluation;
    outcome: TradeRollOutcome | null;
    result: ActionResult;
  }>;
  respondToIncomingTradeOffer: (
    offerId: string,
    decision: 'accepted' | 'rejected'
  ) => Promise<ActionResult>;
  askMoreTimeOnOffer: (offerId: string) => Promise<ActionResult>;
  submitCounterOffer: (args: {
    offerId: string;
    aiPlayersOutIds: string[];
    userPlayersOutIds: string[];
    cashFromAiCr: number;
  }) => Promise<ActionResult>;
  shopPlayerToClubs: (args: {
    playerId: string;
    mode: 'swap_or_cash' | 'cash_only';
  }) => Promise<ActionResult>;
  dispatchScoutAssignment: (args: {
    staffId: string;
    region: string;
    targetRole: string;
    missionType?: ScoutMissionType;
  }) => Promise<ActionResult>;
  dismissScoutedAuctionPlayer: (playerId: string) => Promise<void>;
  nominateProspectToAuction: (prospectId: string) => Promise<ActionResult>;
  keepProspectInAcademy: (prospectId: string) => Promise<ActionResult>;
  discardScoutProspect: (prospectId: string) => Promise<ActionResult>;
  hireStaff: (candidateStaffId: string, replacingStaffId?: string) => Promise<ActionResult>;
  fireStaff: (staffId: string) => Promise<ActionResult>;
  upgradeFacility: (facility: FacilityKey) => Promise<ActionResult>;
  markInboxRead: (messageId: string) => Promise<void>;
  markAllInboxRead: () => Promise<void>;
  setAuctionTarget: (args: { playerId: string; maxBidCr: number; note?: string }) => Promise<ActionResult>;
  removeAuctionTarget: (playerId: string) => Promise<void>;
}

const GameContext = createContext<GameContextValue | null>(null);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsDirectorSetup, setNeedsDirectorSetup] = useState(false);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [accountSaves, setAccountSaves] = useState<CareerSaveSummary[]>([]);
  const [guestSave, setGuestSave] = useState<CareerSaveSummary | null>(null);
  const [activeSaveId, setActiveSaveId] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const authContextRef = useRef<{ session: AuthSession | null; saveId: string | null }>({
    session: null,
    saveId: null,
  });
  const [liveAuctionOpen, setLiveAuctionOpen] = useState(false);
  const [liveAuctionSessionActive, setLiveAuctionSessionActive] = useState(false);
  const [retentionModalOpen, setRetentionModalOpen] = useState(false);
  const [calendarDrawerOpen, setCalendarDrawerOpen] = useState(false);
  const [calendarAdvancing, setCalendarAdvancing] = useState(false);
  const [calendarLandingLabel, setCalendarLandingLabel] = useState<string | null>(null);
  const stopAdvanceRef = useRef(false);
  const [activeMatchDayFixture, setActiveMatchDayFixture] = useState<Fixture | null>(null);
  const [postMatchResult, setPostMatchResult] = useState<MatchDayPostResult | null>(null);
  const [aroundLeagueBanner, setAroundLeagueBanner] = useState<AroundLeagueResult[]>([]);
  const [activeTabloidIssue, setActiveTabloidIssue] = useState<CricketDailyIssue | null>(null);
  const [queuedPostMatchIssue, setQueuedPostMatchIssue] = useState<CricketDailyIssue | null>(null);
  const [seasonRolloverSummary, setSeasonRolloverSummary] =
    useState<SeasonRolloverSummary | null>(null);
  const [activeChampionCelebration, setActiveChampionCelebration] =
    useState<ChampionCelebrationData | null>(null);
  const [queuedFarewellIssue, setQueuedFarewellIssue] = useState<CricketDailyIssue | null>(null);
  const [activeViewTeamId, setActiveViewTeamId] = useState<string>('T01');

  const [baselineData, setBaselineData] = useState<{
    teams: Team[];
    players: Player[];
    coaches: Coach[];
  } | null>(null);

  const [dbState, setDbState] = useState<{
    teams: Team[];
    players: Player[];
    coaches: Coach[];
    rivalries: Rivalry[];
    manager: ManagerProfile;
    season: SeasonState;
    fixtures: Fixture[];
    transferOffers: TransferOffer[];
    inbox: InboxMessage[];
    playerListings: PlayerListing[];
    scoutAssignments: ScoutAssignment[];
    scoutProspects: ScoutProspect[];
    scoutedAuctionPlayers: ScoutedAuctionPlayer[];
    seasonPlayerStats: SeasonPlayerStat[];
    seasonHistory: SeasonHistoryEntry[];
    auctionTargets: AuctionTarget[];
    tutorialStep: TutorialStep;
    tutorialAnchorDay: number;
  } | null>(null);

  const refreshFromDb = useCallback(() => {
    const next = loadAllStateFromDb();
    setDbState(next);
    return next;
  }, []);

  const archiveTabloidIssueInDb = useCallback((issue: CricketDailyIssue, day: number) => {
    executeSql(
      'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 1, ?)',
      [
        issue.id,
        day,
        `CRICKET DAILY: ${issue.headline}`,
        issue.sub_headline,
        'PRESS',
        JSON.stringify({ issue }),
      ]
    );
  }, []);

  const openTabloidIssue = useCallback((issue: CricketDailyIssue) => {
    setActiveTabloidIssue(issue);
  }, []);

  const closeTabloidIssue = useCallback(() => {
    setActiveTabloidIssue(null);
  }, []);

  useEffect(() => {
    authContextRef.current = { session: authSession, saveId: activeSaveId };
  }, [authSession, activeSaveId]);

  useEffect(() => {
    setPersistCallback(async (snapshotBlob: Uint8Array, syncCloud = false) => {
      const ctx = authContextRef.current;
      if (!ctx.session || !ctx.saveId) return;
      try {
        const snapshotState = loadAllStateFromDb();
        const mgr = snapshotState.manager;
        const ssn = snapshotState.season;
        const club =
          snapshotState.teams.find((t) => t.team_id === mgr.club_id) ?? snapshotState.teams[0];
        if (!mgr || !ssn || !club) return;

        const meta = {
          director_name: mgr.name,
          director_gender: mgr.gender,
          avatar_id: mgr.avatar_id,
          outfit_id: mgr.outfit_id,
          team_id: club.team_id,
          team_name: club.team_name,
          team_short_code: club.short_code,
          season_number: ssn.season_number,
          current_day: ssn.current_day,
          current_date: ssn.current_date,
          phase: ssn.phase,
          director_rating: mgr.director_rating,
        };

        if (ctx.session.mode === 'account') {
          // Optimize egress/writes: sync to Supabase ONLY on meaningful checkpoints
          if (!syncCloud) return;
          const saved = await upsertCareerSaveForUser({
            saveId: ctx.saveId,
            userId: ctx.session.user.user_id,
            dbVersion: DB_VERSION,
            meta,
            snapshotBlob,
          });
          setLastSavedAt(saved.last_saved_at);
          const refreshedSaves = await listCareerSavesForUser(ctx.session.user.user_id);
          setAccountSaves(refreshedSaves);
        } else {
          // Guest mode: 100% local in browser storage (zero DB calls)
          const saved = await saveGuestCareerToLocal({ meta, snapshotBlob });
          setLastSavedAt(saved.last_saved_at);
          setGuestSave(saved);
        }
      } catch (err) {
        console.warn('Career checkpoint sync failed (local state preserved):', err);
      }
    });
    return () => setPersistCallback(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        window.localStorage.removeItem('cfd_career_state_v1');
        const [initial, remembered] = await Promise.all([
          loadInitialGameData(),
          restoreRememberedUser(),
        ]);
        if (cancelled) return;
        setBaselineData(initial);
        if (remembered) {
          setAuthSession({ mode: 'account', user: remembered.user });
          setAccountSaves(remembered.saves);
        }
        setGuestSave(getGuestCareerSummary());
        setDbState(null);
        setNeedsDirectorSetup(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to initialize game database');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const resetTransientCareerUi = useCallback(() => {
    setLiveAuctionOpen(false);
    setLiveAuctionSessionActive(false);
    setRetentionModalOpen(false);
    setActiveMatchDayFixture(null);
    setPostMatchResult(null);
    setAroundLeagueBanner([]);
    setActiveTabloidIssue(null);
    setQueuedPostMatchIssue(null);
    setSeasonRolloverSummary(null);
    setActiveChampionCelebration(null);
    setQueuedFarewellIssue(null);
  }, []);

  const createAccount = useCallback(
    async (args: { username: string; email: string; password: string }) => {
      const res = await createUserAccount(args);
      if (res.ok && res.user && !res.needsEmailVerification) {
        setAuthSession({ mode: 'account', user: res.user });
        setAccountSaves([]);
        setNeedsDirectorSetup(true);
      }
      return { ok: res.ok, message: res.message };
    },
    []
  );

  const loginAccount = useCallback(
    async (args: { email: string; password: string }) => {
      const res = await loginUserAccount(args);
      if (res.ok && res.user) {
        setAuthSession({ mode: 'account', user: res.user });
        setAccountSaves(res.saves ?? []);
      }
      return { ok: res.ok, message: res.message };
    },
    []
  );

  const logoutAccount = useCallback(async () => {
    await signOutUserAccount();
    authContextRef.current = { session: null, saveId: null };
    setAuthSession(null);
    setAccountSaves([]);
    setActiveSaveId(null);
    setLastSavedAt(null);
    setDbState(null);
    setNeedsDirectorSetup(false);
    resetTransientCareerUi();
  }, [resetTransientCareerUi]);

  const startNewAccountCareer = useCallback(() => {
    setNeedsDirectorSetup(true);
  }, []);

  const continueAccountCareer = useCallback(
    async (saveId: string) => {
      if (authSession?.mode !== 'account') return;
      const blob = await loadCareerSaveBlobForUser(saveId, authSession.user.user_id);
      if (!blob) {
        setError('Saved career data could not be found.');
        return;
      }
      const ok = await initDatabaseFromBlob(blob);
      if (!ok) {
        setError(
          'This saved career was created on an older schema version and is no longer compatible. Please start a fresh career.'
        );
        return;
      }
      authContextRef.current = { session: authSession, saveId };
      setActiveSaveId(saveId);
      const loaded = refreshFromDb();
      setActiveViewTeamId(loaded.manager.club_id);
      setNeedsDirectorSetup(false);
      resetTransientCareerUi();
    },
    [authSession, refreshFromDb, resetTransientCareerUi]
  );

  const deleteAccountCareer = useCallback(
    async (saveId: string) => {
      if (authSession?.mode !== 'account') return;
      await deleteCareerSaveForUser(saveId, authSession.user.user_id);
      const refreshed = await listCareerSavesForUser(authSession.user.user_id);
      setAccountSaves(refreshed);
    },
    [authSession]
  );

  const startNewGuestCareer = useCallback(() => {
    clearGuestCareerLocal();
    setGuestSave(null);
    const guestSess: AuthSession = { mode: 'guest' };
    authContextRef.current = { session: guestSess, saveId: null };
    setAuthSession(guestSess);
    setNeedsDirectorSetup(true);
  }, []);

  const continueGuestCareer = useCallback(async () => {
    const blob = await loadGuestCareerBlob();
    if (!blob) {
      startNewGuestCareer();
      return;
    }
    const ok = await initDatabaseFromBlob(blob);
    if (!ok) {
      clearGuestCareerLocal();
      setGuestSave(null);
      startNewGuestCareer();
      return;
    }
    const guestSess: AuthSession = { mode: 'guest' };
    authContextRef.current = { session: guestSess, saveId: 'guest_local' };
    setAuthSession(guestSess);
    setActiveSaveId('guest_local');
    const loaded = refreshFromDb();
    setActiveViewTeamId(loaded.manager.club_id);
    setNeedsDirectorSetup(false);
    resetTransientCareerUi();
  }, [refreshFromDb, resetTransientCareerUi, startNewGuestCareer]);

  const manualSaveCareer = useCallback(async (): Promise<string> => {
    await persistDb(true);
    const ts = new Date().toISOString();
    setLastSavedAt(ts);
    return ts;
  }, []);

  const saveAndExitToMenu = useCallback(async () => {
    await persistDb(true);
    authContextRef.current = { session: authSession, saveId: null };
    setActiveSaveId(null);
    setDbState(null);
    setNeedsDirectorSetup(false);
    resetTransientCareerUi();
  }, [authSession, resetTransientCareerUi]);

  const startNewCareer = useCallback(
    async ({
      teamId,
      managerName,
      managerGender,
      avatarId,
      outfitId,
    }: {
      teamId: string;
      managerName: string;
      managerGender: 'Male' | 'Female';
      avatarId: DirectorAvatarId;
      outfitId: DirectorOutfitId;
    }) => {
      if (!baselineData) return;
      const effectiveSession: AuthSession = authSession ?? { mode: 'guest' };
      const newSaveId =
        effectiveSession.mode === 'account'
          ? `save_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
          : 'guest_local';
      authContextRef.current = { session: effectiveSession, saveId: newSaveId };
      if (!authSession) setAuthSession(effectiveSession);
      setActiveSaveId(newSaveId);

      await clearDbInIndexedDB();
      await createNewCareerDatabase({
        teams: baselineData.teams.map((t) => ({ ...t })),
        players: baselineData.players.map((p) => ({ ...p })),
        coaches: baselineData.coaches.map((c) => ({ ...c })),
        managerName,
        managerGender,
        avatarId,
        outfitId,
        userTeamId: teamId,
      });
      await persistDb(true);
      const loaded = refreshFromDb();
      setActiveViewTeamId(loaded.manager.club_id);
      setNeedsDirectorSetup(false);
      resetTransientCareerUi();
    },
    [authSession, baselineData, refreshFromDb, resetTransientCareerUi]
  );

  const openDirectorSetup = useCallback(() => setNeedsDirectorSetup(true), []);
  const closeDirectorSetup = useCallback(() => {
    setNeedsDirectorSetup(false);
    if (!dbState && authSession?.mode === 'guest') {
      authContextRef.current = { session: null, saveId: null };
      setAuthSession(null);
    }
  }, [authSession, dbState]);

  const switchViewTeam = useCallback(
    (_teamId: string) => {
      if (dbState?.manager) {
        setActiveViewTeamId(dbState.manager.club_id);
      }
    },
    [dbState]
  );

  const returnToUserTeam = useCallback(() => {
    if (dbState?.manager) {
      setActiveViewTeamId(dbState.manager.club_id);
    }
  }, [dbState]);

  const dismissAroundLeagueBanner = useCallback(() => {
    setAroundLeagueBanner([]);
  }, []);

  const smartAdvance = useCallback(async (): Promise<SmartAdvanceResult | null> => {
    const res = await smartAdvanceInDb();
    const updated = refreshFromDb();

    if (res.acceptedCounterTrade) {
      const tr = res.acceptedCounterTrade;
      const userTeam =
        updated.teams.find((t) => t.team_id === updated.manager.club_id) ?? updated.teams[0];
      const counterpartyTeam = updated.teams.find((t) => t.team_name === tr.counterpartyClub);
      const incomingPlayers = updated.players.filter((x) =>
        tr.incomingPlayerIds.includes(x.player_id)
      );
      const outgoingPlayers = updated.players.filter((x) =>
        tr.outgoingPlayerIds.includes(x.player_id)
      );
      if (userTeam && counterpartyTeam && (incomingPlayers.length > 0 || outgoingPlayers.length > 0)) {
        const userHeadCoach = updated.coaches.find(
          (c) => c.team === userTeam.team_name && c.role === 'Head Coach'
        );
        const pressCount = updated.inbox.filter((m) => m.category === 'PRESS').length + 1;
        const issue = buildTradeTabloidIssue({
          userTeam,
          counterpartyTeam,
          incomingPlayers,
          outgoingPlayers,
          isShockMove: false,
          cashCr: tr.cashCr,
          manager: updated.manager,
          userHeadCoach,
          season: updated.season,
          teams: updated.teams,
          inbox: updated.inbox,
          issueNumber: pressCount,
        });
        archiveTabloidIssueInDb(issue, updated.season.current_day);
        await persistDb();
        refreshFromDb();
        setActiveTabloidIssue(issue);
      }
    }

    if (res.stopReason === 'match' && res.pendingUserMatch) {
      setPostMatchResult(null);
      setActiveMatchDayFixture(res.pendingUserMatch);
      setAroundLeagueBanner([]);
      return res;
    }

    if (res.stopReason === 'retention') {
      setRetentionModalOpen(true);
      return res;
    }

    if (res.stopReason === 'auction') {
      setLiveAuctionSessionActive(true);
      setLiveAuctionOpen(true);
      return res;
    }

    if (res.stopReason === 'season_complete') {
      setActiveChampionCelebration(buildChampionCelebrationFromDb());
      return res;
    }

    return res;
  }, [refreshFromDb, archiveTabloidIssueInDb]);

  const stopPacedAdvance = useCallback(() => {
    stopAdvanceRef.current = true;
  }, []);

  const enterPendingUserMatch = useCallback(() => {
    if (!dbState) return;
    const { fixtures, season, teams, manager } = dbState;
    const userTeam = teams.find((t) => t.team_id === manager.club_id) ?? teams[0];
    const match = fixtures.find(
      (f) =>
        f.day <= Number(season.current_day) &&
        !f.played &&
        !f.home_team.startsWith('TBD') &&
        (f.home_team === userTeam.team_name || f.away_team === userTeam.team_name)
    );
    if (match) {
      setPostMatchResult(null);
      setActiveMatchDayFixture(match);
      setAroundLeagueBanner([]);
    }
  }, [dbState]);

  const startPacedAdvance = useCallback(async () => {
    if (calendarAdvancing) return;
    stopAdvanceRef.current = false;
    setCalendarLandingLabel(null);
    setCalendarDrawerOpen(true);
    setCalendarAdvancing(true);

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => window.setTimeout(resolve, ms));

    await sleep(160);

    let pendingTabloid: CricketDailyIssue | null = null;
    let pendingChampionCelebration: ChampionCelebrationData | null = null;
    try {
      for (let steps = 0; steps < 380; steps++) {
        if (stopAdvanceRef.current) {
          await persistDb();
          refreshFromDb();
          break;
        }

        const curState = loadAllStateFromDb();
        const curDay = Number(curState.season.current_day);
        const anchors = getCalendarAnchors(Number(curState.season.season_number));
        const curUserTeam =
          curState.teams.find((t) => t.team_id === curState.manager.club_id) ??
          curState.teams[0];
        const nextMatch = curState.fixtures.find(
          (f) =>
            !f.played &&
            !f.home_team.startsWith('TBD') &&
            (f.home_team === curUserTeam.team_name || f.away_team === curUserTeam.team_name)
        );
        const milestones = [
          !curState.season.retention_submitted ? anchors.RETENTION_DAY : 9999,
          curState.tutorialStep === 'wait_for_scouting'
            ? (curState.tutorialAnchorDay || anchors.RETENTION_DAY) + 3
            : 9999,
          curState.tutorialStep === 'wait_for_transfers'
            ? (curState.tutorialAnchorDay || curDay) + 2
            : 9999,
          !curState.season.auction_completed ? anchors.AUCTION_DAY : 9999,
          nextMatch ? nextMatch.day : 9999,
          anchors.FINAL_DAY,
        ].filter((d) => d >= curDay);
        const nearestDist =
          milestones.length > 0 ? Math.min(...milestones) - curDay : 30;
        const stepDelayMs = nearestDist <= 10 ? 115 : 45;

        const step = await stepSingleCalendarDayInDb(true, steps === 0);
        soundManager.playSfx('date_tick');
        const updated = refreshFromDb();

        if (step.acceptedCounterTrade) {
          const tr = step.acceptedCounterTrade;
          const userTeam =
            updated.teams.find((t) => t.team_id === updated.manager.club_id) ?? updated.teams[0];
          const counterpartyTeam = updated.teams.find(
            (t) => t.team_name === tr.counterpartyClub
          );
          const incomingPlayers = updated.players.filter((x) =>
            tr.incomingPlayerIds.includes(x.player_id)
          );
          const outgoingPlayers = updated.players.filter((x) =>
            tr.outgoingPlayerIds.includes(x.player_id)
          );
          if (
            userTeam &&
            counterpartyTeam &&
            (incomingPlayers.length > 0 || outgoingPlayers.length > 0)
          ) {
            const userHeadCoach = updated.coaches.find(
              (c) => c.team === userTeam.team_name && c.role === 'Head Coach'
            );
            const pressCount = updated.inbox.filter((m) => m.category === 'PRESS').length + 1;
            const issue = buildTradeTabloidIssue({
              userTeam,
              counterpartyTeam,
              incomingPlayers,
              outgoingPlayers,
              isShockMove: false,
              cashCr: tr.cashCr,
              manager: updated.manager,
              userHeadCoach,
              season: updated.season,
              teams: updated.teams,
              inbox: updated.inbox,
              issueNumber: pressCount,
            });
            archiveTabloidIssueInDb(issue, updated.season.current_day);
            await persistDb();
            refreshFromDb();
            pendingTabloid = issue;
          }
        }

        if (step.stopReason !== 'none') {
          setCalendarAdvancing(false);
          const labels: Record<string, string> = {
            match: 'Match Day!',
            retention: 'Retention Deadline!',
            auction: 'Auction Day!',
            inbox: 'Inbox Update!',
            tutorial: 'Scouting Unlocked!',
            season_complete: 'Season Complete!',
          };
          if (step.stopReason === 'season_complete') {
            pendingChampionCelebration = buildChampionCelebrationFromDb();
          }
          setCalendarLandingLabel(labels[step.stopReason] ?? 'Event Reached');
          await sleep(350);
          break;
        }

        if (steps > 0 && steps % 20 === 0) {
          await persistDb();
        }
        await sleep(stepDelayMs);
      }
    } finally {
      await persistDb(true);
      setCalendarAdvancing(false);
      setCalendarDrawerOpen(false);
      setCalendarLandingLabel(null);
      if (pendingChampionCelebration) {
        setActiveChampionCelebration(pendingChampionCelebration);
      } else if (pendingTabloid) {
        setActiveTabloidIssue(pendingTabloid);
      }
    }
  }, [calendarAdvancing, refreshFromDb, archiveTabloidIssueInDb]);

  const submitRetentionList = useCallback(
    async (releasePlayerIds: string[]): Promise<ActionResult> => {
      if (!dbState) return { ok: false, message: 'Database not loaded' };
      const res = submitRetentionListInDb(releasePlayerIds);
      if (!res.ok) return { ok: false, message: res.message };

      if (res.headlinePlayer && res.headlineTeam) {
        const after = loadAllStateFromDb();
        const headCoach = after.coaches.find(
          (c) => c.team === res.headlineTeam!.team_name && c.role === 'Head Coach'
        );
        const pressCount = after.inbox.filter((m) => m.category === 'PRESS').length + 1;
        const issue = buildReleaseTabloidIssue({
          player: res.headlinePlayer,
          team: res.headlineTeam,
          manager: after.manager,
          headCoach,
          season: after.season,
          teams: after.teams,
          inbox: after.inbox,
          issueNumber: pressCount,
        });
        issue.banner_tag = res.isMegaAuction ? 'MEGA RETENTION SPECIAL' : 'RETENTION SPECIAL';
        issue.headline =
          res.userReleased.length > 0
            ? `${res.headlineTeam.team_name.toUpperCase()} CUT ${res.headlinePlayer.name.toUpperCase()} ON RETENTION DEADLINE (₹${res.totalPurseFreed.toFixed(1)} CR FREED)`
            : `${res.headlineTeam.short_code} LOCK IN CORE AS RETENTION WINDOW SHUTS`;
        archiveTabloidIssueInDb(issue, after.season.current_day);
        setActiveTabloidIssue(issue);
      }

      await persistDb(true);
      refreshFromDb();
      setRetentionModalOpen(false);
      return { ok: true, message: res.message };
    },
    [dbState, refreshFromDb, archiveTabloidIssueInDb]
  );

  const startNextSeason = useCallback(async (): Promise<ActionResult> => {
    setActiveChampionCelebration(null);
    const res = await startNextSeasonInDb();
    const after = refreshFromDb();
    setSeasonRolloverSummary(res.rolloverSummary);

    if (res.farewellPlayer && res.farewellTeam) {
      const headCoach = after.coaches.find(
        (c) => c.team === res.farewellTeam!.team_name && c.role === 'Head Coach'
      );
      const pressCount = after.inbox.filter((m) => m.category === 'PRESS').length + 1;
      const issue = buildRetirementTabloidIssue({
        player: res.farewellPlayer,
        team: res.farewellTeam,
        manager: after.manager,
        headCoach,
        season: after.season,
        teams: after.teams,
        inbox: after.inbox,
        issueNumber: pressCount,
      });
      archiveTabloidIssueInDb(issue, after.season.current_day);
      refreshFromDb();
      setQueuedFarewellIssue(issue);
    }

    await persistDb(true);
    return {
      ok: true,
      message: `Season ${res.newSeason} started! (${res.growthCount} grew, ${res.declineCount} aged, ${res.rolloverSummary.totalRetirements} retired).`,
    };
  }, [refreshFromDb, archiveTabloidIssueInDb]);

  const dismissChampionCelebration = useCallback(() => {
    setActiveChampionCelebration(null);
  }, []);

  const continueChampionToRollover = useCallback(async () => {
    setActiveChampionCelebration(null);
    await startNextSeason();
  }, [startNextSeason]);

  const dismissSeasonRolloverSummary = useCallback(() => {
    setSeasonRolloverSummary(null);
    if (queuedFarewellIssue) {
      setActiveTabloidIssue(queuedFarewellIssue);
      setQueuedFarewellIssue(null);
    }
  }, [queuedFarewellIssue]);

  const updatePlayerJerseyNumber = useCallback(
    async (playerId: string, newNumber: number): Promise<ActionResult> => {
      const res = updatePlayerJerseyInDb(playerId, newNumber);
      if (!res.ok) return res;
      await persistDb();
      refreshFromDb();
      return { ok: true, message: res.message };
    },
    [refreshFromDb]
  );

  const setTeamCaptain = useCallback(
    async (playerId: string): Promise<ActionResult> => {
      const res = setTeamCaptainInDb(playerId);
      if (!res.ok) return res;
      await persistDb();
      refreshFromDb();
      return { ok: true, message: res.message };
    },
    [refreshFromDb]
  );

  const simulateActiveUserMatch = useCallback(
    async ({
      orderedXIIds,
      mentality,
      pitchCondition,
    }: {
      orderedXIIds: string[];
      mentality: TacticalMentality;
      pitchCondition: PitchCondition;
    }) => {
      if (!activeMatchDayFixture) return;
      const result = await playUserMatchDayInDb({
        matchId: activeMatchDayFixture.match_id,
        orderedXIIds,
        mentality,
        pitchCondition,
      });
      const updated = refreshFromDb();
      setPostMatchResult(result);
      soundManager.playSfx(result.userWon ? 'match_win' : 'match_loss');

      if (result.dramaTriggers.length > 0) {
        const trig = result.dramaTriggers[0];
        const p = updated.players.find((x) => x.player_id === trig.player_id);
        const t = updated.teams.find((x) => x.team_name === trig.club);
        if (p && t) {
          const headCoach = updated.coaches.find(
            (c) => c.team === t.team_name && c.role === 'Head Coach'
          );
          const pressCount = updated.inbox.filter((m) => m.category === 'PRESS').length + 1;
          const issue = buildDramaTabloidIssue({
            player: p,
            team: t,
            manager: updated.manager,
            headCoach,
            season: updated.season,
            teams: updated.teams,
            inbox: updated.inbox,
            issueNumber: pressCount,
          });
          archiveTabloidIssueInDb(issue, updated.season.current_day);
          refreshFromDb();
          setQueuedPostMatchIssue(issue);
        }
      }
      await persistDb(true);
    },
    [activeMatchDayFixture, refreshFromDb, archiveTabloidIssueInDb]
  );

  const exitMatchDayToDashboard = useCallback(() => {
    const wasFinal = postMatchResult?.fixture.match_id === 'PO-FIN';
    setActiveMatchDayFixture(null);
    setPostMatchResult(null);
    refreshFromDb();
    if (wasFinal) {
      const celeb = buildChampionCelebrationFromDb();
      if (celeb) {
        setActiveChampionCelebration(celeb);
        setQueuedPostMatchIssue(null);
        return;
      }
    }
    if (queuedPostMatchIssue) {
      setActiveTabloidIssue(queuedPostMatchIssue);
      setQueuedPostMatchIssue(null);
    }
  }, [postMatchResult, refreshFromDb, queuedPostMatchIssue]);

  const openLiveAuctionRoom = useCallback(() => {
    setLiveAuctionSessionActive(true);
    setLiveAuctionOpen(true);
  }, []);

  const minimizeLiveAuctionRoom = useCallback(() => {
    setLiveAuctionOpen(false);
  }, []);

  const finishLiveAuctionSession = useCallback(
    async ({
      userSignings,
      topLeagueBuys,
    }: {
      userSignings: { player: Player; priceCr: number }[];
      topLeagueBuys: { player: Player; clubName: string; priceCr: number }[];
    }) => {
      setLiveAuctionOpen(false);
      setLiveAuctionSessionActive(false);
      const after = loadAllStateFromDb();
      const userTeam =
        after.teams.find((t) => t.team_id === after.manager.club_id) ?? after.teams[0];
      const userSquad = after.players
        .filter((p) => p.club === userTeam.team_name)
        .sort((a, b) => b.overall - a.overall);
      const fallbackStar = userSquad[0] ?? after.players[0];

      if (userTeam && fallbackStar) {
        const userHeadCoach = after.coaches.find(
          (c) => c.team === userTeam.team_name && c.role === 'Head Coach'
        );
        const pressCount = after.inbox.filter((m) => m.category === 'PRESS').length + 1;
        const issue = buildAuctionTabloidIssue({
          userTeam,
          userSignings,
          topLeagueBuys,
          fallbackUserStar: fallbackStar,
          isMegaAuction: isMegaAuctionSeason(Number(after.season.season_number)),
          manager: after.manager,
          userHeadCoach,
          season: after.season,
          teams: after.teams,
          inbox: after.inbox,
          issueNumber: pressCount,
        });
        archiveTabloidIssueInDb(issue, after.season.current_day);
        setActiveTabloidIssue(issue);
      }

      await persistDb(true);
      refreshFromDb();
    },
    [archiveTabloidIssueInDb, refreshFromDb]
  );

  const quickFillAuctionAndStartSeason = useCallback(async (): Promise<ActionResult> => {
    const res = await quickFillEmptySlotsAndEnterSeason();
    await persistDb(true);
    refreshFromDb();
    setLiveAuctionOpen(false);
    setLiveAuctionSessionActive(false);
    return { ok: true, message: res.summary };
  }, [refreshFromDb]);

  const togglePlayingXI = useCallback(
    async (playerId: string): Promise<ActionResult> => {
      if (!dbState) return { ok: false, message: 'Database not loaded' };
      const team = dbState.teams.find((t) => t.team_id === activeViewTeamId);
      const player = dbState.players.find((p) => p.player_id === playerId);
      if (!team || !player) return { ok: false, message: 'Player not found' };

      const squad = dbState.players.filter((p) => p.club === team.team_name);
      const currentXI = squad.filter((p) => p.inPlayingXI);

      if (!player.inPlayingXI) {
        if (currentXI.length >= 11) {
          return { ok: false, message: 'Playing XI already has 11 players. Bench one first.' };
        }
        if (player.is_overseas && currentXI.filter((p) => p.is_overseas).length >= 4) {
          return { ok: false, message: 'Playing XI cannot exceed 4 overseas players.' };
        }
      }

      executeSql('UPDATE players SET in_playing_xi = ? WHERE player_id = ?', [
        player.inPlayingXI ? 0 : 1,
        playerId,
      ]);
      reconcileTeamCaptainInDb(team.team_name);
      await persistDb();
      refreshFromDb();
      return { ok: true };
    },
    [dbState, activeViewTeamId, refreshFromDb]
  );

  const savePlayingXI = useCallback(
    async (orderedPlayerIds: string[]): Promise<ActionResult> => {
      if (!dbState) return { ok: false, message: 'Database not loaded' };
      const team = dbState.teams.find((t) => t.team_id === activeViewTeamId);
      if (!team) return { ok: false, message: 'Team not found' };

      const chosen = orderedPlayerIds
        .map((id) => dbState.players.find((p) => p.player_id === id))
        .filter((p): p is Player => Boolean(p));
      const osCount = chosen.filter((p) => p.is_overseas).length;
      if (chosen.length > 11) {
        return { ok: false, message: 'Playing XI cannot exceed 11 players.' };
      }
      if (osCount > 4) {
        return { ok: false, message: 'Playing XI cannot exceed 4 overseas players.' };
      }

      executeSql('UPDATE players SET in_playing_xi = 0, xi_order = 99 WHERE club = ?', [
        team.team_name,
      ]);
      chosen.forEach((p, idx) => {
        executeSql('UPDATE players SET in_playing_xi = 1, xi_order = ? WHERE player_id = ?', [
          idx + 1,
          p.player_id,
        ]);
      });
      reconcileTeamCaptainInDb(team.team_name);

      await persistDb();
      refreshFromDb();
      return { ok: true };
    },
    [dbState, activeViewTeamId, refreshFromDb]
  );

  const releasePlayer = useCallback(
    async (playerId: string): Promise<ActionResult> => {
      if (!dbState) return { ok: false, message: 'Database not loaded' };
      const player = dbState.players.find((p) => p.player_id === playerId);
      if (!player) return { ok: false, message: 'Player not found' };
      const owningTeam = dbState.teams.find((t) => t.team_name === player.club);

      const anchors = getCalendarAnchors(dbState.season.season_number);
      const isRetentionDay =
        dbState.season.current_day === anchors.RETENTION_DAY && !dbState.season.retention_submitted;
      if (!isRetentionDay && !player.wantsToLeave) {
        return {
          ok: false,
          message:
            'Players can only be released on Retention Deadline Day (Nov 17) unless they submit a Transfer Request.',
        };
      }

      const res = releasePlayerInDb(playerId, isRetentionDay ? 12 : 15);
      if (!res.ok) return res;

      const msgs = dbState.inbox.filter(
        (m) =>
          m.category === 'TRANSFER_REQUEST' &&
          m.action_payload?.player_id === playerId &&
          m.action_payload?.status === 'pending'
      );
      for (const m of msgs) {
        executeSql('UPDATE inbox_messages SET is_read = 1, action_payload = ? WHERE id = ?', [
          JSON.stringify({ ...(m.action_payload ?? {}), status: 'accepted' }),
          m.id,
        ]);
      }

      // Immediate Breaking News Tabloid ("CRICKET DAILY")
      if (owningTeam) {
        const afterTeams = loadAllStateFromDb().teams;
        const headCoach = dbState.coaches.find(
          (c) => c.team === owningTeam.team_name && c.role === 'Head Coach'
        );
        const pressCount = dbState.inbox.filter((m) => m.category === 'PRESS').length + 1;
        const issue = buildReleaseTabloidIssue({
          player,
          team: owningTeam,
          manager: dbState.manager,
          headCoach,
          season: dbState.season,
          teams: afterTeams,
          inbox: dbState.inbox,
          issueNumber: pressCount,
        });
        archiveTabloidIssueInDb(issue, dbState.season.current_day);
        setActiveTabloidIssue(issue);
      }

      await persistDb();
      refreshFromDb();
      return res;
    },
    [dbState, refreshFromDb, archiveTabloidIssueInDb]
  );

  const toggleTransferList = useCallback(
    async (playerId: string) => {
      const p = queryOne<{ is_transfer_listed: number }>(
        'SELECT is_transfer_listed FROM players WHERE player_id = ?',
        [playerId]
      );
      if (!p) return;
      executeSql('UPDATE players SET is_transfer_listed = ? WHERE player_id = ?', [
        p.is_transfer_listed ? 0 : 1,
        playerId,
      ]);
      await persistDb();
      refreshFromDb();
    },
    [refreshFromDb]
  );

  const simulateMoraleDrop = useCallback(
    async (playerId: string) => {
      if (!dbState) return;
      const target = dbState.players.find((p) => p.player_id === playerId);
      if (!target) return;
      const team = dbState.teams.find((t) => t.team_name === target.club);

      executeSql(
        `UPDATE players SET morale = 14, morale_status = ?, fan_likeness = 16, wants_to_leave = 1 WHERE player_id = ?`,
        [deriveMoraleStatus(14), playerId]
      );

      const exists = dbState.inbox.some(
        (m) =>
          m.category === 'TRANSFER_REQUEST' &&
          m.action_payload?.player_id === playerId &&
          m.action_payload?.status === 'pending'
      );

      if (!exists) {
        executeSql(
          'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, ?)',
          [
            `tr-${playerId}-${Date.now()}`,
            dbState.season.current_day,
            `Trade / Release Request: ${target.name}`,
            `${target.name} (${target.role}, OVR ${target.overall}) has submitted a formal Trade/Release Request after morale dropped to 14 and fan likeness fell to 16. Approving frees ₹${target.current_salary_cr.toFixed(2)} Cr purse; rejecting enforces a -25% performance penalty.`,
            'TRANSFER_REQUEST',
            JSON.stringify({ player_id: playerId, status: 'pending' }),
          ]
        );
      }

      if (team) {
        const updatedTarget = { ...target, morale: 14, fan_likeness: 16, wantsToLeave: true };
        const headCoach = dbState.coaches.find(
          (c) => c.team === team.team_name && c.role === 'Head Coach'
        );
        const pressCount = dbState.inbox.filter((m) => m.category === 'PRESS').length + 1;
        const issue = buildDramaTabloidIssue({
          player: updatedTarget,
          team,
          manager: dbState.manager,
          headCoach,
          season: dbState.season,
          teams: dbState.teams,
          inbox: dbState.inbox,
          issueNumber: pressCount,
        });
        archiveTabloidIssueInDb(issue, dbState.season.current_day);
        setActiveTabloidIssue(issue);
      }

      await persistDb();
      refreshFromDb();
    },
    [dbState, refreshFromDb, archiveTabloidIssueInDb]
  );

  const respondToTransferRequest = useCallback(
    async (messageId: string, decision: 'accepted' | 'rejected'): Promise<ActionResult> => {
      if (!dbState) return { ok: false, message: 'Database not loaded' };
      const msg = dbState.inbox.find((m) => m.id === messageId);
      const playerId = msg?.action_payload?.player_id as string | undefined;
      if (!msg || !playerId) return { ok: false, message: 'Transfer request not found' };

      const targetPlayer = dbState.players.find((p) => p.player_id === playerId);
      const owningTeam = targetPlayer
        ? dbState.teams.find((t) => t.team_name === targetPlayer.club)
        : undefined;

      if (decision === 'accepted') {
        const res = releasePlayerInDb(playerId);
        if (!res.ok) return res;

        if (targetPlayer && owningTeam) {
          const afterTeams = loadAllStateFromDb().teams;
          const headCoach = dbState.coaches.find(
            (c) => c.team === owningTeam.team_name && c.role === 'Head Coach'
          );
          const pressCount = dbState.inbox.filter((m) => m.category === 'PRESS').length + 1;
          const issue = buildReleaseTabloidIssue({
            player: targetPlayer,
            team: owningTeam,
            manager: dbState.manager,
            headCoach,
            season: dbState.season,
            teams: afterTeams,
            inbox: dbState.inbox,
            issueNumber: pressCount,
          });
          archiveTabloidIssueInDb(issue, dbState.season.current_day);
          setActiveTabloidIssue(issue);
        }
      } else {
        executeSql(
          'UPDATE players SET transfer_request_rejected = 1, wants_to_leave = 1 WHERE player_id = ?',
          [playerId]
        );
      }

      executeSql('UPDATE inbox_messages SET is_read = 1, action_payload = ? WHERE id = ?', [
        JSON.stringify({ ...(msg.action_payload ?? {}), status: decision }),
        messageId,
      ]);

      await persistDb();
      refreshFromDb();
      return {
        ok: true,
        message:
          decision === 'accepted'
            ? `${targetPlayer?.name ?? 'Player'} released to Auction Pool.`
            : `Request rejected. ${targetPlayer?.name ?? 'Player'} has a -25% match penalty.`,
      };
    },
    [dbState, refreshFromDb, archiveTabloidIssueInDb]
  );

  const submitTradeOffer = useCallback(
    async ({
      sellingClub,
      targetPlayerId,
      offeredPlayerIds,
      cashCr,
    }: {
      sellingClub: string;
      targetPlayerId: string;
      offeredPlayerIds: string[];
      cashCr: number;
    }): Promise<{
      evaluation: TradeEvaluation;
      outcome: TradeRollOutcome | null;
      result: ActionResult;
    }> => {
      if (!dbState) {
        throw new Error('Database not loaded');
      }

      const buyingTeam = dbState.teams.find((t) => t.team_id === dbState.manager.club_id)!;
      const sellingTeam = dbState.teams.find((t) => t.team_name === sellingClub)!;
      const targetPlayer = dbState.players.find((p) => p.player_id === targetPlayerId)!;
      const offeredPlayers = dbState.players.filter((p) =>
        offeredPlayerIds.includes(p.player_id)
      );
      const buyingSquad = dbState.players.filter((p) => p.club === buyingTeam.team_name);
      const sellingSquad = dbState.players.filter((p) => p.club === sellingTeam.team_name);
      const rivalryIntensity = getRivalryIntensity(buyingTeam.team_name, sellingTeam.team_name);

      const evaluation = evaluateTradeOffer({
        buyingTeam,
        sellingTeam,
        targetPlayer,
        offeredPlayers,
        cashCr,
        rivalryIntensity,
        buyingSquad,
        sellingSquad,
      });

      if (!evaluation.legalityOk) {
        return {
          evaluation,
          outcome: null,
          result: { ok: false, message: evaluation.legalityError ?? 'Illegal roster or purse.' },
        };
      }

      if (!isTradeWindowOpenDay(dbState.season.current_day, dbState.season.season_number)) {
        return {
          evaluation,
          outcome: null,
          result: {
            ok: false,
            message:
              'Trade Windows are open Nov 1 – Dec 9 (excl. Nov 17 Retention Day) and Dec 17 – Feb 10.',
          },
        };
      }

      const outcome = rollTradeOutcome({
        evaluation,
        buyingTeam,
        sellingTeam,
        targetPlayer,
      });

      const offerId = `user-offer-${Date.now()}`;
      if (outcome.accepted) {
        executeTradeInDb({
          buyingClub: buyingTeam.team_name,
          sellingClub: sellingTeam.team_name,
          targetPlayerId,
          offeredPlayerIds,
          cashCr,
        });

        executeSql(
          `INSERT INTO transfer_offers (offer_id, day, from_club, to_club, offered_player_ids, requested_player_id, cash_cr, status, ai_reason, expires_day, expires_on_date, extensions_used, snoozed, counter_json) VALUES (?, ?, ?, ?, ?, ?, ?, 'accepted', ?, ?, '', 0, 0, NULL)`,
          [
            offerId,
            dbState.season.current_day,
            buyingTeam.team_name,
            sellingTeam.team_name,
            JSON.stringify(offeredPlayerIds),
            targetPlayerId,
            cashCr,
            outcome.headline,
            dbState.season.current_day,
          ]
        );

        const title = outcome.isShockMove
          ? `SHOCK MOVE: ${targetPlayer.name} stuns the league by sealing a transfer to ${buyingTeam.team_name}!`
          : `Trade Completed: ${targetPlayer.name} joins ${buyingTeam.short_code}`;

        executeSql(
          'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
          [
            `trade-done-${Date.now()}`,
            dbState.season.current_day,
            title,
            `${outcome.quote} ${targetPlayer.name} moved to ${buyingTeam.team_name}${
              offeredPlayers.length > 0
                ? ` in exchange for ${offeredPlayers.map((p) => p.name).join(', ')}`
                : ''
            }${
              cashCr > 0
                ? ` + ₹${cashCr.toFixed(2)} Cr cash`
                : cashCr < 0
                ? ` (asking ₹${Math.abs(cashCr).toFixed(2)} Cr cash)`
                : ''
            }.`,
            'BOARD',
          ]
        );

        // Immediate Breaking News Tabloid ("CRICKET DAILY") — always user franchise perspective
        const afterState = loadAllStateFromDb();
        const userHeadCoach = dbState.coaches.find(
          (c) => c.team === buyingTeam.team_name && c.role === 'Head Coach'
        );
        const pressCount = dbState.inbox.filter((m) => m.category === 'PRESS').length + 1;
        const incomingPlayerLatest =
          afterState.players.find((p) => p.player_id === targetPlayer.player_id) ?? targetPlayer;
        const issue = buildTradeTabloidIssue({
          userTeam: buyingTeam,
          counterpartyTeam: sellingTeam,
          incomingPlayers: [incomingPlayerLatest],
          outgoingPlayers: offeredPlayers,
          isShockMove: outcome.isShockMove,
          cashCr,
          manager: dbState.manager,
          userHeadCoach,
          season: dbState.season,
          teams: afterState.teams,
          inbox: dbState.inbox,
          issueNumber: pressCount,
        });
        archiveTabloidIssueInDb(issue, dbState.season.current_day);
        setActiveTabloidIssue(issue);

        await persistDb(true);
        refreshFromDb();
        return {
          evaluation,
          outcome,
          result: { ok: true, message: outcome.headline },
        };
      } else {
        executeSql(
          `INSERT INTO transfer_offers (offer_id, day, from_club, to_club, offered_player_ids, requested_player_id, cash_cr, status, ai_reason, expires_day, expires_on_date, extensions_used, snoozed, counter_json) VALUES (?, ?, ?, ?, ?, ?, ?, 'rejected', ?, ?, '', 0, 0, NULL)`,
          [
            offerId,
            dbState.season.current_day,
            buyingTeam.team_name,
            sellingTeam.team_name,
            JSON.stringify(offeredPlayerIds),
            targetPlayerId,
            cashCr,
            outcome.quote,
            dbState.season.current_day,
          ]
        );

        executeSql(
          'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
          [
            `trade-rej-${Date.now()}`,
            dbState.season.current_day,
            `Trade Offer Declined: ${targetPlayer.name}`,
            outcome.quote,
            'BOARD',
          ]
        );

        await persistDb();
        refreshFromDb();
        return {
          evaluation,
          outcome,
          result: { ok: false, message: outcome.quote },
        };
      }
    },
    [dbState, refreshFromDb, archiveTabloidIssueInDb]
  );

  const respondToIncomingTradeOffer = useCallback(
    async (offerId: string, decision: 'accepted' | 'rejected'): Promise<ActionResult> => {
      if (!dbState) return { ok: false, message: 'Database not loaded' };
      const offer = dbState.transferOffers.find((o) => o.offer_id === offerId);
      if (!offer || offer.status !== 'pending') {
        return { ok: false, message: 'Trade offer already resolved.' };
      }

      if (decision === 'accepted') {
        if (!isTradeWindowOpenDay(dbState.season.current_day, dbState.season.season_number)) {
          return { ok: false, message: 'No Trade Window is currently open.' };
        }
        const aiOutIds =
          Array.isArray(offer.counter_json?.aiPlayersOutIds) &&
          (offer.counter_json.aiPlayersOutIds as string[]).length > 0
            ? (offer.counter_json.aiPlayersOutIds as string[])
            : offer.offered_player_ids;
        const userOutIds =
          Array.isArray(offer.counter_json?.userPlayersOutIds) &&
          (offer.counter_json.userPlayersOutIds as string[]).length > 0
            ? (offer.counter_json.userPlayersOutIds as string[])
            : [offer.requested_player_id];

        executeMutualTradeInDb({
          clubA: offer.from_club,
          clubB: offer.to_club,
          aPlayersOutIds: aiOutIds,
          bPlayersOutIds: userOutIds,
          cashFromAToBCr: offer.cash_cr,
        });

        const afterState = loadAllStateFromDb();
        const counterpartyTeam = dbState.teams.find((t) => t.team_name === offer.from_club);
        const userTeam = dbState.teams.find((t) => t.team_name === offer.to_club);
        const incomingPlayers = afterState.players.filter((p) => aiOutIds.includes(p.player_id));
        const outgoingPlayers = dbState.players.filter((p) => userOutIds.includes(p.player_id));
        if (userTeam && counterpartyTeam && (incomingPlayers.length > 0 || outgoingPlayers.length > 0)) {
          const userHeadCoach = dbState.coaches.find(
            (c) => c.team === userTeam.team_name && c.role === 'Head Coach'
          );
          const pressCount = dbState.inbox.filter((m) => m.category === 'PRESS').length + 1;
          const issue = buildTradeTabloidIssue({
            userTeam,
            counterpartyTeam,
            incomingPlayers,
            outgoingPlayers,
            isShockMove: false,
            cashCr: Math.abs(offer.cash_cr),
            manager: dbState.manager,
            userHeadCoach,
            season: dbState.season,
            teams: afterState.teams,
            inbox: dbState.inbox,
            issueNumber: pressCount,
          });
          archiveTabloidIssueInDb(issue, dbState.season.current_day);
          setActiveTabloidIssue(issue);
        }
      }

      executeSql('UPDATE transfer_offers SET status = ?, snoozed = 0 WHERE offer_id = ?', [
        decision,
        offerId,
      ]);

      const msg = dbState.inbox.find(
        (m) => m.category === 'TRADE_OFFER' && m.action_payload?.offer_id === offerId
      );
      if (msg) {
        executeSql('UPDATE inbox_messages SET is_read = 1 WHERE id = ?', [msg.id]);
      }

      await persistDb(decision === 'accepted');
      refreshFromDb();
      return {
        ok: true,
        message:
          decision === 'accepted'
            ? `Accepted trade with ${offer.from_club}!`
            : `Declined trade offer from ${offer.from_club}.`,
      };
    },
    [dbState, refreshFromDb, archiveTabloidIssueInDb]
  );

  const askMoreTimeOnOffer = useCallback(
    async (offerId: string): Promise<ActionResult> => {
      const res = askMoreTimeOnOfferInDb(offerId);
      await persistDb();
      refreshFromDb();
      return { ok: res.ok, message: res.message };
    },
    [refreshFromDb]
  );

  const submitCounterOffer = useCallback(
    async (args: {
      offerId: string;
      aiPlayersOutIds: string[];
      userPlayersOutIds: string[];
      cashFromAiCr: number;
    }): Promise<ActionResult> => {
      const res = submitCounterOfferInDb(args);
      await persistDb(res.ok);
      refreshFromDb();
      return { ok: res.ok, message: res.message };
    },
    [refreshFromDb]
  );

  const hireStaff = useCallback(
    async (candidateStaffId: string, replacingStaffId?: string): Promise<ActionResult> => {
      if (!dbState) return { ok: false, message: 'Database not loaded' };
      const team = dbState.teams.find((t) => t.team_id === activeViewTeamId);
      const candidate = dbState.coaches.find((c) => c.staff_id === candidateStaffId);
      const replacing = replacingStaffId
        ? dbState.coaches.find((c) => c.staff_id === replacingStaffId)
        : undefined;
      if (!team || !candidate) return { ok: false, message: 'Staff record not found' };

      // Enforce contract termination first for occupied coach slots
      if (!isScoutRole(candidate.role)) {
        const occupied = dbState.coaches.find(
          (c) => c.team === team.team_name && c.role === candidate.role
        );
        if (occupied && !replacing) {
          return {
            ok: false,
            message: `${candidate.role} slot is filled by ${occupied.name}. Terminate their contract first.`,
          };
        }
      }

      const check = canHireStaffMember(team, dbState.coaches, candidate, replacing);
      if (!check.ok) return { ok: false, message: check.reason };

      const terminationFee = replacing ? getContractTerminationFee(replacing) : 0;
      const totalUpfront = Number((check.signingFee + terminationFee).toFixed(2));
      if (team.club_wealth_cr < totalUpfront) {
        return {
          ok: false,
          message: `Insufficient Ops Budget: need ₹${totalUpfront.toFixed(2)} Cr (available ₹${team.club_wealth_cr.toFixed(2)} Cr).`,
        };
      }

      const nextWealth = Number((team.club_wealth_cr - totalUpfront).toFixed(2));
      executeSql('UPDATE teams SET club_wealth_cr = ? WHERE team_id = ?', [
        nextWealth,
        team.team_id,
      ]);
      executeSql('UPDATE coaches SET team = ? WHERE staff_id = ?', [
        team.team_name,
        candidateStaffId,
      ]);
      if (replacingStaffId) {
        executeSql("UPDATE coaches SET team = 'Free Agent' WHERE staff_id = ?", [
          replacingStaffId,
        ]);
        executeSql("DELETE FROM scout_assignments WHERE staff_id = ? AND status = 'ACTIVE'", [
          replacingStaffId,
        ]);
      }
      await persistDb();
      refreshFromDb();
      return {
        ok: true,
        message: `Hired ${candidate.name} (${candidate.role}) • ₹${candidate.salary_cr.toFixed(
          2
        )} Cr/yr payroll (-₹${totalUpfront.toFixed(2)} Cr signing fee).`,
      };
    },
    [dbState, activeViewTeamId, refreshFromDb]
  );

  const fireStaff = useCallback(
    async (staffId: string): Promise<ActionResult> => {
      if (!dbState) return { ok: false, message: 'Database not loaded' };
      const team = dbState.teams.find((t) => t.team_id === activeViewTeamId);
      const staff = dbState.coaches.find((c) => c.staff_id === staffId);
      if (!team || !staff) return { ok: false, message: 'Staff not found' };

      const fee = getContractTerminationFee(staff);
      if (team.club_wealth_cr < fee) {
        return {
          ok: false,
          message: `Insufficient Ops Budget to terminate ${staff.name}'s contract (severance fee ₹${fee.toFixed(
            2
          )} Cr; available ₹${team.club_wealth_cr.toFixed(2)} Cr).`,
        };
      }

      const nextWealth = Number((team.club_wealth_cr - fee).toFixed(2));
      executeSql('UPDATE teams SET club_wealth_cr = ? WHERE team_id = ?', [
        nextWealth,
        team.team_id,
      ]);
      executeSql("UPDATE coaches SET team = 'Free Agent' WHERE staff_id = ?", [staffId]);
      executeSql("DELETE FROM scout_assignments WHERE staff_id = ? AND status = 'ACTIVE'", [
        staffId,
      ]);
      await persistDb();
      refreshFromDb();
      return {
        ok: true,
        message: `Terminated ${staff.name}'s contract (-₹${fee.toFixed(
          2
        )} Cr severance • +₹${staff.salary_cr.toFixed(2)} Cr staff payroll freed).`,
      };
    },
    [dbState, activeViewTeamId, refreshFromDb]
  );

  const upgradeFacility = useCallback(
    async (facility: FacilityKey): Promise<ActionResult> => {
      if (!dbState) return { ok: false, message: 'Database not loaded' };
      const team = dbState.teams.find((t) => t.team_id === activeViewTeamId);
      if (!team) return { ok: false, message: 'Team not found' };

      const check = canAffordFacilityUpgrade(team, facility);
      if (!check.ok || check.cost === null) {
        return { ok: false, message: check.reason };
      }

      const nextWealth = Number((team.club_wealth_cr - check.cost).toFixed(2));
      const nextLvl = team[facility] + 1;
      const nextBoardConf = Math.min(100, team.board_confidence + 2);
      executeSql(
        `UPDATE teams SET club_wealth_cr = ?, ${facility} = ?, board_confidence = ? WHERE team_id = ?`,
        [nextWealth, nextLvl, nextBoardConf, team.team_id]
      );

      await persistDb();
      refreshFromDb();
      return {
        ok: true,
        message: `Facility upgraded to Level ${nextLvl} (-₹${check.cost.toFixed(1)} Cr Club Wealth).`,
      };
    },
    [dbState, activeViewTeamId, refreshFromDb]
  );

  const markInboxRead = useCallback(
    async (messageId: string) => {
      executeSql('UPDATE inbox_messages SET is_read = 1 WHERE id = ?', [messageId]);
      await persistDb();
      refreshFromDb();
    },
    [refreshFromDb]
  );

  const shopPlayerToClubs = useCallback(
    async ({
      playerId,
      mode,
    }: {
      playerId: string;
      mode: 'swap_or_cash' | 'cash_only';
    }): Promise<ActionResult> => {
      const res = shopPlayerToClubsInDb({ playerId, mode });
      if (res.ok) {
        await persistDb(true);
        refreshFromDb();
      }
      return res;
    },
    [refreshFromDb]
  );

  const dispatchScoutAssignment = useCallback(
    async ({
      staffId,
      region,
      targetRole,
      missionType = 'YOUTH',
    }: {
      staffId: string;
      region: string;
      targetRole: string;
      missionType?: ScoutMissionType;
    }): Promise<ActionResult> => {
      const res = dispatchScoutAssignmentInDb({ staffId, region, targetRole, missionType });
      if (res.ok) {
        const tut = getTutorialStateInDb();
        if (tut.step === 'scouting_intro' && missionType === 'AUCTION') {
          setTutorialStateInDb('wait_for_transfers', Number(dbState?.season.current_day ?? 20));
        }
        await persistDb();
        refreshFromDb();
      }
      return res;
    },
    [refreshFromDb]
  );

  const dismissScoutedAuctionPlayer = useCallback(
    async (playerId: string) => {
      dismissScoutedAuctionPlayerInDb(playerId);
      await persistDb();
      refreshFromDb();
    },
    [refreshFromDb]
  );

  const nominateProspectToAuction = useCallback(
    async (prospectId: string): Promise<ActionResult> => {
      const res = nominateProspectToAuctionInDb(prospectId);
      if (res.ok) {
        await persistDb();
        refreshFromDb();
      }
      return res;
    },
    [refreshFromDb]
  );

  const keepProspectInAcademy = useCallback(
    async (prospectId: string): Promise<ActionResult> => {
      const res = keepProspectInAcademyInDb(prospectId);
      if (res.ok) {
        await persistDb();
        refreshFromDb();
      }
      return res;
    },
    [refreshFromDb]
  );

  const discardScoutProspect = useCallback(
    async (prospectId: string): Promise<ActionResult> => {
      const res = discardScoutProspectInDb(prospectId);
      if (res.ok) {
        await persistDb();
        refreshFromDb();
      }
      return res;
    },
    [refreshFromDb]
  );

  const markAllInboxRead = useCallback(async () => {
    executeSql('UPDATE inbox_messages SET is_read = 1 WHERE is_read = 0');
    await persistDb();
    refreshFromDb();
  }, [refreshFromDb]);

  const setAuctionTarget = useCallback(
    async ({
      playerId,
      maxBidCr,
      note = '',
    }: {
      playerId: string;
      maxBidCr: number;
      note?: string;
    }): Promise<ActionResult> => {
      if (!dbState) return { ok: false, message: 'Career not loaded.' };
      const player = dbState.players.find((p) => p.player_id === playerId);
      if (!player || player.club !== 'Auction Pool' || player.is_retired) {
        return { ok: false, message: 'Player is not currently in the Auction Pool.' };
      }
      const minBase = Math.max(0.3, Number(player.base_price_cr || 0.3));
      const cleanMax = Math.round(Math.max(minBase, Number(maxBidCr || minBase)) * 100) / 100;
      upsertAuctionTargetInDb({
        playerId,
        clubId: dbState.manager.club_id,
        maxBidCr: cleanMax,
        note,
        seasonNumber: dbState.season.season_number,
      });
      await persistDb();
      refreshFromDb();
      return { ok: true };
    },
    [dbState, refreshFromDb]
  );

  const removeAuctionTarget = useCallback(
    async (playerId: string) => {
      removeAuctionTargetInDb(playerId);
      await persistDb();
      refreshFromDb();
    },
    [refreshFromDb]
  );

  const setTutorialStep = useCallback(
    async (step: TutorialStep, anchorDay?: number) => {
      setTutorialStateInDb(step, anchorDay);
      await persistDb();
      refreshFromDb();
    },
    [refreshFromDb]
  );

  // Reactive Audio Alerts (Cricket Daily news items ONLY + Season End / Championship)
  const audioTrackerRef = useRef<{
    careerKey: string;
    pressCount: number;
    tabloidId: string | null;
    championSeason: number | null;
  }>({
    careerKey: '',
    pressCount: 0,
    tabloidId: null,
    championSeason: null,
  });

  useEffect(() => {
    if (!dbState) {
      audioTrackerRef.current = {
        careerKey: '',
        pressCount: 0,
        tabloidId: null,
        championSeason: null,
      };
      return;
    }

    const careerKey = `${activeSaveId ?? 'none'}:${dbState.manager.club_id}`;
    const pressCount = dbState.inbox.filter((m) => m.category === 'PRESS').length;
    const tabloidId = activeTabloidIssue?.id ?? null;
    const championSeason = activeChampionCelebration?.seasonNumber ?? null;

    const prev = audioTrackerRef.current;
    if (prev.careerKey === careerKey) {
      if (
        pressCount > prev.pressCount ||
        (tabloidId !== null && tabloidId !== prev.tabloidId)
      ) {
        soundManager.playSfx('news_alert');
      }
      if (championSeason !== null && championSeason !== prev.championSeason) {
        soundManager.playSfx('season_end');
      }
    }

    audioTrackerRef.current = {
      careerKey,
      pressCount,
      tabloidId,
      championSeason,
    };
  }, [dbState, activeSaveId, activeTabloidIssue, activeChampionCelebration]);

  const value = useMemo<GameContextValue>(() => {
    const teams = dbState?.teams ?? [];
    const players = dbState?.players ?? [];
    const coaches = dbState?.coaches ?? [];
    const manager = dbState?.manager ?? null;
    const season = dbState?.season ?? null;
    const userTeam = teams.find((t) => t.team_id === manager?.club_id) ?? null;
    const activeTeam = teams.find((t) => t.team_id === activeViewTeamId) ?? userTeam;

    const activeSquad = activeTeam
      ? players.filter((p) => p.club === activeTeam.team_name)
      : [];
    const activeCoaches = activeTeam
      ? coaches.filter((c) => c.team === activeTeam.team_name)
      : [];
    const freeAgentCoaches = coaches.filter((c) => c.team === 'Free Agent');
    const activePlayingXI = activeSquad
      .filter((p) => p.inPlayingXI)
      .map((p) => p.player_id);

    const unreadInboxCount = (dbState?.inbox ?? []).filter(
      (m) =>
        !m.is_read ||
        (m.category === 'TRANSFER_REQUEST' && m.action_payload?.status === 'pending')
    ).length;

    const advanceDockState = getAdvanceDockState({
      season,
      teams,
      managerClubId: manager?.club_id ?? '',
      fixtures: dbState?.fixtures ?? [],
      inbox: dbState?.inbox ?? [],
      transferOffers: dbState?.transferOffers ?? [],
    });

    return {
      loading,
      error,
      hasCareer: Boolean(dbState),
      needsDirectorSetup,
      authSession,
      currentUser: authSession?.mode === 'account' ? authSession.user : null,
      accountSaves,
      guestSave,
      activeSaveId,
      lastSavedAt,
      createAccount,
      loginAccount,
      logoutAccount,
      startNewAccountCareer,
      continueAccountCareer,
      deleteAccountCareer,
      startNewGuestCareer,
      continueGuestCareer,
      manualSaveCareer,
      saveAndExitToMenu,
      liveAuctionOpen,
      liveAuctionSessionActive,
      openLiveAuctionRoom,
      minimizeLiveAuctionRoom,
      finishLiveAuctionSession,
      retentionModalOpen,
      setRetentionModalOpen,
      refreshFromDb,
      calendarDrawerOpen,
      calendarAdvancing,
      calendarLandingLabel,
      advanceDockState,
      activeMatchDayFixture,
      postMatchResult,
      aroundLeagueBanner,
      activeTabloidIssue,
      openTabloidIssue,
      closeTabloidIssue,
      dismissAroundLeagueBanner,
      exitMatchDayToDashboard,
      simulateActiveUserMatch,
      baselineTeams: baselineData?.teams ?? [],
      teams,
      players,
      coaches,
      rivalries: dbState?.rivalries ?? [],
      manager,
      season,
      fixtures: dbState?.fixtures ?? [],
      transferOffers: dbState?.transferOffers ?? [],
      inbox: dbState?.inbox ?? [],
      playerListings: dbState?.playerListings ?? [],
      scoutAssignments: dbState?.scoutAssignments ?? [],
      scoutProspects: dbState?.scoutProspects ?? [],
      scoutedAuctionPlayers: dbState?.scoutedAuctionPlayers ?? [],
      seasonPlayerStats: dbState?.seasonPlayerStats ?? [],
      seasonHistory: dbState?.seasonHistory ?? [],
      auctionTargets: dbState?.auctionTargets ?? [],
      tutorialStep: dbState?.tutorialStep ?? 'completed',
      tutorialAnchorDay: dbState?.tutorialAnchorDay ?? 0,
      setTutorialStep,
      activeChampionCelebration,
      dismissChampionCelebration,
      continueChampionToRollover,
      seasonRolloverSummary,
      dismissSeasonRolloverSummary,
      userTeam,
      activeTeam,
      isInspectingOtherTeam: Boolean(
        userTeam && activeTeam && userTeam.team_id !== activeTeam.team_id
      ),
      activeSquad,
      activeCoaches,
      freeAgentCoaches,
      activePlayingXI,
      unreadInboxCount,
      startNewCareer,
      openDirectorSetup,
      closeDirectorSetup,
      switchViewTeam,
      returnToUserTeam,
      smartAdvance,
      startPacedAdvance,
      stopPacedAdvance,
      enterPendingUserMatch,
      submitRetentionList,
      startNextSeason,
      updatePlayerJerseyNumber,
      setTeamCaptain,
      quickFillAuctionAndStartSeason,
      togglePlayingXI,
      savePlayingXI,
      releasePlayer,
      toggleTransferList,
      simulateMoraleDrop,
      respondToTransferRequest,
      submitTradeOffer,
      respondToIncomingTradeOffer,
      askMoreTimeOnOffer,
      submitCounterOffer,
      shopPlayerToClubs,
      dispatchScoutAssignment,
      dismissScoutedAuctionPlayer,
      nominateProspectToAuction,
      keepProspectInAcademy,
      discardScoutProspect,
      hireStaff,
      fireStaff,
      upgradeFacility,
      markInboxRead,
      markAllInboxRead,
      setAuctionTarget,
      removeAuctionTarget,
    };
  }, [
    loading,
    error,
    dbState,
    needsDirectorSetup,
    authSession,
    accountSaves,
    guestSave,
    activeSaveId,
    lastSavedAt,
    createAccount,
    loginAccount,
    logoutAccount,
    startNewAccountCareer,
    continueAccountCareer,
    deleteAccountCareer,
    startNewGuestCareer,
    continueGuestCareer,
    manualSaveCareer,
    saveAndExitToMenu,
    liveAuctionOpen,
    liveAuctionSessionActive,
    openLiveAuctionRoom,
    minimizeLiveAuctionRoom,
    finishLiveAuctionSession,
    retentionModalOpen,
    calendarDrawerOpen,
    calendarAdvancing,
    calendarLandingLabel,
    activeMatchDayFixture,
    postMatchResult,
    aroundLeagueBanner,
    activeTabloidIssue,
    activeChampionCelebration,
    dismissChampionCelebration,
    continueChampionToRollover,
    seasonRolloverSummary,
    dismissSeasonRolloverSummary,
    openTabloidIssue,
    closeTabloidIssue,
    dismissAroundLeagueBanner,
    exitMatchDayToDashboard,
    simulateActiveUserMatch,
    baselineData,
    activeViewTeamId,
    startNewCareer,
    openDirectorSetup,
    closeDirectorSetup,
    refreshFromDb,
    switchViewTeam,
    returnToUserTeam,
    smartAdvance,
    startPacedAdvance,
    stopPacedAdvance,
    enterPendingUserMatch,
    submitRetentionList,
    startNextSeason,
    updatePlayerJerseyNumber,
    setTeamCaptain,
    quickFillAuctionAndStartSeason,
    togglePlayingXI,
    savePlayingXI,
    releasePlayer,
    toggleTransferList,
    simulateMoraleDrop,
    respondToTransferRequest,
    submitTradeOffer,
    respondToIncomingTradeOffer,
    askMoreTimeOnOffer,
    submitCounterOffer,
    shopPlayerToClubs,
    dispatchScoutAssignment,
    dismissScoutedAuctionPlayer,
    nominateProspectToAuction,
    keepProspectInAcademy,
    discardScoutProspect,
    hireStaff,
    fireStaff,
    upgradeFacility,
    markInboxRead,
    markAllInboxRead,
    setAuctionTarget,
    removeAuctionTarget,
    setTutorialStep,
  ]);

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
};

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}
