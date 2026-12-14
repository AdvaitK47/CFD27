import type { Coach, ManagerProfile, Player, Team } from '../types/game';

export type PressEventType =
  | 'Release'
  | 'Standard Trade'
  | 'Shock Rival Trade'
  | 'Cash Sale'
  | 'Transfer Request';

export function generateCricketDailyCopy(args: {
  eventType: PressEventType;
  player: Player;
  primaryTeam: Team;
  secondaryTeam?: Team | null;
  manager: ManagerProfile;
  headCoach?: Coach | null;
  issueNumber?: number;
  cashCr?: number;
}): {
  playerQuote: string;
  intervieweeName: string;
  intervieweeRole: string;
  interviewQuote: string;
  subHeadline: string;
};
