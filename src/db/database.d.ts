import type {
  AuctionTarget,
  Coach,
  DirectorAvatarId,
  DirectorOutfitId,
  Fixture,
  InboxMessage,
  ManagerProfile,
  Player,
  PlayerListing,
  Rivalry,
  ScoutAssignment,
  ScoutedAuctionPlayer,
  ScoutProspect,
  SeasonHistoryEntry,
  SeasonPhase,
  SeasonPlayerStat,
  SeasonState,
  Team,
  TransferOffer,
  TutorialStep,
} from '../types/game';

export const DB_VERSION: number;
export const RIVALRY_PAIRS: [string, string, number][];
export function ensureSqlJs(): Promise<unknown>;
export function setPersistCallback(
  fn: ((snapshot: Uint8Array, syncCloud?: boolean) => Promise<void>) | null
): void;
export function exportCurrentDbSnapshot(): Uint8Array | null;
export function loadDbSnapshotFromIndexedDB(): Promise<Uint8Array | null>;
export function saveDbSnapshotToIndexedDB(uint8Array: Uint8Array): Promise<void>;
export function clearDbInIndexedDB(): Promise<void>;
export function persistDb(syncCloud?: boolean): Promise<void>;
export function queryAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): T[];
export function queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): T | null;
export function executeSql(sql: string, params?: unknown[]): void;
export function dayToDateString(dayNumber: number, seasonNumber?: number): string;
export function getCalendarAnchors(seasonNumber?: number): {
  seasonStartYear: number;
  PRE_TRADE_START_DAY: number;
  RETENTION_DAY: number;
  PRE_TRADE_WARN_DAY: number;
  PRE_TRADE_END_DAY: number;
  AUCTION_DAY: number;
  POST_TRADE_START_DAY: number;
  POST_TRADE_WARN_DAY: number;
  POST_TRADE_END_DAY: number;
  SEASON_START_DAY: number;
  LEAGUE_END_DAY: number;
  Q1_DAY: number;
  EL_DAY: number;
  Q2_DAY: number;
  FINAL_DAY: number;
};
export function isTradeWindowOpenDay(day: number, seasonNumber?: number): boolean;
export function formatDisplayDate(isoDate: string, includeWeekday?: boolean): string;
export function getPhaseForDay(day: number, seasonNumber?: number): SeasonPhase;
export function buildSeasonFixtures(teams: Team[], seasonNumber?: number): Array<Record<string, unknown>>;
export function initDatabaseFromBlob(snapshot: Uint8Array): Promise<boolean>;
export function initDatabaseFromSaved(): Promise<boolean>;
export function createNewCareerDatabase(args: {
  teams: Team[];
  players: Player[];
  coaches: Coach[];
  managerName: string;
  managerGender: 'Male' | 'Female';
  avatarId?: DirectorAvatarId;
  outfitId?: DirectorOutfitId;
  userTeamId: string;
}): Promise<void>;
export function loadAllStateFromDb(): {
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
  seasonPlayerStats: SeasonPlayerStat[];
  seasonHistory: SeasonHistoryEntry[];
  auctionTargets: AuctionTarget[];
  scoutedAuctionPlayers: ScoutedAuctionPlayer[];
  tutorialStep: TutorialStep;
  tutorialAnchorDay: number;
};
export function getTutorialStateInDb(): { step: TutorialStep; anchorDay: number };
export function setTutorialStateInDb(step: TutorialStep, anchorDay?: number): void;
export function upsertAuctionTargetInDb(args: {
  playerId: string;
  clubId: string;
  maxBidCr: number;
  note?: string;
  seasonNumber?: number;
}): void;
export function removeAuctionTargetInDb(playerId: string): void;
export function dismissScoutedAuctionPlayerInDb(playerId: string): void;
export function pruneExcessAuctionPoolPlayersInDb(maxActivePlayers?: number): number;
export function reconcileTeamCaptainInDb(teamName: string): Player | null;
export function recomputeAndSaveTeamCountsInDb(teamName: string): void;
export function getRivalryIntensity(teamA: string, teamB: string): number;
