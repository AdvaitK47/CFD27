export type PlayerRole = 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';

export type MoraleStatus = 'High' | 'Good' | 'Neutral' | 'Low';

export type StaffRole =
  | 'Head Coach'
  | 'Batting Coach'
  | 'Bowling Coach'
  | 'Fielding Coach'
  | 'Chief Scout'
  | 'Youth Scout';

export type FacilityKey =
  | 'training_facility_lvl'
  | 'youth_academy_lvl'
  | 'analytics_facility_lvl'
  | 'medical_facility_lvl';

export type NavTab =
  | 'home'
  | 'transfers'
  | 'inbox'
  | 'squad'
  | 'facilities'
  | 'scouting'
  | 'auction'
  | 'settings';

export type SeasonPhase =
  | 'Pre-Auction Trade Window'
  | 'Retention Deadline Day'
  | 'Pre-Auction Prep'
  | 'Player Auction Day'
  | 'Post-Auction Trade Window'
  | 'Pre-Season Camp'
  | 'League Season'
  | 'Playoffs'
  | 'Season Complete';

export type PlayerArchetype =
  | 'Powerplay Attacker'
  | 'Anchor'
  | 'Finisher'
  | 'Wicketkeeper'
  | 'Medium Pacer'
  | 'Fast Bowler'
  | 'Off Spinner'
  | 'Leg Spinner'
  | 'All Rounder';

export interface Team {
  team_id: string;
  team_name: string;
  short_code: string;
  home_ground: string;
  primary_color: string;
  secondary_color: string;
  titles_won: number;
  auction_salary_cap_cr: number;
  remaining_purse_cr: number;
  current_squad_size: number;
  overseas_players: number;
  club_wealth_cr: number;
  staff_facilities_budget_cr: number;
  training_facility_lvl: number;
  youth_academy_lvl: number;
  analytics_facility_lvl: number;
  medical_facility_lvl: number;
  fan_base_rating: number;
  club_reputation: number;
  max_squad_size: number;
  max_overseas: number;
  slots_available: number;
  overseas_slots_available: number;
  wins: number;
  losses: number;
  points: number;
  runs_for: number;
  overs_for: number;
  runs_against: number;
  overs_against: number;
  fan_confidence: number;
  board_confidence: number;
  captain_player_id: string;
  regular_captain_player_id?: string;
}

export interface Player {
  player_id: string;
  name: string;
  role: PlayerRole;
  sub_role: string;
  archetype: string;
  nationality: string;
  is_overseas: boolean;
  age: number;
  club: string;
  overall: number;
  bat: number;
  bowl: number;
  field: number;
  aggression: number;
  potential: number | null;
  attribute: string;
  special_attribute: string;
  morale_status: MoraleStatus;
  morale: number;
  form: number;
  fan_likeness: number;
  current_salary_cr: number;
  base_price_cr: number;
  contract_years: number;
  injury_status: string;
  hidden_note: string;
  aging_decay_multiplier: number;

  // Dynamic game-state flags
  wantsToLeave: boolean;
  transferRequestRejected: boolean;
  isTransferListed: boolean;
  isScouted: boolean;
  inPlayingXI: boolean;
  xiOrder: number;
  jersey_number: number;
  injuredMatchesLeft: number;
  recently_acquired: boolean;
  acquired_season: number;
  is_retired?: boolean;
  retired_season?: number;
  scouted_prospect?: boolean;
  is_capped?: boolean;
  captain_matches?: number;
  captain_wins?: number;
}

export interface Coach {
  staff_id: string;
  name: string;
  team: string;
  role: StaffRole;
  nationality: string;
  quality_rating: string;
  quality_num: number;
  experience_rating: string;
  experience_num: number;
  salary_cr: number;
  tactical_style: string;
  special_bonus: string;
  former_player_dept: string;
}

export interface Rivalry {
  team_a: string;
  team_b: string;
  intensity: number;
}

export type DirectorAvatarId = 'm1' | 'm2' | 'm3' | 'm4' | 'f1' | 'f2' | 'f3' | 'f4';

export type MaleOutfitId =
  | 'black_suit_red_tie'
  | 'white_shirt_red_tie'
  | 'brown_leather_jacket'
  | 'sports_jacket';

export type FemaleOutfitId =
  | 'black_suit_red_tie'
  | 'white_shirt_red_tie'
  | 'sleeveless_top'
  | 'sports_jacket';

export type DirectorOutfitId = MaleOutfitId | FemaleOutfitId;

export interface ManagerProfile {
  name: string;
  gender: 'Male' | 'Female';
  avatar_id: DirectorAvatarId;
  outfit_id: DirectorOutfitId;
  club_id: string;
  reputation: number;
  director_rating: number;
  director_level: number;
}

