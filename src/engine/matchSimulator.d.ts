import type {
  Coach,
  Fixture,
  InningsSummary,
  MatchScorecard,
  PitchCondition,
  Player,
  SquadBalanceReport,
  TacticalMentality,
  Team,
} from '../types/game';

export function getPitchForMatch(homeTeam: Team, matchId: string): PitchCondition;

export function isBowlingOption(player: Player): boolean;

export function getBowlingType(player: Player): 'PACE' | 'SPIN' | null;

export function evaluateSquadBalance(playingXI: Player[]): SquadBalanceReport;

export function selectMatchXI(squad: Player[]): Player[];

export function computeTeamMatchProfile(
  team: Team,
  xi: Player[],
  coaches: Coach[],
  isHome: boolean,
  pitchCondition?: PitchCondition,
  mentality?: TacticalMentality,
  squad?: Player[],
  rng?: (() => number) | null
): {
  team: Team;
  xi: Player[];
  balance: SquadBalanceReport;
  batRating: number;
  bowlRating: number;
  fieldRating: number;
  moraleAvg: number;
  formAvg: number;
  pitchFitBonus: number;
  pitchFitLabel: string;
  mentality: TacticalMentality;
  captainHasLeadership: boolean;
  captainPenaltyPct: number;
  captainId: string | null;
};

export interface PlayerMatchUpdate {
  player_id: string;
  name: string;
  club: string;
  form: number;
  formDelta: number;
  morale: number;
  moraleDelta: number;
  fan_likeness: number;
  injury_status: string;
  injured_matches_left: number;
  newInjury: boolean;
  wants_to_leave: number;
  ovrDelta: number;
  oldOverall: number;
  nextOverall: number;
  nextBat: number;
  nextBowl: number;
  nextField: number;
}

export function simulateT20Match(args: {
  fixture: Fixture;
  homeTeam: Team;
  awayTeam: Team;
  homeSquad: Player[];
  awaySquad: Player[];
  homeCoaches: Coach[];
  awayCoaches: Coach[];
  userClubName?: string;
  userOrderedXI?: Player[] | null;
  userMentality?: TacticalMentality;
  pitchCondition?: PitchCondition | null;
  rng?: () => number;
}): {
  homeScoreDisplay: string;
  awayScoreDisplay: string;
  homeSummary: InningsSummary;
  awaySummary: InningsSummary;
  winner: string;
  loser: string;
  homeCaptainId: string | null;
  awayCaptainId: string | null;
  scorecard: MatchScorecard;
  playerUpdates: PlayerMatchUpdate[];
  recoveryUpdates: {
    player_id: string;
    injured_matches_left: number;
    injury_status: string;
  }[];
  dramaTriggers: {
    player_id: string;
    name: string;
    club: string;
    morale: number;
    fan_likeness: number;
  }[];
};
