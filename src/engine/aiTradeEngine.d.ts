import type { Player, Team } from '../types/game';
import type { TradeEvaluation } from './tradeEngine';

export function analyzeTeamGaps(
  team: Team,
  squad: Player[]
): {
  wkCount: number;
  deathCount: number;
  spinnerCount: number;
  openerCount: number;
  paceCount: number;
  finisherCount: number;
  avgOvr: number;
  isPurseRich: boolean;
  isCapped: boolean;
  scoreNeedForPlayer: (player: Player) => number;
};

export function pickAiRetentionCuts(
  team: Team,
  squad: Player[],
  isMegaAuction?: boolean,
  allTeams?: Team[],
  matchesPlayedById?: Map<string, number> | null,
  hasPrevSeasonStats?: boolean
): Player[];

export function pickSmartAiTradeProposalForUser(args: {
  day: number;
  userClubName: string;
  forceTutorial?: boolean;
  evaluateTradeOffer: (args: {
    buyingTeam: Team;
    sellingTeam: Team;
    targetPlayer: Player;
    offeredPlayers: Player[];
    cashCr: number;
    rivalryIntensity: number;
    buyingSquad: Player[];
    sellingSquad: Player[];
  }) => TradeEvaluation;
}): {
  sender: Team;
  userTeam: Team;
  target: Player;
  offered: Player;
  cashOffer: number;
} | null;

export function resolveShopListingsForDay(args: {
  day: number;
  seasonNumber: number;
  userClubName: string;
  dayToDateString: (dayNumber: number, seasonNumber?: number) => string;
}): boolean;

export function runDailyAiVsAiTrades(args: {
  day: number;
  seasonNumber: number;
  userClubName: string;
  executeMutualTradeInDb: (args: {
    clubA: string;
    clubB: string;
    aPlayersOutIds: string[];
    bPlayersOutIds: string[];
    cashFromAToBCr: number;
  }) => void;
  releasePlayerInDb: (
    playerId: string,
    minSquadAllowed?: number
  ) => { ok: boolean; message?: string };
  rng?: () => number;
}): { seller: string; buyer: string; playerName: string } | null | undefined;