export interface UserAccount {
  user_id: string;
  username: string;
  email: string;
  created_at: string;
}

export interface CareerSaveSummary {
  save_id: string;
  user_id: string;
  director_name: string;
  director_gender: 'Male' | 'Female';
  avatar_id: DirectorAvatarId;
  outfit_id: DirectorOutfitId;
  team_id: string;
  team_name: string;
  team_short_code: string;
  season_number: number;
  current_day: number;
  current_date: string;
  phase: string;
  director_rating: number;
  last_saved_at: string;
}

export type AuthSession =
  | { mode: 'account'; user: UserAccount }
  | { mode: 'guest' };

export interface SeasonState {
  season_number: number;
  current_day: number;
  current_date: string;
  phase: SeasonPhase;
  retention_submitted?: boolean;
  auction_completed?: boolean;
  pre_trade_warned?: boolean;
  post_trade_warned?: boolean;
}

export interface BatterInnings {
  player_id: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  dismissal: string;
}

export interface BowlerSpell {
  player_id: string;
  name: string;
  overs: number;
  runs: number;
  wickets: number;
  economy: number;
}

export type PitchCondition =
  | 'Batting Paradise'
  | 'Pace & Bounce'
  | 'Spin Track'
  | 'Balanced';

export type TacticalMentality = 'Aggressive' | 'Balanced' | 'Controlled';

export interface InningsSummary {
  team_name: string;
  short_code: string;
  runs: number;
  wickets: number;
  overs: number;
  overs_display: string;
  top_batters: BatterInnings[];
  top_bowlers: BowlerSpell[];
  all_batters?: BatterInnings[];
  all_bowlers?: BowlerSpell[];
}

export interface MatchScorecard {
  match_id: string;
  venue: string;
  stage: string;
  pitch?: PitchCondition;
  innings1: InningsSummary;
  innings2: InningsSummary;
  result_text: string;
  mom_player_id: string;
  mom_name: string;
  mom_summary: string;
  why_summary?: string[];
  home_comparison: {
    team_name: string;
    bat_rating: number;
    bowl_rating: number;
    morale_avg: number;
    balance_score: number;
    balance_notes: string[];
  };
  away_comparison: {
    team_name: string;
    bat_rating: number;
    bowl_rating: number;
    morale_avg: number;
    balance_score: number;
    balance_notes: string[];
  };
}

export interface Fixture {
  match_id: string;
  day: number;
  home_team: string;
  away_team: string;
  stage: string;
  played: boolean;
  home_score: string;
  away_score: string;
  winner: string;
  scorecard_json: string | null;
}

export interface TransferOffer {
  offer_id: string;
  day: number;
  from_club: string;
  to_club: string;
  offered_player_ids: string[];
  requested_player_id: string;
  cash_cr: number;
  status: 'pending' | 'accepted' | 'rejected' | 'countered' | 'withdrawn' | 'expired';
  ai_reason: string;
  expires_day: number;
  expires_on_date: string;
  extensions_used: number;
  snoozed: boolean;
  counter_json: Record<string, unknown> | null;
}

export interface CricketDailyIssue {
  id: string;
  issue_number: number;
  date_display: string;
  headline: string;
  sub_headline: string;
  banner_tag?: string;
  is_shock?: boolean;
  is_farewell?: boolean;
  player_name: string;
  jersey_number: number;
  club_name: string;
  club_short: string;
  primary_color: string;
  secondary_color: string;
  player_quote: string;
  interviewee_name: string;
  interviewee_role: string;
  interview_quote: string;
  ticker_items: string[];
}

export interface InboxMessage {
  id: string;
  day: number;
  title: string;
  body: string;
  category:
    | 'TRANSFER_REQUEST'
    | 'TRADE_OFFER'
    | 'RELEASE_NEWS'
    | 'BOARD'
    | 'MATCH'
    | 'PRESS'
    | 'SCOUT_REPORT'
    | 'SYSTEM';
  is_read: boolean;
  action_payload: Record<string, unknown> | null;
}

export type ScoutMissionType = 'YOUTH' | 'AUCTION';

export interface ScoutAssignment {
  assignment_id: string;
  staff_id: string;
  club: string;
  region: string;
  target_role: string;
  mission_type: ScoutMissionType;
  start_day: number;
  start_date: string;
  return_day: number;
  return_date: string;
  status: 'ACTIVE' | 'COMPLETED';
}

export interface ScoutedAuctionPlayer {
  player_id: string;
  assignment_id: string;
  club_id: string;
  scout_name: string;
  fit_reason: string;
  potential_snapshot: number | null;
  discovered_day: number;
  status: 'DISCOVERED' | 'DISMISSED';
}

