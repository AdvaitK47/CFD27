import type { Player, Team } from '../types/game';

export interface AuctionSet {
  key: string;
  title: string;
  shortLabel: string;
  players: Player[];
}

export interface AuctionLotResult {
  player: Player;
  sold: boolean;
  winner: string | null;
  priceCr: number;
  setKey: string;
}

export const MIN_SQUAD_TARGET: number;
export const MIN_SLOT_RESERVE_CR: number;

export const AUCTION_SETS_META: {
  key: string;
  title: string;
  shortLabel: string;
}[];

export function roundCr(val: number): number;
export function isMegaAuctionSeason(seasonNumber: number): boolean;

export function getNextBidIncrement(
  currentBidCr: number,
  hasBidAlready?: boolean,
  basePriceCr?: number
): number;

export function getBidLegalityForTeam(
  team: Team,
  player: Player,
  nextRequiredBidCr: number
): {
  canBid: boolean;
  maxSpendable: number;
  reason: string | null;
};

export function buildInitialAuctionSets(allPlayers: Player[]): AuctionSet[];

export function buildAcceleratedSetPlayers(unsoldPlayers: Player[], teams: Team[]): Player[];

export interface AuctionTargetEntry {
  player_id: string;
  name: string;
  role: string;
  archetype: string;
  is_overseas: boolean;
  overall: number;
  potential: number;
  setKey: string;
  tier: 'A' | 'B' | 'C';
  reservedPurse: number;
  needsTag: string;
}

export interface ClubAuctionNeeds {
  openSlots: number;
  minRequiredSlots: number;
  openOSSlots: number;
  needWK: boolean;
  needOpener: boolean;
  needFinisher: boolean;
  needPacer: boolean;
  needSpinner: boolean;
  needAllRounder: boolean;
  needYouth: boolean;
  needsList: string[];
  starterBaseline: Record<string, number>;
}

export interface ClubAuctionPlan {
  teamName: string;
  shortCode: string;
  needs: ClubAuctionNeeds;
  targets: AuctionTargetEntry[];
  openSlots: number;
  minRequiredSlots: number;
  openOSSlots: number;
  mandatoryFloor: number;
  reservedPurseTotal: number;
  reservedOSSlots: number;
  freePurse: number;
  freeOSSlots: number;
  focusLabel: string;
}

export function auditClubNeeds(team: Team, squad?: Player[]): ClubAuctionNeeds;

export function refreshClubPlanReserves(
  plan: Omit<ClubAuctionPlan, 'openSlots' | 'minRequiredSlots' | 'openOSSlots' | 'mandatoryFloor' | 'reservedPurseTotal' | 'reservedOSSlots' | 'freePurse' | 'freeOSSlots' | 'focusLabel'>,
  team: Team,
  unauctionedIds: Set<string>
): ClubAuctionPlan;

export function buildAuctionPlansForAllAIClubs(
  teams: Team[],
  auctionSets: AuctionSet[],
  opts?: {
    squadsByClub?: Map<string, Player[]>;
    userClubName?: string;
    scoutInterestMap?: Map<string, number>;
    seasonNumber?: number;
  }
): Map<string, ClubAuctionPlan>;

export function updateAuctionPlansAfterLot(
  plansByClub: Map<string, ClubAuctionPlan>,
  ctx: {
    player: Player;
    sold: boolean;
    winner: string | null;
    teams: Team[];
    squadsByClub: Map<string, Player[]>;
    unauctionedPlayers?: Player[];
    seasonNumber?: number;
  }
): Map<string, ClubAuctionPlan>;

export function getClubTargetBadgeForPlayer(
  plan: ClubAuctionPlan | null | undefined,
  playerId: string
): 'Priority Target' | 'Youth Target' | null;

export function computeAIMaxBid(
  club: Team,
  player: Player,
  opts?: {
    clubSquad?: Player[];
    isTrackingScout?: boolean;
    isAcceleratedRound?: boolean;
    seasonNumber?: number;
    clubPlan?: ClubAuctionPlan | null;
    setKey?: string;
  }
): number;

export function computeAiValuationsForPlayer(args: {
  player: Player;
  teams: Team[];
  squadsByClub: Map<string, Player[]>;
  userClubName: string;
  scoutInterestCount?: number;
  isAcceleratedRound?: boolean;
  seasonNumber?: number;
  plansByClub?: Map<string, ClubAuctionPlan> | null;
  setKey?: string;
}): Record<string, number>;

export function pickNextAiBid(args: {
  valuations: Record<string, number>;
  currentBidCr: number;
  highestBidder: string | null;
  basePriceCr: number;
  excludedClub?: string | null;
}): { teamName: string; bidCr: number } | null;

export function resolveLotWithAI(
  player: Player,
  currentBid: number,
  currentHighestBidder: string | null,
  allTeams: Team[],
  opts?: {
    squadsByClub?: Map<string, Player[]>;
    userClubName?: string;
    scoutInterestCount?: number;
    isAcceleratedRound?: boolean;
    seasonNumber?: number;
    plansByClub?: Map<string, ClubAuctionPlan> | null;
    setKey?: string;
    userTargetMaxBidCr?: number;
  }
): {
  sold: boolean;
  winner: string | null;
  priceCr: number;
  bidLog: { clubName: string; amountCr: number }[];
};

export function resolveLotInstant(args: {
  player: Player;
  teams: Team[];
  squadsByClub: Map<string, Player[]>;
  userClubName: string;
  scoutInterestCount?: number;
  isAcceleratedRound?: boolean;
  seasonNumber?: number;
  initialBidCr?: number;
  initialHighestBidder?: string | null;
  excludeUser?: boolean;
}): {
  sold: boolean;
  winner: string | null;
  priceCr: number;
  bidLog: { clubName: string; amountCr: number }[];
};