export interface ScoutProspect {
  prospect_id: string;
  assignment_id: string;
  club: string;
  name: string;
  nationality: string;
  is_overseas: boolean;
  age: number;
  role: PlayerRole;
  sub_role: string;
  archetype: string;
  overall: number;
  bat: number;
  bowl: number;
  field: number;
  aggression: number;
  potential: number;
  potential_display: string;
  attribute: string;
  special_attribute: string;
  scout_verdict: string;
  ai_interest_count: number;
  status: 'UNREVIEWED' | 'ADDED_TO_AUCTION' | 'IN_ACADEMY' | 'PROMOTED' | 'DISCARDED';
}

export interface RetiredPlayerEntry {
  player_id: string;
  name: string;
  age: number;
  overall: number;
  role: PlayerRole;
  club: string;
  hidden_note: string;
  salary_freed_cr: number;
}

export interface RetiredRegenEntry {
  player_id: string;
  name: string;
  role: PlayerRole;
  archetype: string;
  age: number;
  overall: number;
  potential: number;
  replacesName: string;
}

export interface CappedPromotionEntry {
  player_id: string;
  name: string;
  club: string;
  overall: number;
}

export interface SeasonRolloverSummary {
  newSeason: number;
  growthCount: number;
  declineCount: number;
  opsGrantCr?: number;
  newSalaryCapCr?: number;
  capInflationCr?: number;
  userRetirements: RetiredPlayerEntry[];
  notableLeagueRetirements: RetiredPlayerEntry[];
  totalRetirements: number;
  regensCreated?: RetiredRegenEntry[];
  cappedPromotions?: CappedPromotionEntry[];
}

export interface PlayerListing {
  listing_id: string;
  player_id: string;
  club_name: string;
  mode: 'swap_or_cash' | 'cash_only';
  day_listed: number;
  resolve_day: number;
  resolved: boolean;
}

export interface SquadBalanceReport {
  anchors: number;
  powerplayAttackers: number;
  powerHitters: number;
  radicals: number;
  pureBowlers: number;
  bowlingOptions: number;
  pacers: number;
  spinners: number;
  powerplayBowlers: number;
  middleSpinners: number;
  deathBowlers: number;
  batSynergyBonus: number;
  bowlSynergyBonus: number;
  balanceScore: number;
  warnings: string[];
  strengths: string[];
}

export interface SeasonPlayerStat {
  season_number: number;
  player_id: string;
  player_name: string;
  club: string;
  short_code: string;
  matches: number;
  innings_bat: number;
  runs: number;
  balls_faced: number;
  fours: number;
  sixes: number;
  highest_score: number;
  wickets: number;
  overs_bowled: number;
  runs_conceded: number;
  best_wickets: number;
  best_runs_conceded: number;
}

export interface SeasonHistoryEntry {
  season_number: number;
  champion_team: string;
  champion_code: string;
  runner_up_team: string;
  runner_up_code: string;
  final_margin: string;
  final_scoreline: string;
  orange_cap_player: string;
  orange_cap_team: string;
  orange_cap_code: string;
  orange_cap_runs: number;
  purple_cap_player: string;
  purple_cap_team: string;
  purple_cap_code: string;
  purple_cap_wickets: number;
  mvp_player: string;
  mvp_team: string;
}

export interface ChampionCelebrationData {
  seasonNumber: number;
  championTeam: Team;
  runnerUpTeam: Team;
  titlesWonAfter: number;
  isUserChampion: boolean;
  userInFinal: boolean;
  finalMargin: string;
  finalScoreline: string;
  momName: string;
  momSummary: string;
  orangeCap: {
    player_id: string;
    player_name: string;
    club: string;
    short_code: string;
    runs: number;
    strikeRate: number;
  } | null;
  purpleCap: {
    player_id: string;
    player_name: string;
    club: string;
    short_code: string;
    wickets: number;
    economy: number;
  } | null;
  mvp: {
    player_id: string;
    player_name: string;
    club: string;
    short_code: string;
    runs: number;
    wickets: number;
    points: number;
  } | null;
}

export type TutorialStep =
  | 'ask'
  | 'welcome_inbox'
  | 'inbox_inspect'
  | 'squad_all'
  | 'squad_xi'
  | 'squad_captain'
  | 'squad_reports'
  | 'facilities_tour'
  | 'home_advance_retention'
  | 'retention_day'
  | 'wait_for_scouting'
  | 'scouting_intro'
  | 'wait_for_transfers'
  | 'inbox_trade_offer'
  | 'transfers_tour'
  | 'wait_for_scout_report'
  | 'scout_report_review'
  | 'auction_tour'
  | 'completed';

export interface AuctionTarget {
  player_id: string;
  club_id: string;
  max_bid_cr: number;
  note: string;
  created_season: number;
}
